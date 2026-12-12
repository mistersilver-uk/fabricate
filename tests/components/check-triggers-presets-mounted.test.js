/**
 * The trigger list's common-trigger presets, through the rendered control: each preset authors a
 * trigger when clicked, follows the check direction, and a counting check offers its pool presets.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  CHECK_TRIGGERS_HARNESS,
  CONDITION_TYPE,
  DICE_GROUP,
  ROUTED_TIERS,
  expandTrigger,
  rollTotalTrigger,
  triggerBlock,
} from '../helpers/checkTriggersFixtures.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import {
  chooseSelectOption,
  selectOptionLabels,
  selectTriggerText,
} from '../helpers/select-control.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-check-trigger-presets-',
  ...CHECK_TRIGGERS_HARNESS,
});
const BREAKAGE = 'FABRICATE.Admin.Manager.Checks.Breakage';
const COUNT_TRIGGERS = 'FABRICATE.Admin.Manager.Checks.Count.Triggers';
let restoreI18n;

/** A formula preset's label: its side's sentence on `1d20`, naming the face and the effect. */
const preset = (side, face, effect) =>
  rendered(`${BREAKAGE}.Preset${side}`, {
    die: '1d20',
    face,
    effect: localized(`${BREAKAGE}.PresetEffect${effect}`),
  });
/** A pool preset's label, its effect from `effectKey`; `face` null for a preset that names none. */
const poolPreset = (name, effectKey, face) =>
  rendered(`${COUNT_TRIGGERS}.Preset${name}`, {
    effect: localized(effectKey),
    ...(face && { face }),
  });
const STEP_UP = `${BREAKAGE}.PresetEffectStepUp`;
const STEP_DOWN = `${BREAKAGE}.PresetEffectStepDown`;
const FAILURE = `${BREAKAGE}.PresetEffectFailure`;

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

// ── The common-trigger presets, through the rendered control ──────────────
describe('the common-trigger presets author a trigger when CLICKED', () => {
  it('renders a preset button per offered preset for a routed check', async () => {
    const root = await harness.mount({
      value: triggerBlock([]),
      rollFormula: '1d20',
      kind: 'routed',
      outcomeOptions: ROUTED_TIERS,
      showBreakTools: false,
    });
    const buttons = [
      ...root.querySelectorAll(':scope [data-check-trigger-presets] [data-rule-row-preset]'),
    ];
    assert.equal(buttons.length, 2, 'both presets render, inside the presets card');
    assert.equal(buttons[0].tagName, 'BUTTON', 'the preset is a real button');
    assert.equal(buttons[0].disabled, false, 'and it is not disabled');
  });

  it('CLICKING a preset emits a fully authored trigger', async () => {
    const emitted = [];
    const root = await harness.mount({
      value: triggerBlock([]),
      rollFormula: '1d20',
      kind: 'routed',
      outcomeOptions: ROUTED_TIERS,
      showBreakTools: false,
      onChange: (next) => {
        emitted.push(next);
      },
    });

    root.querySelector('[data-rule-row-preset="high"]').click();
    assert.equal(emitted.length, 1, 'the click reached the handler');
    const trigger = emitted.at(-1).triggers.at(-1);
    assert.deepEqual(trigger.condition, {
      type: 'diceGroup',
      groupId: 0,
      aggregate: 'anyDie',
      operator: '==',
      value: 20,
    });
    assert.deepEqual(trigger.tierStep, { mode: 'up', steps: 1, tierId: null });
    assert.ok(trigger.id, 'it carries a real id');
  });

  it('APPENDS to the existing list rather than replacing it', async () => {
    const emitted = [];
    const root = await harness.mount({
      value: triggerBlock([rollTotalTrigger]),
      rollFormula: '1d20',
      kind: 'routed',
      outcomeOptions: ROUTED_TIERS,
      showBreakTools: false,
      onChange: (next) => {
        emitted.push(next);
      },
    });
    root.querySelector('[data-rule-row-preset="low"]').click();
    assert.deepEqual(
      emitted.at(-1).triggers.map((entry) => entry.id.slice(0, 2)),
      ['t1', emitted.at(-1).triggers.at(-1).id.slice(0, 2)],
      'the authored trigger survives'
    );
    assert.equal(emitted.at(-1).triggers.length, 2);
  });

  it('offers no preset row at all when the formula rolls no dice', async () => {
    const root = await harness.mount({
      value: triggerBlock([]),
      rollFormula: '@abilities.int.mod',
      kind: 'routed',
      outcomeOptions: ROUTED_TIERS,
      showBreakTools: false,
    });
    assert.ok(root.querySelector('[data-check-trigger-presets]') === null);
  });
});

