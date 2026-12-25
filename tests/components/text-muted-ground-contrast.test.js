/**
 * `--fab-text-muted` clears 4.5:1 on the seven grounds hints and captions sit on, in
 * all seven themes, and `--fab-text-secondary` still reads at least 1.3:1 above it on the soft well.
 * The step is the two inks' contrast ratios divided, on the same flattened ground.
 * On the danger fill over `--fab-bg-2` the muted ink falls short in four palettes, pinned ratio for
 * ratio. Every fill naming `--fab-danger-soft` in a published component's own block is
 * ledgered with the inks drawn on it, and every muted rule of a ledgered file, or of a component it
 * composes, is a part a ledgered rule overrides on the fill, or off the fill.
 * Limit: the ledger reads the published components' scoped blocks, not the module sheet; it sees a
 * composed child by a direct `./<Name>.svelte` import, not content a companion draws in a slot.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

import { PUBLISHED_COMPONENT_MANIFEST } from '../../src/ui/publishedComponentManifest.js';
import { STYLE_PART_PATHS, styleTextOf } from '../helpers/splitComponentStyles.js';
import { collectStyleCorpus, rulesIn, splitSelectorList } from '../helpers/styleBlockScan.js';
import {
  contrast,
  declaredToken,
  flatten,
  mix,
  propertiesOf,
  shortfalls,
  stackGround,
  themePalettes,
} from '../helpers/themePaletteContrast.js';

const corpus = collectStyleCorpus();
const themes = themePalettes(rulesIn(corpus['styles/fabricate.css']));
const SOFT = ['--fab-surface-soft', '--fab-bg-2'];
const STEP = 1.3;
const DANGER = '--fab-danger-soft';
const FOUR = ['--fab-bg-0', '--fab-bg-1', '--fab-surface', '--fab-bg-2'];

for (const stack of [
  SOFT,
  ['--fab-bg-1'],
  ['--fab-bg-2'],
  ...FOUR.slice(0, 3).map((ground) => [DANGER, ground]),
  ['--fab-surface-raised', '--fab-bg-1'],
]) {
  test(`muted ink clears 4.5:1 on ${stack.join(' over ')} in every palette`, () => {
    assert.deepEqual(shortfalls(themes, '--fab-text-muted', stack), []);
  });
}

/** The muted ink's shortfall on the danger fill over `--fab-bg-2`, which no token change closes in-app. */
const MUTED_ON_DANGER_BG2 = Object.freeze([
  'fabricate: --fab-text-muted on --fab-danger-soft over --fab-bg-2 4.32:1',
  'hearth-herb: --fab-text-muted on --fab-danger-soft over --fab-bg-2 4.40:1',
  'starglass-arcana: --fab-text-muted on --fab-danger-soft over --fab-bg-2 4.45:1',
  'foundry-native: --fab-text-muted on --fab-danger-soft over --fab-bg-2 4.30:1',
]);

test('muted ink falls short on the danger fill over --fab-bg-2 in exactly four palettes, at these ratios', () => {
  assert.deepEqual(shortfalls(themes, '--fab-text-muted', [DANGER, '--fab-bg-2']), [
    ...MUTED_ON_DANGER_BG2,
  ]);
});

test('secondary ink clears 4.5:1 on the danger fill over the four grounds in every palette', () => {
  for (const ground of FOUR) {
    assert.deepEqual(shortfalls(themes, '--fab-text-secondary', [DANGER, ground]), [], ground);
  }
});

test(`secondary ink reads at least ${STEP}:1 above muted on the soft well in every palette`, () => {
  assert.equal(themes.size, 7, `the sheet declares ${themes.size} palettes, not seven`);
  const collapsed = [...themes].flatMap(([theme, tokens]) => {
    const ground = stackGround(tokens, SOFT);
    const step =
      contrast(tokens.get('--fab-text-secondary'), ground) /
      contrast(tokens.get('--fab-text-muted'), ground);
    return step < STEP
      ? [`${theme}: secondary over muted on ${SOFT.join(' over ')} ${step.toFixed(2)}:1`]
      : [];
  });
  assert.deepEqual(collapsed, []);
});

const COMPONENTS = 'src/ui/svelte/components';
/** A part drawn on a fill: its rule, and 4.5 for text or 3 for a glyph. */
const textPart = (selector) => ({ selector, floor: 4.5 });
const glyphPart = (selector) => ({ selector, floor: 3 });

/**
 * Each published component's own danger fill, by file and selector, with the parts drawn on it.
 */
