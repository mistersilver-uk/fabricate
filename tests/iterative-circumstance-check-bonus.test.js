/**
 * The circumstance check bonus and the describe leg's revision pin (`resolution-modes` §
 * Iterative Circumstances).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { shippedLocalize } from './helpers/checkEvidenceFixtures.js';
import { installCountDice } from './helpers/countEngineDice.js';
import { countEvaluation } from './helpers/countFixtures.js';
import {
  forgeLibrary,
  iterativeCommandWorld,
  RELATIVE_ROUTED_CHECK,
} from './helpers/iterativeCommandWorld.js';
import { createKeyedI18n, installKeyedI18n, rendered } from './helpers/localizedCopy.js';

const { planModifierPlacement } = await import('../src/systems/checkModifierRouter.js');
const { CIRCUMSTANCE_TERM_LABEL } = await import('../src/systems/toolCheckBonus.js');
const { describeVersionedCheck } = await import('../src/systems/versionedCheckDescriptor.js');
const { hasPlainD20 } = await import('../src/utils/craftingCheckExpression.js');
const { circumstanceCheckContributions } =
  await import('../src/systems/iterative/circumstanceCheckBonus.js');
const { iterativeCheckSummary } = await import('../src/systems/iterative/iterativeAttemptCheck.js');
const { evaluatePreparedCraftingCheck } = await import('../src/systems/checkRoll.js');
const { planDecisionPlacement, underTargetPromptFields } =
  await import('../src/systems/checkRollDecision.js');
const { executedCheckDisplay, foldTargetTerms } =
  await import('../src/ui/presenters/checkDisplay.js');
const { checkEvidenceRows } = await import('../src/ui/presenters/checkEvidenceRows.js');
const { promptJournalStageCheck } = await import('../src/bootstrap/journalOperations.js');
const { promptCheckRoll } = await import('../src/ui/svelte/apps/crafting/rollPrompt.js');
const { rollPromptTarget } = await import('../src/ui/svelte/apps/crafting/rollPromptTarget.js');
const { stubPromptSurface } = await import('./helpers/rollPromptDialogStub.js');
const { buildPreviewCheckArgs } =
  await import('../src/ui/svelte/apps/manager/checks/checkPreview.js');
const { checkReading } = await import('../src/ui/presenters/iterative/iterativeAttempts.js');
const { activeCheckEvaluation } = await import('../src/systems/checkTarget.js');

/** The forge with circumstances on, starting in `startId`; Lucky 1d20 adds `bonus` to the check. */
function circumstanceLibrary({ bonus = 2, startId = 'lucky', enabled = true } = {}) {
  return {
    ...forgeLibrary(),
    circumstances: {
      enabled,
      startId,
      roll: '1d100',
      list: [
        {
          id: 'lucky',
          label: 'Lucky 1d20',
          tint: null,
          range: { min: 1, max: 100 },
          next: null,
          checkBonus: bonus,
        },
        { id: 'plain', label: 'Plain', tint: null, range: null, next: null, checkBonus: 0 },
      ],
    },
  };
}

const contribution = (value) => ({
  source: 'circumstance',
  label: CIRCUMSTANCE_TERM_LABEL,
  form: 'scalar',
  value,
});

describe('where the bonus lands', () => {
  const over = { product: 'sum', direction: 'over', target: { source: 'fixed' } };
  const under = { product: 'sum', direction: 'under', target: { source: 'fixed' } };
  const count = (modifierDestination) => ({
    product: 'count',
    direction: 'over',
    pool: { modifierDestination },
  });

  it('is placed as a Tool bonus is: appended, on the target, or in the pool or threshold', () => {
    const contributions = [contribution(2)];
    const appended = planModifierPlacement({ evaluation: over, contributions });
    assert.deepEqual(appended.appendTerms, [
      { index: 0, source: 'circumstance', label: 'Circumstance', form: 'scalar', value: 2 },
    ]);
    assert.equal(planModifierPlacement({ evaluation: under, contributions }).targetDelta, 2);
    assert.equal(planModifierPlacement({ evaluation: count('pool'), contributions }).poolDelta, 2);
    assert.equal(
      planModifierPlacement({ evaluation: count('threshold'), contributions }).thresholdDelta,
      -2
    );
  });

  it('ranks with the Tool bonuses, before the library modifiers', () => {
    const library = { source: 'library', label: 'Modifiers', form: 'scalar', value: 1 };
    const tool = { source: 'tool', label: 'Hammer', form: 'scalar', value: 3 };
    const plan = planModifierPlacement({
      evaluation: over,
      contributions: [library, contribution(2), tool],
    });
    assert.deepEqual(
      plan.appendTerms.map((term) => term.source),
      ['circumstance', 'tool', 'library']
    );
  });
});

