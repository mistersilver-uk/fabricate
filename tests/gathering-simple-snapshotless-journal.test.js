/**
 * A timed Simple run that holds no start snapshot rolls nothing, whatever the live check says, and
 * the Journal reads it so through the production wiring: the real journal facade's task lookup
 * feeding the real RunJournalBuilder, beside the real engine's player listing.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { setGatheringEngine } from '../src/bootstrap/gatheringRuntime.js';
import { journalFacade } from '../src/bootstrap/journalFacade.js';
import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';

import { BLIND_PLAYER, makeBlindWorld } from './helpers/gathering-blind-runs.js';

const simpleTask = () => ({
  id: 'task-bloom',
  name: 'Tend the Bloom',
  enabled: true,
  resolutionMode: 'simple',
  timeRequirement: { minutes: 1 },
  resultGroups: [
    { id: 'win', name: 'Success', results: [{ id: 'r', componentId: 'comp-ore', quantity: 1 }] },
  ],
});

/** A targeted Simple world whose check is on and rollable; `snapshot` false drops the start's. */
async function startedWorld({ snapshot }) {
  const built = makeBlindWorld({
    tasks: [simpleTask()],
    nodesEnabled: false,
    systemOverrides: {
      gatheringCraftingCheck: { enabled: true, simple: { rollFormula: '1d20', dc: 15 } },
    },
    slice: { resolutionMode: 'simple' },
  });
  built.environments[0].selectionMode = 'targeted';
  // A current-lifecycle run, whose controls the Journal offers.
  built.engine.installVersionedRunAuthority({
    consumeExecutionGrant: async (_grant, context) => ({ operationId: `${context.operation}-op` }),
  });
  const started = await built.engine.startVersionedRun({
    viewer: BLIND_PLAYER,
    actor: built.actor,
    environmentId: built.environments[0].id,
    taskId: 'task-bloom',
    executionGrant: { token: 'start' },
    requestId: 'request-start',
  });
  assert.equal(started.state, 'waitingTime', JSON.stringify(started));
  if (!snapshot) {
    const container = structuredClone(built.actor.getFlag('fabricate', 'gatheringRuns'));
    for (const run of Object.values(container.active)) delete run.economyEvidence?.runtimeSnapshot;
    await built.actor.setFlag('fabricate', 'gatheringRuns', container);
    built.runManager.invalidateCache(built.actor);
  }
  return built;
}

/** The active run as the Journal projects it, through the facade's own task lookup. */
function journalRun(built) {
  // The player owns the actor, so the Journal offers them the run's own controls.
  Object.defineProperty(built.actor, 'isOwner', { value: true, configurable: true });
  setGatheringEngine(built.engine);
  try {
    const builder = new RunJournalBuilder({
      gatheringRunSource: built.runManager,
      getSystem: () => built.systems[0],
      getGatheringTask: (environmentId, taskId) =>
        journalFacade._resolveJournalGatheringTask(environmentId, taskId),
      localize: (key) => key,
      nowWorldTime: () => built.clock.worldTime,
    });
    const listing = builder.buildListing({ actor: built.actor, viewer: BLIND_PLAYER });
    return listing.activeRuns[0];
  } finally {
    setGatheringEngine(null);
  }
}

test('a Simple run with no start snapshot reads No roll while the live check is on', async () => {
  const built = await startedWorld({ snapshot: false });
  const run = journalRun(built);
  assert.equal(run.gatheringYield.mode, 'simple');
  assert.equal(run.gatheringYield.rolled, undefined, 'no rolled label');
  assert.equal(run.actions.setCompletionMode, true, 'its completion mode is offered: no check');
  const listing = await built.engine.listForActor({ viewer: BLIND_PLAYER, actor: built.actor });
  assert.equal(listing.activeRuns[0].label, 'Tend the Bloom');
});

test('the same run with its start snapshot reads as a check and offers no completion mode', async () => {
  const run = journalRun(await startedWorld({ snapshot: true }));
  assert.equal(run.gatheringYield.rolled, true);
  assert.equal(run.actions.setCompletionMode, false);
});