const DANGER_FILLS = Object.freeze({
  [`${COMPONENTS}/StatBox.svelte`]: {
    '.fab-stat-box.is-danger': [
      textPart('.fab-stat-box.is-danger .fab-stat-box-value'),
      textPart('.fab-stat-box.is-danger .fab-stat-box-note'),
      textPart('.fab-stat-box.is-danger > :global(.fab-kicker)'),
      glyphPart('.fab-stat-box.is-danger .fab-stat-box-value i'),
    ],
  },
  [`${COMPONENTS}/Notice.svelte`]: {
    '.fab-notice': [
      textPart('.fab-notice-title'),
      textPart('.fab-notice-detail'),
      textPart('.fab-notice-evidence'),
      glyphPart('.fab-notice > i'),
    ],
  },
  [`${COMPONENTS}/Callout.svelte`]: {
    '.manager-callout.is-danger': [
      textPart('.manager-callout.is-danger .manager-callout-title'),
      textPart('.manager-callout.is-danger'),
      textPart('.manager-callout-item-lead'),
      glyphPart('.manager-callout.is-danger > i'),
    ],
  },
  [`${COMPONENTS}/Chip.svelte`]: {
    '.manager-chip.is-danger': [textPart('.manager-chip.is-danger')],
    '.manager-chip.is-negative': [textPart('.manager-chip.is-negative')],
    '.manager-chip-remove:hover:not(:disabled)': [
      glyphPart('.manager-chip-remove:hover:not(:disabled)'),
    ],
    '.manager-chip-remove:focus-visible': [glyphPart('.manager-chip-remove:focus-visible')],
  },
  [`${COMPONENTS}/Medallion.svelte`]: {
    '.fab-medallion.is-tone-danger': [glyphPart('.fab-medallion.is-tone-danger')],
  },
  [`${COMPONENTS}/Stepper.svelte`]: {
    ".fab-stepper:not(.is-vertical):has(> .fab-stepper-input[aria-invalid='true'])": [
      textPart('.fab-stepper-input'),
      textPart(
        ".fab-stepper-input[aria-invalid='true'][data-stepper-endpoint]:not(:focus-visible)"
      ),
      textPart(".fab-stepper-input[aria-invalid='true']:not(:focus-visible)::placeholder"),
      glyphPart(
        ".fab-stepper:not(.is-vertical):has(> .fab-stepper-input[aria-invalid='true']) .fab-stepper-adjunct:not(:disabled, :hover)"
      ),
    ],
    ".fab-stepper.is-vertical .fab-stepper-input[aria-invalid='true']": [
      textPart('.fab-stepper-input'),
      textPart(
        ".fab-stepper-input[aria-invalid='true'][data-stepper-endpoint]:not(:focus-visible)"
      ),
      textPart(".fab-stepper-input[aria-invalid='true']:not(:focus-visible)::placeholder"),
    ],
  },
  // A danger-toned row's cells ink in the sheet's secondary, which the secondary test above holds
  // on this fill; a chip in the row draws its own ground, so the table re-inks nothing on it.
  [`${COMPONENTS}/DataTable.svelte`]: {
    ':global( .fabricate-data-table .fabricate-data-table-row.is-tone-danger:not(.is-selected) > .fabricate-data-table-cell )':
      [],
  },
  [`${COMPONENTS}/LogList.svelte`]: {
    '.fab-log-list-entry.is-danger': [
      textPart('.fab-log-list-entry'),
      textPart('.fab-log-list-entry.is-danger .fab-log-list-when'),
      textPart('.fab-log-list-entry.is-danger :global(.fab-kicker)'),
    ],
    '.fab-log-list-entry.is-danger.is-open:not(.is-selected):has(> .fab-log-list-open:hover)': [
      textPart('.fab-log-list-entry'),
      textPart(
        '.fab-log-list-entry.is-open:not(.is-selected):has(> .fab-log-list-open:hover) .fab-log-list-when'
      ),
      textPart('.fab-log-list-entry.is-danger :global(.fab-kicker)'),
    ],
    // The divided form's failed row: the same fill under the same inks as the card's.
    '.fab-log-list.is-divided .fab-log-list-entry.is-danger': [
      textPart('.fab-log-list-entry'),
      textPart('.fab-log-list-entry.is-danger .fab-log-list-when'),
      textPart('.fab-log-list-entry.is-danger :global(.fab-kicker)'),
    ],
  },
  [`${COMPONENTS}/SegmentedControl.svelte`]: {
    '.manager-segment.is-active.is-danger': [
      textPart('.manager-segment.is-active.is-danger'),
      textPart('.manager-segment.is-active .manager-segment-count'),
    ],
  },
});

