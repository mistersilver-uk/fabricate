/**
 * A scoped `<style>` block outside the design system does not re-create a container or a kicker by
 * hand: the primitives `<Card>`, `<Well>` and `<Kicker>` draw them. A rule is compared with the base
 * commit as a site: a carried finding counts until a reasoned marker excuses it, a new one fails
 * unless a reasoned marker excuses it, and a file absent at base takes no marker.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  MANIFEST_CORPUS,
  MANIFEST_PATH,
  STYLE_CORPUS,
  assertFloor,
  assertGateFindings,
  checkGate,
  emptyMarkerFailure,
  designSystemPaths,
  dropCarriedMarked,
  gateOver,
  gateRepo,
  styleCorpusOf,
  workingTree,
  ruleKey,
  withoutImportant,
} from './helpers/designSystemRatchet.js';
import { resolveValueCandidates, varReferencesIn } from './helpers/styleBlockScan.js';

const SCOPE_ROOT = 'src/ui/svelte/';
const CARD_TAG = '<Card>';
const WELL_TAG = '<Well>';
const KICKER_TAG = '<Kicker>';
const CONTROL_TAGS = '<Button>, <Field> or <ListRow>';
const EMPTY_TAG = '<Empty>';
const TONED_TAGS = 'toned <Well> or <Callout>';
const CONTROL_HEIGHTS = new Set(['26px', '28px', '30px', '34px', '38px', '44px']);
const STATUS = 'accent|success|info|warning|danger|purple';
const EDGE_TOKEN = new RegExp(`^--fab-(${STATUS})-(?:border|strong)$`, 'u');
const SOFT_TOKEN = new RegExp(`^--fab-(${STATUS})-soft$`, 'u');
const CASCADE_GROUPS = new Map([
  ['border', '@edge'],
  ['border-color', '@edge'],
  ['background', '@ground'],
  ['background-color', '@ground'],
]);
const RADIUS_PRIMITIVE = new Map([
  ['11px', CARD_TAG],
  ['9px', WELL_TAG],
]);
const KICKER_CEILING_PX = 10;
const REM_PX = 16;

const CALL = /[\w-]+\((?:[^()]|\([^()]*\))*\)/gu;
const ZERO = /^[-+]?(?:0+\.?0*|\.0+)(?:px|r?em|%)?$/u;
const NO_GROUND = new Set(['none', 'transparent', 'inherit', 'initial', 'unset']);
const FONT_SIZE = /(?:^|\s)(\d*\.?\d+)(px|rem)(?=\/|\s|$)/u;

const bare = withoutImportant;
const plain = (value) => bare(value).toLowerCase();
const components = (value) => plain(value).replaceAll(CALL, 'fn').split(/\s+/u);
const lastOf = (declarations, property) => declarations.get(property)?.at(-1);

/** Whether a `border` or `border-style` value draws a visible edge. */
function drawsBorder(value) {
  const text = plain(value);
  if (/\b(?:none|hidden|transparent)\b/u.test(text)) return false;
  return components(text).every((part) => !ZERO.test(part));
}

/** The radius a `border-radius` value sets on every corner, or `null`. */
function containerRadius(value) {
  const parts = components(value).filter((part) => part !== '/');
  const [first] = parts;
  return RADIUS_PRIMITIVE.has(first) && parts.every((part) => part === first) ? first : null;
}

const hasGround = (value) => !NO_GROUND.has(plain(value));
const spaced = (value) => components(value).some((part) => !ZERO.test(part));

/** The size in pixels one `font-size` or `font` value gives, or `null` when it names none. */
function sizeOf(value) {
  const text = plain(value);
  const match = FONT_SIZE.exec(text) ?? FONT_SIZE.exec(` ${text}`);
  if (!match) return null;
  return Number(match[1]) * (match[2] === 'rem' ? REM_PX : 1);
}

/** Whether any text the value resolves to through `definitions` sets a size within the ceiling. */
function smallSize(value, definitions) {
  const { candidates } = resolveValueCandidates(value, definitions);
  return candidates.some((text) => (sizeOf(text) ?? Infinity) <= KICKER_CEILING_PX);
}

