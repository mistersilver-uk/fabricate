/**
 * A counting check's Difficulty card, recipe-tier successes, `Extra successes` outcome
 * rows and read-only count strips, composed in the real editors. Each control is acted on through
 * its element, and each composed reading is compared with the model or readiness it must share.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { normalizeCheckEvaluation } from '../../src/systems/normalize/checkEvaluation.js';
import { evaluateCheckReadiness } from '../../src/ui/svelte/apps/manager/checks/checksReadiness.js';
import {
  CHECK_EDITOR_COMPILED_MODULES,
  CHECK_EDITOR_RAW_MODULES,
} from '../helpers/checksHarnessModules.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import { chooseSelectOption } from '../helpers/select-control.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harnessFor = (component) =>
  createMountedComponentHarness({
    repoRoot,
    tmpPrefix: `fabricate-count-tiers-${component.toLowerCase()}-`,
    rawModules: CHECK_EDITOR_RAW_MODULES,
    compiledModules: CHECK_EDITOR_COMPILED_MODULES,
    componentPath: `src/ui/svelte/apps/manager/checks/${component}.svelte`,
  });

const routedHarness = harnessFor('CraftingCheckEditor');
const simpleHarness = harnessFor('SimpleCraftingCheckEditor');
const progressiveHarness = harnessFor('ProgressiveCraftingCheckEditor');

const CHECKS = 'FABRICATE.Admin.Manager.Checks';

/** Set `harness` up under the keyed stand-in for one describe, and restore both after it. */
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
  afterEach(() => harness.remount());
}

/** Authored best first: the strip ranks by `required + dc`, never by list order. */
const FORGE = Object.freeze([
  { id: 'masterwork', name: 'Masterwork', success: true, breakTools: false, dc: 3 },
  { id: 'fine', name: 'Fine', success: true, breakTools: false, dc: 1 },
  { id: 'success', name: 'Success', success: true, breakTools: false, dc: 0 },
  { id: 'ruined', name: 'Ruined', success: false, breakTools: false, dc: -2 },
]);

const counting = (pool = {}) =>
  normalizeCheckEvaluation({
    product: 'count',
    // A kept multiply target, inert under a count: no row may edit a multiplier.
    target: { source: 'attribute', expression: '@a.b', adjustmentKind: 'multiply' },
    pool: {
      die: 10,
      base: '2',
      threshold: '8',
      required: 2,
      cancel: { enabled: true, faces: { kind: 'worst' } },
      ...pool,
    },
  });

const check = (pool = {}, rest = {}) => ({
  type: 'relative',
  rollFormula: '1d20',
  dc: 12,
  thresholdMode: 'meet',
  dcMode: 'static',
  tiers: [{ id: 't-plain', name: 'Plain work', dc: 12 }],
  relativeOutcomes: FORGE.map((outcome) => ({ ...outcome })),
  fixedOutcomes: [],
  evaluation: counting(pool),
  ...rest,
});

/** A controlled mount: every emission is fed back as the next `value`, as the route model does. */
async function mountControlled(harness, value, props = {}) {
  const state = { value, emitted: [] };
  state.root = await harness.mount({
    value,
    ...props,
    onChange: (next) => {
      state.value = next;
      state.emitted.push(next);
    },
  });
  state.act = async (fn) => {
    await fn(state.root);
    await harness.setProps({ value: state.value });
  };
  return state;
}

function increment(root, selector) {
  const input = root.querySelector(selector);
  assert.ok(Boolean(input), `${selector} exists`);
  input.closest('.fab-stepper').querySelectorAll('.fab-stepper-adjunct')[1].click();
}

const texts = (root, selector) =>
  [...root.querySelectorAll(selector)].map((node) => node.textContent.trim());

const MAX_POOL = 'countRequiredExceedsMaxPool';
/** The Difficulty card's ceiling row naming `names` over a pool of `ceiling` dice. */
const ceilingRow = (names) => [
  MAX_POOL,
  rendered(`${CHECKS}.Validation.IssueCountRequiredExceedsMaxPool`, { names, ceiling: '2' }),
];
const line = (label, value) =>
  rendered('FABRICATE.Common.RangeBar.DescribedLine', { label, value });
const between = (from, to) => rendered(`${CHECKS}.Evaluation.RangeBetween`, { from, to });
const orMore = (value) => rendered(`${CHECKS}.Count.Bands.RangeOrMore`, { value });
const BOTCH_LINE = line(
  localized(`${CHECKS}.Odds.Botch`),
  rendered(`${CHECKS}.Count.Bands.RangeBelow`, { value: '0' })
);
const scale = (key, required) =>
  rendered(`${CHECKS}.Count.Bands.${key}`, { required: String(required) });
const BOTCH_SCALE = localized(`${CHECKS}.Count.Bands.ScaleBotch`);

const calloutsOf = (root) =>
  [...root.querySelectorAll('[data-check-count-callout]')].map((node) => [
    node.getAttribute('data-check-count-callout'),
    node.textContent.trim(),
  ]);

