/**
 * The Primitive Lab fixture linter: the rules a fixture is held to, each returning a structured
 * `{ code, ...data }` record, and the renderer that words one. A fixture is a call site that
 * authors no word, so a rule's verdict is its code and the data it names, never its sentence.
 * The linter reads no file: it is handed a source, the rows naming it and the readers it needs.
 */
import path from 'node:path';

import { parse } from 'svelte/compiler';

import { VALUE_PROP } from './primitiveLabWords.js';
import { declaredPropNames } from './sveltePropsDeclaration.js';

export const COMPONENT_DIRECTORY = 'src/ui/svelte/components/';

/** Every verdict a fixture rule can return. */
export const FIXTURE_PROBLEM_CODES = Object.freeze({
  WORD_AUTHORED: 'WORD_AUTHORED',
  IMPORT_OUTSIDE_CLOSED_LIST: 'IMPORT_OUTSIDE_CLOSED_LIST',
  RAW_ELEMENT: 'RAW_ELEMENT',
  COMPONENT_NOT_RENDERED: 'COMPONENT_NOT_RENDERED',
  ALIAS_PROPS_NOT_SPREAD: 'ALIAS_PROPS_NOT_SPREAD',
  ALIAS_PROP_UNDECLARED: 'ALIAS_PROP_UNDECLARED',
  PRIMITIVE_NOT_SHIPPED: 'PRIMITIVE_NOT_SHIPPED',
  PRIMITIVE_PROP_UNDECLARED: 'PRIMITIVE_PROP_UNDECLARED',
  CONTENT_NOT_RENDERED: 'CONTENT_NOT_RENDERED',
  ROW_SNIPPET_NOT_PASSED_ON: 'ROW_SNIPPET_NOT_PASSED_ON',
  DECLARED_SNIPPET_NOT_PASSED_ON: 'DECLARED_SNIPPET_NOT_PASSED_ON',
  STYLE_BLOCK: 'STYLE_BLOCK',
  HTML_TAG: 'HTML_TAG',
  PRESENTATION_AUTHORED: 'PRESENTATION_AUTHORED',
  EVENT_METHOD_CALLED: 'EVENT_METHOD_CALLED',
  ACT_WITHOUT_REACHED: 'ACT_WITHOUT_REACHED',
  DATA_KEY_UNDECLARED: 'DATA_KEY_UNDECLARED',
});

const C = FIXTURE_PROBLEM_CODES;
const OWNS_MARKUP = 'so markup no shipped primitive owns';
const OWNS_PRESENTATION = 'so presentation no shipped primitive owns';

/** One sentence per code, built from the record's data. */
const DESCRIBERS = Object.freeze({
  [C.WORD_AUTHORED]: (r) => `authors the word ${JSON.stringify(r.word)}; a word comes from its row`,
  [C.IMPORT_OUTSIDE_CLOSED_LIST]: (r) =>
    `imports ${r.resolved}, outside svelte, the shipped primitives and the named helpers`,
  [C.RAW_ELEMENT]: (r) => `renders a raw <${r.element}>, ${OWNS_MARKUP}`,
  [C.COMPONENT_NOT_RENDERED]: () => 'never renders the `component` prop it is handed',
  [C.ALIAS_PROPS_NOT_SPREAD]: (r) =>
    `passes <${r.element}> no \`{...props}\`, so the row's props are dropped`,
  [C.ALIAS_PROP_UNDECLARED]: (r) => `passes \`${r.name}\`, which ${r.path} does not declare`,
  [C.PRIMITIVE_NOT_SHIPPED]: (r) =>
    `renders <${r.element}>, which is neither its component nor a shipped primitive`,
  [C.PRIMITIVE_PROP_UNDECLARED]: (r) =>
    `passes <${r.element}> \`${r.name}\`, which ${r.path} does not declare`,
  [C.CONTENT_NOT_RENDERED]: () => 'is handed `content` by its row and renders no `children`',
  [C.ROW_SNIPPET_NOT_PASSED_ON]: (r) =>
    `is handed the \`${r.name}\` snippet by its row and does not pass it on`,
  [C.DECLARED_SNIPPET_NOT_PASSED_ON]: (r) =>
    `declares the \`${r.name}\` snippet and does not pass it on`,
  [C.STYLE_BLOCK]: () => `carries a <style> block, ${OWNS_PRESENTATION}`,
  [C.HTML_TAG]: () => `renders {@html}, ${OWNS_MARKUP}`,
  [C.PRESENTATION_AUTHORED]: (r) =>
    `gives <${r.element}> \`${r.name}\` of its own, ${OWNS_PRESENTATION}`,
  [C.EVENT_METHOD_CALLED]: (r) =>
    `calls \`.${r.method}()\`; an act drives events only through fixtureActs.js`,
  [C.ACT_WITHOUT_REACHED]: () => 'exports `act` and no `reached`',
  [C.DATA_KEY_UNDECLARED]: (r) => `is handed \`data.${r.key}\`, which it does not declare`,
});