/** Whether a rule is a control: a pointer cursor, or a height on the control ladder. */
const isControl = (declarations) =>
  plain(lastOf(declarations, 'cursor') ?? '') === 'pointer' ||
  ['height', 'min-height'].some((name) =>
    CONTROL_HEIGHTS.has(plain(lastOf(declarations, name) ?? ''))
  );

/** The status family a value's first `var()` matching `pattern` names, fallbacks aside, or `null`. */
const familyOf = (value, pattern) =>
  varReferencesIn(value ?? '')
    .map(({ name }) => pattern.exec(name)?.[1])
    .find(Boolean) ?? null;

/**
 * The near neighbour a boxed rule is when it is not a plain card or well, or `null`: a control,
 * then a dashed box, then a box toned by the last edge colour and ground it declares.
 */
function nearNeighbour(declarations, edges) {
  if (isControl(declarations)) return ['control', CONTROL_TAGS];
  if (edges.some((value) => value !== undefined && /\bdashed\b/u.test(plain(value)))) {
    return ['container', EMPTY_TAG];
  }
  const soft = familyOf(lastOf(declarations, '@ground'), SOFT_TOKEN);
  return soft !== null && soft === familyOf(lastOf(declarations, '@edge'), EDGE_TOKEN)
    ? ['container', TONED_TAGS]
    : null;
}

/** The `[kind, primitive]` a rule's declarations re-create as a box, or `null`. */
function containerOf(declarations) {
  const radius = containerRadius(lastOf(declarations, 'border-radius') ?? 'none');
  if (!radius) return null;
  const edges = ['border', 'border-style'].map((name) => lastOf(declarations, name));
  const grounds = ['background', 'background-color'].map((name) => lastOf(declarations, name));
  const padding = [...declarations]
    .filter(([name]) => name === 'padding' || name.startsWith('padding-'))
    .flatMap(([, values]) => values);
  const drawn = edges.some((value) => value !== undefined && drawsBorder(value));
  const grounded = grounds.some((value) => value !== undefined && hasGround(value));
  if (!drawn || !grounded || !padding.some(spaced)) return null;
  return nearNeighbour(declarations, edges) ?? ['container', RADIUS_PRIMITIVE.get(radius)];
}

/** Whether a rule's declarations draw a kicker: upper case, tracked, and small. */
function isKicker(declarations, definitions) {
  const tracking = lastOf(declarations, 'letter-spacing');
  const sizes = ['font-size', 'font'].map((name) => lastOf(declarations, name));
  return (
    plain(lastOf(declarations, 'text-transform') ?? '') === 'uppercase' &&
    tracking !== undefined &&
    plain(tracking) !== 'normal' &&
    !ZERO.test(plain(tracking)) &&
    sizes.some((value) => value !== undefined && smallSize(value, definitions))
  );
}

const grouped = new WeakMap();

/**
 * Each rule's declarations by property, values in source order, built once per corpus; an `@` key
 * gathers the properties `CASCADE_GROUPS` names, so its last value is the one the cascade keeps.
 */
function declarationsByRule(corpus) {
  if (!grouped.has(corpus)) {
    const byRule = new Map();
    for (const { property, value, ...rule } of corpus.declarations) {
      const key = ruleKey(rule);
      if (!byRule.has(key)) byRule.set(key, new Map());
      const rules = byRule.get(key);
      const name = property.toLowerCase();
      const append = (group) => rules.set(group, [...(rules.get(group) ?? []), bare(value)]);
      append(name);
      if (CASCADE_GROUPS.has(name)) append(CASCADE_GROUPS.get(name));
    }
    grouped.set(corpus, byRule);
  }
  return grouped.get(corpus);
}

/**
 * One side's scoped blocks outside the design system: the files holding one, their rules, and the
 * look-alike `{ file, line, id, value }` findings. A file inside the design system is not scanned.
 */