describe('the contribution', () => {
  const lib = (options = {}) => ({ circumstances: circumstanceLibrary(options).circumstances });

  it('is the circumstance in force’s bonus under the fixed ASCII label, never the authored one', () => {
    assert.deepEqual(circumstanceCheckContributions(lib(), { circumstanceId: 'lucky' }), [
      contribution(2),
    ]);
  });

  it('is nothing for a 0 bonus, while off, or with no circumstance in force', () => {
    assert.deepEqual(
      circumstanceCheckContributions(lib({ bonus: 0 }), { circumstanceId: 'lucky' }),
      []
    );
    assert.deepEqual(
      circumstanceCheckContributions(lib({ enabled: false }), { circumstanceId: 'lucky' }),
      []
    );
    assert.deepEqual(circumstanceCheckContributions(lib(), { circumstanceId: null }), []);
  });

  it('is read back as the summary’s applied bonus, 0 when the result carries none', () => {
    const result = { success: true, value: 14, data: { outcomeId: 'hit' } };
    assert.equal(iterativeCheckSummary(result).circumstanceBonus, 0);
    const carried = { ...result, circumstanceContribution: contribution(-3) };
    assert.equal(iterativeCheckSummary(carried).circumstanceBonus, -3);
  });
});

describe('a checked attempt in a circumstance', () => {
  it('appends + 2[Circumstance] to the prepared formula and records the applied bonus', async () => {
    const world = iterativeCommandWorld({ steps: 1, library: circumstanceLibrary() });
    await world.start();
    const reply = await world.take('hammer');
    assert.equal(reply.success, true, reply.reason);
    const { privateEvaluation } = world.described[0];
    assert.equal(privateEvaluation.rollFormula, '1d20 + 2[Circumstance]');
    assert.deepEqual(privateEvaluation.checkConfig.toolContributions, [contribution(2)]);
    assert.ok(
      !privateEvaluation.rollFormula.includes('Lucky'),
      'the authored label never reaches the formula'
    );
    assert.equal(hasPlainD20(privateEvaluation.rollFormula), hasPlainD20('1d20'));
    const entry = world.stepState().log.at(-1);
    assert.equal(entry.circumstance.checkBonus, 2);
    assert.equal(entry.circumstance.id, 'lucky');
  });

  it('adds nothing for a 0 bonus, and keeps the advantage offer of a system without circumstances', async () => {
    const zero = iterativeCommandWorld({ steps: 1, library: circumstanceLibrary({ bonus: 0 }) });
    await zero.start();
    await zero.take('hammer');
    const plain = iterativeCommandWorld({ steps: 1 });
    await plain.start();
    await plain.take('hammer');
    assert.equal(zero.described[0].privateEvaluation.rollFormula, '1d20');
    assert.deepEqual(zero.stepState().log.at(-1).circumstance.checkBonus, 0);
    const bonus = iterativeCommandWorld({ steps: 1, library: circumstanceLibrary() });
    await bonus.start();
    await bonus.take('hammer');
    const advantage = ({ publicPrompt }) => ({
      allowAdvantage: publicPrompt.allowAdvantage,
      advantageOffer: publicPrompt.advantageOffer,
    });
    assert.deepEqual(advantage(bonus.described[0]), advantage(plain.described[0]));
  });

  it('refuses stale-run before any roll when the run moves past the describe’s revision', async () => {
    const world = iterativeCommandWorld({ steps: 1, library: circumstanceLibrary() });
    await world.start();
    let bumped = 0;
    world.overridePort({
      executionGrants: {
        consume: (real) => async (grant, binding) => {
          const trusted = await real(grant, binding);
          if (binding.operation === 'describeCheck') {
            bumped += 1;
            await world.bumpRevision();
          }
          return trusted;
        },
      },
    });
    const evaluate = globalThis.Roll.prototype.evaluate;
    let rolled = 0;
    globalThis.Roll.prototype.evaluate = function counted(...args) {
      rolled += 1;
      return evaluate.apply(this, args);
    };
    const before = world.stepState();
    const reply = await world.take('hammer');
    globalThis.Roll.prototype.evaluate = evaluate;
    assert.equal(reply.success, false);
    assert.equal(reply.reason, 'stale-run');
    assert.equal(world.described[0].blocked, 'stale-run', 'the describe itself refuses');
    assert.equal(bumped, 1, 'the run moved after the describe’s grant was consumed');
    assert.equal(rolled, 0, 'nothing is rolled');
    assert.deepEqual(world.stepState(), before);
  });
});

