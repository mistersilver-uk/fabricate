/**
 * The published controls gate's reading of a callback key an entry hands a closure child
 * (`FORWARDED_CALLBACKS`), and the guard and truthiness reads it admits beside a call:
 * `tests/published-component-controls.test.js` judges each pin by `forwardedFaults`.
 */
import { walkWithAncestors } from './moduleAst.js';
import { isEventReference, scriptFunctions } from './publishedEventSites.js';

const CALLS = new Set(['CallExpression', 'NewExpression', 'TaggedTemplateExpression']);

/** Whether a reference is read in the test of an `{#if}`, neither called there nor handed to a call. */
export function isGuardRead(node, ancestors) {
  const at = ancestors.findLastIndex((ancestor) => ancestor.type === 'IfBlock');
  if (at === -1) return false;
  const path = [...ancestors.slice(at + 1), node];
  if (path[0] !== ancestors[at].test) return false;
  return path.every((step) => !CALLS.has(step.type));
}

/**
 * Whether a reference is only tested for truthiness where it stands, as an `{#if}` test reads it:
 * the one argument of `Boolean(…)`, the operand of `!`, the test of `?:` or the left of `&&`,
 * none of which yields the function itself.
 */
export function isTruthinessRead(node, parent) {
  if (parent?.type === 'UnaryExpression') return parent.operator === '!';
  if (parent?.type === 'ConditionalExpression') return parent.test === node;
  if (parent?.type === 'LogicalExpression') return parent.operator === '&&' && parent.left === node;
  return (
    parent?.type === 'CallExpression' &&
    parent.callee?.type === 'Identifier' &&
    parent.callee.name === 'Boolean' &&
    parent.arguments.length === 1 &&
    parent.arguments[0] === node
  );
}

/** The script functions referenced only as a `use:` directive's name, each named by one at least. */
function actionFunctions(ast, functions) {
  const used = new Set();
  const referenced = new Set();
  walkWithAncestors(ast.fragment, (node) => {
    if (node.type === 'UseDirective') used.add(node.name);
  });
  for (const root of [ast.instance, ast.fragment]) {
    walkWithAncestors(root, (node, ancestors) => {
      const parent = ancestors.at(-1);
      const member = parent?.type === 'MemberExpression' && parent.property === node;
      if (node.type === 'Identifier' && parent?.id !== node && !(member && !parent.computed)) {
        referenced.add(node.name);
      }
    });
  }
  const actions = [...functions].filter(([name]) => used.has(name) && !referenced.has(name));
  return actions.map(([, node]) => node);
}

const LISTENER_CALLS = new Set(['addEventListener', 'removeEventListener']);

/**
 * Whether a reference to a `listeners` function is a member value of the object that is a `use:`
 * directive's whole expression, or the listener argument of an `addEventListener` or
 * `removeEventListener` call inside an action function, the `destroy` it returns included.
 */
function isListenerSite(node, ancestors, actions) {
  const [directive, object, property] = ancestors.slice(-3);
  if (property?.type === 'Property' && property.value === node && !property.computed) {
    return directive?.type === 'UseDirective' && directive.expression === object;
  }
  const call = ancestors.at(-1);
  const { callee } = call ?? {};
  const listening =
    call?.type === 'CallExpression' &&
    call.arguments[1] === node &&
    callee?.type === 'MemberExpression' &&
    !callee.computed &&
    LISTENER_CALLS.has(callee.property.name);
  return listening && actions.some((action) => ancestors.includes(action));
}

/**
 * The local name the instance script binds by importing `into.name` from `into.from`, or `null`.
 * A holder factory is known by its import, never by a bare name.
 */
export function importedLocal(ast, into) {
  for (const statement of ast.instance?.content.body ?? []) {
    if (statement.type !== 'ImportDeclaration' || statement.source.value !== into?.from) continue;
    const specifier = statement.specifiers.find(
      ({ type, imported }) => type === 'ImportSpecifier' && imported?.name === into.name
    );
    if (specifier) return specifier.local.name;
  }
  return null;
}

/**
 * Whether a reference is the whole value of the plain `as` member of an object literal handed to
 * a call of `local`, the holder factory's imported binding; a getter never is.
 */
export function isHandedInto(node, ancestors, as, local) {
  const [call, object, property] = ancestors.slice(-3);
  return (
    local !== null &&
    property?.type === 'Property' &&
    property.kind === 'init' &&
    !property.computed &&
    (property.key?.name ?? property.key?.value) === as &&
    property.value === node &&
    object?.type === 'ObjectExpression' &&
    call?.type === 'CallExpression' &&
    call.callee?.type === 'Identifier' &&
    call.callee.name === local &&
    call.arguments.includes(object)
  );
}

const isFunctionNode = (node) =>
  node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression';

/**
 * The child component attribute `as` lists whose whole value is a function that calls a `by`
 * function itself, as `onChange={(on) => toggle(option, on)}` does, or `null`: a call nested in an
 * inner function the wrapper only returns is not the wrapper's.
 */
function wrappingAttribute(ancestors, called, as) {
  const at = ancestors.findLastIndex((ancestor) => ancestor.type === 'Attribute');
  const [component, attribute, tag, wrapper] = ancestors.slice(at - 1, at + 3);
  const wraps =
    called &&
    at > 0 &&
    component.type === 'Component' &&
    as.includes(attribute.name) &&
    tag?.type === 'ExpressionTag' &&
    tag.expression === wrapper &&
    isFunctionNode(wrapper) &&
    !ancestors.slice(at + 3).some(isFunctionNode);
  return wraps ? attribute.name : null;
}

