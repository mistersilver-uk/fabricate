/**
 * The fixture-markup and scoped-block readers of the area-scope gate
 * (`tests/components/searchable-popover-area-scope.test.js`): the class values and the elements,
 * with their ancestors, that hand-written fixture markup holds, and the names each rule of a
 * parsed component's scoped block selects on.
 */

// A literal imperative class write: `.className =` a quoted or `${`-free backtick string, or
// `classList.add(…)` with literal arguments only. A dynamic write is not read.
const IMPERATIVE_CLASS_WRITE =
  /\.className\s*=\s*(?:'([^']*)'|"([^"]*)"|`((?:[^`$]|\$(?!\{))*)`)(?!\s*\+)|classList\.add\(\s*((?:'[^']*'|"[^"]*")(?:\s*,\s*(?:'[^']*'|"[^"]*"))*)\s*,?\s*\)/g;

/** The class value each literal imperative class write in `text` sets. */
export function imperativeClassValues(text) {
  return [...text.matchAll(IMPERATIVE_CLASS_WRITE)].map(
    ([, single, double, template, listed]) =>
      single ??
      double ??
      template ??
      [...listed.matchAll(/'([^']*)'|"([^"]*)"/g)].map(([, one, other]) => one ?? other).join(' ')
  );
}

/**
 * Every `class="…"` value that is on an element tag in fixture text, then the value of
 * each literal imperative class write.
 *
 * @param {string} text A JavaScript source file that contains fixture markup.
 * @returns {Array<string>} The value of every `class` attribute inside an element tag, then each
 *   imperative write's value.
 */
export function classAttributesInFixture(text) {
  const tagged = [...text.matchAll(/<[a-zA-Z][\w-]*\b[^<>]*>/g)].flatMap((tag) =>
    [...tag[0].matchAll(/class="([^"]*)"/g)].map((match) => match[1])
  );
  return [...tagged, ...imperativeClassValues(text)];
}

/**
 * Every element in a hand-written markup string, with the class names of its ancestors, then one
 * ancestor-less element per literal imperative class write.
 *
 * @param {string} text A JavaScript source file that contains fixture markup.
 * @returns {Array<{name: string, classes: string[], ancestry: string[]}>} One entry per open tag,
 *   then one per literal imperative class write.
 */
export function elementsWithAncestry(text) {
  const VOID_ELEMENTS = new Set([
    'area',
    'base',
    'br',
    'col',
    'embed',
    'hr',
    'img',
    'input',
    'link',
    'meta',
    'source',
    'track',
    'wbr',
  ]);
  const out = [];
  const stack = [];
  const pattern = /<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  let match = pattern.exec(text);
  while (match !== null) {
    const [, closing, rawName, attributes, selfClosing] = match;
    const name = rawName.toLowerCase();
    if (closing) {
      const open = stack.map((entry) => entry.name).lastIndexOf(name);
      if (open !== -1) stack.length = open;
    } else {
      const classes = (attributes.match(/class="([^"]*)"/) ?? ['', ''])[1]
        .split(/\s+/)
        .filter(Boolean);
      out.push({
        name,
        classes,
        ancestry: [...stack.flatMap((entry) => entry.classes), ...classes],
      });
      if (!selfClosing && !VOID_ELEMENTS.has(name)) stack.push({ name, classes });
    }
    match = pattern.exec(text);
  }
  for (const value of imperativeClassValues(text)) {
    const classes = value.split(/\s+/).filter(Boolean);
    out.push({ name: 'imperative', classes, ancestry: classes });
  }
  return out;
}

/** The data hooks the option cards' face is addressed by; a caller never selects on them. */
export const OPTION_FACE_HOOKS = /^data-(?:radio-card-(?:option|reason)|tool-choice-[\w-]+)$/;

/** The classes and attributes each rule of a parsed component's scoped block names, `:global()` arguments included. */
export function scopedRuleNames(ast) {
  const namesIn = (node, out = []) => {
    if (Array.isArray(node)) for (const child of node) namesIn(child, out);
    else if (node && typeof node === 'object') {
      if (node.type === 'ClassSelector' || node.type === 'AttributeSelector') out.push(node.name);
      for (const [key, value] of Object.entries(node)) if (key !== 'parent') namesIn(value, out);
    }
    return out;
  };
  const rules = [];
  const walk = (nodes) => {
    for (const node of nodes ?? []) {
      if (node.type === 'Rule') rules.push(namesIn(node.prelude));
      walk(node.block?.children);
    }
  };
  walk(ast.css?.children);
  return rules;
}