/** The pre-circumstance (base 5b497da) descriptor of the forge's routed check, as it shipped. */
const BASE_DESCRIPTOR = Object.freeze({
  publicPrompt: {
    label: 'Forged Blade',
    activity: 'Crafting',
    subject: 'Forged Blade',
    actorName: 'Smith',
    img: 'icons/sundries/documents/blueprint-recipe-alchemical.webp',
    formula: '1d20',
    resolvedFormula: null,
    displayFormula: '1d20',
    target: null,
    direction: null,
    comparison: null,
    selectedModifiers: [],
    mode: 'iterative',
    allowsSituationalModifier: true,
    offerSituationalBonus: true,
    allowAdvantage: false,
    advantageOffer: { advantage: false, disadvantage: false, kind: null, detail: null },
    modifierChoice: null,
  },
  rollFormula: '1d20',
  toolContributions: [],
  decisionPolicyTarget: { target: 15, targetTerms: [{ kind: 'anchor', value: 15 }] },
});

describe('a non-iterative descriptor', () => {
  it('is the pre-circumstance descriptor when no contributions are passed', async () => {
    const world = iterativeCommandWorld({ steps: 1 });
    const step = world.recipe.getExecutionSteps()[0];
    const descriptor = await describeVersionedCheck(world.engine, {
      actor: world.actor,
      componentSourceActors: [world.actor],
      recipe: world.recipe,
      step,
      stepIndex: 0,
      selectedSet: step.ingredientSets[0],
      prepareTools: async () => [],
    });
    const { publicPrompt, privateEvaluation } = descriptor;
    const { target, targetTerms } = privateEvaluation.decisionPolicy;
    assert.deepEqual(
      {
        publicPrompt,
        rollFormula: privateEvaluation.rollFormula,
        toolContributions: privateEvaluation.checkConfig.toolContributions,
        decisionPolicyTarget: { target, targetTerms },
      },
      BASE_DESCRIPTOR
    );
  });
});

const UNDER = { product: 'sum', direction: 'under', target: { source: 'fixed' } };

/** One checked hammer attempt under `routed`, with the Lucky bonus of `bonus`: its descriptor. */
async function describedAttempt(routed, bonus) {
  const world = iterativeCommandWorld({
    steps: 1,
    library: circumstanceLibrary({ bonus }),
    routed,
  });
  await world.start();
  const reply = await world.take('hammer');
  return { world, reply, described: world.described[0] };
}