// ── Preset polarity through the rendered control ──────────────────────
describe('the common-trigger presets follow the check direction', () => {
  const UNDER = { product: 'sum', direction: 'under' };
  const OVER = { product: 'sum', direction: 'over' };
  const naturalOne = {
    id: 'n1',
    condition: { type: 'diceGroup', groupId: 0, aggregate: 'anyDie', operator: '==', value: 20 },
    outcome: 'none',
    breakTools: false,
    tierStep: { mode: 'up', steps: 1, tierId: null },
  };

  it('a roll-under check labels and authors its best preset on face 1', async () => {
    const emitted = [];
    const root = await harness.mount({
      value: triggerBlock([]),
      rollFormula: '1d20',
      kind: 'routed',
      outcomeOptions: ROUTED_TIERS,
      evaluation: UNDER,
      onChange: (next) => {
        emitted.push(next);
      },
    });
    const labels = [...root.querySelectorAll('[data-rule-row-preset]')].map((button) =>
      button.textContent.trim()
    );
    assert.deepEqual(labels, [preset('High', '1', 'StepUp'), preset('Low', '20', 'StepDown')]);
    root.querySelector('[data-rule-row-preset="high"]').click();
    const best = emitted.at(-1).triggers.at(-1);
    assert.equal(best.condition.value, 1, 'the best face under is 1');
    assert.deepEqual(best.tierStep, { mode: 'up', steps: 1, tierId: null });
    root.querySelector('[data-rule-row-preset="low"]').click();
    assert.equal(emitted.at(-1).triggers.at(-1).condition.value, 20, 'the worst face is 20');
  });

  it('a roll-high check keeps the legacy labels', async () => {
    const root = await harness.mount({
      value: triggerBlock([]),
      rollFormula: '1d20',
      kind: 'simple',
      evaluation: OVER,
    });
    const labels = [...root.querySelectorAll('[data-rule-row-preset]')].map((button) =>
      button.textContent.trim()
    );
    assert.deepEqual(labels, [preset('High', '20', 'Success'), preset('Low', '1', 'Failure')]);
  });

  it('switching the direction rewrites no existing trigger and relabels only the presets', async () => {
    const emitted = [];
    const root = await harness.mount({
      value: triggerBlock([naturalOne]),
      rollFormula: '1d20',
      kind: 'routed',
      outcomeOptions: ROUTED_TIERS,
      evaluation: OVER,
      onChange: (next) => {
        emitted.push(next);
      },
    });
    await harness.setProps({ evaluation: UNDER });
    assert.equal(emitted.length, 0, 'an evaluation change emits nothing');
    assert.equal(naturalOne.condition.value, 20, 'the authored face is untouched');
    assert.equal(
      root.querySelector('[data-rule-row-preset="high"]').textContent.trim(),
      preset('High', '1', 'StepUp'),
      'only the offered preset changes'
    );
    root.querySelector('[data-rule-row-preset="high"]').click();
    assert.deepEqual(
      emitted.at(-1).triggers.map((trigger) => trigger.condition.value),
      [20, 1],
      'a new preset appends after the kept trigger'
    );
  });
});

