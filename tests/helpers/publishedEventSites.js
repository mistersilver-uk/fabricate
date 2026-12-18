/**
 * Where the published controls gate (`tests/published-component-controls.test.js`) finds a script
 * function referenced: the events a published callback is called from, and the functions only
 * those events reach.
 */
import { walkWithAncestors } from './moduleAst.js';

const isFunction = (node) =>
  node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression';

/** The template nodes that draw one DOM element, so an `on…` attribute on one is an event listener. */
const DOM_ELEMENTS = new Set(['RegularElement', 'SvelteElement']);
/**
 * The events a published callback is called from, by attribute, beside the one tag each is
 * admitted on or `null` for any: a press acts as a `click`, never on pointer down, and an
 * `<input>` reports an edit, a key and losing focus.
 */
export const CALLBACK_EVENTS = Object.freeze({
  onclick: null,
  oninput: 'input',
  onblur: 'input',
  onkeydown: 'input',
});

/**
 * Whether a reference is an admitted event attribute's whole value on a DOM element, or inside a
 * function that is; `extra` is the entry's `ENTRY_EVENTS` row.
 */
export function isEventReference(ancestors, extra = {}) {
  const admitted = (name) => Object.hasOwn(CALLBACK_EVENTS, name) || Object.hasOwn(extra, name);
  const at = ancestors.findLastIndex(
    (ancestor) => ancestor.type === 'Attribute' && admitted(ancestor.name)
  );
  if (at < 1 || !DOM_ELEMENTS.has(ancestors[at - 1].type)) return false;
  const { name } = ancestors[at];
  const element = ancestors[at - 1].name;
  const only = CALLBACK_EVENTS[name];
  if (only !== null && only !== element && extra[name]?.tag !== element) return false;
  const [tag, value] = ancestors.slice(at + 1);
  return tag?.type === 'ExpressionTag' && (value === undefined || isFunction(value));
}

/** Each top-level function of the instance script, a declaration or a `const` arrow or function, by name. */
export function scriptFunctions(ast) {
  const functions = new Map();
  for (const statement of ast.instance?.content.body ?? []) {
    if (statement.type === 'FunctionDeclaration') functions.set(statement.id.name, statement);
    if (statement.type !== 'VariableDeclaration' || statement.kind !== 'const') continue;
    for (const { id, init } of statement.declarations) {
      if (id.type === 'Identifier' && isFunction(init)) functions.set(id.name, init);
    }
  }
  return functions;
}

/**
 * Where one reference to a script function sits: an admitted event attribute's whole value or a
 * call inside one (`'entry'`), a call inside a script function (that function's name), or else
 * `'other'`.
 */
function functionSite(node, ancestors, bodies, extra) {
  const parent = ancestors.at(-1);
  const called = parent?.type === 'CallExpression' && parent.callee === node;
  if (isEventReference(ancestors, extra)) {
    return parent?.type === 'ExpressionTag' || called ? 'entry' : 'other';
  }
  const body = ancestors.findLast((ancestor) => bodies.has(ancestor));
  return called && body ? bodies.get(body) : 'other';
}

/** Every reference's `functionSite`, by the script function it names; a declaring name is none. */
function functionReferences(ast, functions, extra) {
  const bodies = new Map([...functions].map(([name, node]) => [node, name]));
  const found = new Map([...functions.keys()].map((name) => [name, []]));
  for (const root of [ast.module, ast.instance, ast.fragment]) {
    walkWithAncestors(root, (node, ancestors) => {
      if (node.type !== 'Identifier' || !found.has(node.name)) return;
      const parent = ancestors.at(-1);
      const declares = parent?.id === node;
      const member = parent?.type === 'MemberExpression' && parent.property === node;
      if (declares || (member && !parent.computed)) return;
      found.get(node.name).push(functionSite(node, ancestors, bodies, extra));
    });
  }
  return found;
}

/**
 * The script functions only events reach, by node: the greatest set none of whose members is
 * referenced but as an event entry or a call from a member, then those of it an entry reaches.
 */
export function eventOnlyFunctions(ast, extra) {
  const functions = scriptFunctions(ast);
  const references = functionReferences(ast, functions, extra);
  const kept = new Set(references.keys());
  let changed = true;
  while (changed) {
    changed = false;
    for (const name of kept) {
      const sites = references.get(name);
      if (sites.every((site) => site === 'entry' || kept.has(site))) continue;
      kept.delete(name);
      changed = true;
    }
  }
  const live = new Set([...kept].filter((name) => references.get(name).includes('entry')));
  for (let grown = true; grown; ) {
    grown = false;
    for (const name of kept) {
      if (live.has(name) || references.get(name).every((site) => !live.has(site))) continue;
      live.add(name);
      grown = true;
    }
  }
  return new Set([...live].map((name) => functions.get(name)));
}
