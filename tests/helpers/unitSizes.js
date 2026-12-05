/**
 * Measure oversized files and functions (issue 1659). Proved from inside the `npm test` glob by
 * `tests/file-size-ratchet.test.js`. Boundaries come from a PARSE, never a brace-depth scan.
 */
import { extname } from 'node:path';

import { parse } from 'svelte/compiler';

import { parseModule, walkNodes } from './moduleAst.js';
import { MARKER_ONLY } from './siteMarkers.js';

/** More than this many physical lines makes a file oversized. */
export const FILE_THRESHOLDS = Object.freeze({ '.svelte': 500, '.js': 800, '.mjs': 800 });

/** More than this many physical lines makes a function oversized. */
export const FUNCTION_THRESHOLD = 100;

const FUNCTION_TYPES = Object.freeze([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
]);

/** The name a function is reached by, or `undefined` when it is genuinely anonymous. */
function declaredName(node, owners) {
  if (node.id?.name) return node.id.name;
  const owner = owners.get(node);
  if (!owner) return undefined;
  if (owner.type === 'VariableDeclarator' && owner.id?.type === 'Identifier') return owner.id.name;
  if (owner.type === 'Property' || owner.type === 'PropertyDefinition') {
    return owner.key?.name ?? owner.key?.value;
  }
  if (owner.type === 'MethodDefinition') return owner.key?.name ?? owner.key?.value;
  if (owner.type === 'CallExpression') return callTarget(owner);
  return undefined;
}

/** `Hooks.once`, `describe`, `array.map` — the call a callback was handed to. */
function callTarget(call) {
  const { callee } = call;
  if (callee?.type === 'Identifier') return callee.name;
  if (callee?.type === 'MemberExpression' && callee.property?.type === 'Identifier') {
    const object = callee.object?.type === 'Identifier' ? `${callee.object.name}.` : '';
    return `${object}${callee.property.name}`;
  }
  return undefined;
}

/** Map each function node to the declaration that names it, which the AST does not record. */
function functionOwners(ast) {
  const owners = new Map();
  for (const node of walkNodes(ast)) {
    const candidates = [
      ['VariableDeclarator', node.init],
      ['Property', node.value],
      ['PropertyDefinition', node.value],
      ['MethodDefinition', node.value],
    ];
    for (const [type, value] of candidates) {
      if (node.type === type && value && FUNCTION_TYPES.includes(value.type))
        owners.set(value, node);
    }
    if (node.type === 'CallExpression') {
      for (const argument of node.arguments) {
        if (FUNCTION_TYPES.includes(argument.type) && !owners.has(argument)) {
          owners.set(argument, node);
        }
      }
    }
  }
  return owners;
}

/** A qualified name, so two same-named accessors in one file cannot share a key. */
function qualify(node, owners, byNode) {
  const trail = [];
  let current = node;
  while (current) {
    const name = declaredName(current, owners);
    trail.unshift(name ?? 'anonymous');
    current = byNode.get(current);
  }
  return trail.join('>');
}

/** Each function's enclosing function, so a nested one can be qualified by its parent. */
function enclosingFunctions(functions) {
  const byNode = new Map();
  for (const inner of functions) {
    let best;
    for (const outer of functions) {
      if (outer === inner) continue;
      if (outer.start > inner.start || outer.end < inner.end) continue;
      if (!best || outer.start > best.start) best = outer;
    }
    if (best) byNode.set(inner, best);
  }
  return byNode;
}

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/** Every function in one program, as `{ symbol, lines, line }`: physical lines, and its first. */
function measureProgram(ast, text, offset = 0, seen = new Map()) {
  const functions = [...walkNodes(ast)]
    .filter((node) => FUNCTION_TYPES.includes(node.type))
    .sort((left, right) => left.start - right.start);
  const owners = functionOwners(ast);
  const byNode = enclosingFunctions(functions);
  return functions.map((node) => {
    const base = qualify(node, owners, byNode);
    const ordinal = (seen.get(base) ?? 0) + 1;
    seen.set(base, ordinal);
    const line = lineOf(text, node.start + offset);
    return {
      symbol: ordinal === 1 ? base : `${base}#${ordinal}`,
      lines: lineOf(text, node.end + offset) - line + 1,
      line,
    };
  });
}

/** Every function in a `.js` or `.mjs` module. */
export function measureModuleFunctions(text) {
  return measureProgram(parseModule(text).ast, text);
}

/**
 * Every function in a component: both script blocks AND the markup. The markup is included because
 * an inline handler is still a function this epic would want to see grow.
 */
export function measureComponentFunctions(text) {
  const ast = parse(text, { modern: true });
  const measured = [];
  // ONE `seen` map across every block: `<script module>`, `<script>` and the markup share one
  // keyspace in the ledger, so an ordinal that restarts per block cannot stop a collision.
  const seen = new Map();
  for (const block of [ast.instance, ast.module]) {
    if (block?.content) measured.push(...measureProgram(block.content, text, 0, seen));
  }
  if (ast.fragment) measured.push(...measureProgram(ast.fragment, text, 0, seen));
  return measured;
}

/** Physical lines, comments and blanks included, matching the measure the issue's figures use. */
export function physicalLines(text) {
  const parts = String(text).split('\n');
  return parts.length > 1 && parts.at(-1) === '' ? parts.length - 1 : parts.length;
}

/** The file threshold for `file`, throwing when its extension has none. */
export function thresholdOf(file) {
  const threshold = FILE_THRESHOLDS[extname(file)];
  if (threshold === undefined) {
    throw new Error(
      `"${file}" is scanned but its extension carries no size threshold. Treating it as ` +
        'never-oversized is how a widened corpus goes half-vacuous: add the extension to ' +
        'FILE_THRESHOLDS or drop it from SCANNED_EXTENSIONS.'
    );
  }
  return threshold;
}

/** Whether a measured unit is past its `limit`. */
export const oversized = (unit) => unit.amount > unit.limit;

/** The 1-based lines of `text` that are only a marker: a recorded reason for any family, not growth. */
export function markerOnlyLines(text) {
  return text.split('\n').flatMap((line, index) => (MARKER_ONLY.test(line) ? [index + 1] : []));
}
