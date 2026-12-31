/**
 * The player result boxes state the executed check's Target, Pre-rolled and Margin
 * rows from the result's projection only, the crafting box led by what was rolled, and state nothing
 * of a withheld roll.
 */
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';
import { fileURLToPath } from 'node:url';

import { SALVAGE_CHECK_FAILED_FALLBACK } from '../../src/systems/salvageMessages.js';
import { executedCheckDisplay } from '../../src/ui/presenters/checkDisplay.js';
import { tileModel } from '../../src/ui/presenters/countDiceTiles.js';
import {
  COUNT_DATA,
  COUNT_DISPLAY,
  COUNT_KEYED_ROWS as COUNT_ROWS,
  OVER_FIXED_DATA,
  UNDER_DATA,
  UNDER_KEYED_ROWS as UNDER_ROWS,
  ZERO_COUNT_DISPLAY,
  executedCheck,
  executedCountCheck,
} from '../helpers/checkEvidenceFixtures.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';
import {
  CHECK_CARD_COMPILED_MODULES,
  CHECK_EVIDENCE_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SHARED = {
  repoRoot,
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...CHECK_EVIDENCE_RAW_MODULES,
    'src/ui/svelte/util/craftingArtResolution.js',
    'src/ui/svelte/util/craftingImageDefaults.js',
    'src/ui/svelte/apps/crafting/itemDetailsContext.js',
    'src/ui/presenters/itemDetailsKeys.js',
  ],
  rootClass: 'fabricate fabricate-app',
};
const FACT_ROW = 'src/ui/svelte/components/FactRow.svelte';
const EVIDENCE = 'src/ui/svelte/apps/crafting/detail/CheckEvidenceRows.svelte';
const TILES = 'src/ui/svelte/components/DiceTiles.svelte';
const MEDALLION = 'src/ui/svelte/components/Medallion.svelte';
const INSPECTOR_CARD = 'src/ui/svelte/components/InspectorCard.svelte';
const RESULT_BOX = 'src/ui/svelte/apps/crafting/detail/RollResultBox.svelte';
const CHIP = 'src/ui/svelte/components/Chip.svelte';
const CHIP_FRAME = 'src/ui/svelte/components/ChipFrame.svelte';
const AWARD_PILL = 'src/ui/svelte/apps/crafting/detail/AwardPill.svelte';
const DETAILS_BUTTON = 'src/ui/svelte/components/DetailsButton.svelte';
const SALVAGE_SUMMARY = 'src/ui/svelte/apps/inventory/detail/salvage/SalvageRollSummary.svelte';
const CHECK_CARD = 'src/ui/svelte/apps/crafting/detail/CraftingCheckCard.svelte';
const EVIDENCE_KEY = 'FABRICATE.Check.Evidence';
const COUNT_KEY = 'FABRICATE.Check.CountEvidence';
const BOUGHT_KEY = 'FABRICATE.Check.BoughtDice';
const RUN_KEY = 'FABRICATE.App.Crafting.Run';
const SALVAGE_KEY = 'FABRICATE.App.Inventory.Salvage';
const SIMULATOR_KEY = 'FABRICATE.Admin.Manager.Checks.Simulator';

/** The Needed and Margin rows of `OVER_FIXED_DATA`, the margin a bare figure. */
const OVER_ROWS = [
  [
    'needed',
    localized(`${EVIDENCE_KEY}.Needed`),
    rendered(`${EVIDENCE_KEY}.NeededDc`, {
      comparison: localized(`${EVIDENCE_KEY}.MeetOrBeat`),
      target: String(OVER_FIXED_DATA.dc),
    }),
  ],
  ['margin', localized(`${EVIDENCE_KEY}.Margin`), `+${OVER_FIXED_DATA.margin}`],
];

/** The row the result box leads a summed check's evidence with. */
const rolledRow = (text) => ['rolled', localized(`${EVIDENCE_KEY}.Rolled`), text];
const UNDER_ROLLED = rolledRow(
  rendered(`${EVIDENCE_KEY}.DiceLineUnder`, { formula: '3d6 (2 + 4 + 3)', total: '9' })
);