describe('a roll-under checked attempt in a circumstance, end to end', () => {
  const routed = { ...RELATIVE_ROUTED_CHECK, evaluation: UNDER };
  const executed = async (bonus) => {
    const { world, described } = await describedAttempt(routed, bonus);
    const { privateEvaluation } = described;
    const { toolContributions } = privateEvaluation.checkConfig;
    const { placementPlan } = planDecisionPlacement({
      evaluation: UNDER,
      toolContributions,
      selected: [],
    });
    const result = await evaluatePreparedCraftingCheck(privateEvaluation, world.actor, {});
    return { placementPlan, result };
  };

  it('raises the executed target by the bonus, and its terms fold to that target', async () => {
    const plain = await executed(0);
    const lucky = await executed(2);
    assert.equal(lucky.placementPlan.targetDelta, 2);
    assert.equal(lucky.result.data.target, plain.result.data.target + 2);
    const { targetTerms } = lucky.result.data;
    assert.deepEqual(
      targetTerms.filter((term) => term.kind === 'benefit'),
      [{ kind: 'benefit', value: 2, source: 'circumstance' }]
    );
    assert.equal(foldTargetTerms(targetTerms), lucky.result.data.target);
  });

  it('names the circumstance’s bonus on the executed Target row', async () => {
    const { result } = await executed(2);
    const { localize } = createKeyedI18n({ fillSlots: true });
    const [row] = checkEvidenceRows(executedCheckDisplay(result), localize);
    assert.equal(row.id, 'target');
    const circumstance = rendered('FABRICATE.Check.Evidence.Circumstance');
    const named = rendered('FABRICATE.Check.Evidence.TierAdjustment', {
      label: circumstance,
      value: '+2',
    });
    assert.ok(row.text.includes(named), row.text);
  });
});

describe('a count checked attempt in a circumstance, end to end', () => {
  const executed = async (modifierDestination) => {
    const routed = {
      ...RELATIVE_ROUTED_CHECK,
      type: 'fixed',
      fixedOutcomes: [{ id: 'all', name: 'All', success: true, start: 0, end: 20 }],
      evaluation: countEvaluation({ modifierDestination }),
    };
    const dice = installCountDice({ faces: Array.from({ length: 12 }, () => 9) });
    try {
      const { world, reply, described } = await describedAttempt(routed, 2);
      assert.equal(reply.success, true, reply.reason);
      return await evaluatePreparedCraftingCheck(described.privateEvaluation, world.actor, {});
    } finally {
      dice.restore();
    }
  };
  const sum = (terms) => terms.reduce((total, term) => total + term.value, 0);

  it('adds the bonus to the pool, and the pool’s display terms sum to it', async () => {
    const { pool } = (await executed('pool')).countDisplay;
    assert.equal(pool.rolled, pool.base + 2);
    assert.deepEqual(pool.terms, [{ source: 'circumstance', value: 2 }]);
    assert.equal(pool.base + sum(pool.terms), pool.rolled);
  });

  it('lowers a roll-high threshold by the bonus, and its display terms sum to it', async () => {
    const { threshold } = (await executed('threshold')).countDisplay;
    assert.equal(threshold.effective, threshold.anchor - 2);
    assert.deepEqual(threshold.terms, [{ source: 'circumstance', value: -2 }]);
    assert.equal(threshold.anchor + sum(threshold.terms), threshold.effective);
  });
});

describe('the roll-under prompt', () => {
  const held = [{ source: 'tool', label: 'Hammer', form: 'scalar', value: 3 }, contribution(2)];

  it('keeps the circumstance’s bonus out of the Tool bonus', () => {
    assert.deepEqual(underTargetPromptFields(UNDER, { toolContributions: held }), {
      targetBasis: null,
      toolBonus: 3,
      circumstanceBonus: 2,
    });
    assert.deepEqual(underTargetPromptFields(UNDER, { toolContributions: held.slice(0, 1) }), {
      targetBasis: null,
      toolBonus: 3,
    });
  });

  it('names it as Circumstance on the target line, carried from the Journal descriptor', async () => {
    const surface = stubPromptSurface(() => null);
    const restoreI18n = installKeyedI18n({ fillSlots: true });
    const rp = (name, data = null) => rendered(`FABRICATE.App.RollPrompt.${name}`, data);
    try {
      const descriptor = { target: 10, direction: 'under', toolBonus: 3, circumstanceBonus: 2 };
      await promptJournalStageCheck(descriptor, promptCheckRoll);
      const circumstance = rendered('FABRICATE.Check.Evidence.Circumstance');
      assert.deepEqual(rollPromptTarget(surface.view, []), {
        chipText: `${rp('TargetValue', { target: 15 })} · ${rp('StayAtOrUnder')}`,
        source: [
          rp('TargetBase', { value: 10 }),
          rp('TargetTools', { value: '+3' }),
          rp('TargetAdjustment', { label: circumstance, value: '+2' }),
        ].join(' · '),
      });
    } finally {
      restoreI18n();
      surface.restore();
    }
  });
});