/** The sentence a problem record reads as, for a failure message. */
export function describeFixtureProblem(record) {
  return DESCRIBERS[record.code](record);
}

/**
 * The test for a shipped primitive: a component under `src/ui/svelte/components/` or a composition
 * the manifest lists under `designSystemPrimitives`, never a `notAPrimitive` path.
 *
 * @param {{designSystemPrimitives: {path: string}[], notAPrimitive: {path: string}[]}} manifest
 * @returns {(resolved: string) => boolean}
 */
export function shippedPrimitiveTest(manifest) {
  const compositions = new Set(
    manifest.designSystemPrimitives
      .map((entry) => entry.path)
      .filter((entryPath) => entryPath.endsWith('.svelte'))
  );
  const excluded = new Set(manifest.notAPrimitive.map((entry) => entry.path));
  return (resolved) =>
    !excluded.has(resolved) &&
    (resolved.startsWith(COMPONENT_DIRECTORY) || compositions.has(resolved));
}

/** Every module a fixture may import besides `svelte` and a shipped primitive: the act helpers and the pure helpers a named shipped caller imports. */
const IMPORTABLE = Object.freeze([
  'tests/view-lab/primitives/fixtureActs.js',
  'src/ui/svelte/apps/manager/checks/checkAdjustmentLabel.js',
  'src/ui/svelte/apps/manager/checks/checkTargetStatus.js',
  'src/utils/checkAdjustmentFormat.js',
  'src/ui/svelte/util/statusChipTone.js',
  // The layout pair `SearchablePopover` imports, which its standing-alone panel is handed.
  'src/ui/svelte/actions/anchoredPopover.js',
  'src/ui/svelte/util/iconPickerPopover.js',
]);

/** The calls a `<script module>` literal may be an argument to: a query, an attribute read, a wait's description. */
const QUERY_CALLS = Object.freeze([
  'querySelector',
  'querySelectorAll',
  'closest',
  'matches',
  'getAttribute',
  'hasAttribute',
  'waitFor',
]);

/** Attributes whose literal values select rather than say. */
const VALUE_ATTRIBUTE = (name) =>
  VALUE_PROP.test(name) || name === 'role' || name === 'aria-hidden' || name.startsWith('data-');

const REST_PROP = '...rest';

/** Element methods an act may not call itself, because `fixtureActs.js` drives every event. */
const EVENT_METHODS = new Set(['focus', 'blur', 'click', 'dispatchEvent']);

const PRESENTATION_ATTRIBUTES = new Set(['class', 'style']);

/** A prop that hands a primitive presentation, as `rowClass` or `wellStyle` do. */
const PRESENTATION_PROP = /(?:Class|Style)$/;

/** AST keys that hold positions, back-references or comments rather than code. */
const SKIPPED_KEYS = new Set([
  'type',
  'start',
  'end',
  'loc',
  'metadata',
  'leadingComments',
  'trailingComments',
]);

const blank = (text) => typeof text !== 'string' || text.trim() === '';

