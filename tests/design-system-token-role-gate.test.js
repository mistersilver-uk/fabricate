/**
 * A `--fab-*` token with a role is read only by a property of that role: ground tokens fill,
 * ink tokens colour text and glyphs, edge tokens draw borders, space tokens set padding, margin and
 * gap, and face tokens name fonts. Every mapped declaration in the global sheet and every scoped
 * block is compared with the base commit as a site: a carried mismatch counts until a reasoned marker
 * excuses it, a new one fails unless a reasoned marker excuses it, and a file new to base takes no
 * marker.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  MANIFEST_CORPUS,
  STYLE_CORPUS,
  assertFloor,
  assertGateFindings,
  checkGate,
  MANIFEST_PATH,
  dropCarriedMarked,
  gateOver,
  gateRepo,
  memberPaths,
  styleCorpusOf,
  workingTree,
  ruleKey,
  withoutImportant,
} from './helpers/designSystemRatchet.js';
import {
  closingParenthesis,
  splitSelectorList,
  varReferencesIn,
} from './helpers/styleBlockScan.js';

const STATUS = 'accent|success|info|warning|danger';
const TOKEN_ROLES = [
  [
    'ground',
    new RegExp(
      `^--fab-(?:bg-[0-3]|surface(?:-soft|-raised|-active)?|(?:${STATUS}|purple)-soft)$`,
      'u'
    ),
  ],
  [
    'ink',
    new RegExp(String.raw`^--fab-(?:text(?:-[\w-]+)?|(?:${STATUS}|purple)-text|on-[\w-]+)$`, 'u'),
  ],
  ['edge', new RegExp(`^--fab-(?:border(?:-strong)?|(?:${STATUS})-border|control-outline)$`, 'u')],
  ['space', /^--fab-space-[\w-]+$/u],
  ['elevation', /^--fab-shadow-[\w-]+$/u],
  ['face', /^--fab-font-[\w-]+$/u],
];
const EDGE_PROPERTY =
  /^(?:border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-color)?|outline(?:-color)?|column-rule(?:-color)?)$/u;
const PROPERTY_ROLES = [
  ['ground', /^background(?:-color)?$/u],
  ['ink', /^(?:color|fill|stroke|caret-color|text-decoration-color|-webkit-text-fill-color)$/u],
  ['edge', EDGE_PROPERTY],
  ['space', /^(?:padding|margin)(?:-[a-z-]+)?$|^(?:row-|column-)?gap$/u],
  ['face', /^font-family$/u],
];
const HAIRLINE_SIZES = new Set(['height', 'width', 'block-size', 'inline-size']);
const DATA_MARK = /-(?:fill|share|mark|line|dot|grip)$/u;
const COMBINATOR = /[\s>+~]/u;
const GLOBAL = ':global(';
const PSEUDO_ELEMENT = /::([\w-]+)|:(before|after|first-line|first-letter)\b/iu;

/** One selector with each `:global(…)` replaced by the selector it wraps. */
function unwrapGlobal(item) {
  let text = item;
  for (let at = text.indexOf(GLOBAL); at !== -1; at = text.indexOf(GLOBAL)) {
    const end = closingParenthesis(text, at);
    if (end === -1) break;
    text = `${text.slice(0, at)}${text.slice(at + GLOBAL.length, end - 1)}${text.slice(end)}`;
  }
  return text;
}

/** One selector's last compound, without its parenthesised, bracketed and quoted text. */
function lastCompound(item) {
  let compound = '';
  let depth = 0;
  let quote = null;
  for (const character of item.trim()) {
    if (quote !== null) quote = character === quote ? null : quote;
    else if (character === '"' || character === "'") quote = character;
    else if ('(['.includes(character)) depth += 1;
    else if (')]'.includes(character)) depth = Math.max(0, depth - 1);
    else if (depth === 0) compound = COMBINATOR.test(character) ? '' : compound + character;
  }
  return compound;
}

/**
 * Each selector's final class, the first class of its last compound, as `{ name, key }` where `key`
 * adds its pseudo-element; `null` for a selector with none.
 */
const finalClasses = (selector) =>
  splitSelectorList(selector).map((item) => {
    const compound = lastCompound(unwrapGlobal(item));
    const name = /\.(-?[_a-z][\w-]*)/iu.exec(compound)?.[1];
    if (!name) return null;
    const pseudo = PSEUDO_ELEMENT.exec(compound);
    return { name, key: pseudo ? `${name}::${(pseudo[1] ?? pseudo[2]).toLowerCase()}` : name };
  });
const everyClass = (selector, test) =>
  finalClasses(selector).every((target) => target !== null && test(target));

const roleIn = (roles, name) => roles.find(([, pattern]) => pattern.test(name))?.[0] ?? null;