/** Every selector painting the danger fill in a published component's own scoped block, by file. */
function dangerFillsInPublishedBlocks() {
  const found = {};
  for (const { path } of PUBLISHED_COMPONENT_MANIFEST) {
    for (const rule of rulesIn(styleTextOf(corpus, path))) {
      const properties = propertiesOf(rule);
      const paints = ['background', 'background-color'].some((property) =>
        properties.get(property)?.includes(DANGER)
      );
      if (paints) (found[path] ??= []).push(...splitSelectorList(rule.selector));
    }
  }
  return found;
}

test('the ledger names every danger fill a published component paints in its own block', () => {
  const ledger = Object.fromEntries(
    Object.entries(DANGER_FILLS).map(([file, fills]) => [file, Object.keys(fills)])
  );
  const sorted = (byFile) =>
    Object.fromEntries(
      Object.entries(byFile).map(([file, list]) => [
        file,
        list.toSorted((a, b) => a.localeCompare(b)),
      ])
    );
  assert.deepEqual(sorted(dangerFillsInPublishedBlocks()), sorted(ledger));
});

/** A fill deepened from the danger tint toward an opaque token, as `color-mix()` writes it. */
const DEEPENED = /^color-mix\(in srgb, var\((--fab-[\w-]+)\) (\d+)%, var\((--fab-[\w-]+)\)\)$/u;

/**
 * Each palette where `ink` reads under `floor` on `fill` over `ground`: the danger tint stacked on
 * it, or the tint deepened by the fill's `color-mix()` toward its opaque token.
 */
function fillShortfalls({ rules, fill, file }, ink, ground, floor) {
  const values = rules
    .filter((rule) => splitSelectorList(rule.selector).includes(fill))
    .map((rule) => propertiesOf(rule).get('background'))
    .filter(Boolean);
  assert.equal(values.length, 1, `${file}: ${fill} paints its background once`);
  const deepened = DEEPENED.exec(values[0]);
  if (!deepened) {
    assert.equal(declaredToken(rules, fill, 'background', file), DANGER);
    return shortfalls(themes, ink, [DANGER, ground], floor);
  }
  const [, tint, share, solid] = deepened;
  assert.equal(tint, DANGER, `${fill} deepens the danger tint`);
  return [...themes].flatMap(([theme, tokens]) => {
    const layer = mix(tokens.get(tint), tokens.get(solid), Number(share) / 100);
    const ratio = contrast(tokens.get(ink), flatten(layer, tokens.get(ground)));
    return ratio < floor
      ? [`${theme}: ${ink} on ${fill} over ${ground} ${ratio.toFixed(2)}:1`]
      : [];
  });
}

for (const [file, fills] of Object.entries(DANGER_FILLS)) {
  const rules = rulesIn(styleTextOf(corpus, file));
  for (const [fill, parts] of Object.entries(fills)) {
    test(`on ${fill}, every part clears its floor over the four grounds and none inks muted`, () => {
      for (const { selector, floor } of parts) {
        const ink = declaredToken(rules, selector, 'color', file);
        const short = FOUR.flatMap((ground) =>
          fillShortfalls({ rules, fill, file }, ink, ground, floor)
        );
        assert.notEqual(ink, '--fab-text-muted', `${selector} inks muted on the danger fill`);
        assert.deepEqual(short, [], selector);
      }
    });
  }
}

/** A DataTable row's own grounds over the table's `--fab-bg-2`: selected, hovered, info- and danger-toned. */
const TABLE_ROW_GROUNDS = Object.freeze({
  '.is-selected': '--fab-surface-active',
  ':hover': '--fab-surface-raised',
  '.is-tone-info': '--fab-info-soft',
  '.is-tone-danger': DANGER,
});
const TABLE_SECOND_LINES = Object.freeze([
  '.fabricate-data-table-progress-figure',
  '.fabricate-data-table-progress-note',
  '.fabricate-data-table-identity-sub',
  '.fabricate-data-table-text-sub',
]);

