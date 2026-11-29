/** The crafting check a Preview dry run's press decides (issue 3013, D-3). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { classifyCheckTotal } from '../src/systems/checkRouting.js';
import { iterativeCheckSummary } from '../src/systems/iterative/iterativeAttemptCheck.js';
import {
  createDryRun,
  dryRunTerms,
  startDryRunStep,
  takeDryRunAction,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
import {
  choosablePreviewOutcomes,
  chosenCheckSummary,
  decideDryRunCheck,
  previewCheckPlan,
  previewCheckUsable,
  rollPreviewCheck,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js';

import { forgeLibrary, forgeRecipe, ROUTED_CHECK } from './helpers/iterativeCommandWorld.js';
import { recordedRollDouble } from './helpers/recordedRollParse.js';
import { createLabRoll } from './view-lab/foundry/labRoll.js';

const STEADY = Object.freeze({ id: 'steady', label: 'Steady', expression: '2' });

const routedWith = (extra = {}) => ({
  ...structuredClone(ROUTED_CHECK),
  dc: 10,
  tiers: [{ id: 'hard', name: 'Hard', dc: 18 }],
  ...extra,
});

function forgeSystem(routed = routedWith()) {
  return {
    id: 'forge',
    resolutionMode: 'iterative',
    modifiers: [STEADY],
    craftingCheck: { routed, consumption: {} },
    iterative: forgeLibrary(),
  };
}

function forgeJson(extra = {}) {
  return { ...forgeRecipe({ steps: 1 }).toJSON(), ...extra };
}

const termsOf = (system = forgeSystem(), json = forgeJson()) => dryRunTerms(json, system);

const started = (terms = termsOf()) =>
  startDryRunStep(createDryRun({ terms, seed: 7, Twister: null }));

describe('previewCheckPlan', () => {
  it('rolls the terms check at the recipe tier, with its picked modifiers and no Tool', () => {
    const json = forgeJson({ checkTierId: 'hard', craftingModifier: { modifierIds: ['steady'] } });
    const terms = termsOf(forgeSystem(), json);
    const live = forgeSystem(
      routedWith({ rollFormula: '1d6', tiers: [{ id: 'hard', name: 'Hard', dc: 5 }] })
    );
    live.craftingCheck.defaultModifierIds = ['steady'];
    const plan = previewCheckPlan({ terms, system: live });
    assert.equal(plan.kind, 'routed');
    assert.equal(plan.formula, '1d20', 'the check comes from the terms, not the live system');
    assert.equal(plan.dc, 18, 'the record follows checkTierId');
    assert.equal(plan.args.rollOptions, null);
    assert.deepEqual(plan.args.craftingModifier.subjectModifierIds, ['steady']);
    assert.deepEqual(plan.args.craftingModifier.catalogue, [STEADY], "the system's modifiers stay");
    assert.equal(plan.args.craftingModifier.defaultModifierIds, undefined, 'policy is the terms');
    const who = { id: 'a', getRollData: () => ({}) };
    assert.equal(previewCheckPlan({ terms, system: live, actor: who }).args.actor, who);
    const untiered = previewCheckPlan({ terms: termsOf(), system: live });
    assert.equal(untiered.dc, 10, 'no checkTierId reads the default record');
  });

  it('is unusable with no tier or no formula', () => {
    const terms = termsOf();
    assert.equal(previewCheckUsable(previewCheckPlan({ terms, system: forgeSystem() })), true);
    const none = { ...terms, craftingCheck: null };
    assert.equal(
      previewCheckUsable(previewCheckPlan({ terms: none, system: forgeSystem() })),
      false
    );
    const blank = { ...terms, craftingCheck: { routed: routedWith({ rollFormula: '' }) } };
    assert.equal(previewCheckUsable(previewCheckPlan({ terms: blank, system: {} })), false);
    const tierless = { ...terms, craftingCheck: { routed: routedWith({ fixedOutcomes: [] }) } };
    assert.equal(previewCheckUsable(previewCheckPlan({ terms: tierless, system: {} })), false);
    assert.deepEqual(choosablePreviewOutcomes(previewCheckPlan({ terms: none, system: {} })), []);
    assert.deepEqual(choosablePreviewOutcomes(previewCheckPlan({ terms: blank, system: {} })), []);
  });
});

describe('Choose mode', () => {
  const planFor = (routed) => {
    const terms = { ...termsOf(), craftingCheck: { routed } };
    return previewCheckPlan({ terms, system: {} });
  };

  it('takes a fixed tier at the start of its range, the open-ended lowest at its end', () => {
    const plan = planFor(routedWith());
    assert.deepEqual(chosenCheckSummary(plan, 'miss'), {
      success: false,
      outcomeId: 'miss',
      value: 9,
    });
    assert.deepEqual(chosenCheckSummary(plan, 'hit'), {
      success: true,
      outcomeId: 'hit',
      value: 10,
    });
  });

  it('takes a relative tier at the first total its band holds, the open-ended lowest at its last', () => {
    const plan = planFor({
      rollFormula: '1d20',
      type: 'relative',
      dc: 12,
      relativeOutcomes: [
        { id: 'superb', name: 'Superb', success: true, dc: 5 },
        { id: 'fine', name: 'Fine', success: true, dc: 0 },
        { id: 'poor', name: 'Poor', success: false, dc: -20 },
      ],
    });
    const values = choosablePreviewOutcomes(plan).map((tier) => [
      tier.id,
      chosenCheckSummary(plan, tier.id).value,
    ]);
    assert.deepEqual(values, [
      ['superb', 17],
      ['fine', 12],
      ['poor', 11],
    ]);
  });

  it('reads an exceed comparison when it bands a relative tier', () => {
    const plan = planFor({
      rollFormula: '1d20',
      type: 'relative',
      dc: 12,
      thresholdMode: 'exceed',
      relativeOutcomes: [
        { id: 'superb', name: 'Superb', success: true, dc: 5 },
        { id: 'fine', name: 'Fine', success: true, dc: 0 },
        { id: 'poor', name: 'Poor', success: false, dc: -20 },
      ],
    });
    assert.equal(chosenCheckSummary(plan, 'superb').value, 18);
    assert.equal(chosenCheckSummary(plan, 'fine').value, 13);
  });

  it('takes each roll-under tier at a value the roll routes to it, at the settled target', () => {
    const routed = {
      rollFormula: '1d20',
      type: 'relative',
      dc: 12,
      evaluation: { direction: 'under' },
      relativeOutcomes: [
        { id: 'superb', name: 'Superb', success: true, dc: 5 },
        { id: 'fine', name: 'Fine', success: true, dc: 0 },
        { id: 'poor', name: 'Poor', success: false, dc: -20 },
      ],
    };
    const system = forgeSystem(routed);
    system.craftingCheck.defaultModifierPolicy = 'bySubject';
    const json = forgeJson({ craftingModifier: { modifierIds: ['steady'] } });
    const plan = previewCheckPlan({ terms: termsOf(system, json), system });
    const { replaceFormulaData, validate } = recordedRollDouble();
    const previous = { Roll: globalThis.Roll };
    Object.assign(globalThis, {
      Roll: createLabRoll({ random: () => 0.5, replaceFormulaData, validate }),
    });
    const values = [];
    try {
      for (const tier of choosablePreviewOutcomes(plan)) {
        values.push([tier.id, chosenCheckSummary(plan, tier.id).value]);
      }
    } finally {
      Object.assign(globalThis, previous);
    }
    assert.deepEqual(
      values.map(([id]) => id),
      ['superb', 'fine', 'poor']
    );
    for (const [id, total] of values) {
      const { matched } = classifyCheckTotal({
        type: 'relative',
        total,
        dc: plan.args.dc,
        targetDelta: 2,
        comparison: plan.args.thresholdMode,
        relativeOutcomes: plan.args.relativeOutcomes,
        fixedOutcomes: [],
        triggers: [],
        clampToNearest: true,
        evaluation: plan.evaluation,
      });
      assert.equal(matched.id, id);
    }
  });

  it('takes a count tier at the first net its band holds', () => {
    const plan = planFor({
      type: 'relative',
      evaluation: { product: 'count', pool: { die: 10, base: '6', threshold: '8', required: 2 } },
      relativeOutcomes: [
        { id: 'great', name: 'Great', success: true, dc: 2 },
        { id: 'pass', name: 'Pass', success: true, dc: 0 },
        { id: 'short', name: 'Short', success: false, dc: -2 },
      ],
    });
    assert.equal(previewCheckUsable(plan), true);
    const values = choosablePreviewOutcomes(plan).map((tier) => [
      tier.id,
      chosenCheckSummary(plan, tier.id),
    ]);
    assert.deepEqual(values, [
      ['great', { success: true, outcomeId: 'great', value: 4 }],
      ['pass', { success: true, outcomeId: 'pass', value: 2 }],
      ['short', { success: false, outcomeId: 'short', value: 0 }],
    ]);
  });

  it('does not offer a tier with no band', () => {
    const plan = planFor(
      routedWith({
        fixedOutcomes: [
          ...ROUTED_CHECK.fixedOutcomes,
          { id: 'void', name: 'Void', success: false },
        ],
      })
    );
    assert.equal(chosenCheckSummary(plan, 'void'), null);
    assert.deepEqual(
      choosablePreviewOutcomes(plan).map((tier) => tier.id),
      ['miss', 'hit']
    );
  });
});

describe('decideDryRunCheck', () => {
  const spyRoll = () => {
    const calls = [];
    const rollCheck = async (plan) => {
      calls.push(plan);
      return {
        check: { success: true, outcomeId: 'hit', value: 15 },
        checkResult: { mode: 'rolled' },
      };
    };
    return { calls, rollCheck };
  };
  const plan = previewCheckPlan({ terms: termsOf(), system: forgeSystem() });

  it('calls the runner once per checked press, and never for a no-check or refused press', async () => {
    const { calls, rollCheck } = spyRoll();
    const dry = started();
    const decided = await decideDryRunCheck(dry, 'hammer', { plan, rollCheck });
    assert.deepEqual(calls, [plan]);
    const next = takeDryRunAction(dry, 'hammer', decided.check, decided);
    assert.equal(next.last.entry.check.outcomeId, 'hit');
    assert.deepEqual(next.last.checkResult, { mode: 'rolled' });
    assert.deepEqual(await decideDryRunCheck(dry, 'stoke', { plan, rollCheck }), {
      check: null,
      checkResult: null,
    });
    const unstarted = createDryRun({ terms: termsOf(), seed: 7, Twister: null });
    const refused = await decideDryRunCheck(unstarted, 'hammer', { plan, rollCheck });
    assert.equal(refused.refusal.reason, 'step-not-started');
    const missing = await decideDryRunCheck(dry, 'nope', { plan, rollCheck });
    assert.equal(missing.refusal.reason, 'action-not-found');
    assert.equal(calls.length, 1);
  });

  it('chooses an outcome without the runner', async () => {
    const { calls, rollCheck } = spyRoll();
    const decided = await decideDryRunCheck(started(), 'hammer', {
      mode: 'choose',
      outcomeId: 'miss',
      plan,
      rollCheck,
    });
    assert.deepEqual(decided, {
      check: { success: false, outcomeId: 'miss', value: 9 },
      checkResult: { mode: 'chosen', outcomeId: 'miss' },
    });
    assert.equal(calls.length, 0);
  });

  it('never calls the runner for a checked press preflight refuses', async () => {
    const { calls, rollCheck } = spyRoll();
    let dry = started();
    while (dry.phase === 'running') dry = takeDryRunAction(dry, 'stoke');
    const refused = await decideDryRunCheck(dry, 'hammer', { plan, rollCheck });
    assert.equal(refused.refusal.reason, 'step-ended');
    assert.equal(calls.length, 0);
  });

  it('refuses an unknown chosen outcome, and inspects the press before the check', async () => {
    const { calls, rollCheck } = spyRoll();
    const unknown = await decideDryRunCheck(started(), 'hammer', {
      mode: 'choose',
      outcomeId: 'nope',
      plan,
      rollCheck,
    });
    assert.equal(unknown.refusal.reason, 'roll-unavailable');
    const unusable = previewCheckPlan({ terms: { ...termsOf(), craftingCheck: null }, system: {} });
    const unstarted = createDryRun({ terms: termsOf(), seed: 7, Twister: null });
    const early = await decideDryRunCheck(unstarted, 'hammer', { plan: unusable, rollCheck });
    assert.equal(early.refusal.reason, 'step-not-started');
    assert.equal(calls.length, 0);
  });

  it('refuses a checked press as roll-unavailable with no usable check, or a rejected runner', async () => {
    const { calls, rollCheck } = spyRoll();
    const terms = { ...termsOf(), craftingCheck: null };
    const unusable = previewCheckPlan({ terms, system: {} });
    const decided = await decideDryRunCheck(started(), 'hammer', { plan: unusable, rollCheck });
    assert.equal(decided.refusal.reason, 'roll-unavailable');
    assert.equal(calls.length, 0);
    const rejected = await decideDryRunCheck(started(), 'hammer', {
      plan,
      rollCheck: async () => {
        throw new Error('the roll failed');
      },
    });
    assert.equal(rejected.refusal.reason, 'roll-unavailable');
  });
});

describe('rollPreviewCheck', () => {
  const REAL = recordedRollDouble();

  async function withLabRoll(draw, act) {
    const previous = { Roll: globalThis.Roll, ChatMessage: globalThis.ChatMessage };
    const posted = [];
    const create = async (data) => {
      posted.push(data);
    };
    Object.assign(globalThis, {
      Roll: createLabRoll({
        random: () => draw,
        replaceFormulaData: REAL.replaceFormulaData,
        validate: REAL.validate,
      }),
      ChatMessage: { create },
    });
    try {
      return { result: await act(), posted };
    } finally {
      Object.assign(globalThis, previous);
    }
  }

  it('rolls through the outcome-preview runner, keeps the raw result and posts nothing', async () => {
    const plan = previewCheckPlan({ terms: termsOf(), system: forgeSystem() });
    const { result, posted } = await withLabRoll(0.725, () => rollPreviewCheck(plan));
    assert.deepEqual(result.check, iterativeCheckSummary(result.checkResult.raw));
    assert.equal(result.checkResult.mode, 'rolled');
    assert.equal(result.check.outcomeId, 'hit');
    assert.equal(result.check.value, result.checkResult.raw.data.total);
    assert.deepEqual(posted, []);
  });

  it('refuses a plan that rolls nothing or is misconfigured', async () => {
    const terms = { ...termsOf(), craftingCheck: null };
    const unusable = previewCheckPlan({ terms, system: {} });
    const { result } = await withLabRoll(0.5, () => rollPreviewCheck(unusable));
    assert.equal(result.refusal.reason, 'roll-unavailable');
    const unreadPool = previewCheckPlan({
      terms: {
        ...termsOf(),
        craftingCheck: {
          routed: {
            type: 'relative',
            evaluation: { product: 'count', pool: { die: 10, base: '@nope.value', required: 2 } },
            relativeOutcomes: [{ id: 'pass', name: 'Pass', success: true, dc: 0 }],
          },
        },
      },
      system: {},
    });
    const misconfigured = await withLabRoll(0.5, () => rollPreviewCheck(unreadPool));
    const plan = previewCheckPlan({ terms: termsOf(), system: forgeSystem() });
    const cancelled = await rollPreviewCheck(plan, {
      run: async () => ({ cancelled: true, success: false, value: 3, data: { outcomeId: 'miss' } }),
    });
    assert.equal(cancelled.refusal.reason, 'roll-unavailable');
    const valueless = await rollPreviewCheck(plan, {
      run: async () => ({ success: true, data: { outcomeId: 'hit' } }),
    });
    assert.equal(valueless.refusal.reason, 'roll-unavailable');
    assert.equal(misconfigured.result.refusal.reason, 'roll-unavailable');
    assert.match(misconfigured.result.refusal.detail.message, /@nope\.value/);
  });
});
