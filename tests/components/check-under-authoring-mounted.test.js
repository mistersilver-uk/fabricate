/**
 * The Studio authors a summed check in either direction. Every control on the Formula,
 * Difficulty, recipe-tier and outcome cards is driven through its real element, and each switch is
 * proved lossless by a round trip back to the starting record.
 */
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

import { normalizeCheckEvaluation } from '../../src/systems/normalize/checkEvaluation.js';
import {
  CHECK_EDITOR_COMPILED_MODULES,
  CHECK_EDITOR_RAW_MODULES,
} from '../helpers/checksHarnessModules.js';
import {
  BASE_HALF,
  CRAFT_EXPRESSION,
  IDRIN,
  KEPT_FIELDS,
  SERA,
  bandList,
  choose,
  evaluation,
  mountControlled,
  readingOf,
  statusOf,
  attributeFields,
  typeFormatted,
} from '../helpers/checkUnderAuthoring.js';
import { installKeyedI18n, mentions, rendered } from '../helpers/localizedCopy.js';
import { chooseSelectOption } from '../helpers/select-control.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const routedHarness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-check-under-routed-',
  rawModules: CHECK_EDITOR_RAW_MODULES,
  compiledModules: CHECK_EDITOR_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/manager/checks/CraftingCheckEditor.svelte',
});

const simpleHarness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-check-under-simple-',
  rawModules: CHECK_EDITOR_RAW_MODULES,
  compiledModules: CHECK_EDITOR_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/manager/checks/SimpleCraftingCheckEditor.svelte',
});

const progressiveHarness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-check-under-progressive-',
  rawModules: CHECK_EDITOR_RAW_MODULES,
  compiledModules: CHECK_EDITOR_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/manager/checks/ProgressiveCraftingCheckEditor.svelte',
});

/** Every inactive field is populated, so a switch that clears one is visible in the round trip. */
function routedCheck(evaluationRecord = evaluation()) {
  return {
    type: 'relative',
    rollFormula: '1d100',
    dc: 12,
    thresholdMode: 'meet',
    dcMode: 'static',
    macroUuid: null,
    tiers: [
      { id: 't-hard', name: 'Hard work', dc: 18, adjustment: -2, successes: null },
      { id: 't-unset', name: 'Plain work', dc: 9, adjustment: null, successes: null },
    ],
    relativeOutcomes: [
      { id: 'extreme', name: 'Extreme', success: true, breakTools: false, dc: 5, adjustment: 0.2 },
      { id: 'hard', name: 'Hard', success: true, breakTools: false, dc: 3, adjustment: 0.5 },
      { id: 'regular', name: 'Regular', success: true, breakTools: false, dc: 0, adjustment: 1 },
      { id: 'other', name: 'Otherwise', success: false, breakTools: false, dc: -4, adjustment: null },
    ],
    fixedOutcomes: [
      { id: 'f1', name: 'Low', start: 1, end: 50, success: true },
      { id: 'f2', name: 'High', start: 51, end: 100, success: false },
    ],
    checkBreakage: { triggers: [] },
    evaluation: evaluationRecord,
    offerSituationalBonus: true,
  };
}

/** Set a harness up with keyed copy, installed after setup (setup replaces `game.i18n`). */
function useKeyedHarness(harness) {
  let restore;
  before(async () => {
    await harness.setup();
    restore = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restore?.();
    harness.teardown();
  });
}

const EV = 'FABRICATE.Admin.Manager.Checks.Evaluation';
const ev = (key, data = {}) => rendered(`${EV}.${key}`, data);
const bandLine = (label, value) => rendered('FABRICATE.Common.RangeBar.DescribedLine', { label, value });
const orUnder = (value) => ev('RangeOrUnder', { value: String(value) });
const orOver = (value) => ev('RangeOrOver', { value: String(value) });
const span = (from, to) => ev('RangeBetween', { from: String(from), to: String(to) });
const scaleUnder = (target, source = '', cmp = ev('CmpMeet')) =>
  ev(source ? 'ScaleUnderSourced' : 'ScaleUnder', { target: String(target), source, cmp });
const CRAFT = IDRIN.rollData.skills.craft.value;
const IDRIN_55 = ev('ScaleSourceValue', {
  actor: IDRIN.name,
  expression: CRAFT_EXPRESSION,
  value: String(CRAFT),
});
/** The Preview-as tier and its adjustment, as the scale sentence writes it. */
const HARD_WORK = routedCheck().tiers[0];
const HARD_ADJUSTMENT = `−${Math.abs(HARD_WORK.adjustment)}`;
const SIMPLE_TIER = { id: 't', name: 'Hard', dc: 9, adjustment: -2 };

const CRAFTING = 'FABRICATE.Admin.Manager.Checks.Crafting';
const PASS = rendered(`${CRAFTING}.OutcomeSuccess`);
const FAIL = rendered(`${CRAFTING}.OutcomeFailure`);
const PRESET = 'FABRICATE.Admin.Manager.Checks.Breakage';
const SUBJECT = ev('RefusalSubject');
const refusal = (key) => rendered(`FABRICATE.Check.TargetRefusal.${key}`, { label: SUBJECT });