/** Every `--fab-*` name a value reads, fallbacks and nested fallbacks included. */
function tokenReads(value) {
  return varReferencesIn(value).flatMap(({ name, fallback }) => [
    ...(name.startsWith('--fab-') ? [name] : []),
    ...(fallback === null ? [] : tokenReads(fallback)),
  ]);
}

/**
 * Whether a ground declaration may read a token of `role`: an edge token in a rule drawn 1px, or
 * one sized no other way whose final class is drawn 1px in its file, and an ink token in a
 * member's data-mark rule.
 */
function fillExcuses(corpus, members) {
  const sized = corpus.declarations.filter(({ property }) =>
    HAIRLINE_SIZES.has(property.toLowerCase())
  );
  const isHairline = ({ value }) => withoutImportant(value) === '1px';
  const drawn = sized.filter(isHairline);
  const rules = new Set(drawn.map(ruleKey));
  const thick = new Set(sized.filter((declaration) => !isHairline(declaration)).map(ruleKey));
  const classes = new Set(
    drawn.flatMap(({ file, selector }) =>
      finalClasses(selector)
        .filter(Boolean)
        .map(({ key }) => `${file} ${key}`)
    )
  );
  const hairline = (declaration) =>
    rules.has(ruleKey(declaration)) ||
    (!thick.has(ruleKey(declaration)) &&
      everyClass(declaration.selector, ({ key }) => classes.has(`${declaration.file} ${key}`)));
  return (role, declaration) =>
    role === 'edge'
      ? hairline(declaration)
      : role === 'ink' &&
        members.has(declaration.file) &&
        everyClass(declaration.selector, ({ name }) => DATA_MARK.test(name));
}

/**
 * One side's style declarations: the mapped ones, the roled token reads among them, and the
 * `{ file, line, id, value }` mismatches. A declaration is the site, so `line` is its own.
 */
function scanTokenRoles(readFile, files) {
  const corpus = styleCorpusOf(readFile, files);
  const excused = fillExcuses(corpus, memberPaths(readFile));
  const mapped = [];
  const reads = [];
  const findings = [];
  for (const declaration of corpus.declarations) {
    const property = declaration.property.toLowerCase();
    const propertyRole = roleIn(PROPERTY_ROLES, property);
    if (!propertyRole) continue;
    mapped.push(declaration);
    for (const token of tokenReads(declaration.value)) {
      const role = roleIn(TOKEN_ROLES, token);
      if (!role || role === 'elevation') continue;
      reads.push(token);
      if (role === propertyRole || (propertyRole === 'ground' && excused(role, declaration))) {
        continue;
      }
      findings.push({
        file: declaration.file,
        line: declaration.at,
        id: `${token} (${role}) in ${property} (${propertyRole})`,
        value: `${property}: ${declaration.value}`,
        facts: { token, role, property, propertyRole },
      });
    }
  }
  return { mapped, reads, findings };
}

const TOKEN_ROLE_GATE = {
  ...gateOver(
    [STYLE_CORPUS, MANIFEST_CORPUS],
    (readFile, files) => scanTokenRoles(readFile, files).findings
  ),
  newFileMarkers: false,
  pair: dropCarriedMarked,
};

const tree = () => {
  const { readFile, listFiles } = workingTree(STYLE_CORPUS, MANIFEST_CORPUS);
  return scanTokenRoles(readFile, listFiles());
};

const GUIDANCE =
  'Read a token in a property of its role: a ground token in background, an ink token in color, ' +
  'an edge token in a border or outline, a space token in padding, margin or gap. A file new to ' +
  'base takes no ratchet-exempt marker.';

const PROBE = 'src/ui/svelte/Probe.svelte';
const NEW_FILE = 'src/ui/svelte/Added.svelte';
const block = (...rules) => `<div></div>\n<style>\n${rules.join('\n')}\n</style>\n`;
const rule = (selector, ...declarations) => `${selector} {\n  ${declarations.join(';\n  ')};\n}`;
const KEEP = rule('.keep', 'color: var(--fab-text)');
const MARKER = '/* ratchet-exempt(design-system): a probe */';
const BASE = { [PROBE]: block(KEEP), 'README.md': 'x\n' };

const one = (token, role, property, propertyRole) => ({
  count: 1,
  ids: [{ token, role, property, propertyRole }],
});
const none = { count: 0, ids: [] };
const caseOf = (...declarations) => ({
  head: { [PROBE]: block(KEEP, rule('.x', ...declarations)) },
});

test('the corpus reaches mapped declarations and roled token reads, and mismatches are carried', () => {
  const { mapped, reads, findings } = tree();
  assertFloor('mapped declarations', mapped.length, 6500);
  assertFloor('judged token reads', reads.length, 5000);
  assertFloor('carried role mismatches', findings.length, 1);
});

