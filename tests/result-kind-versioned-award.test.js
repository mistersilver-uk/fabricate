/**
 * The versioned `award-rewards` effect, through the real engine, run manager and
 * serialized actor flags. It follows `award-results` only when the routed set holds a reward,
 * applies the plan that receipt carries, and is never replayed.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { serializedOperationResult } from '../src/systems/journalRunReply.js';
import { awardedQuantities, withCraftRewards } from '../src/systems/resultKindAward.js';

import { rewardableCrafter as rewardable } from './helpers/companionRewardWorld.js';
import { createPersistedCraftingHistory } from './helpers/journal-fixtures.js';
import { hasJournalStep } from './helpers/journal-transitions.js';

const rewards = (recipeId) => [
  { id: 'coin', kind: 'currency', unit: 'gp', quantity: 2, label: 'Fee', reason: 'For the work' },
  { id: 'lore', kind: 'knowledge', recipeId, quantity: 1 },
];

/** One-stage run whose stage awards `extra` beside its component; `around` wraps the execute. */
function runWithRewards({ extra = (recipe) => rewards(recipe.id), around = null } = {}) {
  return createPersistedCraftingHistory({
    stageCount: 1,
    drive: async ({ engine, actor, sources, gm, runId, manager, steps, recipe }) => {
      rewardable(actor);
      steps[0].resultGroups[0].results.push(...extra(recipe));
      game.time.worldTime += 60;
      const execute = (requestId = 'execute') =>
        engine.executeVersionedStage({
          viewer: gm,
          actor,
          componentSourceActors: sources,
          runId,
          expectedRevision: manager().getRun(actor, runId).runRevision,
          requestId,
          executionGrant: 'grant',
        });
      const outcome = around ? await around({ execute, manager, actor, runId }) : await execute();
      return {
        outcome,
        actor: structuredClone({ source: actor._source, items: actor.items.length }),
      };
    },
  });
}

const effectIds = (record) => record.executionJournal.effects.map((effect) => effect.effectId);
const receiptOf = (record, id) =>
  record.executionJournal.effects.find((effect) => effect.effectId === id)?.receipt;

test('a component-only stage plans no award-rewards effect and writes no empty reward key', async () => {
  const { record } = await runWithRewards({ extra: () => [] });
  assert.ok(!effectIds(record).includes('award-rewards'));
  assert.deepEqual(Object.keys(receiptOf(record, 'award-results')), ['results', 'resolutionMeta']);
  assert.ok(!('currencyCredits' in record.steps[0]), 'no empty credit key is written');
  assert.ok(!('knowledgeGrants' in record.steps[0]));
});

test('award-rewards follows award-results and credits and grants once', async () => {
  const { record, actor } = await runWithRewards();
  const ids = effectIds(record);
  assert.equal(ids.indexOf('award-rewards'), ids.indexOf('award-results') + 1);
  const planned = record.executionJournal.effects.find(
    (effect) => effect.effectId === 'award-rewards'
  );
  assert.deepEqual(planned.planned, ['coin', 'lore'], 'its plan is the stable list of result ids');
  assert.equal(planned.kind, 'awardRewards');
  assert.deepEqual(
    receiptOf(record, 'award-results').rewardPlan.map((entry) => entry.kind),
    ['currency', 'knowledge']
  );
  assert.equal(actor.source.system.currency.gp, 3, 'credited once');
  assert.equal(
    actor.source.flags.fabricate.fabricate.learnedRecipes['historical-recipe'].granted,
    true
  );
  assert.equal(actor.items, 1, 'only the component became an Item');
  const step = record.steps[0];
  assert.deepEqual(step.currencyCredits, [
    {
      resultId: 'coin',
      unit: 'gp',
      amount: 2,
      label: 'Fee',
      reason: 'For the work',
      unitName: 'gp',
    },
  ]);
  assert.deepEqual(step.knowledgeGrants, [
    {
      resultId: 'lore',
      recipeId: 'historical-recipe',
      outcome: 'granted',
      recipeName: 'Recorded tonic',
    },
  ]);
  assert.deepEqual(receiptOf(record, 'award-rewards'), {
    currencyCredits: step.currencyCredits,
    knowledgeGrants: step.knowledgeGrants,
  });
});

test('the reply carries what the stage paid, through both whitelists, and a secret one does not', async () => {
  const { record, outcome } = await runWithRewards();
  const { currencyCredits, knowledgeGrants } = record.steps[0];
  assert.deepEqual(outcome.currencyCredits, currencyCredits);
  assert.deepEqual(outcome.knowledgeGrants, knowledgeGrants);
  const reply = serializedOperationResult(outcome);
  assert.deepEqual(
    [reply.currencyCredits, reply.knowledgeGrants],
    [currencyCredits, knowledgeGrants]
  );
  assert.ok(!('currencyCredits' in serializedOperationResult(outcome, { secret: true })));

  const { outcome: plain } = await runWithRewards({ extra: () => [] });
  assert.ok(!('currencyCredits' in plain) && !('knowledgeGrants' in plain), 'absent when none');
});