describe('the routed editor authors an under check losslessly', () => {
  useKeyedHarness(routedHarness);
  afterEach(() => routedHarness.remount());

  const mount = (value = routedCheck(), props = {}) =>
    mountControlled(routedHarness, value, { previewCharacter: IDRIN, ...props });

  it('switches direction and back without touching anything else', async () => {
    const start = { ...routedCheck(BASE_HALF), ...KEPT_FIELDS };
    const state = await mount(start);
    await state.act((root) => choose(root, 'data-check-direction-option', 'over'));
    assert.deepEqual(state.value, {
      ...start,
      evaluation: { ...start.evaluation, direction: 'over' },
    });
    await state.act((root) => choose(root, 'data-check-direction-option', 'under'));
    assert.deepEqual(state.value, start);
  });

  it('switches the target source and back, keeping the DC, expression and adjustments', async () => {
    const start = { ...routedCheck(BASE_HALF), ...KEPT_FIELDS };
    const state = await mount(start);
    await state.act((root) => choose(root, 'data-check-target-source-option', 'fixed'));
    assert.equal(state.value.evaluation.target.source, 'fixed');
    assert.equal(state.root.querySelector('[data-check-dc]').value, '12', 'the kept DC is shown');
    assert.ok(state.root.querySelector('[data-tier-dc]'), 'tiers edit their DC under a fixed target');
    await state.act((root) => choose(root, 'data-check-target-source-option', 'attribute'));
    assert.deepEqual(state.value, start);
  });

  it('switches the adjustment kind and back, reading kept values through each kind', async () => {
    const start = { ...routedCheck(BASE_HALF), ...KEPT_FIELDS };
    const state = await mount(start);
    await state.act((root) => choose(root, 'data-check-adjustment-kind-option', 'add'));
    const extreme = state.root.querySelector('[data-outcome-row="extreme"] [data-outcome-dc]');
    assert.equal(extreme.value, '+5', 'an added check edits the kept benefit offset, signed');
    assert.equal(
      state.root.querySelector('[data-tier-row="t-hard"] [data-tier-adjustment]').value,
      '−2'
    );
    await state.act((root) => choose(root, 'data-check-adjustment-kind-option', 'multiply'));
    assert.deepEqual(state.value, start);
  });

  it('labels the comparison for the direction and writes strictness', async () => {
    const state = await mount();
    const label = (value) =>
      state.root.querySelector(`[data-threshold-mode-option="${value}"]`).textContent.trim();
    assert.deepEqual(
      [label('meet'), label('exceed')],
      [ev('ComparisonUnderMeet'), ev('ComparisonUnderExceed')]
    );
    await state.act((root) => choose(root, 'data-threshold-mode-option', 'exceed'));
    assert.equal(state.value.thresholdMode, 'exceed');
    assert.equal(
      state.root.querySelector('[data-check-formula-comparison]').textContent.trim(),
      ev('CmpExceed'),
      'a strict comparison is the plain word, never "strictly"'
    );
    assert.equal(bandList(state.root, 'data-outcome-band-strip')[0], bandLine('Extreme', orUnder(10)));
    assert.equal(
      state.root.querySelector('[data-outcome-band-scale]').textContent.trim(),
      scaleUnder(CRAFT, IDRIN_55, ev('CmpExceed'))
    );
  });

  it('draws the strip against the previewed recipe tier and names its adjustment', async () => {
    const underAdd = evaluation({}, { adjustmentKind: 'add' });
    const state = await mount(routedCheck(underAdd));
    chooseSelectOption(state.root, '[data-preview-against-select]', 't-hard');
    await routedHarness.setProps({ value: state.value });
    assert.equal(
      state.root.querySelector('[data-outcome-band-scale]').textContent.trim(),
      scaleUnder(CRAFT + HARD_WORK.adjustment, `${IDRIN_55}, ${HARD_WORK.name} ${HARD_ADJUSTMENT}`)
    );
  });

  it('adds the previewed modifiers after the multiply, as the runtime routes them', async () => {
    const state = await mount(routedCheck(), { previewModifierTotal: 6 });
    assert.deepEqual(bandList(state.root, 'data-outcome-band-strip'), [
      bandLine('Extreme', orUnder(17)),
      bandLine('Hard', span(18, 33)),
      bandLine('Regular', span(34, 61)),
      bandLine('Otherwise', orOver(62)),
    ]);
    assert.equal(
      state.root.querySelector('[data-outcome-band-scale]').textContent.trim(),
      scaleUnder(61, `${IDRIN_55}, ${ev('ScaleSourceModifiers', { total: '+6' })}`)
    );

    // A fixed target reads no character, so the modifiers are all the source it can name.
    routedHarness.remount();
    const fixed = await mount(routedCheck(evaluation({}, { source: 'fixed' })), {
      previewModifierTotal: 6,
    });
    const part = ev('ScaleSourceModifiers', { total: '+6' });
    const includes = ev('ScaleSourceIncludes', { part });
    const scale = fixed.root.querySelector('[data-outcome-band-scale]').textContent.trim();
    assert.equal(scale, scaleUnder(routedCheck().dc + 6, includes));
  });

  it("states the under rule, naming the previewed tier's adjustment when it has one", async () => {
    const underAdd = evaluation({}, { adjustmentKind: 'add' });
    const rule = (root) => root.querySelector('[data-check-formula-rule]').textContent.trim();
    const state = await mount(routedCheck(underAdd));
    assert.equal(rule(state.root), ev('UnderRule'));
    chooseSelectOption(state.root, '[data-preview-against-select]', 't-hard');
    await routedHarness.setProps({ value: state.value });
    assert.equal(rule(state.root), ev('UnderRuleWithTier', { tier: HARD_WORK.name, adjustment: HARD_ADJUSTMENT }));

    routedHarness.remount();
    const unnamed = routedCheck(underAdd);
    unnamed.tiers = unnamed.tiers.map((tier) => (tier.id === 't-hard' ? { ...tier, name: '' } : tier));
    const second = await mount(unnamed);
    chooseSelectOption(second.root, '[data-preview-against-select]', 't-hard');
    await routedHarness.setProps({ value: second.value });
    assert.equal(rule(second.root), ev('UnderRuleWithUnnamedTier', { adjustment: HARD_ADJUSTMENT }));
  });

  it('types a signed benefit offset into an outcome row', async () => {
    const state = await mount(routedCheck(evaluation({}, { adjustmentKind: 'add' })));
    const field = () => state.root.querySelector('[data-outcome-row="hard"] [data-outcome-dc]');
    await state.act(() => typeFormatted(field(), '−7'));
    assert.equal(state.value.relativeOutcomes[1].dc, -7);
    assert.equal(field().value, '−7');
    await state.act(() => typeFormatted(field(), '+4'));
    assert.equal(state.value.relativeOutcomes[1].dc, 4);
    assert.equal(field().value, '+4');
  });

  it("toggles an outcome's break-tools switch under a check-driven authority", async () => {
    const state = await mount(routedCheck(), { breakageAuthority: 'checkDriven' });
    const toggle = () => state.root.querySelector('[data-outcome-row="extreme"] [data-outcome-break]');
    assert.ok(toggle(), 'the switch renders');
    await state.act(() => toggle().click());
    assert.equal(state.value.relativeOutcomes[0].breakTools, true);
    await state.act(() => toggle().click());
    assert.equal(state.value.relativeOutcomes[0].breakTools, false);
  });

  it('switches the check type to fixed and back without touching the evaluation', async () => {
    const start = routedCheck(BASE_HALF);
    const state = await mount(start);
    await state.act((root) => choose(root, 'data-check-type-option', 'fixed'));
    assert.ok(state.root.querySelector('[data-outcome-row="f1"] [data-outcome-start]'));
    await state.act((root) => choose(root, 'data-check-type-option', 'relative'));
    assert.deepEqual(state.value, start);
  });

  it('edits the character value and reads what it resolves to for the Preview-as actor', async () => {
    const state = await mount();
    const field = () => state.root.querySelector('[data-check-target-expression]');
    const described = () => field().getAttribute('aria-describedby').split(' ');
    const hint = state.root.querySelector('[data-check-target-expression-hint]');
    assert.ok(hint?.id, 'the syntax hint exists');
    assert.equal(field().getAttribute('aria-label'), ev('SourceAttribute'), 'the field is named');

    const resolved = readingOf(state.root);
    assert.equal(resolved.dataset.exprInputReading, 'resolved');
    assert.equal(resolved.textContent, `= ${CRAFT}`);
    assert.ok(
      !state.root.querySelector('[data-check-target-resolution]'),
      'a resolved value draws no line, so nothing names the actor beside it'
    );
    assert.deepEqual(described(), [resolved.id, hint.id], 'the reading, then the syntax hint');

    await state.act((root) => {
      const input = root.querySelector('[data-check-target-expression]');
      input.value = '@skills.lore.value';
      input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    });
    assert.equal(state.value.evaluation.target.expression, '@skills.lore.value');
    const unresolved = readingOf(state.root);
    assert.equal(unresolved.dataset.exprInputReading, 'unresolved');
    assert.equal(unresolved.textContent, ev('ReadingUnresolved'));
    const line = state.root.querySelector('[data-check-target-resolution]');
    assert.equal(line.dataset.checkTargetResolution, 'unresolved');
    assert.equal(
      line.textContent.trim(),
      ev('ValueUnresolved', { actor: IDRIN.name, path: '@skills.lore.value' })
    );
    assert.ok(
      !attributeFields(state.root).querySelector('[aria-live]'),
      'neither is announced per keystroke'
    );
    assert.deepEqual(
      described(),
      [unresolved.id, line.id, hint.id],
      'the reading, the sentence that explains it, then the syntax hint'
    );
  });

  it('draws the line alone, and no reading, with no Preview-as actor', async () => {
    const state = await mount(routedCheck(), { previewCharacter: null });
    assert.ok(!readingOf(state.root), 'no actor is in scope, so the field is passed no resolver');
    assert.ok(!statusOf(state.root), 'and mounts no status region');
    const line = state.root.querySelector('[data-check-target-resolution]');
    assert.equal(line.dataset.checkTargetResolution, 'muted');
    const hint = state.root.querySelector('[data-check-target-expression-hint]');
    assert.equal(
      state.root.querySelector('[data-check-target-expression]').getAttribute('aria-describedby'),
      `${line.id} ${hint.id}`
    );
  });

  describe('the reading is spoken under a caller that echoes each write', () => {
    const settle = () => new Promise((done) => setImmediate(done));
    const status = (root) => statusOf(root).textContent;

    // `setImmediate` stays real: every `harness.mount` awaits one.
    beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
    afterEach(() => mock.timers.reset());

    it('speaks a typed edit once it settles, and never a change of the Preview-as actor', async () => {
      const state = await mount();
      assert.equal(status(state.root), '', 'empty at mount');
      await state.act((root) => {
        const input = root.querySelector('[data-check-target-expression]');
        input.value = '@skills.craft.value - 5';
        input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
      });
      assert.equal(readingOf(state.root).textContent, '= 50');
      mock.timers.tick(499);
      await settle();
      assert.equal(status(state.root), '', 'silent before the edit has settled');
      mock.timers.tick(1);
      await settle();
      assert.equal(status(state.root), '= 50');

      await routedHarness.setProps({ previewCharacter: SERA });
      assert.equal(readingOf(state.root).textContent, '= 35', 'the chip follows the actor');
      assert.equal(status(state.root), '', 'and the region is emptied, not rewritten');
      mock.timers.tick(1000);
      await settle();
      assert.equal(status(state.root), '', 'at any later tick too');
    });
  });

  it('states each refusal the character value meets in its own words', async () => {
    const cases = [
      [
        '@skills.craft.value + @skills.nope.mod',
        ev('ValueUnresolved', { actor: IDRIN.name, path: '@skills.nope.mod' }),
      ],
      ['1d4 + 10', refusal('Dice')],
    ];
    for (const [expression, opening] of cases) {
      routedHarness.remount();
      const state = await mount(routedCheck(evaluation({}, { expression })));
      const line = state.root.querySelector('[data-check-target-resolution]');
      assert.equal(line.textContent.trim(), opening);
    }
  });

  it('shows a blank character value as the Character value chip with no status line', async () => {
    const state = await mount(routedCheck(evaluation({}, { expression: '' })), {
      appliedModifiers: [{ id: 'm1', name: 'Rune lore', icon: '' }],
    });
    const inset = [
      ...state.root.querySelector('.manager-checks-formula-expression').children,
    ].map((node) => node.textContent.trim());
    assert.deepEqual(inset, ['1d100', ev('CmpMeet'), ev('SourceAttribute'), '+', 'Rune lore']);
    assert.ok(!state.root.querySelector('[data-check-target-resolution]'));
    assert.ok(
      state.root.querySelector('[data-outcome-bands]').textContent.includes(refusal('ExpressionMissing'))
    );
  });

  it('steps an unset base adjustment from its first value, with no number as its placeholder', async () => {
    const state = await mount();
    const field = () => state.root.querySelector('[data-check-base-adjustment]');
    const button = (edge) =>
      state.root.querySelector(`.manager-checks-difficulty-field.is-dc [data-stepper-${edge}]`);
    assert.equal(field().getAttribute('placeholder'), '—');
    await state.act(() => button('increment').click());
    assert.equal(state.value.evaluation.target.baseAdjustment, 0.2);
    assert.equal(field().value, '×⅕');

    routedHarness.remount();
    const added = await mount(routedCheck(evaluation({}, { adjustmentKind: 'add' })));
    const addButton = (edge) =>
      added.root.querySelector(`.manager-checks-difficulty-field.is-dc [data-stepper-${edge}]`);
    await added.act(() => addButton('decrement').click());
    await added.act(() => addButton('decrement').click());
    assert.equal(added.value.evaluation.target.baseAdjustment, -1);
    assert.equal(added.root.querySelector('[data-check-base-adjustment]').value, '−1');
  });

  it('names both option groups on the Difficulty card', async () => {
    const legends = (root) =>
      [...root.querySelectorAll('[data-check-difficulty-card] legend')].map((legend) =>
        legend.textContent.trim()
      );
    const state = await mount();
    assert.deepEqual(legends(state.root), [ev('SourceTitle'), ev('AdjustmentSourceTitle')]);
    assert.ok(
      [...state.root.querySelectorAll('[data-check-difficulty-card] fieldset')].every((group) =>
        group.classList.contains('is-legend-visible')
      ),
      'both names are on screen'
    );
    await state.act((root) => choose(root, 'data-check-target-source-option', 'fixed'));
    assert.deepEqual(legends(state.root), [ev('SourceTitle'), ev('NumberSourceTitle')]);
  });

  it('types a base adjustment through its label', async () => {
    const state = await mount();
    await state.act((root) => typeFormatted(root.querySelector('[data-check-base-adjustment]'), '1/3'));
    assert.ok(Math.abs(state.value.evaluation.target.baseAdjustment - 1 / 3) < 1e-9);
    assert.equal(state.root.querySelector('[data-check-base-adjustment]').value, '×⅓');
  });

  it('sets a missing recipe-tier adjustment', async () => {
    const state = await mount();
    const row = () => state.root.querySelector('[data-tier-row="t-unset"]');
    const missing = row().querySelector('[data-tier-adjustment-missing]');
    assert.ok(missing, 'the gap is named');
    const unit = row().querySelector('.manager-checks-tier-unit');
    assert.ok(unit, 'the row draws its unit');
    assert.ok(
      Boolean(missing.compareDocumentPosition(unit) & globalThis.window.Node.DOCUMENT_POSITION_FOLLOWING),
      'the gap is named before the unit'
    );
    assert.equal(
      row().querySelector('[data-tier-adjustment]').getAttribute('aria-describedby'),
      missing.id
    );
    await state.act(() => typeFormatted(row().querySelector('[data-tier-adjustment]'), '½'));
    assert.equal(state.value.tiers[1].adjustment, 0.5);
    assert.equal(state.value.tiers[1].dc, 9, 'the kept DC is untouched');
    assert.ok(!row().querySelector('[data-tier-adjustment-missing]'));
  });

  it('reads a null multiplier as Otherwise and never adds a second one', async () => {
    const state = await mount();
    const input = (id) => state.root.querySelector(`[data-outcome-row="${id}"] [data-outcome-adjustment]`);
    assert.equal(input('extreme').value, '×⅕');
    assert.equal(input('other').value, ev('Otherwise'));
    assert.ok(!input('other').hasAttribute('aria-valuenow'));
    await state.act(() =>
      state.root.querySelector('[data-outcome-row="hard"] [data-stepper-decrement]').click()
    );
    assert.ok(Math.abs(state.value.relativeOutcomes[1].adjustment - 1 / 3) < 1e-9);
    await state.act((root) => root.querySelector('[data-add-outcome-tier]').click());
    const added = state.value.relativeOutcomes.at(-1);
    assert.equal(added.adjustment, 1, 'a new row is ×1');
    assert.equal(
      state.value.relativeOutcomes.filter((outcome) => outcome.adjustment == null).length,
      1,
      'exactly one Otherwise'
    );
  });

  it('takes a typed Otherwise as the null endpoint', async () => {
    const state = await mount();
    await state.act((root) =>
      typeFormatted(root.querySelector('[data-outcome-row="hard"] [data-outcome-adjustment]'), ev('Otherwise'))
    );
    assert.equal(state.value.relativeOutcomes[1].adjustment, null);
  });

  it('labels the multiplier column and explains a ladder with nothing to draw', async () => {
    const allOtherwise = routedCheck();
    allOtherwise.relativeOutcomes = allOtherwise.relativeOutcomes.map((outcome) => ({
      ...outcome,
      adjustment: null,
    }));
    const state = await mount(allOtherwise);
    assert.equal(
      state.root.querySelector('[data-outcome-head] .is-threshold').textContent.trim(),
      ev('Adjustment')
    );
    const bands = state.root.querySelector('[data-outcome-bands]').textContent;
    assert.ok(bands.includes(ev('BandsMultiplyFallback')), 'the ladder is explained');
    assert.ok(!mentions(bands, `${CRAFTING}.BandsFallback`), 'and not as a gap or overlap');
  });

  it('offers the situational bonus and writes the offer', async () => {
    const state = await mount();
    const toggle = () => state.root.querySelector('[data-check-offer-situational-bonus]');
    assert.equal(toggle().getAttribute('aria-pressed'), 'true');
    await state.act(() => toggle().click());
    assert.equal(state.value.offerSituationalBonus, false);
    assert.equal(toggle().getAttribute('aria-pressed'), 'false');
    assert.ok(
      state.root.querySelector('[data-check-prompt-options]').textContent.includes(ev('OfferBonusOff'))
    );
    assert.deepEqual(state.value.evaluation, routedCheck().evaluation, 'the offer is its own field');
  });

  it('draws the ladder as a read-only picture with a described band list', async () => {
    const state = await mount();
    const strip = state.root.querySelector('[data-outcome-band-strip]');
    assert.ok(!strip.querySelector('[role="slider"]'), 'no handle on a read-only strip');
    assert.deepEqual(bandList(state.root, 'data-outcome-band-strip'), [
      bandLine('Extreme', orUnder(11)),
      bandLine('Hard', span(12, 27)),
      bandLine('Regular', span(28, 55)),
      bandLine('Otherwise', orOver(56)),
    ]);
    assert.ok(!state.root.querySelector('[data-outcome-band-strip-hint]'), 'no drag hint');
    const scale = state.root.querySelector('[data-outcome-band-scale]');
    assert.equal(
      scale.textContent.trim(),
      scaleUnder(CRAFT, IDRIN_55)
    );
    assert.ok(scale.classList.contains('manager-checks-card-description'), 'the card leads with it');
    assert.ok(!mentions(state.root.querySelector('[data-outcome-bands]').textContent, `${CRAFTING}.BandsLead`));
  });

  it('charts nothing for a character value with no Preview-as actor', async () => {
    const state = await mount(routedCheck(), { previewCharacter: null });
    assert.ok(state.root.querySelector('[data-outcome-bands]').textContent.includes(ev('BandsNeedActor')));
    assert.ok(!state.root.querySelector('[data-outcome-band-scale]'));
    assert.equal(
      state.root.querySelector('[data-check-target-resolution]').dataset.checkTargetResolution,
      'muted'
    );
  });

  it('keyboard-steps a multiplier and the read-only strip redraws from it', async () => {
    const state = await mount();
    await state.act((root) => {
      const input = root.querySelector('[data-outcome-row="hard"] [data-outcome-adjustment]');
      input.dispatchEvent(
        new globalThis.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
      );
    });
    assert.ok(Math.abs(state.value.relativeOutcomes[1].adjustment - 1 / 3) < 1e-9);
    assert.deepEqual(bandList(state.root, 'data-outcome-band-strip').slice(0, 2), [
      bandLine('Extreme', orUnder(11)),
      bandLine('Hard', span(12, 18)),
    ]);
  });

  it('chooses a macro-adjusted target and keeps the linked macro', async () => {
    const state = await mount({ ...routedCheck(), macroUuid: 'Macro.adjust' });
    const option = state.root.querySelector('[data-dc-mode-option="dynamic"]');
    assert.ok(option.textContent.includes(ev('AdjustmentDynamicUnderDesc')));
    await state.act((root) => choose(root, 'data-dc-mode-option', 'dynamic'));
    assert.equal(state.value.dcMode, 'dynamic');
    assert.equal(state.value.macroUuid, 'Macro.adjust');
    assert.ok(state.root.querySelector('[data-dynamic-dc]').textContent.includes(ev('MacroHintUnder')));
  });

  it('adds a recipe tier that asks for its adjustment and keeps an off-list multiplier exact', async () => {
    const state = await mount({ ...routedCheck(), tiers: [] });
    assert.ok(state.root.querySelector('[data-tiers-empty]'));
    await state.act((root) => root.querySelector('[data-add-tier]').click());
    const row = () => state.root.querySelector('[data-tier-row]');
    assert.ok(row().querySelector('[data-tier-adjustment-missing]'));
    await state.act(() => typeFormatted(row().querySelector('[data-tier-adjustment]'), '0.7'));
    assert.equal(state.value.tiers[0].adjustment, 0.7);
    assert.equal(row().querySelector('[data-tier-adjustment]').value, '\u00d70.7');
  });

  it('pictures a roll-over character value at the high end with benefit offsets', async () => {
    const overAdd = evaluation({ direction: 'over' }, { adjustmentKind: 'add', baseAdjustment: -5 });
    const state = await mount(routedCheck(overAdd));
    assert.equal(
      state.root
        .querySelector('[data-outcome-row="extreme"] [data-outcome-dc]')
        .getAttribute('aria-label'),
      ev('OutcomeBenefit')
    );
    assert.equal(
      state.root.querySelector('[data-outcome-head] .is-threshold').textContent.trim(),
      ev('OutcomeBenefit'),
      'the column is named on screen'
    );
    assert.equal(
      state.root.querySelector('[data-outcome-band-scale]').textContent.trim(),
      ev('ScaleOverMeetSourced', {
        target: '50',
        source: `${IDRIN_55}, ${ev('ScaleSourceBase', { adjustment: '−5' })}`,
      })
    );
    assert.ok(!state.root.querySelector('[data-outcome-band-strip] [role="slider"]'));
  });

  it('keeps range controls on a fixed-type under check and draws its ranges read-only', async () => {
    const state = await mount({ ...routedCheck(evaluation({}, { source: 'fixed' })), type: 'fixed' });
    assert.ok(state.root.querySelector('[data-outcome-row="f1"] [data-outcome-start]'));
    assert.ok(!state.root.querySelector('[data-outcome-band-strip] [role="slider"]'));
    assert.deepEqual(bandList(state.root, 'data-outcome-band-strip'), [
      bandLine('Low', orUnder(50)),
      bandLine('High', orOver(51)),
    ]);
  });

  it('authors a gathering-style routed check with no recipe tiers', async () => {
    const underAdd = evaluation({}, { adjustmentKind: 'add', baseAdjustment: -2 });
    const state = await mount(routedCheck(underAdd), { showTiers: false });
    assert.ok(!state.root.querySelector('[data-routed-tiers]'));
    assert.equal(state.root.querySelector('[data-check-base-adjustment]').value, '\u22122');
    await state.act((root) => choose(root, 'data-check-direction-option', 'over'));
    assert.equal(state.value.evaluation.target.baseAdjustment, -2);
  });

  it('keeps a roll-over fixed check on its draggable strip and roll-over copy', async () => {
    const start = { ...routedCheck(normalizeCheckEvaluation()) };
    const state = await mount(start, {
      appliedModifiers: [
        { id: 'm1', name: 'Dex', icon: '' },
        { id: 'm2', name: 'Int', icon: '' },
      ],
    });
    const root = state.root;
    assert.ok(root.querySelector('[data-outcome-band-strip] [role="slider"]'), 'handles stay');
    assert.ok(root.querySelector('[data-outcome-band-strip-hint]'));
    assert.ok(!root.querySelector('[data-check-direction-note]'));
    assert.ok(!root.querySelector('[data-check-formula-target]'));
    assert.equal(
      root.querySelector('[data-outcome-row="extreme"] [data-outcome-dc]').getAttribute('aria-label'),
      rendered(`${CRAFTING}.OutcomeDc`)
    );
    assert.equal(
      root.querySelector('.manager-checks-formula-join').textContent.trim(),
      '+',
      'roll-over modifiers still join the dice'
    );
    assert.ok(!root.querySelector('[data-outcome-row="extreme"] .manager-checks-tier-unit'));
  });

  it('draws a count record read-only, as the runtime grades it, and keeps it on write', async () => {
    const count = { ...evaluation(), product: 'count' };
    const state = await mount(routedCheck(count));
    assert.ok(state.root.querySelector('[data-outcome-band-strip]'), 'the strip still draws');
    assert.ok(!state.root.querySelector('[data-outcome-band-strip] [role="slider"]'), 'no handles');
    // A count's rows edit Extra successes, never the kept target's multiplier.
    const extra = state.root.querySelector('[data-outcome-row="extreme"] [data-outcome-dc]');
    assert.equal(
      extra.getAttribute('aria-label'),
      rendered('FABRICATE.Admin.Manager.Checks.Count.Bands.ExtraSuccesses')
    );
    assert.ok(!state.root.querySelector('[data-outcome-row="extreme"] [data-outcome-adjustment]'));
    await state.act((root) => choose(root, 'data-check-direction-option', 'over'));
    assert.equal(state.value.evaluation.product, 'count', 'writes keep the authored product');
  });

  it('gives an absolute-range roll-under check no target and draws its ranges as authored', async () => {
    const state = await mount(
      { ...routedCheck(), type: 'fixed' },
      {
        resolutionMode: 'routedByCheck',
        previewCharacter: null,
        appliedModifiers: [{ id: 'm1', name: 'Rune lore', icon: '' }],
      }
    );
    assert.ok(!state.root.querySelector('[data-check-formula-target]'), 'no target chip');
    assert.ok(!state.root.querySelector('[data-check-formula-comparison]'));
    assert.deepEqual(bandList(state.root, 'data-outcome-band-strip'), [
      bandLine('Low', orUnder(50)),
      bandLine('High', orOver(51)),
    ]);
    assert.ok(!mentions(state.root.querySelector('[data-outcome-bands]').textContent, `${EV}.BandsNeedActor`));

    routedHarness.remount();
    const read = await mount({ ...routedCheck(), type: 'fixed' }, { resolutionMode: 'routedByCheck' });
    assert.ok(!read.root.querySelector('[data-outcome-band-scale]'), 'no target sentence for a chosen actor');
  });
});