/** The callee's own name: `waitFor(…)` and `root.querySelector(…)` alike. */
function calleeName(node) {
  const callee = node.callee;
  if (callee?.type === 'Identifier') return callee.name;
  if (callee?.type === 'MemberExpression' && !callee.computed) return callee.property.name;
  return null;
}

/** Whether a `<script module>` call may take literal arguments. */
function takesLiterals(node) {
  if (node.type === 'NewExpression') return calleeName(node) === 'Error';
  return node.type === 'CallExpression' && QUERY_CALLS.includes(calleeName(node));
}

const isLiteral = (node) => node.type === 'Literal' || node.type === 'TemplateLiteral';

/** The text a leaf node authors, `''` for a leaf that authors none, undefined for a node to walk. */
function leafText(node) {
  if (node.type === 'Text') return node.data;
  if (node.type === 'Literal') return typeof node.value === 'string' ? node.value : '';
  if (node.type === 'TemplateElement') return node.value.cooked;
  if (node.type === 'Comment' || node.type === 'ImportDeclaration') return '';
  return undefined;
}

/** The parts of a key or an attribute that can author a word, or null for any other node. */
function wordBearingParts(node) {
  if (node.type === 'Property') return node.computed ? [node.key, node.value] : [node.value];
  if (node.type === 'Attribute') return VALUE_ATTRIBUTE(node.name) ? [] : [node.value];
  return null;
}

/**
 * Every word a subtree authors: a non-blank `Text`, string `Literal` or template quasi, outside an
 * import source, an object key and a value attribute. In a module script a call that
 * `takesLiterals` may hold literals as its own arguments.
 */
function wordsIn(node, inModule, found = []) {
  if (!node || typeof node !== 'object') return found;
  if (Array.isArray(node)) {
    for (const item of node) wordsIn(item, inModule, found);
    return found;
  }
  const text = leafText(node);
  if (text !== undefined) {
    if (!blank(text)) found.push(text.trim());
    return found;
  }
  const parts = wordBearingParts(node);
  return parts ? wordsIn(parts, inModule, found) : wordsInChildren(node, inModule, found);
}

/** The words under a node's own keys; a spared literal argument yields only its expressions. */
function wordsInChildren(node, inModule, found) {
  const spared = new Set(inModule && takesLiterals(node) ? node.arguments.filter(isLiteral) : []);
  for (const [key, value] of Object.entries(node)) {
    if (SKIPPED_KEYS.has(key)) continue;
    const kept = key === 'arguments' ? value.filter((item) => !spared.has(item)) : value;
    wordsIn(kept, inModule, found);
  }
  for (const literal of spared) wordsIn(literal.expressions ?? [], inModule, found);
  return found;
}

/** Every Svelte template node in a fragment, depth-first, snippet bodies and block branches included. */
function templateNodes(node, found = []) {
  if (!node || typeof node !== 'object') return found;
  if (Array.isArray(node)) {
    for (const item of node) templateNodes(item, found);
    return found;
  }
  if (
    typeof node.type === 'string' &&
    node.start !== undefined &&
    !node.type.endsWith('Expression')
  ) {
    found.push(node);
  }
  for (const key of [
    'fragment',
    'nodes',
    'body',
    'consequent',
    'alternate',
    'fallback',
    'pending',
    'then',
    'catch',
  ]) {
    if (key in node && node[key] && typeof node[key] === 'object') templateNodes(node[key], found);
  }
  return found;
}

/** The instance script's `$props()` declarators, in source order. */
const propsDeclarators = (instance) =>
  (instance?.content.body ?? [])
    .flatMap((statement) => statement.declarations ?? [])
    .filter((declarator) => declarator.init?.callee?.name === '$props');

/** The `$props()` destructure: each declared key with its local binding. */
function propsBindings(instance) {
  const bindings = new Map();
  for (const declarator of propsDeclarators(instance)) {
    for (const property of declarator.id.properties ?? []) {
      if (property.type !== 'Property') continue;
      const local =
        property.value.type === 'AssignmentPattern' ? property.value.left : property.value;
      bindings.set(property.key.name, local.name);
    }
  }
  return bindings;
}