/** `[id, label, text]` for every rendered evidence row. */
function rowsOf(root) {
  return [...root.querySelectorAll('[data-check-evidence]')].map((row) => [
    row.dataset.checkEvidence,
    row.querySelector('.fact-row-label').textContent,
    row.querySelector('.fact-row-value').textContent,
  ]);
}

/** `[face, marks]` for every die tile the box draws, in order. */
const tilesOf = (root) =>
  [...root.querySelectorAll('[data-dice-tile-face]')].map((tile) => [
    Number(tile.dataset.diceTileFace),
    tile.dataset.diceTileMarks,
  ]);

/** The same, straight from the tile model of the executed dice. */
const modelTiles = (countDisplay) =>
  tileModel(countDisplay).tiles.map((tile) => [tile.face, tile.marks.join(' ')]);

/**
 * Three d20s at or under 14, the third paid for with 1 Momentum, two
 * qualifying; `countDisplay.bought` marks the last original die and names the Resource.
 */
const BOUGHT_DISPLAY = Object.freeze({
  die: 20,
  results: [
    { index: 0, face: 11, active: true, explodedFrom: null, qualified: true },
    { index: 1, face: 15, active: true, explodedFrom: null },
    { index: 2, face: 8, active: true, explodedFrom: null, qualified: true },
  ],
  qualified: 2,
  cancelled: 0,
  net: 2,
  required: 1,
  margin: 1,
  zeroPool: false,
  pool: { base: 2, terms: [], rolled: 3 },
  threshold: { anchor: 14, source: 'fixed', terms: [], effective: 14 },
  bought: 1,
  resourceLabel: 'Momentum',
});
const BOUGHT_DATA = Object.freeze({
  ...COUNT_DATA,
  direction: 'under',
  target: 14,
  boughtDice: { count: 1, source: 'path' },
});

/** The executed projection of the bought die, under `visibility`. */
const boughtCheck = (visibility = { rollMode: 'publicroll', secret: false }) =>
  executedCheckDisplay({
    data: structuredClone(BOUGHT_DATA),
    visibility,
    countDisplay: structuredClone(BOUGHT_DISPLAY),
  });

/** The bought die's row and the legend's marks in order, the bought key last. */
const BOUGHT_ROW = [
  'additionalDice',
  localized(`${BOUGHT_KEY}.Row`),
  rendered(`${BOUGHT_KEY}.SpentResource`, { count: '1', resource: BOUGHT_DISPLAY.resourceLabel }),
];
const BOUGHT_LEGEND = [
  ...['MarkQualified', 'MarkCancelled', 'MarkExploded'].map((mark) =>
    localized(`${SIMULATOR_KEY}.${mark}`)
  ),
  localized(`${BOUGHT_KEY}.Legend`),
].join(localized('FABRICATE.Common.DiceTiles.LegendSeparator'));

/** The box's markup without Svelte's block anchors, for a byte comparison. */
const markupOf = (root) => root.innerHTML.replaceAll('<!---->', '');

/** Mount under the keyed stand-in; the suite's `after` restores. */
function keyedSuite(harness) {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });
  afterEach(harness.remount);
}