test('each token role is read by the property of its role and refused elsewhere', (t) => {
  const mismatch = (property, token, role, propertyRole) => ({
    ...caseOf(`${property}: var(${token})`),
    ...one(token, role, property, propertyRole),
  });
  const accepted = (...declarations) => ({ ...caseOf(...declarations), ...none });
  assertGateFindings(t, TOKEN_ROLE_GATE, BASE, [
    mismatch('color', '--fab-bg-1', 'ground', 'ink'),
    mismatch('background', '--fab-text', 'ink', 'ground'),
    mismatch('border-color', '--fab-accent-soft', 'ground', 'edge'),
    mismatch('padding', '--fab-border', 'edge', 'space'),
    mismatch('font-family', '--fab-space-2', 'space', 'face'),
    mismatch('gap', '--fab-text-muted', 'ink', 'space'),
    mismatch('outline-color', '--fab-on-accent', 'ink', 'edge'),
    mismatch('column-rule', '--fab-surface', 'ground', 'edge'),
    mismatch('border-block-start-color', '--fab-bg-0', 'ground', 'edge'),
    mismatch('fill', '--fab-danger-border', 'edge', 'ink'),
    accepted('background: var(--fab-bg-1)', 'color: var(--fab-warning-text)'),
    accepted(
      'border: 1px solid var(--fab-border-strong)',
      'outline: 2px solid var(--fab-control-outline)'
    ),
    accepted('padding: var(--fab-space-2) var(--fab-space-3)', 'margin-inline: var(--fab-space-1)'),
    accepted('font-family: var(--fab-font-serif)', 'column-rule-color: var(--fab-info-border)'),
    accepted('color: var(--fab-tag-sage)', 'background: var(--fab-toggle-track-border)'),
    accepted(
      '--x: var(--fab-bg-1)',
      'width: var(--fab-space-2)',
      'box-shadow: var(--fab-shadow-md)'
    ),
    accepted('color: var(--fab-shadow-md)', 'background: var(--fab-overlay-dark-10)'),
  ]);
});

test('a mismatch in a fallback or a nested at-rule fails, and a hairline fill is accepted', (t) => {
  const hairline = (size) => ({
    ...caseOf(`height: ${size}`, 'background: var(--fab-border)'),
  });
  assertGateFindings(t, TOKEN_ROLE_GATE, BASE, [
    {
      ...caseOf('color: var(--fab-text, var(--fab-bg-1))'),
      ...one('--fab-bg-1', 'ground', 'color', 'ink'),
    },
    {
      head: {
        [PROBE]: block(
          KEEP,
          '@media (width < 600px) {\n' + rule('.x', 'color: var(--fab-bg-1)') + '\n}'
        ),
      },
      ...one('--fab-bg-1', 'ground', 'color', 'ink'),
    },
    { ...hairline('1px'), ...none },
    { ...caseOf('width: 1px', 'background: var(--fab-border)'), ...none },
    { ...caseOf('block-size: 1px', 'background: var(--fab-border)'), ...none },
    { ...hairline('2px'), count: 1 },
    { ...caseOf('height: 1px', 'background: var(--fab-text)'), count: 1 },
    { ...caseOf('height: 1px', 'color: var(--fab-border)'), count: 1 },
  ]);
});

test('a variant rule inherits the hairline its final class draws in the same file', (t) => {
  const OTHER = 'src/ui/svelte/Other.svelte';
  const FILL = 'background: var(--fab-info-border)';
  const base = rule('.page .r', 'height: 1px', 'background: var(--fab-border)');
  const fill = (selector, ...sizes) => rule(selector, ...sizes, FILL);
  const pair = (...rules) => ({ head: { [PROBE]: block(KEEP, ...rules) } });
  const variant = (selector, ...sizes) => pair(base, fill(selector, ...sizes));
  const hairlineOf = (selector) => rule(selector, 'height: 1px');
  assertGateFindings(t, TOKEN_ROLE_GATE, BASE, [
    { ...variant('.page.is-world .r'), ...none },
    { ...variant('.r:hover, .page > .r.is-on', 'width: 1px'), ...none },
    { ...variant('.page :global(.r)'), ...none },
    { ...pair(hairlineOf('.row::after'), fill('.row.is-on::after')), ...none },
    { ...pair(rule('hr', 'height: 1px', FILL)), ...none },
    { ...variant('.page .q'), ...one('--fab-info-border', 'edge', 'background', 'ground') },
    { ...variant('.r, .q'), count: 1 },
    { ...variant('.r, hr'), count: 1 },
    { ...variant('.r .q'), count: 1 },
    { ...variant('.r>.q'), count: 1 },
    { ...variant('.q:not(.p .r)'), count: 1 },
    { ...variant('.q[title="] .r"]'), count: 1 },
    { ...variant('.r.is-thick', 'height: 4px'), count: 1 },
    {
      ...pair(rule('.r', 'width: 1px'), fill('.page .r.wide', 'width: 40px', 'height: 8px')),
      count: 1,
    },
    { ...pair(hairlineOf('.row::after'), fill('.row')), count: 1 },
    { ...pair(hairlineOf(':global(.r)'), fill(':global(.q)')), count: 1 },
    {
      head: { [PROBE]: block(KEEP, base), [OTHER]: block(KEEP, fill('.page.is-world .r')) },
      count: 1,
    },
  ]);
});