/** Each import's local name and the repository path or package it resolves to. */
export function importsOf(ast, file) {
  const imports = [];
  for (const script of [ast.instance, ast.module]) {
    for (const statement of script?.content.body ?? []) {
      if (statement.type !== 'ImportDeclaration') continue;
      const source = statement.source.value;
      const resolved = source.startsWith('.')
        ? path.posix.normalize(path.posix.join(path.posix.dirname(file), source))
        : source;
      imports.push({
        resolved,
        locals: statement.specifiers.map((specifier) => specifier.local.name),
      });
    }
  }
  return imports;
}

/** The names a `<script module>` exports. */
export function moduleExports(ast) {
  return (ast.module?.content.body ?? [])
    .filter((statement) => statement.type === 'ExportNamedDeclaration')
    .flatMap((statement) => {
      const declaration = statement.declaration;
      if (declaration?.id) return [declaration.id.name];
      if (declaration?.declarations) return declaration.declarations.map((item) => item.id.name);
      return statement.specifiers.map((specifier) => specifier.exported.name);
    });
}

/** The props a component passes a rendered `<X>`: attributes, bindings and its child snippets. */
function passedProps(node) {
  const named = node.attributes
    .filter((attribute) => attribute.type === 'Attribute' || attribute.type === 'BindDirective')
    .map((attribute) => attribute.name);
  const children = node.fragment.nodes.filter(
    (child) => child.type !== 'Comment' && !(child.type === 'Text' && blank(child.data))
  );
  const snippets = children
    .filter((child) => child.type === 'SnippetBlock')
    .map((child) => child.expression.name);
  const content = children.some((child) => child.type !== 'SnippetBlock') ? ['children'] : [];
  return [...named, ...snippets, ...content];
}

/** The passed names a component does not declare; `...rest` admits any but `children`. */
const undeclared = (passed, declared) =>
  declared === null
    ? passed
    : passed.filter(
        (name) => !declared.includes(name) && (name === 'children' || !declared.includes(REST_PROP))
      );

/** Visit every ESTree or template node under `node`. */
function eachNode(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) eachNode(item, visit);
    return;
  }
  if (typeof node.type === 'string') visit(node);
  for (const [key, value] of Object.entries(node)) {
    if (!SKIPPED_KEYS.has(key)) eachNode(value, visit);
  }
}

/** An attribute's value when it is exactly one `{expression}`, else null. */
function soleExpression(attribute) {
  const value =
    Array.isArray(attribute.value) && attribute.value.length === 1
      ? attribute.value[0]
      : attribute.value;
  return value?.type === 'ExpressionTag' ? value.expression : null;
}

/** Whether an expression is the `local` binding whole, or a condition that may yield it; `&&` yields only its right. */
function yields(expression, local) {
  if (expression?.type === 'ConditionalExpression') {
    return yields(expression.consequent, local) || yields(expression.alternate, local);
  }
  if (expression?.type === 'LogicalExpression') {
    const right = yields(expression.right, local);
    return expression.operator === '&&' ? right : right || yields(expression.left, local);
  }
  return expression?.type === 'Identifier' && expression.name === local;
}

/** Whether a node renders the `local` binding or hands it on whole as an attribute. */
function passesOn(node, local) {
  if (node.type === 'RenderTag') {
    const call =
      node.expression.type === 'ChainExpression' ? node.expression.expression : node.expression;
    return call.callee?.name === local;
  }
  return (node.attributes ?? []).some(
    (attribute) => attribute.type === 'Attribute' && yields(soleExpression(attribute), local)
  );
}