/** Validation's ceiling rows for `value`, each `[id, data]`, as the Difficulty card must state them. */
function validationCeiling(value, mode) {
  return evaluateCheckReadiness(value, { mode, activity: 'crafting' })
    .issues.filter((issue) => issue.id.startsWith('countRequiredExceeds'))
    .map((issue) => [issue.id, issue.data]);
}

describe('the routed editor authors a counting check', () => {
  keyedSuite(routedHarness);

  it('the tier Successes the GM steps reach the Difficulty card as Validation states them', async () => {
    const state = await mountControlled(routedHarness, check(), { section: 'roll' });
    assert.ok(!state.root.querySelector('[data-threshold-mode]'), 'no Comparison while counting');
    assert.deepEqual(calloutsOf(state.root), [], 'the default 2 fits the base pool of 2');
    for (let step = 0; step < 3; step += 1) {
      await state.act((root) => increment(root, '[data-tier-successes]'));
    }
    assert.equal(state.value.tiers[0].successes, 3);
    assert.equal(state.value.tiers[0].dc, 12, 'the kept DC is untouched');
    const tierName = state.value.tiers[0].name;
    assert.deepEqual(validationCeiling(state.value, 'routed'), [
      [MAX_POOL, { names: tierName, ceiling: 2 }],
    ]);
    assert.deepEqual(calloutsOf(state.root), [ceilingRow(tierName)]);

    await state.act((root) => increment(root, '[data-check-count-required]'));
    assert.equal(state.value.evaluation.pool.required, 3);
    assert.deepEqual(validationCeiling(state.value, 'routed'), [
      [MAX_POOL, { names: tierName, defaultRecord: true, ceiling: 2 }],
    ]);
    assert.deepEqual(calloutsOf(state.root), [
      ceilingRow(`${localized(`${CHECKS}.PreviewAs.DefaultRecord`)}, ${tierName}`),
    ]);
  });

  it('outcome rows edit Extra successes, never a multiplier the kept target names', async () => {
    const state = await mountControlled(routedHarness, check(), { section: 'outcomes' });
    const extra = localized(`${CHECKS}.Count.Bands.ExtraSuccesses`);
    assert.ok(texts(state.root, '[data-outcome-head] span').includes(extra));
    assert.ok(!state.root.querySelector('[data-outcome-adjustment]'));
    const fine = state.root.querySelector('[data-outcome-row="fine"] [data-outcome-dc]');
    assert.equal(fine.getAttribute('aria-label'), extra);
    assert.equal(fine.value, '+1');
    await state.act((root) => increment(root, '[data-outcome-row="fine"] [data-outcome-dc]'));
    assert.deepEqual(
      state.value.relativeOutcomes,
      FORGE.map((outcome) => (outcome.id === 'fine' ? { ...outcome, dc: 2 } : outcome))
    );
    await state.act((root) => root.querySelector('[data-add-outcome-tier]').click());
    const added = state.value.relativeOutcomes.at(-1);
    assert.equal(added.dc, 0, 'a new row starts at no extra successes');
    assert.ok(!Object.hasOwn(added, 'adjustment'), 'and carries no multiplier');
  });

  it('draws the strip read-only in net successes, Botch first only while cancelling', async () => {
    const state = await mountControlled(routedHarness, check(), { section: 'outcomes' });
    assert.ok(!state.root.querySelector('[role="slider"]'), 'no handle on a count strip');
    const name = (id) => FORGE.find((outcome) => outcome.id === id).name;
    assert.deepEqual(texts(state.root, '[data-band-strip-band-list] li'), [
      BOTCH_LINE,
      line(name('ruined'), between('0', '1')),
      line(name('success'), '2'),
      line(name('fine'), between('3', '4')),
      line(name('masterwork'), orMore('5')),
    ]);
    assert.deepEqual(texts(state.root, '.fab-band-strip-tick'), ['<0', '0', '2', '3', '5']);
    assert.equal(
      state.root.querySelector('[data-outcome-band-scale]').textContent.trim(),
      `${scale('Scale', 2)} ${BOTCH_SCALE}`
    );
    await routedHarness.setProps({ value: check({ cancel: { enabled: false } }) });
    assert.deepEqual(
      texts(state.root, '[data-band-strip-band-list] li')[0],
      line(name('ruined'), between('0', '1'))
    );
    assert.ok(!state.root.querySelector('[data-band-strip-leading-tick]'), 'no <0 without a botch');
    assert.equal(
      state.root.querySelector('[data-outcome-band-scale]').textContent.trim(),
      scale('Scale', 2)
    );
  });

  it("anchors the strip on the previewed tier's successes, never its DC", async () => {
    const value = check(
      {},
      { tiers: [{ id: 't-plain', name: 'Plain work', dc: 12, successes: 4 }] }
    );
    const records = [
      { id: '', name: 'Default', dc: 12, label: 'Default' },
      { id: 't-plain', name: 'Plain work', dc: 12, label: 'Plain work' },
    ];
    const root = await routedHarness.mount({
      value,
      section: 'outcomes',
      previewRecords: records,
      previewRecordId: 't-plain',
    });
    assert.equal(
      root.querySelector('[data-outcome-band-scale]').textContent.trim(),
      `${scale('Scale', 4)} ${BOTCH_SCALE}`
    );
    assert.deepEqual(
      texts(root, '[data-band-strip-band-list] li')[1],
      line(FORGE.at(-1).name, between('0', '3'))
    );
  });

  it("states a pool the Preview-as actor's modifiers settle to zero", async () => {
    const root = await routedHarness.mount({
      value: check({ base: '1' }),
      section: 'outcomes',
      countPreview: { placement: { poolDelta: -1, thresholdDelta: 0, preRolls: [] }, odds: null },
    });
    assert.equal(
      root.querySelector('[data-outcome-band-scale]').textContent.trim(),
      `${scale('ScaleZero', 2)} ${BOTCH_SCALE}`
    );
  });
});