test('an ink token fills a data mark only in a member file', (t) => {
  const MEMBER = 'src/ui/svelte/components/Bar.svelte';
  const base = {
    ...BASE,
    [MANIFEST_PATH]: JSON.stringify({ designSystemPrimitives: [{ path: MEMBER }] }),
    [MEMBER]: block(KEEP),
  };
  const filled = (
    selector,
    declaration = 'background: var(--fab-success-text)',
    file = MEMBER
  ) => ({
    head: { [file]: block(KEEP, rule(selector, declaration)) },
  });
  assertGateFindings(t, TOKEN_ROLE_GATE, base, [
    ...['-fill.is-on', '-share', '-mark', '-line', '-dot', '-grip'].map((suffix) => ({
      ...filled(`.bar .bar${suffix}`),
      ...none,
    })),
    { ...filled('.bar-fill', 'background-color: var(--fab-text-muted)'), ...none },
    { ...filled('.bar :global(.bar-fill)'), ...none },
    { ...filled('.bar-line-label'), count: 1 },
    { ...filled('.bar-body'), ...one('--fab-success-text', 'ink', 'background', 'ground') },
    { ...filled('.bar-fill, .bar-body'), count: 1 },
    { ...filled('.bar-fill', 'border-color: var(--fab-text)'), count: 1 },
    { ...filled('.bar-fill', undefined, PROBE), count: 1 },
  ]);
});

test('a carried mismatch survives an unrelated edit, and a marker never excuses a new file', (t) => {
  const carried = { ...BASE, [PROBE]: block(KEEP, rule('.x', 'color: var(--fab-bg-1)')) };
  assertGateFindings(t, TOKEN_ROLE_GATE, carried, [
    {
      head: { [PROBE]: block(rule('.keep', 'color: red'), rule('.x', 'color: var(--fab-bg-1)')) },
      count: 0,
    },
    { head: { [PROBE]: block(KEEP, rule('.x', 'margin: 0', 'color: var(--fab-bg-1)')) }, count: 0 },
    {
      head: {
        [PROBE]: block(
          KEEP,
          rule('.x', 'color: var(--fab-bg-1)'),
          rule('.y', 'color: var(--fab-bg-1)')
        ),
      },
      count: 1,
    },
    { head: { 'README.md': 'y\n' }, skipped: 'corpus-unchanged' },
  ]);
  const marked = (file) => ({
    head: { [file]: block(KEEP, `.x {\n  ${MARKER}\n  color: var(--fab-bg-1);\n}`) },
  });
  assertGateFindings(t, TOKEN_ROLE_GATE, BASE, [
    { ...marked(PROBE), count: 0 },
    { ...marked(NEW_FILE), count: 1 },
  ]);
});

test('a reasoned marker excuses a carried mismatch, an empty one and a new one do not', (t) => {
  const carried = { ...BASE, [PROBE]: block(KEEP, rule('.x', 'color: var(--fab-bg-1)')) };
  const compare = (marker, ...more) => {
    const repo = gateRepo(t, carried);
    repo.write({
      [PROBE]: block(KEEP, `.x {\n  ${marker}\n  color: var(--fab-bg-1);\n}`, ...more),
    });
    return repo.compare(TOKEN_ROLE_GATE);
  };
  const marked = compare(MARKER);
  assert.deepEqual(marked.failures, []);
  assert.equal(marked.shrank.length, 1);
  assert.equal(compare('/* ratchet-exempt(design-system): */').failures.length, 1);
  assert.equal(compare(MARKER, rule('.y', 'background: var(--fab-text)')).failures.length, 1);
  assert.equal(compare(MARKER, rule('.z', 'color: var(--fab-bg-1)')).failures.length, 1);
});

test('no token is read by a property outside its role', (t) => {
  assertFloor('mapped declarations', tree().mapped.length, 6500);
  checkGate(t, TOKEN_ROLE_GATE, GUIDANCE);
});