/** The `content` and snippets its rows hand a fixture, and the snippets it declares, each passed on. */
function handedProblems(ast, nodes, { bindings, rows }) {
  const handed = (local) => local !== undefined && nodes.some((node) => passesOn(node, local));
  const problems =
    rows.some((row) => row.content !== undefined) && !handed(bindings.get('children'))
      ? [{ code: FIXTURE_PROBLEM_CODES.CONTENT_NOT_RENDERED }]
      : [];
  const snippets = new Set(rows.flatMap((row) => Object.keys(row.snippets ?? {})));
  for (const name of snippets) {
    if (!handed(bindings.get(name))) {
      problems.push({ code: FIXTURE_PROBLEM_CODES.ROW_SNIPPET_NOT_PASSED_ON, name });
    }
  }
  for (const node of ast.fragment.nodes) {
    if (node.type === 'SnippetBlock' && !handed(node.expression.name)) {
      problems.push({
        code: FIXTURE_PROBLEM_CODES.DECLARED_SNIPPET_NOT_PASSED_ON,
        name: node.expression.name,
      });
    }
  }
  return problems;
}

/** The name a class or style attribute or directive sets, or null for any other attribute. */
function presentationName(attribute) {
  if (attribute.type === 'ClassDirective') return `class:${attribute.name}`;
  if (attribute.type === 'StyleDirective') return `style:${attribute.name}`;
  const isPresentation =
    attribute.type === 'Attribute' &&
    (PRESENTATION_ATTRIBUTES.has(attribute.name) || PRESENTATION_PROP.test(attribute.name));
  return isPresentation ? attribute.name : null;
}

/** Whether an expression reads a row value: a `$props()` local, or a member of one. */
function readsRow(expression, readable) {
  let root = expression;
  while (root?.type === 'MemberExpression') root = root.object;
  return root?.type === 'Identifier' && readable.has(root.name);
}

/**
 * No `<style>`, no `{@html}`, and no class or style the fixture authors: a `class`, `style`,
 * `*Class` or `*Style` attribute only reads the row's `props` or `data` or a shipped primitive's
 * export, and a directive's name is always its own.
 */
function presentationProblems(ast, nodes, { bindings, primitives }) {
  const readable = new Set([
    ...[...bindings]
      .filter(([key]) => key !== 'component' && key !== 'children')
      .map(([, local]) => local),
    ...primitives.keys(),
  ]);
  const problems = ast.css ? [{ code: FIXTURE_PROBLEM_CODES.STYLE_BLOCK }] : [];
  for (const node of nodes) {
    if (node.type === 'HtmlTag') {
      problems.push({ code: FIXTURE_PROBLEM_CODES.HTML_TAG });
    }
    for (const attribute of node.attributes ?? []) {
      const name = presentationName(attribute);
      if (name === null) continue;
      if (attribute.type === 'Attribute' && readsRow(soleExpression(attribute), readable)) continue;
      problems.push({
        code: FIXTURE_PROBLEM_CODES.PRESENTATION_AUTHORED,
        element: node.name,
        name,
      });
    }
  }
  return problems;
}

/** Each `.focus()`, `.blur()`, `.click()` or `.dispatchEvent()` a script calls itself. */
function eventCallProblems(ast) {
  const problems = [];
  eachNode([ast.instance?.content, ast.module?.content], (node) => {
    const callee = node.type === 'CallExpression' ? node.callee : null;
    if (callee?.type !== 'MemberExpression' || callee.computed) return;
    if (!EVENT_METHODS.has(callee.property.name)) return;
    problems.push({
      code: FIXTURE_PROBLEM_CODES.EVENT_METHOD_CALLED,
      method: callee.property.name,
    });
  });
  return problems;
}

/** The alias's problems: it spreads the row's props, and passes only what each row's path declares. */
function aliasProblems(node, { bindings, rows, propsOf }) {
  const spreadsProps = node.attributes.some(
    (attribute) =>
      attribute.type === 'SpreadAttribute' && attribute.expression.name === bindings.get('props')
  );
  const problems = spreadsProps
    ? []
    : [{ code: FIXTURE_PROBLEM_CODES.ALIAS_PROPS_NOT_SPREAD, element: node.name }];
  for (const row of rows) {
    const names = undeclared(passedProps(node), propsOf(row.path));
    problems.push(
      ...names.map((name) => ({
        code: FIXTURE_PROBLEM_CODES.ALIAS_PROP_UNDECLARED,
        name,
        path: row.path,
      }))
    );
  }
  return problems;
}