describe('RollResultBox evidence rows', () => {
  const harness = createMountedComponentHarness({
    ...SHARED,
    tmpPrefix: 'fabricate-roll-result-evidence-',
    compiledModules: [
      MEDALLION,
      INSPECTOR_CARD,
      FACT_ROW,
      TILES,
      EVIDENCE,
      CHIP,
      CHIP_FRAME,
      AWARD_PILL,
      DETAILS_BUTTON,
      RESULT_BOX,
    ],
    componentPath: RESULT_BOX,
  });
  keyedSuite(harness);

  const result = (check) => ({
    success: true,
    results: [{ name: 'Blade', img: null, system: { quantity: 1 } }],
    check,
  });

  it('keeps each award quantity outside any truncating label, so a long name never hides it', async () => {
    const name = 'An exceedingly long awarded component name that cannot fit one line';
    const root = await harness.mount({
      result: { success: true, results: [{ name, img: null, system: { quantity: 3 } }] },
    });
    const award = root.querySelector('.crafting-roll-awards').firstElementChild;
    assert.ok(!award.classList.contains('is-truncated'), 'the chip does not clip its content');
    assert.ok(!award.querySelector('.manager-chip-label'), 'no single ellipsizing label');
    assert.ok(Boolean(award.querySelector('.crafting-roll-award-qty')), 'the quantity is drawn');
  });

  it('states the executed rows in order, between the message and the awards', async () => {
    const root = await harness.mount({ result: { ...result(executedCheck()), message: 'Made.' } });
    assert.deepEqual(rowsOf(root), [UNDER_ROLLED, ...UNDER_ROWS]);
    const box = root.querySelector('[data-recipe-section="roll-result"]');
    assert.ok(box.matches('section.fabricate-card.crafting-roll-box.is-success'), 'a shared card');
    const order = [...box.children].map((child) => child.className.split(' ', 1)[0]);
    assert.deepEqual(order, [
      'crafting-roll-head',
      'crafting-roll-summary',
      'crafting-roll-message',
      'check-evidence',
      'crafting-roll-awards',
    ]);
  });

  it('offers a break only after each @path dot, with the text unchanged', async () => {
    const root = await harness.mount({ result: result(executedCheck()) });
    const value = root.querySelector('[data-check-evidence="target"] .fact-row-value');
    assert.equal(
      value.textContent,
      UNDER_ROWS[0][2],
      'copy and read-out carry no stray characters'
    );
    const html = value.innerHTML.replaceAll('<!---->', '');
    assert.equal((html.match(/<wbr>/g) ?? []).length, 2, 'two dots in the path, two breaks');
    assert.ok(
      html.includes(UNDER_DATA.targetExpression.replaceAll('.', '.<wbr>')),
      'each directly after a path dot'
    );
    const margin = root.querySelector('[data-check-evidence="margin"] .fact-row-value');
    assert.ok(!margin.innerHTML.includes('<wbr'), 'a value without a path has none');
  });

  it('reads only the executed record, never what changed after it', async () => {
    const data = structuredClone(UNDER_DATA);
    const check = executedCheck(data);
    data.target = 99;
    data.targetTerms[0].value = 40;
    const root = await harness.mount({ result: result(check) });
    assert.deepEqual(
      rowsOf(root),
      [UNDER_ROLLED, ...UNDER_ROWS],
      'the projection is a copy of the executed data'
    );
    await harness.setProps({ result: { ...result(check), message: 'Re-rendered.' } });
    assert.equal(rowsOf(root)[1][2], UNDER_ROWS[0][2]);
  });

  it('shows the roller its own private roll, and withholds a secret or blind one', async () => {
    for (const rollMode of ['gmroll', 'selfroll']) {
      const root = await harness.mount({ result: result(executedCheck(UNDER_DATA, { rollMode })) });
      assert.equal(rowsOf(root).length, 4, rollMode);
      harness.remount();
    }
    for (const visibility of [
      { rollMode: 'blindroll' },
      { rollMode: 'publicroll', secret: true },
    ]) {
      const root = await harness.mount({ result: result(executedCheck(UNDER_DATA, visibility)) });
      assert.ok(!root.querySelector('.check-evidence'), JSON.stringify(visibility));
      harness.remount();
    }
  });

  it('gives a sum/over fixed box only the Rolled, Needed and Margin rows and its sentence', async () => {
    const bare = await harness.mount({ result: result(undefined) });
    const bareOrder = [...bare.querySelector('[data-recipe-section]').children].map(
      (child) => child.className.split(' ', 1)[0]
    );
    assert.deepEqual(bareOrder, ['crafting-roll-head', 'crafting-roll-awards']);
    harness.remount();
    const over = await harness.mount({ result: result(executedCheck(OVER_FIXED_DATA)) });
    assert.deepEqual(rowsOf(over), [rolledRow(String(OVER_FIXED_DATA.total)), ...OVER_ROWS]);
    assert.equal(
      over.querySelector('[data-roll-summary]').textContent,
      localized(`${RUN_KEY}.ResultProduced`)
    );
    const order = [...over.querySelector('[data-recipe-section]').children].map(
      (child) => child.className.split(' ', 1)[0]
    );
    assert.deepEqual(order, [
      'crafting-roll-head',
      'crafting-roll-summary',
      'check-evidence',
      'crafting-roll-awards',
    ]);
  });

  it('says what a roll-under outcome means for the award, beside its evidence', async () => {
    const summaryOf = (root) => root.querySelector('[data-roll-summary]')?.textContent;
    const passed = await harness.mount({ result: result(executedCheck()) });
    assert.equal(summaryOf(passed), localized(`${RUN_KEY}.ResultProduced`));
    const head = [...passed.querySelector('[data-recipe-section="roll-result"]').children];
    assert.equal(head[1].dataset.rollSummary, '', 'directly under the head');
    harness.remount();
    const failed = await harness.mount({
      result: { ...result(executedCheck()), success: false, results: null },
    });
    assert.equal(summaryOf(failed), localized(`${RUN_KEY}.NothingProduced`));
    harness.remount();
    const checkless = await harness.mount({ result: result(undefined) });
    assert.ok(!checkless.querySelector('[data-roll-summary]'), 'a box with no check says nothing');
  });

  it('states the failure sentence only when the failure awarded nothing', async () => {
    const failed = (results) => ({ success: false, results, check: executedCheck() });
    const awarded = await harness.mount({
      result: failed([{ name: 'Slag', img: null, system: { quantity: 1 } }]),
    });
    assert.ok(!awarded.querySelector('[data-roll-summary]'), 'failure awards were produced');
    harness.remount();
    const empty = await harness.mount({ result: failed(null) });
    assert.equal(
      empty.querySelector('[data-roll-summary]').textContent,
      localized(`${RUN_KEY}.NothingProduced`)
    );
  });

  it("states a count check's tiles and legend above its count rows", async () => {
    const root = await harness.mount({ result: { ...result(executedCountCheck()), total: 2 } });
    assert.deepEqual(tilesOf(root), [
      [10, 'qualified exploded'],
      [5, ''],
      [1, 'cancelled'],
      [8, 'qualified'],
      [9, 'qualified'],
    ]);
    assert.deepEqual(tilesOf(root), modelTiles(COUNT_DISPLAY), 'the one tile model');
    assert.ok(root.querySelector('[data-dice-tiles-legend]'), 'the result box draws the legend');
    assert.deepEqual(rowsOf(root), COUNT_ROWS);
    assert.equal(
      root.querySelector('[data-roll-summary]').textContent,
      localized(`${RUN_KEY}.ResultProduced`)
    );
    const order = [...root.querySelector('[data-recipe-section]').children].map(
      (child) => child.className.split(' ', 1)[0]
    );
    assert.deepEqual(order, [
      'crafting-roll-head',
      'crafting-roll-summary',
      'check-count-tiles',
      'check-evidence',
      'crafting-roll-awards',
    ]);
  });

  it('states a count only from its executed dice, never what changed after', async () => {
    // The engine's own object, not a copy: a projection holding it would see these edits.
    const countDisplay = structuredClone(COUNT_DISPLAY);
    const check = executedCheckDisplay({
      data: structuredClone(COUNT_DATA),
      visibility: { rollMode: 'publicroll', secret: false },
      countDisplay,
    });
    countDisplay.threshold.effective = 3;
    countDisplay.results[1].cancelled = false;
    const root = await harness.mount({ result: result(check) });
    assert.deepEqual(rowsOf(root), COUNT_ROWS);
    assert.deepEqual(tilesOf(root), modelTiles(COUNT_DISPLAY));
  });

  it('withholds a secret or blind count, tiles and rows alike', async () => {
    for (const visibility of [
      { rollMode: 'blindroll' },
      { rollMode: 'publicroll', secret: true },
    ]) {
      const root = await harness.mount({
        result: result(executedCountCheck(COUNT_DISPLAY, visibility)),
      });
      assert.ok(
        !root.querySelector('[data-dice-tile-face], .check-evidence'),
        JSON.stringify(visibility)
      );
      harness.remount();
    }
  });

  it('gives a zero pool no total and no tile, only why nothing was rolled', async () => {
    const zero = executedCountCheck(ZERO_COUNT_DISPLAY);
    const root = await harness.mount({
      result: { success: false, total: 0, results: null, check: zero, checkResult: { total: 0 } },
    });
    assert.ok(!root.querySelector('[data-roll-total]'), 'no roll of 0');
    assert.ok(!root.querySelector('[data-dice-tile-face], [data-check-count-tiles]'));
    assert.deepEqual(rowsOf(root), [
      [
        'pool',
        localized(`${COUNT_KEY}.Pool`),
        rendered(`${COUNT_KEY}.PoolReduced`, {
          source: localized(`${COUNT_KEY}.SourceSituational`),
          change: '−6',
        }),
      ],
      ['result', localized(`${COUNT_KEY}.Result`), localized(`${COUNT_KEY}.ZeroPoolResult`)],
    ]);
    harness.remount();
    const rolled = await harness.mount({ result: { ...result(executedCountCheck()), total: 2 } });
    assert.equal(rolled.querySelector('[data-roll-total]').textContent, '2', 'positive control');
  });

  it('sets the count and zero-pool sentences as prose, figure rows mono', async () => {
    const proseOf = (root) =>
      [...root.querySelectorAll('[data-check-evidence]')].map((row) => [
        row.dataset.checkEvidence,
        row.querySelector('.fact-row').classList.contains('is-prose'),
      ]);
    const counted = await harness.mount({ result: { ...result(executedCountCheck()), total: 2 } });
    assert.deepEqual(proseOf(counted), [
      ['successOn', false],
      ['count', true],
      ['needed', false],
    ]);
    harness.remount();
    const zero = await harness.mount({
      result: { success: false, results: null, check: executedCountCheck(ZERO_COUNT_DISPLAY) },
    });
    assert.deepEqual(proseOf(zero), [
      ['pool', true],
      ['result', true],
    ]);
    harness.remount();
    const summed = await harness.mount({ result: result(executedCheck()) });
    assert.ok(
      proseOf(summed).every(([, prose]) => !prose),
      'a summed check states figures'
    );
  });

  it('says a failed count that netted below zero botched', async () => {
    const botch = { ...COUNT_DISPLAY, net: -1, margin: -3, qualified: 0, cancelled: 1 };
    const root = await harness.mount({
      result: { success: false, results: null, check: executedCountCheck(botch) },
    });
    assert.equal(
      root.querySelector('[data-roll-summary]').textContent,
      localized(`${COUNT_KEY}.Botched`)
    );
    assert.ok(root.querySelector(':scope [data-check-evidence="count"] .fact-row.is-danger'));
  });

  it('marks the bought die on the last original tile and states its row', async () => {
    const root = await harness.mount({ result: { ...result(boughtCheck()), total: 2 } });
    assert.deepEqual(tilesOf(root), [
      [11, 'qualified'],
      [15, ''],
      [8, 'qualified bought'],
    ]);
    const dashed = root.querySelectorAll('.fabricate-dice-tiles__tile--bought');
    assert.equal(dashed.length, 1, 'one tile paints dashed');
    assert.equal(
      dashed[0].getAttribute('aria-label'),
      rendered(`${BOUGHT_KEY}.TileLabel`, {
        label: rendered(`${SIMULATOR_KEY}.FaceMarked`, {
          face: '8',
          marks: localized(`${SIMULATOR_KEY}.MarkQualified`),
        }),
      })
    );
    assert.equal(root.querySelector('[data-dice-tiles-legend]').textContent, BOUGHT_LEGEND);
    assert.deepEqual(rowsOf(root).at(-1), BOUGHT_ROW);
    // The result box carries no summary line; the posted card states `3d20 (2 + 1 bought)`.
    assert.ok(!root.querySelector('[data-check-count-summary]'), 'no summary line in the box');
  });

  it('withholds a secret or blind bought die, its tile, row and legend alike', async () => {
    for (const visibility of [
      { rollMode: 'blindroll' },
      { rollMode: 'publicroll', secret: true },
    ]) {
      const root = await harness.mount({ result: result(boughtCheck(visibility)) });
      assert.ok(
        !root.querySelector('[data-dice-tile-face], [data-dice-tiles-legend], .check-evidence'),
        JSON.stringify(visibility)
      );
      assert.ok(
        !mentions(root.textContent, `${BOUGHT_KEY}.Legend`) &&
          !mentions(root.textContent, `${BOUGHT_KEY}.Row`),
        `${JSON.stringify(visibility)}: no mention`
      );
      harness.remount();
    }
  });

  it('renders nothing at all without a recorded result, which a refusal leaves', async () => {
    const root = await harness.mount({ result: null });
    assert.ok(!root.querySelector('[data-recipe-section="roll-result"]'));
    assert.ok(!root.querySelector('[data-check-evidence]'));
  });

  it('states the roll of a failure in place of a message that only says it failed', async () => {
    const root = await harness.mount({
      result: {
        success: false,
        results: null,
        total: 9,
        message: 'Failed.',
        check: executedCheck(),
      },
    });
    assert.deepEqual(rowsOf(root)[0], UNDER_ROLLED);
    const text = root.querySelector('[data-recipe-section="roll-result"]').textContent;
    assert.ok(!text.includes('Failed.'), 'the message adds nothing to a stated roll');
    assert.ok(!root.querySelector('.crafting-roll-total'), 'nor does the head repeat the total');
  });

  it('states the roll of a check with no target, and keeps the message of a withheld one', async () => {
    const untargeted = { ...UNDER_DATA, target: undefined, margin: undefined };
    const root = await harness.mount({ result: result(executedCheck(untargeted)) });
    assert.deepEqual(rowsOf(root)[0], UNDER_ROLLED);
    harness.remount();
    const secret = executedCheck(UNDER_DATA, { rollMode: 'publicroll', secret: true });
    const hidden = await harness.mount({
      result: { success: false, results: null, message: 'Failed.', check: secret },
    });
    assert.deepEqual(rowsOf(hidden), []);
    assert.equal(hidden.querySelector('.crafting-roll-message').textContent, 'Failed.');
  });
});