function scanLookAlikes(readFile, files) {
  const corpus = styleCorpusOf(readFile, files);
  const members = designSystemPaths(readFile);
  const scoped = (file) =>
    file.startsWith(SCOPE_ROOT) && file.endsWith('.svelte') && !members.has(file);
  const blocks = Object.keys(corpus.styles).filter(scoped);
  const byRule = declarationsByRule(corpus);
  const rules = corpus.rules.filter((rule) => scoped(rule.file));
  const findings = [];
  for (const rule of rules) {
    const declarations = byRule.get(ruleKey(rule)) ?? new Map();
    const kind =
      containerOf(declarations) ??
      (isKicker(declarations, corpus.definitions) && ['kicker', KICKER_TAG]);
    if (!kind) continue;
    const { file, line, selector } = rule;
    findings.push({
      file,
      line,
      id: `${kind[0]} look-alike ${kind[1]}: ${selector}`,
      value: selector,
      facts: { kind: kind[0], primitive: kind[1], selector },
    });
  }
  return { blocks, rules, findings };
}

const LOOK_ALIKE_GATE = {
  ...gateOver(
    [STYLE_CORPUS, MANIFEST_CORPUS],
    (readFile, files) => scanLookAlikes(readFile, files).findings
  ),
  newFileMarkers: false,
  pair: dropCarriedMarked,
};

const tree = () => {
  const { readFile, listFiles } = workingTree(STYLE_CORPUS, MANIFEST_CORPUS);
  return scanLookAlikes(readFile, listFiles());
};
const GUIDANCE =
  'Draw the container with Card, Well or Callout per the near-neighbour rule, a dashed empty ' +
  'state with <Empty>, a control with <Button>, <Field> or <ListRow>, and a kicker with <Kicker>, ' +
  'rather than re-creating it in a scoped block. A file new to base takes no ratchet-exempt marker.';

const MEMBER = 'src/ui/svelte/components/Well.svelte';
const PROBE = 'src/ui/svelte/Probe.svelte';
const manifestWith = (paths, notAPrimitive = []) =>
  JSON.stringify({ designSystemPrimitives: paths.map((path) => ({ path })), notAPrimitive });
const manifestOf = (...paths) => manifestWith(paths);
const block = (...rules) => `<div></div>\n<style>\n${rules.join('\n')}\n</style>\n`;
const rule = (selector, ...declarations) => `${selector} {\n  ${declarations.join(';\n  ')};\n}`;

const WELL = [
  'border: 1px solid var(--fab-border)',
  'border-radius: 9px',
  'background: var(--fab-bg-1)',
  'padding: 8px',
];
const withDeclaration = (name, value, base = WELL) => [
  ...base.filter((declaration) => !declaration.startsWith(`${name}:`)),
  `${name}: ${value}`,
];
const KICK = ['text-transform: uppercase', 'letter-spacing: 0.08em', 'font-size: 8.5px'];
const KEEP = rule('.keep', 'color: red');
const MARKER = '/* ratchet-exempt(design-system): a probe */';

const kind = (lookAlike, primitive, selector = '.x') => [{ kind: lookAlike, primitive, selector }];
const WELL_KIND = kind('container', '<Well>');
const CARD_KIND = kind('container', '<Card>');
const KICKER_KIND = kind('kicker', KICKER_TAG);
const none = { count: 0, ids: [] };
const fileWith = (...rules) => block(KEEP, ...rules);

const BASE = {
  [MANIFEST_PATH]: manifestOf(MEMBER),
  [MEMBER]: block(KEEP),
  [PROBE]: block(KEEP),
  'README.md': 'x\n',
};

test('the corpus reaches the scoped blocks outside the design system, and each kind is carried', () => {
  const { blocks, rules, findings } = tree();
  assertFloor('scoped blocks outside the design system', blocks.length, 200);
  assertFloor('rules in those blocks', rules.length, 1800);
  for (const name of [CARD_TAG, WELL_TAG, KICKER_TAG]) {
    assertFloor(
      `carried ${name} look-alikes`,
      findings.filter(({ facts }) => facts.primitive === name).length,
      1
    );
  }
  assert.ok(
    blocks.every((file) => !file.endsWith('Well.svelte')),
    'a member is not scanned'
  );
});