/**
 * Where one reference to a `by` function sits: a call inside a `listeners` function
 * (`'listener'`), an admitted event attribute of an element that `events` lists, as
 * `referenceSites` reads one with the entry's `extra` events (`'event'`), the whole value of a
 * child component's attribute `as` lists, or a call inside a function that is, or with `into` such
 * a member of the holder config `into` takes (`'handed:<name>'`), or else `'other'`.
 */
function byFunctionSite(node, ancestors, as, listening, intoLocal, events = [], extra = {}) {
  const parent = ancestors.at(-1);
  const called = parent?.type === 'CallExpression' && parent.callee === node;
  if (called && listening.some((listener) => ancestors.includes(listener))) return 'listener';
  const heard = ancestors.findLast((ancestor) => ancestor.type === 'Attribute');
  if (events.includes(heard?.name) && isEventReference(ancestors, extra)) return 'event';
  if (intoLocal !== undefined) {
    const into = as.find((name) => isHandedInto(node, ancestors, name, intoLocal));
    return into ? `handed:${into}` : 'other';
  }
  const [component, attribute, tag] = ancestors.slice(-3);
  const passed = component?.type === 'Component' && as.includes(attribute?.name) && tag === parent;
  if (passed) return `handed:${attribute.name}`;
  const wrapped = wrappingAttribute(ancestors, called, as);
  return wrapped ? `handed:${wrapped}` : 'other';
}

/** Whether a function node contains a call of one of the named functions. */
function callsAny(fn, names) {
  let found = false;
  if (fn) {
    walkWithAncestors(fn, (node) => {
      if (node.type === 'CallExpression' && names.includes(node.callee?.name)) found = true;
    });
  }
  return found;
}

/**
 * What a forwarded callback key breaks: a reference that is not a call inside a function `by`
 * lists, nor a truthiness test as `referenceSites` admits one, a reference to one that is neither
 * the whole value of a child component's attribute `as` names, an admitted event attribute of an
 * element that `events` lists nor a call inside a function `listeners` lists, one handed to no
 * child nor event, a name of a list `as` that no such function is handed
 * as, and a reference to a `listeners` function that `isListenerSite` does not admit.
 */
export function forwardedFaults(
  ast,
  key,
  local,
  { by, as: names, into, listeners = [], events = [] },
  extra = {}
) {
  const listed = [by].flat();
  const as = [names ?? []].flat();
  const asWords = as.join(' or ');
  const functions = scriptFunctions(ast);
  const holders = listed.map((name) => functions.get(name)).filter(Boolean);
  const listening = listeners.map((name) => functions.get(name)).filter(Boolean);
  const actions = actionFunctions(ast, functions);
  const intoLocal = into ? importedLocal(ast, into) : undefined;
  const faults = new Set();
  for (const name of listeners) {
    if (!callsAny(functions.get(name), listed)) {
      faults.add(
        `${name} is listed as a listener but is no script function that calls ${listed.join(', ')}`
      );
    }
  }
  const handed = new Map(listed.map((name) => [name, 0]));
  const handedAs = new Set();
  const heard = new Set();
  for (const root of [ast.instance, ast.fragment]) {
    walkWithAncestors(root, (node, ancestors) => {
      if (node.type !== 'Identifier') return;
      const parent = ancestors.at(-1);
      if (parent?.type === 'MemberExpression' && parent.property === node && !parent.computed)
        return;
      if (
        node.name === local &&
        ancestors.every((above) => above.init?.callee?.name !== '$props')
      ) {
        const called = parent?.type === 'CallExpression' && parent.callee === node;
        const inside = holders.some((holder) => ancestors.includes(holder));
        const tested = isGuardRead(node, ancestors) || isTruthinessRead(node, parent);
        if (!tested && (!called || !inside)) {
          faults.add(`${key} is called outside ${listed.join(', ')}`);
        }
      }
      if (parent?.id === node) return;
      if (listeners.includes(node.name)) {
        if (isListenerSite(node, ancestors, actions)) heard.add(node.name);
        else faults.add(`${node.name} is referenced but as an action's listener`);
      } else if (handed.has(node.name)) {
        const site = byFunctionSite(node, ancestors, as, listening, intoLocal, events, extra);
        if (site === 'event') handed.set(node.name, handed.get(node.name) + 1);
        if (site.startsWith('handed:')) {
          handed.set(node.name, handed.get(node.name) + 1);
          handedAs.add(site.slice('handed:'.length));
        }
        if (site === 'other') faults.add(`${node.name} is referenced but as a child's ${asWords}`);
      }
    });
  }
  for (const [name, count] of handed) {
    if (count === 0 && as.length > 0) faults.add(`${name} is handed to no child as ${asWords}`);
  }
  // A list states each name it holds: a name no function is handed as is a stale pin.
  for (const name of as.length > 1 ? as : []) {
    if (!handedAs.has(name)) faults.add(`no function ${listed.join(', ')} is handed as ${name}`);
  }
  // With no child to hand it to, a listener is the only way the key is reached, so each must be.
  for (const name of as.length > 0 ? [] : listeners) {
    if (!heard.has(name)) faults.add(`${name} is listed as a listener but no action is handed it`);
  }
  return [...faults];
}
