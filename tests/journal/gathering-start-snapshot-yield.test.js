import assert from 'node:assert/strict';
import test from 'node:test';

import { RunJournalBuilder } from '../../src/ui/presenters/RunJournalBuilder.js';
import { routedSystemCheck } from '../helpers/gathering.js';

const ACTOR = { id: 'actor-1', uuid: 'Actor.actor-1', name: 'Gatherer' };
const PLAYER = { id: 'user-1', isGM: false };
const GM = { id: 'gm-1', isGM: true };

const TASK = {
  id: 'task-a',
  name: 'Gather Iron',
  resolutionMode: 'routed',
  resultGroups: [
    { id: 'group-iron', name: 'Iron', results: [{ componentId: 'comp-a', quantity: 2 }] },
    { id: 'group-barren', name: 'Barren', results: [{ componentId: 'comp-a', quantity: 1 }] },
  ],
};

function startCheck() {
  return { ...routedSystemCheck({ failureTierName: 'Barren' }), failureResultPolicy: 'perRecord' };
}

function liveSystem() {
  const check = startCheck();
  check.routed.relativeOutcomes[0].name = 'Copper';
  check.failureResultPolicy = 'never';
  return {
    id: 'system-a',
    components: [{ id: 'comp-a', name: 'Iron Ore' }],
    gatheringCraftingCheck: check,
  };
}

function activeRun(snapshot, overrides = {}) {
  return {
    id: 'run-1',
    craftingSystemId: 'system-a',
    environmentId: 'env-a',
    taskId: 'task-a',
    status: 'inProgress',
    ...(snapshot && { economyEvidence: { runtimeSnapshot: snapshot } }),
    ...overrides,
  };
}

function yieldFor(run, { viewer = PLAYER, blindSecret = null } = {}) {
  const system = liveSystem();
  const builder = new RunJournalBuilder({
    gatheringRunSource: { getActiveRuns: () => [run], getRunHistory: () => [] },
    getSystem: (id) => (id === system.id ? system : null),
    getGatheringTask: () => TASK,
    getGatheringBlindSecret: () => blindSecret,
    getComponent: (_systemId, id) => system.components.find((entry) => entry.id === id) ?? null,
  });
  return builder.buildListing({ actor: ACTOR, viewer }).activeRuns[0]?.gatheringYield ?? null;
}

const tierNames = (gatheringYield) => gatheringYield.tiers.map((tier) => tier.name);
const failYields = (gatheringYield) => gatheringYield.tiers.find((tier) => tier.fail).yields;

test('an in-progress run previews the tiers and failure policy it started with', () => {
  const routed = yieldFor(activeRun({ task: TASK, mode: 'routed', check: startCheck() }));
  assert.equal(routed.mode, 'routed');
  assert.deepEqual(
    tierNames(routed),
    startCheck().routed.relativeOutcomes.map((o) => o.name)
  );
  assert.ok(failYields(routed).length > 0, 'the start policy permits failure results');
});

test('an in-progress run previews in the mode it started in', () => {
  const run = activeRun({
    task: { ...TASK, resolutionMode: 'd100' },
    mode: 'routed',
    check: startCheck(),
  });
  assert.equal(yieldFor(run).mode, 'routed');
});

test('a run whose snapshot predates the check previews the live tiers and policy', () => {
  const live = yieldFor(activeRun({ task: TASK }));
  assert.deepEqual(
    tierNames(live),
    liveSystem().gatheringCraftingCheck.routed.relativeOutcomes.map((o) => o.name)
  );
  assert.deepEqual(failYields(live), []);
});

test('a blind run previews its start check to the GM and nothing to a player', () => {
  const blindRun = activeRun(null, { taskId: 'blind:env-a' });
  const blindSecret = {
    taskId: 'task-a',
    snapshot: { task: TASK, mode: 'routed', check: startCheck() },
  };
  assert.equal(yieldFor(blindRun, { blindSecret }), null, 'a player sees no yield');
  const gmYield = yieldFor(blindRun, { viewer: GM, blindSecret });
  assert.deepEqual(
    tierNames(gmYield),
    startCheck().routed.relativeOutcomes.map((o) => o.name)
  );
});