test('a DataTable row ground under its muted lines holds the secondary ink, which the table re-inks them in', () => {
  const reinked = rulesIn(styleTextOf(corpus, `${COMPONENTS}/DataTable.svelte`)).flatMap((rule) =>
    propertiesOf(rule).get('color') === 'var(--fab-text-secondary)'
      ? splitSelectorList(rule.selector)
      : []
  );
  for (const [state, ground] of Object.entries(TABLE_ROW_GROUNDS)) {
    const stack = [ground, '--fab-bg-2'];
    assert.notDeepEqual(shortfalls(themes, '--fab-text-muted', stack), [], `${state}: muted reads`);
    assert.deepEqual(shortfalls(themes, '--fab-text-secondary', stack), [], state);
    for (const part of TABLE_SECOND_LINES) {
      assert.ok(
        reinked.some((selector) => selector.includes(state) && selector.includes(part)),
        `${part} keeps the muted ink on a ${state} row`
      );
    }
  }
});

const MUTED = 'var(--fab-text-muted)';
const byText = (a, b) => a.localeCompare(b);
/** A muted rule the fill's rule `selector` re-inks there, or the reason a muted rule is never on the fill. */
const overriddenBy = (selector) => ({ overriddenBy: selector });
const offFill = (reason) => ({ offFill: reason });

/**
 * The components each ledgered file composes by import, whose muted rules it answers for; a part
 * with one caller, as `DataTable`'s actions and status cells are, answers through its caller.
 */
const COMPOSED = Object.freeze({
  [`${COMPONENTS}/StatBox.svelte`]: [`${COMPONENTS}/Kicker.svelte`],
  [`${COMPONENTS}/DataTable.svelte`]: [
    'DataTableActions',
    'DataTableChips',
    'DataTableIdentity',
    'DataTableProgress',
    'DataTableStatus',
    'Pagination',
  ].map((name) => `${COMPONENTS}/${name}.svelte`),
  [`${COMPONENTS}/DataTableActions.svelte`]: ['Button', 'IconButton'].map(
    (name) => `${COMPONENTS}/${name}.svelte`
  ),
  [`${COMPONENTS}/DataTableChips.svelte`]: [`${COMPONENTS}/Chip.svelte`],
  [`${COMPONENTS}/DataTableStatus.svelte`]: ['Button', 'EmptyState'].map(
    (name) => `${COMPONENTS}/${name}.svelte`
  ),
  [`${COMPONENTS}/LogList.svelte`]: ['Button', 'Chip', 'IconButton', 'Kicker', 'Medallion'].map(
    (name) => `${COMPONENTS}/${name}.svelte`
  ),
});