/** The deltas a placement settles off the formula: the target, the threshold and the pool. */
const settledDeltas = (evaluation, contributions) => {
  const { targetDelta, thresholdDelta, poolDelta } = planModifierPlacement({
    evaluation,
    contributions: contributions ?? [],
  });
  return { targetDelta, thresholdDelta, poolDelta };
};
const interpolating = (key, data = {}) =>
  shippedLocalize(key).replaceAll(/\{(\w+)\}/g, (_, name) => String(data[name] ?? ''));

describe('the Preview’s arguments agree with the runtime’s prepared check', () => {
  const countRouted = (modifierDestination) => ({
    ...RELATIVE_ROUTED_CHECK,
    type: 'fixed',
    fixedOutcomes: [{ id: 'all', name: 'All', success: true, start: 0, end: 20 }],
    evaluation: countEvaluation({ modifierDestination }),
  });
  const TABLE = [
    ['sum/over', RELATIVE_ROUTED_CHECK, /\+ 2 Lucky 1d20 =/u],
    ['sum/under', { ...RELATIVE_ROUTED_CHECK, evaluation: UNDER }, /· Lucky 1d20 \+2$/u],
    ['count→pool', countRouted('pool'), /· Lucky 1d20 \+2$/u],
    ['count→threshold', countRouted('threshold'), /· Lucky 1d20 \+2$/u],
  ];

  for (const [name, routed, ledger] of TABLE) {
    it(`places the bonus alike under ${name}, and the ledger restates it`, async () => {
      const dice = installCountDice({ faces: Array.from({ length: 12 }, () => 9) });
      let attempt;
      try {
        attempt = await describedAttempt(routed, 2);
      } finally {
        dice.restore();
      }
      const { world, reply, described } = attempt;
      assert.equal(reply.success, true, reply.reason);
      const { rollFormula, checkConfig } = described.privateEvaluation;
      const plan = buildPreviewCheckArgs({
        activity: 'crafting',
        mode: 'routed',
        draft: routed,
        system: null,
        circumstanceTerm: { value: 2 },
      });
      const evaluation = activeCheckEvaluation(routed);
      // A count check rolls its pool, so the Preview drops the formula it would never roll.
      if (evaluation.product === 'count') {
        assert.equal(plan.formula, '');
        assert.ok(!rollFormula.includes('[Circumstance]'), rollFormula);
      } else assert.equal(plan.formula, rollFormula);
      assert.deepEqual(
        settledDeltas(evaluation, plan.args.rollOptions?.toolContributions),
        settledDeltas(evaluation, checkConfig.toolContributions)
      );
      const entry = world.stepState().log.at(-1);
      const reading = checkReading(entry.check, {
        rolls: true,
        privately: false,
        outcomes: new Map(),
        localize: interpolating,
        circumstance: { label: 'Lucky 1d20', checkBonus: entry.circumstance.checkBonus },
        evaluation,
      });
      assert.equal(reading.ledgerBonus, 2);
      assert.match(reading.ledgerText, ledger);
    });
  }

  it('leaves the Preview’s arguments as they were without a circumstance term', () => {
    const args = {
      activity: 'crafting',
      mode: 'routed',
      draft: RELATIVE_ROUTED_CHECK,
      system: null,
    };
    assert.deepEqual(
      buildPreviewCheckArgs({ ...args, circumstanceTerm: { value: 0 } }),
      buildPreviewCheckArgs(args)
    );
  });
});