describe('the simple editor draws an under target read-only', () => {
  useKeyedHarness(simpleHarness);
  afterEach(() => simpleHarness.remount());

  const simple = (evaluationRecord) => ({
    rollFormula: '1d20',
    dc: 12,
    thresholdMode: 'meet',
    dcMode: 'static',
    tiers: [],
    macroUuid: null,
    checkBreakage: { triggers: [] },
    evaluation: evaluationRecord,
  });

  it("offers a roll-under check's best trigger preset on face 1, through the editor", async () => {
    const state = await mountControlled(simpleHarness, simple(evaluation({}, { source: 'fixed' })));
    const labels = [...state.root.querySelectorAll('[data-rule-row-preset]')].map((button) =>
      button.textContent.trim()
    );
    const effect = (name) => rendered(`${PRESET}.PresetEffect${name}`);
    assert.deepEqual(
      labels,
      [
        rendered(`${PRESET}.PresetHigh`, { die: '1d20', face: '1', effect: effect('Success') }),
        rendered(`${PRESET}.PresetLow`, { die: '1d20', face: '20', effect: effect('Failure') }),
      ],
      'the editor passes its evaluation down'
    );
  });

  it('pictures an inclusive fixed under target and states it', async () => {
    const underFixed = evaluation({}, { source: 'fixed' });
    const state = await mountControlled(simpleHarness, simple(underFixed));
    assert.ok(!state.root.querySelector('[data-simple-band-strip] [role="slider"]'));
    assert.deepEqual(bandList(state.root, 'data-simple-band-strip'), [
      bandLine(PASS, orUnder(12)),
      bandLine(FAIL, orOver(13)),
    ]);
    assert.ok(!state.root.querySelector('[data-simple-band-strip-hint]'));
    assert.equal(
      state.root.querySelector('[data-simple-band-scale]').textContent.trim(),
      scaleUnder(12)
    );
    assert.equal(
      state.root.querySelector('[data-check-formula-target]').textContent.trim(),
      ev('TargetChip', { dc: '12' })
    );
  });

  it('authors a salvage-style character value with no DC source and no recipe tiers', async () => {
    const underAdd = evaluation({}, { adjustmentKind: 'add', expression: '14', baseAdjustment: null });
    const state = await mountControlled(simpleHarness, simple(underAdd), {
      showDcSource: false,
      previewCharacter: null,
    });
    assert.ok(!state.root.querySelector('[data-dc-mode-option]'), 'no DC source chooser');
    assert.ok(!state.root.querySelector('[data-static-dc]'), 'no recipe tiers');
    await state.act((root) =>
      typeFormatted(root.querySelector('[data-check-base-adjustment]'), '\u22122')
    );
    assert.equal(state.value.evaluation.target.baseAdjustment, -2);
    assert.deepEqual(bandList(state.root, 'data-simple-band-strip'), [
      bandLine(PASS, orUnder(12)),
      bandLine(FAIL, orOver(13)),
    ]);
    assert.equal(
      state.root.querySelector('[data-simple-band-scale]').textContent.trim(),
      scaleUnder(12)
    );
  });

  it('keeps the roll-over fixed strip draggable', async () => {
    const state = await mountControlled(simpleHarness, simple(normalizeCheckEvaluation()));
    assert.ok(state.root.querySelector('[data-simple-band-strip] [role="slider"]'));
    assert.ok(state.root.querySelector('[data-simple-band-strip-hint]'));
  });

  /** Every inactive field populated and every resettable field off its default. */
  const kept = (evaluationRecord) => ({
    ...simple(evaluationRecord),
    ...KEPT_FIELDS,
    tiers: [SIMPLE_TIER],
    offerSituationalBonus: true,
  });

  it('switches direction, source and kind and back without touching anything else', async () => {
    const start = kept(BASE_HALF);
    const state = await mountControlled(simpleHarness, start, { previewCharacter: IDRIN });
    for (const [attr, away, back] of [
      ['data-check-direction-option', 'over', 'under'],
      ['data-check-target-source-option', 'fixed', 'attribute'],
      ['data-check-adjustment-kind-option', 'add', 'multiply'],
    ]) {
      await state.act((root) => choose(root, attr, away));
      await state.act((root) => choose(root, attr, back));
      assert.deepEqual(state.value, start, `${attr} round trip`);
    }
  });

  it('edits recipe-tier adjustments and reads the character for the Preview-as actor', async () => {
    const underAdd = evaluation({}, { adjustmentKind: 'add' });
    const state = await mountControlled(simpleHarness, kept(underAdd), { previewCharacter: IDRIN });
    assert.equal(state.root.querySelector('[data-tier-row="t"] [data-tier-adjustment]').value, '−2');
    assert.equal(readingOf(state.root).textContent, `= ${CRAFT}`);
    assert.ok(!state.root.querySelector('[data-check-target-resolution]'), 'and no line beside it');
  });

  it('draws the previewed record: its DC under a fixed target, its adjustment under a character value', async () => {
    const underFixed = evaluation({}, { source: 'fixed' });
    const fixed = await mountControlled(simpleHarness, { ...kept(underFixed), thresholdMode: 'meet' }, {
      previewRecordId: 't',
    });
    assert.equal(fixed.root.querySelector('[data-simple-band-scale]').textContent.trim(), scaleUnder(9));
    simpleHarness.remount();
    const underAdd = evaluation({}, { adjustmentKind: 'add' });
    const read = await mountControlled(simpleHarness, { ...kept(underAdd), thresholdMode: 'meet' }, {
      previewRecordId: 't',
      previewCharacter: IDRIN,
    });
    assert.equal(
      read.root.querySelector('[data-simple-band-scale]').textContent.trim(),
      scaleUnder(CRAFT + SIMPLE_TIER.adjustment, `${IDRIN_55}, ${SIMPLE_TIER.name} −${Math.abs(SIMPLE_TIER.adjustment)}`)
    );
  });

  it('carries strictness to the strip, its sentence and the inset', async () => {
    const underFixed = evaluation({}, { source: 'fixed' });
    const state = await mountControlled(simpleHarness, simple(underFixed));
    await state.act((root) => choose(root, 'data-threshold-mode-option', 'exceed'));
    assert.deepEqual(bandList(state.root, 'data-simple-band-strip'), [
      bandLine(PASS, orUnder(11)),
      bandLine(FAIL, orOver(12)),
    ]);
    assert.equal(
      state.root.querySelector('[data-simple-band-scale]').textContent.trim(),
      scaleUnder(12, '', ev('CmpExceed'))
    );
    assert.equal(
      state.root.querySelector('[data-check-formula-comparison]').textContent.trim(),
      ev('CmpExceed')
    );
  });

  it('writes the situational-bonus offer', async () => {
    const state = await mountControlled(simpleHarness, kept(BASE_HALF));
    const toggle = () => state.root.querySelector('[data-check-offer-situational-bonus]');
    await state.act(() => toggle().click());
    assert.equal(state.value.offerSituationalBonus, false);
    assert.equal(toggle().getAttribute('aria-pressed'), 'false');
  });

  it('keeps every read-only band on its track when the target leaves the DC window', async () => {
    const underAdd = evaluation({}, { adjustmentKind: 'add' });
    const state = await mountControlled(simpleHarness, simple(underAdd), { previewCharacter: IDRIN });
    const bands = [...state.root.querySelectorAll('[data-simple-band-strip] [data-band-strip-band]')];
    assert.equal(bands.length, 2);
    for (const band of bands) {
      const style = band.getAttribute('style');
      const left = Number(/left:\s*(-?[\d.]+)%/.exec(style)[1]);
      const width = Number(/width:\s*(-?[\d.]+)%/.exec(style)[1]);
      assert.ok(left >= 0 && left + width <= 100.0001, `${band.dataset.bandStripBand}: ${style}`);
    }
  });
});