// ── A counting check's triggers ──────────────────────────────────────
describe('a counting check triggers on its pool and its net successes', () => {
  const cancelling = (enabled) => ({
    product: 'count',
    direction: 'over',
    pool: { die: 10, cancel: { enabled, faces: { kind: 'worst', value: null } } },
  });
  const COUNT = cancelling(true);
  const presetLabels = (root) =>
    [...root.querySelectorAll('[data-rule-row-preset]')].map((button) => button.textContent.trim());
  const ROUTED_COUNT_LABELS = [
    poolPreset('Best', STEP_UP, '10'),
    poolPreset('Worst', STEP_DOWN, '1'),
    poolPreset('Botch', `${COUNT_TRIGGERS}.EffectLowestTier`, null),
  ];
  const UNDER_ZERO = { comparison: localized(`${BREAKAGE}.OpUnder`), value: '0' };
  const NET_UNDER_ZERO = rendered(`${COUNT_TRIGGERS}.SummaryNetSuccesses`, UNDER_ZERO);
  const titleOf = (root, id) =>
    root.querySelector(`:scope [data-trigger="${id}"] [data-rule-row-title]`).textContent.trim();

  async function mountCount({
    rollFormula = '',
    kind = 'routed',
    evaluation = COUNT,
    ...props
  } = {}) {
    const emitted = [];
    const root = await harness.mount({
      value: triggerBlock([]),
      rollFormula,
      kind,
      outcomeOptions: ROUTED_TIERS,
      lowestTierId: 'tier-a',
      evaluation,
      onChange: (next) => {
        emitted.push(next);
      },
      ...props,
    });
    const click = async (presetId) => {
      root.querySelector(`[data-rule-row-preset="${presetId}"]`).click();
      await harness.setProps({ value: emitted.at(-1) });
      return emitted.at(-1).triggers.at(-1);
    };
    return { root, emitted, click };
  }

  it('offers the pool presets with no formula at all', async () => {
    const { root } = await mountCount({ rollFormula: '' });
    assert.deepEqual(presetLabels(root), ROUTED_COUNT_LABELS);
  });

  it('never offers a preset on the retained formula, whose d20 the pool does not roll', async () => {
    const { root, click } = await mountCount({ rollFormula: '1d20 + 5' });
    assert.deepEqual(presetLabels(root), ROUTED_COUNT_LABELS);
    const best = await click('high');
    assert.deepEqual(best.condition, {
      type: 'diceGroup',
      groupId: 0,
      aggregate: 'anyDie',
      operator: '==',
      value: 10,
    });
    assert.deepEqual(
      selectOptionLabels(root, `[data-trigger="${best.id}"] ${DICE_GROUP}`),
      ['d10'],
      'the Dice group subject offers the pool alone'
    );
    assert.equal(
      titleOf(root, best.id),
      rendered(`${BREAKAGE}.SummaryDiceGroup`, {
        aggregate: localized(`${BREAKAGE}.SummaryAnyDie`),
        comparison: localized(`${BREAKAGE}.OpExactly`),
        die: 'd10',
        value: '10',
      })
    );
  });

  it('adds the Botch preset, which reads as net successes and sends the roll to the lowest tier', async () => {
    const { root, emitted, click } = await mountCount({ rollFormula: '1d20 + 5' });
    const botch = await click('botch');
    assert.deepEqual(botch.condition, { type: 'rollTotal', operator: '<', value: 0 });
    assert.deepEqual(botch.tierStep, { mode: 'target', steps: 1, tierId: 'tier-a' });
    const when = `[data-trigger="${botch.id}"] ${CONDITION_TYPE}`;
    const netSuccesses = localized(`${COUNT_TRIGGERS}.TypeNetSuccesses`);
    assert.equal(selectTriggerText(root, when), netSuccesses);
    assert.deepEqual(selectOptionLabels(root, when), [
      netSuccesses,
      localized(`${BREAKAGE}.TypeDiceGroup`),
      localized(`${BREAKAGE}.TypeOutcomeTier`),
    ]);
    assert.equal(titleOf(root, botch.id), NET_UNDER_ZERO);
    assert.equal(
      root
        .querySelector(`:scope [data-trigger="${botch.id}"] [data-rule-row-quote] span`)
        .textContent.trim(),
      rendered(`${BREAKAGE}.SummarySentence`, {
        condition: rendered(`${COUNT_TRIGGERS}.SummaryNetSuccessesInSentence`, UNDER_ZERO),
        effect: rendered(`${BREAKAGE}.SummaryStepTarget`, { tier: ROUTED_TIERS[0].name }),
      })
    );
    chooseSelectOption(root, when, 'diceGroup');
    assert.equal(emitted.at(-1).triggers.at(-1).condition.groupId, 0, 'the pool is group 0');
  });

  it('a simple count check fails on its worst face, with Botch only while cancelling', async () => {
    const { root, click } = await mountCount({ kind: 'simple', evaluation: cancelling(false) });
    assert.deepEqual(presetLabels(root), [poolPreset('Worst', FAILURE, '1')]);
    const worst = await click('low');
    assert.deepEqual(worst.condition, {
      type: 'diceGroup',
      groupId: 0,
      aggregate: 'allDice',
      operator: '==',
      value: 1,
    });
    assert.equal(worst.outcome, 'failure');
    await harness.setProps({ evaluation: COUNT });
    assert.deepEqual(presetLabels(root), [
      poolPreset('Worst', FAILURE, '1'),
      poolPreset('Botch', FAILURE, null),
    ]);
    const botch = await click('botch');
    assert.equal(botch.outcome, 'failure');
    assert.equal(titleOf(root, botch.id), NET_UNDER_ZERO);
  });

  it('a summing check keeps its roll total and formula presets', async () => {
    const { root } = await mountCount({
      rollFormula: '1d20 + 5',
      evaluation: { product: 'sum', direction: 'over', pool: COUNT.pool },
      value: triggerBlock([rollTotalTrigger]),
    });
    assert.deepEqual(presetLabels(root), [
      preset('High', '20', 'StepUp'),
      preset('Low', '1', 'StepDown'),
    ]);
    expandTrigger(root, 't1');
    assert.equal(
      selectTriggerText(root, `[data-trigger="t1"] ${CONDITION_TYPE}`),
      localized(`${BREAKAGE}.TypeRollTotal`)
    );
    assert.equal(
      titleOf(root, 't1'),
      rendered(`${BREAKAGE}.SummaryRollTotal`, {
        comparison: localized(`${BREAKAGE}.OpAtMost`),
        value: String(rollTotalTrigger.condition.value),
      })
    );
  });
});