test('the reply states what each created Item was awarded this time, through both whitelists', async () => {
  const { record, outcome } = await runWithRewards({ extra: () => [] });
  const [receipt] = record.steps[0].createdResults;
  const awards = [{ itemUuid: receipt.itemUuid, quantity: receipt.quantity }];
  assert.deepEqual(outcome.createdResultAwards, awards);
  assert.deepEqual(serializedOperationResult(outcome).createdResultAwards, awards);
  assert.ok(!('createdResultAwards' in serializedOperationResult(outcome, { secret: true })));
  assert.deepEqual(
    awardedQuantities([
      { itemUuid: 'a', quantity: 1 },
      { itemUuid: 'a', quantity: 2 },
      { itemUuid: 'b', quantity: 0 },
      { itemUuid: '', quantity: 4 },
    ]),
    [
      { itemUuid: 'a', quantity: 3 },
      { itemUuid: 'b', quantity: 0 },
    ],
    'repeat awards onto one Item sum, and a record without an Item states nothing'
  );
});

test('a legacy reply lifts what its award paid from its Items', () => {
  const credit = { resultId: 'coin', unit: 'gp', amount: 2 };
  const results = [];
  Object.defineProperty(results, 'rewardAwards', { value: { currencyCredits: [credit] } });
  assert.deepEqual(withCraftRewards({ success: true, results }).currencyCredits, [credit]);
  const bare = { success: false, results: null };
  assert.equal(withCraftRewards(bare), bare);
});

test('a resume after award-results applied hydrates the plan and awards once', async () => {
  const { record, actor } = await runWithRewards({
    around: async ({ execute, manager }) => {
      const runs = manager();
      const update = runs.updateExecutionJournal.bind(runs);
      runs.updateExecutionJournal = async (...args) => {
        if (hasJournalStep(args[2], 'effectApplying', 'award-rewards')) {
          throw new Error('stopped between effects');
        }
        return update(...args);
      };
      await assert.rejects(execute(), /stopped between effects/);
      runs.updateExecutionJournal = update;
      runs.invalidateCache?.();
      return execute();
    },
  });
  assert.equal(record.status, 'succeeded');
  assert.equal(actor.source.system.currency.gp, 3, 'the resumed reward step credited exactly once');
  assert.equal(actor.items, 1, 'the applied award-results was not replayed');
  assert.equal(record.steps[0].knowledgeGrants[0].outcome, 'granted');
});

test('an interrupted award-rewards requires recovery and is never re-credited', async () => {
  const { record, actor, outcome } = await runWithRewards({
    around: async ({ execute, manager }) => {
      const runs = manager();
      const update = runs.updateExecutionJournal.bind(runs);
      const lost = new Error('receipt lost');
      runs.updateExecutionJournal = async (...args) => {
        if (hasJournalStep(args[2], 'effectApplied', 'award-rewards')) {
          throw lost;
        }
        return update(...args);
      };
      await assert.rejects(execute(), { code: 'RECOVERY_REQUIRED', cause: lost });
      runs.updateExecutionJournal = update;
      runs.invalidateCache?.();
      return execute().catch((error) => ({ refused: error.code ?? error.message }));
    },
  });
  assert.equal(actor.source.system.currency.gp, 3, 'credited by the first attempt only');
  const effect = record.executionJournal.effects.find(
    (entry) => entry.effectId === 'award-rewards'
  );
  assert.equal(effect.phase, 'applying', 'the uncertain effect is left as it was');
  assert.equal(record.executionJournal.status, 'recoveryRequired');
  assert.notEqual(outcome?.success, true, 'the retry did not complete the stage');
});

test('each credit marks the actor with its run, effect, result and plan index', async () => {
  const single = await runWithRewards();
  assert.deepEqual(single.actor.source.flags.fabricate.companionEffect, {
    runId: single.record.id,
    effectId: 'award-rewards',
    resultId: 'coin',
    index: 0,
  });
  const second = { id: 'coin2', kind: 'currency', unit: 'gp', quantity: 1 };
  const twice = await runWithRewards({ extra: (recipe) => [...rewards(recipe.id), second] });
  assert.equal(twice.actor.source.system.currency.gp, 4, 'both credits landed');
  assert.deepEqual(twice.actor.source.flags.fabricate.companionEffect, {
    runId: twice.record.id,
    effectId: 'award-rewards',
    resultId: 'coin2',
    index: 2,
  });
});