/** A composed primitive's problems: it is a shipped component, passed only what it declares. */
function primitiveProblems(node, primitives, propsOf) {
  const primitive = primitives.get(node.name);
  if (!primitive) {
    return [{ code: FIXTURE_PROBLEM_CODES.PRIMITIVE_NOT_SHIPPED, element: node.name }];
  }
  return undeclared(passedProps(node), propsOf(primitive)).map((name) => ({
    code: FIXTURE_PROBLEM_CODES.PRIMITIVE_PROP_UNDECLARED,
    element: node.name,
    name,
    path: primitive,
  }));
}

/**
 * The template rules: only the alias, shipped primitives and snippet wiring; the alias gets
 * `{...props}` and only props its row's component declares; a composed primitive only its own.
 */
function templateProblems(ast, { file, rows, propsOf, isShipped }) {
  const bindings = propsBindings(ast.instance);
  const alias = bindings.get('component');
  const primitives = new Map(
    importsOf(ast, file)
      .filter(({ resolved }) => isShipped(resolved))
      .flatMap(({ resolved, locals }) => locals.map((local) => [local, resolved]))
  );
  const nodes = templateNodes(ast.fragment);
  const problems = nodes
    .filter((node) => node.type === 'RegularElement' || node.type.startsWith('Svelte'))
    .map((node) => ({ code: FIXTURE_PROBLEM_CODES.RAW_ELEMENT, element: node.name }));
  const components = nodes.filter((node) => node.type === 'Component');
  if (!alias || components.every((node) => node.name !== alias)) {
    problems.push({ code: FIXTURE_PROBLEM_CODES.COMPONENT_NOT_RENDERED });
  }
  for (const node of components) {
    problems.push(
      ...(node.name === alias
        ? aliasProblems(node, { bindings, rows, propsOf })
        : primitiveProblems(node, primitives, propsOf))
    );
  }
  return [
    ...problems,
    ...handedProblems(ast, nodes, { bindings, rows }),
    ...presentationProblems(ast, nodes, { bindings, primitives }),
  ];
}

/** The imports a fixture makes that fall outside the closed list. */
function importProblems(ast, file, isShipped) {
  return importsOf(ast, file)
    .filter(
      ({ resolved }) =>
        resolved !== 'svelte' && !isShipped(resolved) && !IMPORTABLE.includes(resolved)
    )
    .map(({ resolved }) => ({
      code: FIXTURE_PROBLEM_CODES.IMPORT_OUTSIDE_CLOSED_LIST,
      resolved,
    }));
}

/**
 * Every rule this gate holds a fixture to.
 *
 * @param {string} source The fixture's source.
 * @param {{file: string, rows: object[], propsOf: (path: string) => string[]|null,
 *   isShipped: (resolved: string) => boolean}} context
 *   Its repository path, the rows naming it, the props reader and the shipped-primitive test.
 * @returns {{code: string}[]} One `{ code, ...data }` record per broken rule.
 */
export function fixtureProblems(source, context) {
  const ast = parse(source, { modern: true });
  const words = [
    ...wordsIn(ast.fragment, false),
    ...wordsIn(ast.instance?.content, false),
    ...wordsIn(ast.module?.content, true),
  ];
  const exported = moduleExports(ast);
  const declared = declaredPropNames(source);
  return [
    ...words.map((word) => ({ code: FIXTURE_PROBLEM_CODES.WORD_AUTHORED, word })),
    ...importProblems(ast, context.file, context.isShipped),
    ...templateProblems(ast, context),
    ...eventCallProblems(ast),
    ...(exported.includes('act') && !exported.includes('reached')
      ? [{ code: FIXTURE_PROBLEM_CODES.ACT_WITHOUT_REACHED }]
      : []),
    ...context.rows.flatMap((row) =>
      Object.keys(row.data ?? {})
        .filter((key) => !declared.includes(key))
        .map((key) => ({ code: FIXTURE_PROBLEM_CODES.DATA_KEY_UNDECLARED, key }))
    ),
  ];
}
