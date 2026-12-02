/** The circumstance check bonus and the describe leg's revision pin (`resolution-modes` § Iterative Circumstances, issue 3017). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { forgeLibrary, iterativeCommandWorld } from './helpers/iterativeCommandWorld.js';

const { planModifierPlacement } = await import('../src/systems/checkModifierRouter.js');
const { CIRCUMSTANCE_TERM_LABEL } = await import('../src/systems/toolCheckBonus.js');
const { describeVersionedCheck } = await import('../src/systems/versionedCheckDescriptor.js');
const { hasPlainD20 } = await import('../src/utils/craftingCheckExpression.js');
const { circumstanceCheckContributions } =
  await import('../src/systems/iterative/circumstanceCheckBonus.js');
const { iterativeCheckSummary } = await import('../src/systems/iterative/iterativeAttemptCheck.js');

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
    const consume = world.engine._consumeVersionedGrant.bind(world.engine);
    world.engine._consumeVersionedGrant = async (grant, binding) => {
      const trusted = await consume(grant, binding);
      if (binding.operation === 'describeCheck') await world.bumpRevision();
      return trusted;
    };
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
    assert.equal(rolled, 0, 'nothing is rolled');
    assert.deepEqual(world.stepState(), before);
  });
});

describe('a non-iterative descriptor', () => {
  it('is deep-equal with no contributions passed and with an empty list', async () => {
    const world = iterativeCommandWorld({ steps: 1 });
    const step = world.recipe.getExecutionSteps()[0];
    const args = {
      actor: world.actor,
      componentSourceActors: [world.actor],
      recipe: world.recipe,
      step,
      stepIndex: 0,
      selectedSet: step.ingredientSets[0],
      prepareTools: async () => [],
    };
    const bare = await describeVersionedCheck(world.engine, args);
    const empty = await describeVersionedCheck(world.engine, { ...args, contributions: [] });
    assert.deepEqual(empty, bare);
    assert.equal(bare.privateEvaluation.rollFormula, '1d20');
  });
});