test('a container needs all four legs, and a kicker all three', (t) => {
  const container = (declarations) => ({
    head: { [PROBE]: fileWith(rule('.x', ...declarations)) },
  });
  const legs = WELL.map((_, leg) => WELL.filter((__, index) => index !== leg));
  assertGateFindings(t, LOOK_ALIKE_GATE, BASE, [
    { ...container(WELL), count: 1, ids: WELL_KIND },
    ...legs.map((declarations) => ({ ...container(declarations), ...none })),
    { ...container(withDeclaration('border', 'none')), ...none },
    { ...container(withDeclaration('border', '0')), ...none },
    { ...container(withDeclaration('border', '1px solid transparent')), ...none },
    { ...container(['border-left: 1px solid var(--fab-border)', ...WELL.slice(1)]), ...none },
    { ...container(['border-style: none', ...WELL.slice(1)]), ...none },
    { ...container(withDeclaration('border-radius', '6px')), ...none },
    { ...container(withDeclaration('border-radius', '999px')), ...none },
    { ...container(withDeclaration('border-radius', '11px')), count: 1, ids: CARD_KIND },
    { ...container(withDeclaration('background', 'var(--fab-bg-2)')), count: 1, ids: WELL_KIND },
    { ...container(withDeclaration('background', 'transparent')), ...none },
    { ...container(withDeclaration('padding', '0')), ...none },
    { ...container(withDeclaration('padding', '0 0 0 0')), ...none },
    { ...container([...WELL.slice(0, 3), 'padding-left: 4px']), count: 1, ids: WELL_KIND },
    {
      ...container(
        withDeclaration('border', '1px solid var(--fab-border)', [
          'border-style: solid',
          ...WELL.slice(1),
        ])
      ),
      count: 1,
      ids: WELL_KIND,
    },
    { ...container(KICK), count: 1, ids: KICKER_KIND },
  ]);
});

test('a kicker is upper case, tracked and at most 10px, however the size is written', (t) => {
  const kicker = (...declarations) => ({
    head: { [PROBE]: fileWith(rule('.x', ...declarations)) },
  });
  const without = (name) => KICK.filter((declaration) => !declaration.startsWith(name));
  const sized = (size) => kicker(...without('font-size'), size);
  assertGateFindings(t, LOOK_ALIKE_GATE, BASE, [
    { ...kicker(...without('text-transform')), ...none },
    { ...kicker(...without('letter-spacing')), ...none },
    { ...kicker(...without('font-size')), ...none },
    { ...kicker(...without('letter-spacing'), 'letter-spacing: normal'), ...none },
    { ...kicker(...without('letter-spacing'), 'letter-spacing: 0'), ...none },
    { ...sized('font-size: 11px'), ...none },
    { ...sized('font-size: 10px'), count: 1, ids: KICKER_KIND },
    { ...sized('font-size: 0.625rem'), count: 1, ids: KICKER_KIND },
    { ...sized('font-size: 0.7rem'), ...none },
    { ...sized('font: 600 9px/1.2 var(--fab-font-sans)'), count: 1, ids: KICKER_KIND },
    { ...sized('font: 600 11px/1.2 sans-serif'), ...none },
    {
      head: {
        [PROBE]: fileWith(
          rule('.x', ...without('font-size'), 'font-size: var(--tiny)'),
          rule(':root', '--tiny: 9px')
        ),
      },
      count: 1,
      ids: KICKER_KIND,
    },
  ]);
});

test('a member is not scanned, a promotion drops a file out, and a demotion brings it in', (t) => {
  const offender = fileWith(rule('.x', ...WELL));
  assertGateFindings(t, LOOK_ALIKE_GATE, BASE, [
    { head: { [MEMBER]: offender }, ...none },
    { head: { [PROBE]: offender, [MANIFEST_PATH]: manifestOf(MEMBER, PROBE) }, ...none },
  ]);
  const carried = { ...BASE, [PROBE]: offender };
  assertGateFindings(t, LOOK_ALIKE_GATE, carried, [
    { head: { [MANIFEST_PATH]: manifestOf(MEMBER, PROBE) }, ...none },
  ]);
  assertGateFindings(t, LOOK_ALIKE_GATE, { ...BASE, [MEMBER]: offender }, [
    { head: { [MANIFEST_PATH]: manifestOf() }, count: 1 },
  ]);
});