/** Every rule inking `--fab-text-muted` in a ledgered file or a component it composes, classified. */
const MUTED_RULES = Object.freeze({
  [`${COMPONENTS}/StatBox.svelte`]: {
    '.fab-stat-box-value i': overriddenBy('.fab-stat-box.is-danger .fab-stat-box-value i'),
    '.fab-stat-box-note': overriddenBy('.fab-stat-box.is-danger .fab-stat-box-note'),
    '.fab-kicker': overriddenBy('.fab-stat-box.is-danger > :global(.fab-kicker)'),
  },
  [`${COMPONENTS}/Notice.svelte`]: {},
  [`${COMPONENTS}/Callout.svelte`]: {
    '.manager-callout': overriddenBy('.manager-callout.is-danger'),
  },
  [`${COMPONENTS}/Chip.svelte`]: {
    '.manager-chip.is-neutral': offFill('the neutral tone paints no danger fill'),
    '.manager-chip-remove': offFill(
      'the remove control is a 3:1 glyph the published Chip never draws'
    ),
  },
  [`${COMPONENTS}/Medallion.svelte`]: {},
  [`${COMPONENTS}/LogList.svelte`]: {
    '.fab-log-list-when': overriddenBy('.fab-log-list-entry.is-danger .fab-log-list-when'),
    '.fab-kicker': overriddenBy('.fab-log-list-entry.is-danger :global(.fab-kicker)'),
    '.manager-chip.is-neutral': offFill('the outcome chip paints its own ground over the fill'),
    '.manager-chip-remove': offFill('the outcome chip draws no remove control'),
  },
  [`${COMPONENTS}/DataTable.svelte`]: {
    ':global(.fabricate-data-table .fabricate-data-table-hint)': offFill(
      'the hint is a caption line above the rows, never in a toned row'
    ),
    '.manager-chip.is-neutral': offFill('a row chip draws its own --fab-bg-2 ground'),
    '.manager-chip-remove': offFill('a cell chip draws no remove control'),
    '.fabricate-data-table-identity-sub': overriddenBy(
      ':global( .fabricate-data-table .fabricate-data-table-row:is(.is-selected, .is-tone-info, .is-tone-danger) :is( .fabricate-data-table-progress-figure, .fabricate-data-table-progress-note, .fabricate-data-table-identity-sub, .fabricate-data-table-text-sub, .fabricate-data-table-cell.is-muted ) )'
    ),
    '.fabricate-data-table-progress-figure': overriddenBy(
      ':global( .fabricate-data-table .fabricate-data-table-row:is(.is-selected, .is-tone-info, .is-tone-danger) :is( .fabricate-data-table-progress-figure, .fabricate-data-table-progress-note, .fabricate-data-table-identity-sub, .fabricate-data-table-text-sub, .fabricate-data-table-cell.is-muted ) )'
    ),
    '.fabricate-data-table-progress-note': overriddenBy(
      ':global( .fabricate-data-table .fabricate-data-table-row:is(.is-selected, .is-tone-info, .is-tone-danger) :is( .fabricate-data-table-progress-figure, .fabricate-data-table-progress-note, .fabricate-data-table-identity-sub, .fabricate-data-table-text-sub, .fabricate-data-table-cell.is-muted ) )'
    ),
    ...Object.fromEntries(
      [
        '.manager-empty p',
        '.manager-empty.is-filtered',
        '.manager-empty.is-filtered p',
        '.manager-empty.is-note > div > i',
        '.manager-empty.is-note h3',
        '.manager-empty.is-note p',
      ].map((selector) => [
        selector,
        offFill('the empty state replaces the rows, so no row is toned'),
      ])
    ),
  },
  [`${COMPONENTS}/SegmentedControl.svelte`]: {
    ...Object.fromEntries(
      ['compact', 'field', 'inline', 'tag', 'accent', 'info', 'accent-soft'].map((form) => [
        `.manager-segmented.is-${form} .manager-segment:not(.is-active)`,
        offFill('an idle segment paints no fill; only the active danger segment does'),
      ])
    ),
    '.manager-segment': overriddenBy('.manager-segment.is-active.is-danger'),
    '.manager-segment-count': overriddenBy('.manager-segment.is-active .manager-segment-count'),
    '.manager-segment-count.is-badge': overriddenBy(
      '.manager-segment-input:checked ~ .manager-segment-count.is-badge'
    ),
  },
});

/** The selectors of `file`'s rules whose `color` names the muted ink. */
const mutedSelectorsOf = (file) =>
  rulesIn(styleTextOf(corpus, file)).flatMap((rule) =>
    propertiesOf(rule).get('color')?.includes('--fab-text-muted')
      ? splitSelectorList(rule.selector)
      : []
  );

/** Every component `file` composes, through the parts it composes, each once. */
const composedOf = (file) => [
  ...new Set((COMPOSED[file] ?? []).flatMap((part) => [part, ...composedOf(part)])),
];

test('each ledgered file composes exactly the components the ledger answers for', () => {
  for (const file of new Set([...Object.keys(DANGER_FILLS), ...Object.keys(COMPOSED)])) {
    const source = readFileSync(resolve(import.meta.dirname, '../..', file), 'utf8');
    // A style part is its owner's styles, read through `styleTextOf`, not a separate composition.
    const imported = [...source.matchAll(/import \w+ from '\.\/(\w+)\.svelte'/gu)]
      .map(([, name]) => `${COMPONENTS}/${name}.svelte`)
      .filter((path) => !STYLE_PART_PATHS.has(path));
    assert.deepEqual(imported, COMPOSED[file] ?? [], file);
  }
});

for (const [file, classified] of Object.entries(MUTED_RULES)) {
  test(`every muted rule of ${file} and what it composes is overridden on the fill or off it`, () => {
    const found = [file, ...composedOf(file)].flatMap(mutedSelectorsOf);
    assert.deepEqual(
      found.toSorted(byText),
      Object.keys(classified).toSorted(byText),
      'unclassified muted ink'
    );
    const rules = rulesIn(styleTextOf(corpus, file));
    for (const [selector, { overriddenBy: over, offFill: reason }] of Object.entries(classified)) {
      if (reason) {
        assert.ok(reason.length > 0, selector);
      } else {
        const rule = rules.find((entry) => splitSelectorList(entry.selector).includes(over));
        const ink = rule && propertiesOf(rule).get('color');
        assert.ok(
          ink && ink !== MUTED,
          `${selector} is overridden by ${over}, which re-inks nothing`
        );
      }
    }
  });
}
