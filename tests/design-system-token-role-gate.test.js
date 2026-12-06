/**
 * A `--fab-*` token with a role is read only by a property of that role: ground tokens fill,
 * ink tokens colour text and glyphs, edge tokens draw borders, space tokens set padding, margin and
 * gap, and face tokens name fonts. Every mapped declaration in the global sheet and every scoped
 * block is compared with the base commit as a site, so a mismatch already at base is carried and a
 * new one fails unless a reasoned marker excuses it; a file new to base takes no marker.
 */
import test from 'node:test';

import {
  STYLE_CORPUS,
  assertFloor,
  assertGateFindings,
  checkGate,
  gateOver,
  styleCorpusOf,
  workingTree,
} from './helpers/designSystemRatchet.js';
import { varReferencesIn } from './helpers/styleBlockScan.js';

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
const IMPORTANT = /\s*!important\s*$/iu;

const roleIn = (roles, name) => roles.find(([, pattern]) => pattern.test(name))?.[0] ?? null;
const ruleKey = ({ file, line, selector, context }) =>
  `${file}\u{0}${line}\u{0}${selector}\u{0}${context}`;

/** Every `--fab-*` name a value reads, fallbacks and nested fallbacks included. */
function tokenReads(value) {
  return varReferencesIn(value).flatMap(({ name, fallback }) => [
    ...(name.startsWith('--fab-') ? [name] : []),
    ...(fallback === null ? [] : tokenReads(fallback)),
  ]);
}

/**
 * One side's style declarations: the mapped ones, the roled token reads among them, and the
 * `{ file, line, id, value }` mismatches. A declaration is the site, so `line` is its own.
 */
function scanTokenRoles(readFile, files) {
  const corpus = styleCorpusOf(readFile, files);
  const hairlines = new Set(
    corpus.declarations
      .filter(
        ({ property, value }) =>
          HAIRLINE_SIZES.has(property.toLowerCase()) && value.replace(IMPORTANT, '') === '1px'
      )
      .map(ruleKey)
  );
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
      const hairline =
        role === 'edge' && propertyRole === 'ground' && hairlines.has(ruleKey(declaration));
      if (role === propertyRole || hairline) continue;
      findings.push({
        file: declaration.file,
        line: declaration.at,
        id: `${token} (${role}) in ${property} (${propertyRole})`,
        value: `${property}: ${declaration.value}`,
      });
    }
  }
  return { mapped, reads, findings };
}

const TOKEN_ROLE_GATE = {
  ...gateOver([STYLE_CORPUS], (readFile, files) => scanTokenRoles(readFile, files).findings),
  newFileMarkers: false,
};

const tree = () => {
  const { readFile, listFiles } = workingTree(STYLE_CORPUS);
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

const one = (token, role, property, propertyRole, value) => ({
  count: 1,
  ids: [
    {
      id: `${token} (${role}) in ${property} (${propertyRole})`,
      value: `${property}: ${value}`,
    },
  ],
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
    ...one(token, role, property, propertyRole, `var(${token})`),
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
      ...one('--fab-bg-1', 'ground', 'color', 'ink', 'var(--fab-text, var(--fab-bg-1))'),
    },
    {
      head: {
        [PROBE]: block(
          KEEP,
          '@media (width < 600px) {\n' + rule('.x', 'color: var(--fab-bg-1)') + '\n}'
        ),
      },
      ...one('--fab-bg-1', 'ground', 'color', 'ink', 'var(--fab-bg-1)'),
    },
    { ...hairline('1px'), ...none },
    { ...caseOf('width: 1px', 'background: var(--fab-border)'), ...none },
    { ...caseOf('block-size: 1px', 'background: var(--fab-border)'), ...none },
    { ...hairline('2px'), count: 1 },
    { ...caseOf('height: 1px', 'background: var(--fab-text)'), count: 1 },
    { ...caseOf('height: 1px', 'color: var(--fab-border)'), count: 1 },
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

test('no token is read by a property outside its role', (t) => {
  checkGate(t, TOKEN_ROLE_GATE, GUIDANCE);
});