test('a non-member row naming a library entry, or whose one caller is a member, is inside', (t) => {
  const OTHER = 'src/ui/svelte/Other.svelte';
  const part = (library, ...callers) => ({
    head: {
      [PROBE]: fileWith(rule('.x', ...WELL)),
      [MANIFEST_PATH]: manifestWith([MEMBER], [{ path: PROBE, library, callers }]),
    },
  });
  assertGateFindings(t, LOOK_ALIKE_GATE, BASE, [
    { ...part('<Probe>', OTHER), ...none },
    { ...part(null, MEMBER), ...none },
    { ...part(null, OTHER), count: 1, ids: WELL_KIND },
    { ...part(null, MEMBER, OTHER), count: 1, ids: WELL_KIND },
    { ...part(undefined, PROBE), count: 1, ids: WELL_KIND },
    { ...part(null), count: 1, ids: WELL_KIND },
  ]);
});

test('a boxed control, a dashed box and a toned box name their near neighbour and still fail', (t) => {
  const boxed = (...declarations) => ({
    head: { [PROBE]: fileWith(rule('.x', ...declarations)) },
  });
  const CONTROL_KIND = kind('control', CONTROL_TAGS);
  const EMPTY_KIND = kind('container', EMPTY_TAG);
  const TONED_KIND = kind('container', TONED_TAGS);
  const toned = (edge, ground) =>
    boxed(...withDeclaration('background', ground, withDeclaration('border', `1px solid ${edge}`)));
  const DASHED = withDeclaration('border', '1px dashed var(--fab-info-border)');
  assertGateFindings(t, LOOK_ALIKE_GATE, BASE, [
    { ...boxed(...WELL, 'cursor: pointer'), count: 1, ids: CONTROL_KIND },
    ...[26, 28, 30, 34, 38].map((size) => ({
      ...boxed(...WELL, `height: ${size}px`),
      count: 1,
      ids: CONTROL_KIND,
    })),
    { ...boxed(...WELL, 'min-height: 44px'), count: 1, ids: CONTROL_KIND },
    {
      ...boxed(...withDeclaration('border-radius', '11px'), 'height: 44px'),
      count: 1,
      ids: CONTROL_KIND,
    },
    { ...boxed(...WELL, 'cursor: default', 'height: 32px'), count: 1, ids: WELL_KIND },
    { ...boxed(...DASHED, 'cursor: pointer'), count: 1, ids: CONTROL_KIND },
    { ...boxed(...DASHED, 'background: var(--fab-info-soft)'), count: 1, ids: EMPTY_KIND },
    {
      ...boxed(...withDeclaration('border', '1px dashed var(--fab-border-strong)')),
      count: 1,
      ids: EMPTY_KIND,
    },
    { ...boxed(...WELL, 'border-style: dashed'), count: 1, ids: EMPTY_KIND },
    { ...toned('var(--fab-info-border)', 'var(--fab-info-soft)'), count: 1, ids: TONED_KIND },
    { ...toned('var(--fab-info-border)', 'var(--fab-warning-soft)'), count: 1, ids: WELL_KIND },
    { ...toned('var(--fab-info-border)', 'var(--fab-bg-1)'), count: 1, ids: WELL_KIND },
    { ...toned('var(--fab-border)', 'var(--fab-info-soft)'), count: 1, ids: WELL_KIND },
    { ...toned('var(--fab-info-text)', 'var(--fab-info-soft)'), count: 1, ids: WELL_KIND },
    { ...toned('var(--fab-purple-border)', 'var(--fab-purple-soft)'), count: 1, ids: TONED_KIND },
    { ...toned('var(--fab-accent-strong)', 'var(--fab-accent-soft)'), count: 1, ids: TONED_KIND },
    { ...toned('var(--fab-info)', 'var(--fab-info-soft)'), count: 1, ids: WELL_KIND },
    { ...toned('var(--fab-info-border)', 'var(--fab-info-text)'), count: 1, ids: WELL_KIND },
    {
      ...toned('var(--fab-border, var(--fab-info-border))', 'var(--fab-info-soft)'),
      count: 1,
      ids: WELL_KIND,
    },
    {
      ...boxed(
        ...WELL,
        'border-color: var(--fab-warning-border)',
        'background-color: var(--fab-warning-soft)'
      ),
      count: 1,
      ids: TONED_KIND,
    },
    {
      ...boxed(
        ...withDeclaration('border', '1px solid var(--fab-info-border)'),
        'background-color: var(--fab-info-soft)',
        'background: var(--fab-bg-2)'
      ),
      count: 1,
      ids: WELL_KIND,
    },
  ]);
});

