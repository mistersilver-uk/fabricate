/**
 * Gathering's half of the Triggers tab, pure: every world effect is named in the row's sentence
 * by its own key, a world-only trigger gets a short chip, the presets read the die and its
 * direction, the margin and applied-modifier kinds say why they are off, and a held preview roll
 * fires exactly the triggers its result matches.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runFormulaRouted } from '../src/systems/checkRoll.js';
import {
  conditionTypesFor,
  gatheringConditionTypes,
  localizedOptions,
} from '../src/ui/svelte/apps/manager/checks/checksSelectOptions.js';
import {
  summariseCondition,
  summariseEffect,
  summariseHeadline,
} from '../src/ui/svelte/apps/manager/checks/checkTriggerSummary.js';
import { previewFiredIds } from '../src/ui/svelte/apps/manager/checks/gathering/gatheringPreviewFired.js';
import {
  badFaces,
  gatheringTriggerPresets,
} from '../src/ui/svelte/apps/manager/checks/gathering/gatheringTriggerPresets.js';

const BREAKAGE = 'FABRICATE.Admin.Manager.Checks.Breakage.';
const keys = (clauses) => clauses.map((clause) => clause.key.slice(BREAKAGE.length));
const base = {
  id: 't',
  condition: { type: 'rollTotal', operator: '>=', value: 1 },
  outcome: 'none',
};

import { stubRoll } from './helpers/gathering.js';

describe('summariseEffect names every gathering effect', () => {
  it('keys each world effect and never says nothing changes beside one', () => {
    const cases = [
      [{ forceEventId: 'wolves' }, ['SummaryForceEvent']],
      [{ stamina: { mode: 'refundAll' } }, ['SummaryRefundAll']],
      [{ stamina: { mode: 'change', amount: 3 } }, ['SummarySpendsMore']],
      [{ stamina: { mode: 'change', amount: -2 } }, ['SummaryReturns']],
      [{ depletesNode: true }, ['SummaryUsesNode']],
      [{ dropChanceShift: 20 }, ['SummaryShiftUp']],
      [{ dropChanceShift: -5 }, ['SummaryShiftDown']],
    ];
    for (const [effects, expected] of cases) {
      assert.deepEqual(keys(summariseEffect({ ...base, ...effects })), expected);
    }
    assert.deepEqual(keys(summariseEffect(base)), ['SummaryNoEffect']);
  });

  it('states amounts without a sign, and names the event or says it is missing', () => {
    const [returns] = summariseEffect({ ...base, stamina: { mode: 'change', amount: -2 } });
    assert.equal(returns.data.amount, '2');
    const [shift] = summariseEffect({ ...base, dropChanceShift: -5 });
    assert.equal(shift.data.points, '5');
    const named = summariseEffect(
      { ...base, forceEventId: 'wolves' },
      { eventNames: { wolves: 'Wolf Pack' } }
    );
    assert.equal(named[0].data.event, 'Wolf Pack');
    const [missing] = summariseEffect({ ...base, forceEventId: 'gone' });
    assert.equal(missing.data.event.key, `${BREAKAGE}SummaryEventMissing`);
  });

  it('joins a forced outcome and every world effect in reading order', () => {
    const trigger = {
      ...base,
      outcome: 'failure',
      forceEventId: 'e',
      stamina: { mode: 'refundAll' },
      depletesNode: true,
    };
    assert.deepEqual(keys(summariseEffect(trigger)), [
      'SummaryForceFailure',
      'SummaryForceEvent',
      'SummaryRefundAll',
      'SummaryUsesNode',
    ]);
  });
});

describe('summariseHeadline gives a world-only trigger a chip', () => {
  it('picks the shift, then the event, the node and the stamina', () => {
    const chip = (effects) =>
      summariseHeadline({ ...base, ...effects }).chip?.key.slice(BREAKAGE.length);
    assert.equal(chip({ dropChanceShift: 20, forceEventId: 'e' }), 'ChipShiftUp');
    assert.equal(chip({ dropChanceShift: -20 }), 'ChipShiftDown');
    assert.equal(chip({ forceEventId: 'e', depletesNode: true }), 'ChipForcesEvent');
    assert.equal(chip({ depletesNode: true, stamina: { mode: 'refundAll' } }), 'ChipUsesNode');
    assert.equal(chip({ stamina: { mode: 'refundAll' } }), 'ChipRefunds');
    assert.equal(chip({ stamina: { mode: 'change', amount: -1 } }), 'ChipRefunds');
    assert.equal(chip({ stamina: { mode: 'change', amount: 1 } }), 'ChipCostsMore');
    assert.equal(chip({}), undefined);
  });

  it('keeps a forced outcome ahead of any world effect', () => {
    const head = summariseHeadline({ ...base, outcome: 'failure', depletesNode: true });
    assert.equal(head.chip.key, `${BREAKAGE}ChipForceFailure`);
  });
});

describe('summariseCondition reads the d100 face', () => {
  it('keys the standalone and mid-sentence forms', () => {
    const condition = { type: 'd100Face', operator: '==', value: 100 };
    assert.equal(summariseCondition(condition).key, `${BREAKAGE}SummaryD100Face`);
    assert.equal(
      summariseCondition(condition, { inSentence: true }).key,
      `${BREAKAGE}SummaryD100FaceInSentence`
    );
    assert.equal(summariseCondition(condition).data.value, '100');
  });
});

describe('gatheringConditionTypes', () => {
  const values = (options) => options.map((option) => option.value);
  const disabled = (options) =>
    Object.fromEntries(
      options
        .filter((option) => option.disabled)
        .map((option) => [option.value, option.disabledKey])
    );

  it('adds the margin and the applied modifier after the shared kinds, and d100 its face', () => {
    assert.deepEqual(values(gatheringConditionTypes('simple')).slice(-2), [
      'margin',
      'appliedModifier',
    ]);
    assert.deepEqual(values(gatheringConditionTypes('progressive')).slice(-1), ['appliedModifier']);
    assert.ok(!values(gatheringConditionTypes('progressive')).includes('margin'));
    assert.deepEqual(values(gatheringConditionTypes('d100')), ['d100Face']);
  });

  it('disables the margin on fixed bands and both under count evaluation, each with its reason', () => {
    assert.deepEqual(disabled(gatheringConditionTypes('routed', { fixedBands: true })), {
      margin: `${BREAKAGE}TypeMarginFixedBands`,
    });
    assert.deepEqual(disabled(gatheringConditionTypes('routed', { counting: true })), {
      margin: `${BREAKAGE}TypeCountNoTotal`,
      appliedModifier: `${BREAKAGE}TypeCountNoTotal`,
    });
    assert.deepEqual(disabled(gatheringConditionTypes('simple')), {});
    const fixed = gatheringConditionTypes('routed', { fixedBands: true });
    assert.equal(
      fixed.find((option) => option.value === 'margin').hintKey,
      undefined,
      'the reason replaces the help'
    );
    assert.ok(
      fixed.find((option) => option.value === 'appliedModifier').hintKey,
      'an open kind keeps its help'
    );
  });
});

describe('the condition lists around gathering', () => {
  const values = (options) => options.map((option) => option.value);

  it("keeps crafting and salvage's own lists exactly, with no gathering kind", () => {
    assert.deepEqual(values(conditionTypesFor('simple')), ['rollTotal', 'diceGroup']);
    assert.deepEqual(values(conditionTypesFor('routed')), [
      'rollTotal',
      'diceGroup',
      'outcomeTier',
    ]);
    assert.deepEqual(values(conditionTypesFor('progressive')), [
      'rollTotal',
      'progressiveValue',
      'diceGroup',
    ]);
    assert.deepEqual(values(conditionTypesFor('simple', { counting: true }))[1], 'diceGroup');
    assert.equal(values(conditionTypesFor('simple', { counting: true })).length, 2);
  });

  it("puts a disabled kind's reason on its option's second line, and an open kind's help", () => {
    const text = (key) => `<${key}>`;
    const hints = (options) =>
      Object.fromEntries(
        localizedOptions(options, text).map((option) => [option.value, option.hint])
      );
    const fixed = hints(gatheringConditionTypes('routed', { fixedBands: true }));
    assert.equal(fixed.margin, `<${BREAKAGE}TypeMarginFixedBands>`);
    assert.equal(fixed.appliedModifier, `<${BREAKAGE}TypeAppliedModifierHint>`);
    const counted = hints(gatheringConditionTypes('simple', { counting: true }));
    assert.equal(counted.margin, `<${BREAKAGE}TypeCountNoTotal>`);
  });
});

describe('gatheringTriggerPresets', () => {
  const NO_STEP = { mode: 'none', steps: 1, tierId: null };
  let n = 0;
  const newId = () => `id-${++n}`;
  const d20 = [{ groupId: 0, label: '1d20', sides: 20 }];
  const d12 = [{ groupId: 0, label: '1d12', sides: 12 }];
  const ids = (presets) => presets.map((preset) => preset.id);
  const built = (presets, id) => presets.find((preset) => preset.id === id).build();

  it('reads the die: a d12 bad roll is its worst two faces, a d20 natural success its 20', () => {
    assert.equal(badFaces(12), 2);
    assert.equal(badFaces(4), 1);
    const twelve = gatheringTriggerPresets({ slot: 'simple', diceGroups: d12, newId });
    assert.deepEqual(built(twelve, 'bad-node').condition, {
      type: 'diceGroup',
      groupId: 0,
      aggregate: 'anyDie',
      operator: '<=',
      value: 2,
    });
    const twenty = gatheringTriggerPresets({ slot: 'simple', diceGroups: d20, newId });
    assert.equal(built(twenty, 'natural-success').condition.value, 20);
    assert.equal(twenty.find((preset) => preset.id === 'natural-success').data.face, '20');
  });

  it('turns the faces over for a roll-under check', () => {
    const under = gatheringTriggerPresets({
      slot: 'simple',
      diceGroups: d20,
      evaluation: { direction: 'under' },
      newId,
    });
    assert.equal(built(under, 'natural-success').condition.value, 1);
    assert.equal(built(under, 'natural-fail').condition.value, 20);
    assert.deepEqual(
      [built(under, 'bad-node').condition.operator, built(under, 'bad-node').condition.value],
      ['>=', 19]
    );
  });

  it('offers the tools preset under check-driven breakage only, and the event one with an event', () => {
    const plain = ids(gatheringTriggerPresets({ slot: 'routed', diceGroups: d20, newId }));
    assert.ok(!plain.includes('bad-tools') && !plain.includes('bad-event'));
    const full = gatheringTriggerPresets({
      slot: 'routed',
      diceGroups: d20,
      checkDriven: true,
      eventId: 'e',
      newId,
    });
    assert.ok(ids(full).includes('bad-tools'));
    assert.equal(built(full, 'bad-tools').breakTools, true);
    assert.equal(built(full, 'bad-event').forceEventId, 'e');
  });

  it('builds a fresh, ordinary trigger each time', () => {
    const [preset] = gatheringTriggerPresets({ slot: 'simple', diceGroups: d20, newId });
    const first = preset.build();
    assert.notEqual(first.id, preset.build().id);
    assert.deepEqual(first.tierStep, { mode: 'none', steps: 1, tierId: null });
    assert.equal(first.breakTools, false);
  });

  it('offers d100 its own faces, and Natural 1 fails only while the failure rule does not', () => {
    const d100 = gatheringTriggerPresets({ slot: 'd100', newId });
    assert.deepEqual(ids(d100), ['d100-natural-1', 'd100-refund', 'bad-node']);
    assert.deepEqual(built(d100, 'd100-refund').condition, {
      type: 'd100Face',
      operator: '==',
      value: 100,
    });
    assert.deepEqual(built(d100, 'bad-node').condition, {
      type: 'd100Face',
      operator: '<=',
      value: 10,
    });
    for (const failureRule of ['natural1', 'threshold']) {
      const offered = ids(gatheringTriggerPresets({ slot: 'd100', failureRule, newId }));
      assert.ok(!offered.includes('d100-natural-1'), `${failureRule} already fails a 1`);
    }
  });

  it('builds each preset as a whole trigger', () => {
    const fixed = () => 'p';
    const ordinary = { id: 'p', outcome: 'none', breakTools: false, tierStep: NO_STEP };
    const die = (operator, value) => ({
      type: 'diceGroup',
      groupId: 0,
      aggregate: 'anyDie',
      operator,
      value,
    });
    const face = (operator, value) => ({ type: 'd100Face', operator, value });
    const builds = (args) =>
      Object.fromEntries(
        gatheringTriggerPresets({ ...args, newId: fixed }).map((p) => [p.id, p.build()])
      );
    assert.deepEqual(builds({ slot: 'simple', diceGroups: d20, checkDriven: true, eventId: 'e' }), {
      'natural-fail': { ...ordinary, condition: die('==', 1), outcome: 'failure' },
      'natural-success': { ...ordinary, condition: die('==', 20), outcome: 'success' },
      'bad-node': { ...ordinary, condition: die('<=', 2), depletesNode: true },
      'bad-event': { ...ordinary, condition: die('<=', 2), forceEventId: 'e' },
      'bad-tools': { ...ordinary, condition: die('<=', 2), breakTools: true },
    });
    assert.deepEqual(builds({ slot: 'd100' }), {
      'd100-natural-1': { ...ordinary, condition: face('==', 1), outcome: 'failure' },
      'd100-refund': { ...ordinary, condition: face('==', 100), stamina: { mode: 'refundAll' } },
      'bad-node': { ...ordinary, condition: face('<=', 10), depletesNode: true },
    });
  });

  it("names a Progressive check's natural success by what it awards", () => {
    const key = (slot) =>
      gatheringTriggerPresets({ slot, diceGroups: d20, newId }).find(
        (p) => p.id === 'natural-success'
      ).key;
    assert.equal(key('simple'), 'FABRICATE.Admin.Manager.Checks.Gathering.Presets.NaturalSucceeds');
    assert.equal(
      key('progressive'),
      'FABRICATE.Admin.Manager.Checks.Gathering.Presets.NaturalAwardsAll'
    );
  });

  it('offers nothing for a counting check or a roll with no die', () => {
    assert.deepEqual(
      gatheringTriggerPresets({
        slot: 'simple',
        diceGroups: d20,
        evaluation: { product: 'count' },
        newId,
      }),
      []
    );
    assert.deepEqual(gatheringTriggerPresets({ slot: 'simple', diceGroups: [], newId }), []);
  });
});

describe('previewFiredIds', () => {
  const trigger = (id, condition) => ({ id, condition });
  const triggers = [
    trigger('total', { type: 'rollTotal', operator: '>=', value: 15 }),
    trigger('margin', { type: 'margin', operator: '>=', value: 3 }),
    trigger('modifier', { type: 'appliedModifier', operator: '>=', value: 0 }),
  ];
  const result = { data: { total: 18, margin: 3, diceGroups: [] } };

  it('fires what the held result matches, the margin included where a DC grades the roll', () => {
    assert.deepEqual(previewFiredIds(triggers, result, { slot: 'simple' }), ['total', 'margin']);
  });

  it('reads a relative Routed margin from the DC, as the engine does, not the tier reached', async () => {
    // 18 against DC 15 lands on a tier whose target is 10: the engine's margin is 3, not 8.
    stubRoll(18, [{ number: 1, faces: 20, total: 18, results: [{ result: 18 }] }]);
    const tiers = [{ id: 'fair', name: 'Fair', success: true, dc: -5 }];
    const result = await runFormulaRouted({
      formula: '1d20',
      dc: 15,
      thresholdMode: 'meet',
      type: 'relative',
      relativeOutcomes: tiers,
      triggers: [],
    });
    assert.equal(result.data.margin, 8, 'the runner reports the tier margin');
    const margin = (value) => trigger(`m${value}`, { type: 'margin', operator: '==', value });
    const fired = previewFiredIds([margin(3), margin(8)], result, { slot: 'routed' });
    assert.deepEqual(fired, ['m3']);
    const under = { ...result, data: { ...result.data, total: 7, margin: 3 } };
    const terms = [
      { kind: 'anchor', value: 15 },
      { kind: 'adjustment', value: -5, label: 'Fair' },
      { kind: 'benefit', value: 2, source: 'Herbalism' },
    ];
    under.data.targetTerms = terms;
    // Under, the DC target is 15 plus the 2-point benefit: 17 - 7 is 10.
    const underFired = previewFiredIds([margin(10), margin(3)], under, {
      slot: 'routed',
      direction: 'under',
    });
    assert.deepEqual(underFired, ['m10']);
  });

  it('fires no trigger that has no id', () => {
    const anonymous = { condition: { type: 'rollTotal', operator: '>=', value: 1 } };
    assert.deepEqual(previewFiredIds([anonymous, triggers[0]], result, { slot: 'simple' }), [
      'total',
    ]);
  });

  it('reads no margin on fixed bands or Progressive, and nothing without a result', () => {
    assert.deepEqual(previewFiredIds(triggers, result, { slot: 'routed', fixedBands: true }), [
      'total',
    ]);
    assert.deepEqual(previewFiredIds(triggers, result, { slot: 'progressive' }), ['total']);
    assert.deepEqual(previewFiredIds(triggers, null, { slot: 'simple' }), []);
  });
});