describe('a progressive check offers the axis and prompt group but no Difficulty editor', () => {
  useKeyedHarness(progressiveHarness);
  afterEach(() => progressiveHarness.remount());

  it('switches direction and back, keeping the inactive target data', async () => {
    const start = {
      awardMode: 'equal',
      rollFormula: '1d20',
      checkBreakage: { triggers: [] },
      evaluation: evaluation({ direction: 'over' }, { baseAdjustment: -2 }),
    };
    const state = await mountControlled(progressiveHarness, start);
    assert.ok(state.root.querySelector('[data-check-direction]'));
    assert.ok(state.root.querySelector('[data-check-prompt-options]'));
    assert.ok(!state.root.querySelector('[data-check-difficulty-card]'), 'no inert Difficulty editor');
    await state.act((root) => choose(root, 'data-check-direction-option', 'under'));
    await state.act((root) => choose(root, 'data-check-direction-option', 'over'));
    assert.deepEqual(state.value, start);
  });

  it('warns that the runtime refuses a roll-under progressive check, and drops the under note', async () => {
    const start = {
      awardMode: 'equal',
      rollFormula: '1d20',
      checkBreakage: { triggers: [] },
      evaluation: evaluation({ direction: 'over' }),
    };
    const state = await mountControlled(progressiveHarness, start);
    assert.ok(!state.root.querySelector('[data-check-progressive-refusal]'));
    await state.act((root) => choose(root, 'data-check-direction-option', 'under'));
    const notice = state.root.querySelector('[data-check-progressive-refusal]');
    assert.equal(notice?.dataset.noticeTone, 'warning');
    assert.equal(
      notice.textContent.trim(),
      refusal('ProgressiveUnder')
    );
    assert.ok(!state.root.querySelector('[data-check-direction-note]'));
  });

  it('writes the situational-bonus offer', async () => {
    const state = await mountControlled(progressiveHarness, {
      awardMode: 'equal',
      rollFormula: '1d20',
      checkBreakage: { triggers: [] },
      offerSituationalBonus: true,
    });
    const toggle = () => state.root.querySelector('[data-check-offer-situational-bonus]');
    await state.act(() => toggle().click());
    assert.equal(state.value.offerSituationalBonus, false);
    assert.equal(toggle().getAttribute('aria-pressed'), 'false');
  });
});