test('a carried offender survives an unrelated edit, and renaming its selector is new', (t) => {
  const carried = { ...BASE, [PROBE]: fileWith(rule('.x', ...WELL)) };
  assertGateFindings(t, LOOK_ALIKE_GATE, carried, [
    { head: { [PROBE]: block(rule('.keep', 'color: blue'), rule('.x', ...WELL)) }, count: 0 },
    { head: { [PROBE]: fileWith(rule('.x', ...withDeclaration('padding', '9px'))) }, count: 0 },
    { head: { [PROBE]: fileWith(rule('.renamed', ...WELL)) }, count: 1 },
    { head: { [PROBE]: fileWith(rule('.x', ...WELL), rule('.y', ...WELL)) }, count: 1 },
    { head: { 'README.md': 'y\n' }, skipped: 'corpus-unchanged' },
  ]);
});

test('a marker excuses a look-alike new to a base file and never one in a new file', (t) => {
  const marked = (file) => ({ [file]: fileWith(MARKER, rule('.x', ...WELL)) });
  const added = 'src/ui/svelte/Added.svelte';
  assertGateFindings(t, LOOK_ALIKE_GATE, BASE, [
    { head: marked(PROBE), count: 0 },
    { head: marked(added), count: 1, ids: WELL_KIND },
  ]);
});

test('a reasoned marker excuses a carried look-alike, an empty one and a new one do not', (t) => {
  const carried = { ...BASE, [PROBE]: fileWith(rule('.x', ...WELL)) };
  const compare = (text) => {
    const repo = gateRepo(t, carried);
    repo.write({ [PROBE]: text });
    return repo.compare(LOOK_ALIKE_GATE);
  };
  const marked = compare(fileWith(MARKER, rule('.x', ...WELL)));
  assert.deepEqual(marked.failures, []);
  assert.equal(marked.shrank.length, 1);
  const empty = compare(fileWith('/* ratchet-exempt(design-system): */', rule('.x', ...WELL)));
  assert.equal(empty.failures.length, 1);
  assert.ok(empty.failures.includes(emptyMarkerFailure(PROBE, 6)));
  assert.equal(
    compare(fileWith(MARKER, rule('.x', ...WELL), rule('.y', ...WELL))).failures.length,
    1
  );
  const twin = compare(fileWith(MARKER, rule('.x', ...WELL), rule('.x', ...WELL)));
  assert.equal(twin.failures.length, 1);
});

test('a renamed file keeps its base, and a file below the rename similarity is new', (t) => {
  const filler = Array.from({ length: 12 }, (_, index) =>
    rule(`.keep-${index}`, `order: ${index}`)
  );
  const text = (...rules) => block(...filler, ...rules);
  const carried = { ...BASE, [PROBE]: text(rule('.x', ...WELL)) };
  const moved = 'src/ui/svelte/Moved.svelte';
  const rename = (content) => {
    const repo = gateRepo(t, carried);
    repo.git('mv', PROBE, moved);
    repo.write({ [moved]: content });
    return repo.compare(LOOK_ALIKE_GATE).failures.length;
  };
  assert.equal(rename(text(rule('.x', ...WELL))), 0, 'a renamed carried offender stays carried');
  assert.equal(
    rename(text(rule('.x', ...WELL), MARKER, rule('.y', ...WELL))),
    0,
    'a marked site is excused'
  );
  assert.equal(rename(text(rule('.renamed', ...WELL))), 1, 'a renamed selector is new');
  assert.equal(rename(block(rule('.x', ...WELL))), 1, 'below the similarity the file is new');
});

test('no scoped block outside the design system re-creates a container or a kicker', (t) => {
  assertFloor('scoped blocks outside the design system', tree().blocks.length, 200);
  checkGate(t, LOOK_ALIKE_GATE, GUIDANCE);
});