describe('SalvageRollSummary evidence rows', () => {
  const harness = createMountedComponentHarness({
    ...SHARED,
    tmpPrefix: 'fabricate-salvage-summary-evidence-',
    // The shared salvage-failure fallback literal; an omission hangs this
    // suite (# cancelled) rather than failing it.
    rawModules: [...SHARED.rawModules, 'src/systems/salvageMessages.js'],
    compiledModules: [
      MEDALLION,
      FACT_ROW,
      TILES,
      EVIDENCE,
      INSPECTOR_CARD,
      CHIP,
      CHIP_FRAME,
      AWARD_PILL,
      DETAILS_BUTTON,
      SALVAGE_SUMMARY,
    ],
    componentPath: SALVAGE_SUMMARY,
  });
  keyedSuite(harness);
  const SALVAGED = 'Salvaged.';
  /** The message line, its whitespace runs collapsed: a missing space between parts still shows. */
  const messageOf = (root) =>
    root
      .querySelector('[data-inventory-salvage-message]')
      .textContent.replaceAll(/\s+/g, ' ')
      .trim();

  it('states a successful salvage roll-under evidence beneath its message', async () => {
    const root = await harness.mount({
      result: { state: 'success', message: SALVAGED, rollValue: 9, check: executedCheck() },
    });
    assert.deepEqual(rowsOf(root), UNDER_ROWS);
  });

  it('gives a sum/over fixed salvage only its Needed and Margin rows', async () => {
    const base = { state: 'success', message: SALVAGED, rollValue: 15 };
    const root = await harness.mount({
      result: { ...base, check: executedCheck(OVER_FIXED_DATA) },
    });
    assert.deepEqual(rowsOf(root), OVER_ROWS);
    assert.ok(
      !mentions(markupOf(root), `${RUN_KEY}.ResultProduced`),
      'the outcome sentence is crafting-only'
    );
  });

  it("states a count salvage's tiles and rows, and no roll for a zero pool", async () => {
    const root = await harness.mount({
      result: { state: 'success', message: SALVAGED, rollValue: 2, check: executedCountCheck() },
    });
    assert.deepEqual(tilesOf(root), modelTiles(COUNT_DISPLAY));
    assert.ok(root.querySelector('[data-dice-tiles-legend]'));
    assert.deepEqual(rowsOf(root), COUNT_ROWS);
    harness.remount();
    const zero = await harness.mount({
      result: {
        state: 'success',
        message: SALVAGED,
        rollValue: 0,
        check: executedCountCheck(ZERO_COUNT_DISPLAY),
      },
    });
    assert.ok(!zero.querySelector('[data-inventory-salvage-roll]'), 'no roll of 0');
    assert.ok(!zero.querySelector('[data-dice-tile-face]'));
  });

  it("marks a count salvage's bought die and states its row", async () => {
    const root = await harness.mount({
      result: { state: 'success', message: SALVAGED, rollValue: 2, check: boughtCheck() },
    });
    assert.deepEqual(tilesOf(root).at(-1), [8, 'qualified bought']);
    assert.equal(root.querySelector('[data-dice-tiles-legend]').textContent, BOUGHT_LEGEND);
    assert.deepEqual(rowsOf(root).at(-1), BOUGHT_ROW);
  });

  it("names a count salvage's number as net successes, singular and plural", async () => {
    const summary = async (net) => {
      harness.remount();
      const root = await harness.mount({
        result: {
          state: 'success',
          message: SALVAGED,
          rollValue: net,
          check: executedCountCheck({ ...COUNT_DISPLAY, net }),
        },
      });
      return messageOf(root);
    };
    const withCount = (net, unit) =>
      `${SALVAGED} ${localized(`${SALVAGE_KEY}.SummaryWithCount`)} ${net} ${localized(`${SALVAGE_KEY}.${unit}`)}`;
    assert.equal(await summary(4), withCount(4, 'SummaryNetSuccesses'));
    assert.equal(await summary(1), withCount(1, 'SummaryNetSuccessOne'));
    assert.equal(await summary(0), withCount(0, 'SummaryNetSuccesses'));
  });

  it('keeps the space between the message and the roll it names', async () => {
    const root = await harness.mount({
      result: { state: 'success', message: SALVAGED, rollValue: 9 },
    });
    assert.equal(messageOf(root), `${SALVAGED} ${localized(`${SALVAGE_KEY}.SummaryWithRoll`)} 9`);
  });

  it('states what a failed salvage rolled, on its own line', async () => {
    const root = await harness.mount({
      result: { state: 'failure', message: SALVAGE_CHECK_FAILED_FALLBACK, rollValue: 6 },
    });
    const line = root.querySelector('[data-inventory-salvage-failure-roll]');
    assert.equal(
      line.textContent.replaceAll(/\s+/g, ' ').trim(),
      `${localized(`${SALVAGE_KEY}.SummaryYouRolled`)} 6`
    );
    assert.ok(
      !messageOf(root).includes(localized(`${SALVAGE_KEY}.SummaryWithRoll`)),
      'not appended to the message'
    );
    harness.remount();
    const unrolled = await harness.mount({
      result: { state: 'failure', message: SALVAGE_CHECK_FAILED_FALLBACK },
    });
    assert.ok(!unrolled.querySelector('[data-inventory-salvage-failure-roll]'), 'no roll, no line');
  });

  // A failed single salvage shows the same Target/Margin evidence rows as a
  // failed craft, under a failure box rather than the cleared ribbon.
  it('states a failed roll-under salvage evidence rows, like a failed craft', async () => {
    const root = await harness.mount({
      result: { state: 'failure', message: SALVAGE_CHECK_FAILED_FALLBACK, check: executedCheck() },
    });
    assert.deepEqual(rowsOf(root), UNDER_ROWS);
    assert.ok(root.querySelector('[data-inventory-salvage-summary="failure"]'));
  });

  it('draws a failed salvage as a danger outcome row inside the status card, with no callout', async () => {
    const root = await harness.mount({
      result: { state: 'failure', message: SALVAGE_CHECK_FAILED_FALLBACK, check: executedCheck() },
    });
    const card = root.querySelector('[data-inventory-salvage-summary="failure"]');
    assert.equal(card.getAttribute('role'), 'status', 'the card announces the outcome');
    assert.ok(!card.className.includes('is-tone-'), 'the card itself stays untoned');
    const row = card.querySelector('.salvage-summary-outcome');
    assert.ok(Boolean(row), 'the outcome row sits inside the card');
    assert.ok(row.parentElement.classList.contains('is-failure'), 'under the failure state');
    assert.ok(Boolean(row.querySelector('.fa-circle-xmark')), 'with the failure glyph');
    assert.ok(!card.querySelector('.manager-callout'), 'and no callout nested in the card');
  });

  it('withholds a failed salvage evidence for a blind or secret roll', async () => {
    for (const visibility of [
      { rollMode: 'blindroll' },
      { rollMode: 'publicroll', secret: true },
    ]) {
      const check = executedCheck(UNDER_DATA, visibility);
      const root = await harness.mount({
        result: { state: 'failure', message: SALVAGE_CHECK_FAILED_FALLBACK, check },
      });
      assert.ok(!root.querySelector('.check-evidence'), JSON.stringify(visibility));
      harness.remount();
    }
  });

  // A `perRecord` failure policy can still award items on a
  // failed salvage (`publishSalvageFailure`'s `results`), so the box must not contradict
  // the chat card beside it by dropping them.
  it('renders items a reserved failure award produced', async () => {
    const awarded = [{ name: 'Slag', img: null }];
    const root = await harness.mount({
      result: { state: 'failure', message: SALVAGE_CHECK_FAILED_FALLBACK, awarded },
    });
    const award = root.querySelector('[data-inventory-salvage-awarded]');
    assert.ok(award, 'the awarded list renders');
    assert.equal(award.textContent.trim(), awarded[0].name);
  });

  // The box does not state the engine's generic fallback verbatim; it takes
  // the crafting box's own pattern (`RollResultBox`) instead.
  it('states "nothing recovered" only when the generic fallback fired and nothing awarded', async () => {
    const nothing = await harness.mount({
      result: { state: 'failure', message: SALVAGE_CHECK_FAILED_FALLBACK, awarded: [] },
    });
    assert.equal(
      nothing.querySelector('[data-inventory-salvage-message]').textContent.trim(),
      localized(`${SALVAGE_KEY}.NothingRecovered`)
    );
    harness.remount();
    const awarded = await harness.mount({
      result: {
        state: 'failure',
        message: SALVAGE_CHECK_FAILED_FALLBACK,
        awarded: [{ name: 'Slag', img: null }],
      },
    });
    assert.ok(
      !awarded.querySelector('[data-inventory-salvage-message]'),
      'the awarded list speaks for itself'
    );
  });

  it('keeps a system-authored custom failure message instead of the generic sentence', async () => {
    const message = 'The blade shattered beyond use.';
    const root = await harness.mount({ result: { state: 'failure', message, awarded: [] } });
    assert.equal(
      root.querySelector('[data-inventory-salvage-message]').textContent.trim(),
      message
    );
  });
});