describe('the simple editor authors a counting check', () => {
  keyedSuite(simpleHarness);

  it('grades the recipe tiers only where the slot has them', async () => {
    const value = check({}, { tiers: [{ id: 't-hard', name: 'Hard work', dc: 12, successes: 5 }] });
    const crafting = await simpleHarness.mount({ value, section: 'roll' });
    assert.deepEqual(validationCeiling(value, 'simple'), [
      [MAX_POOL, { names: value.tiers[0].name, ceiling: 2 }],
    ]);
    assert.deepEqual(calloutsOf(crafting), [ceilingRow(value.tiers[0].name)]);
    simpleHarness.remount();
    const salvage = await simpleHarness.mount({ value, section: 'roll', showDcSource: false });
    assert.deepEqual(calloutsOf(salvage), [], 'a slot without recipe tiers grades none');
  });

  it('draws Failure and Success at the successes needed, read-only, Botch first', async () => {
    const root = await simpleHarness.mount({ value: check(), section: 'outcomes' });
    assert.ok(!root.querySelector('[role="slider"]'));
    assert.deepEqual(texts(root, '[data-band-strip-band-list] li'), [
      BOTCH_LINE,
      line(localized(`${CHECKS}.Crafting.OutcomeFailure`), between('0', '1')),
      line(localized(`${CHECKS}.Crafting.OutcomeSuccess`), orMore('2')),
    ]);
    assert.equal(root.querySelector('[data-band-strip-leading-tick]')?.textContent.trim(), '<0');
    assert.equal(
      root.querySelector('[data-simple-band-scale]').textContent.trim(),
      `${scale('Scale', 2)} ${BOTCH_SCALE}`
    );
  });

  it("states the two outcomes in the previewed record's successes needed, never a DC", async () => {
    const value = check({}, { tiers: [{ id: 't-hard', name: 'Hard work', dc: 12, successes: 1 }] });
    const recordNoun = 'component';
    const previewRecords = [
      { id: '', name: 'Default' },
      { id: 't-hard', name: 'Hard work' },
    ];
    const state = await mountControlled(simpleHarness, value, {
      section: 'outcomes',
      recordNoun,
      previewRecords,
      onSelectPreviewRecord: (id) => simpleHarness.setProps({ previewRecordId: id }),
    });
    const outcome = (kind) =>
      state.root
        .querySelector(`[data-simple-outcome="${kind}"]`)
        .textContent.replaceAll(/\s+/g, ' ');
    const crafting = (kind) => localized(`${CHECKS}.Crafting.Outcome${kind}`);
    const sentence = (key, data = {}) =>
      rendered(`${CHECKS}.Count.Outcomes.${key}`, { record: recordNoun, ...data });
    assert.equal(
      outcome('success').trim(),
      `${crafting('Success')} ${sentence('Success', { required: '2' })}`,
      'the default record needs the check’s 2 successes, never its DC'
    );
    assert.equal(
      outcome('failure').trim(),
      `${crafting('Failure')} ${sentence('Failure', { required: '2' })}`
    );
    await state.act(() => chooseSelectOption(state.root, '[data-simple-band-record]', 't-hard'));
    assert.equal(
      outcome('success').trim(),
      `${crafting('Success')} ${sentence('SuccessOne')}`,
      'the previewed tier needs one'
    );
    assert.equal(
      outcome('failure').trim(),
      `${crafting('Failure')} ${sentence('FailureOne')}`,
      'the singular names its noun'
    );
  });
});

describe('the progressive editor', () => {
  keyedSuite(progressiveHarness);

  it('has no Difficulty card while counting', async () => {
    const root = await progressiveHarness.mount({
      value: { rollFormula: '1d20', evaluation: counting() },
      section: 'roll',
    });
    assert.ok(root.querySelector('[data-check-count-fields]'), 'the pool is authored here');
    assert.ok(!root.querySelector('[data-check-difficulty-card]'));
  });
});