test('a resume after award-rewards applied credits nothing again and records it', async () => {
  const { record, actor } = await runWithRewards({
    around: async ({ execute, manager }) => {
      const runs = manager();
      const update = runs.updateExecutionJournal.bind(runs);
      runs.updateExecutionJournal = async (...args) => {
        if (hasJournalStep(args[2], 'effectApplying', 'finalize-stage')) {
          throw new Error('stopped before finalizing');
        }
        return update(...args);
      };
      await assert.rejects(execute(), /stopped before finalizing/);
      runs.updateExecutionJournal = update;
      runs.invalidateCache?.();
      return execute();
    },
  });
  assert.equal(record.status, 'succeeded');
  assert.equal(actor.source.system.currency.gp, 3, 'the applied reward step was not replayed');
  const applied = receiptOf(record, 'award-rewards');
  assert.deepEqual(record.steps[0].currencyCredits, applied.currencyCredits);
  assert.deepEqual(record.steps[0].knowledgeGrants, applied.knowledgeGrants);
  assert.equal(record.steps[0].currencyCredits.length, 1, 'and the finalized step records it');
});

test('a component-only journal with no reward step resumes without a plan mismatch', async () => {
  const { record } = await runWithRewards({
    extra: () => [],
    around: async ({ execute, manager }) => {
      const runs = manager();
      const update = runs.updateExecutionJournal.bind(runs);
      runs.updateExecutionJournal = async (...args) => {
        if (hasJournalStep(args[2], 'effectApplying', 'award-results')) {
          throw new Error('stopped before awarding');
        }
        return update(...args);
      };
      await assert.rejects(execute(), /stopped before awarding/);
      runs.updateExecutionJournal = update;
      runs.invalidateCache?.();
      return execute();
    },
  });
  assert.equal(record.status, 'succeeded');
  assert.ok(!effectIds(record).includes('award-rewards'));
});

test('the recovery view states the credit an interrupted reward step confirmed', async () => {
  const { RunJournalBuilder } = await import('../src/ui/presenters/RunJournalBuilder.js');
  const second = { id: 'coin2', kind: 'currency', unit: 'gp', quantity: 1 };
  const { record, actor } = await runWithRewards({
    extra: (recipe) => [rewards(recipe.id)[0], rewards(recipe.id)[1], second],
    around: async ({ execute, actor: crafter }) => {
      const update = crafter.update;
      let credits = 0;
      crafter.update = async (payload) => {
        const credit = Object.keys(payload).some((key) => key.startsWith('system.currency'));
        if (credit && ++credits === 2) return null;
        return update(payload);
      };
      await assert.rejects(execute(), { code: 'RECOVERY_REQUIRED', message: /award-rewards/ });
      return null;
    },
  });
  assert.equal(actor.source.system.currency.gp, 3, 'the first credit stands');
  assert.equal(record.executionJournal.status, 'recoveryRequired');
  const evidence = new RunJournalBuilder({})._recoveryEvidence(
    record.executionJournal,
    true,
    'history-system'
  );
  const rewardEffect = evidence.effects.find((effect) => effect.kind === 'awardRewards');
  assert.deepEqual(rewardEffect.receipt.items, [], 'no credit is drawn as a nameless item');
  assert.deepEqual(rewardEffect.receipt.currencies, [{ unit: 'gp', amount: 2 }]);
  assert.deepEqual(rewardEffect.receipt.grants, [
    { recipeId: 'historical-recipe', recipeName: 'Recorded tonic', outcome: 'granted' },
  ]);
});

/** A two-stage run whose first stage executes; `later` is what the GM adds to stage two mid-run. */
async function beginSecondStage(later) {
  return createPersistedCraftingHistory({
    stageCount: 2,
    drive: async ({ engine, actor, sources, gm, runId, manager, steps }) => {
      rewardable(actor);
      const request = (requestId) => ({
        viewer: gm,
        actor,
        componentSourceActors: sources,
        runId,
        expectedRevision: manager().getRun(actor, runId).runRevision,
        requestId,
        executionGrant: 'grant',
      });
      game.time.worldTime += 60;
      await engine.executeVersionedStage(request('first'));
      steps[1].resultGroups[0].results.push(...later);
      return { begun: await engine.beginVersionedStage(request('begin-second')) };
    },
  });
}

test('a later stage re-runs the reward pre-flight before its start commits', async () => {
  const refused = await beginSecondStage([
    { id: 'bounty', kind: 'currency', unit: 'mark', quantity: 1 },
  ]);
  assert.notEqual(refused.begun.success, true);
  assert.match(refused.begun.message ?? refused.begun.error ?? '', /\bmark\b/);
  const stage = refused.record.steps[1];
  assert.ok(!stage.preparedConsumption && !stage.timeGate, 'the stage did not start');

  const control = await beginSecondStage([
    { id: 'coin', kind: 'currency', unit: 'gp', quantity: 1 },
  ]);
  assert.equal(control.begun.success, true, control.begun.message);
  assert.ok(control.record.steps[1].preparedConsumption, 'an honoured reward lets it start');
});