describe('CraftingCheckCard target line', () => {
  const harness = createMountedComponentHarness({
    ...SHARED,
    tmpPrefix: 'fabricate-check-card-target-',
    compiledModules: [...CHECK_CARD_COMPILED_MODULES],
    componentPath: CHECK_CARD,
  });
  keyedSuite(harness);

  const card = (extra) => ({
    dc: null,
    rollFormula: '1d20',
    usable: true,
    mandatory: true,
    ...extra,
  });

  it('states the target and its source fact where a sum/over card states its DC', async () => {
    const line = {
      direction: 'under',
      text: 'Target 11 · stay at or under',
      source: 'Sera Vane @skills.smith.level 12 · Hard Work −2 · modifiers +1',
    };
    const root = await harness.mount({ check: card({ target: line }) });
    const target = root.querySelector('[data-check-target="under"]');
    assert.equal(target.textContent.trim(), line.text);
    assert.equal(target.nextElementSibling.textContent.trim(), line.source);
    assert.ok(!root.querySelector('[data-check-dc]'), 'no DC beside a target to stay under');
  });

  it('shows the unavailable reason instead of a target it could not read', async () => {
    const reason = 'Crafting check could not read a number for its target from this character.';
    const root = await harness.mount({ check: card({ target: { unresolved: reason } }) });
    assert.equal(root.querySelector('[data-check-target-unresolved]').textContent.trim(), reason);
    assert.ok(!root.querySelector('[data-check-target]'));
  });

  it('leaves a sum/over card byte-identical', async () => {
    const bare = markupOf(await harness.mount({ check: card({ dc: 15 }) }));
    assert.match(bare, /data-check-dc/);
    assert.ok(!/data-check-target/.test(bare));
  });
});
