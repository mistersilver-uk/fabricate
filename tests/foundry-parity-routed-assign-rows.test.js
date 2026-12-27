/**
 * GA110's in-page write, against a stand-in actor: a run this build started is stored as the
 * released build stored it, with no routing marker and no ids on its sets, so the upgrade reload
 * matures a run that routes by name.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { storeRunAsReleasedBuild } from '../scripts/foundry-smoke/parity/routedAssignRows.mjs';

const priorGame = globalThis.game;
const priorFoundry = globalThis.foundry;
afterEach(() => {
  // ratchet-exempt(lint): the in-page body reads Foundry's `game` and `foundry` globals, stood in here.
  globalThis.game = priorGame;
  // ratchet-exempt(lint): see the `game` stand-in above.
  globalThis.foundry = priorFoundry;
});

/** A stand-in world holding one actor whose runs flag is `runs`, merged on write as Foundry's is. */
function standIn(runs) {
  const flags = { gatheringRuns: structuredClone(runs) };
  const actor = {
    getFlag: (scope, key) => flags[key],
    setFlag: async (scope, key, value) => {
      flags[key] = structuredClone(value);
    },
  };
  // ratchet-exempt(lint): the in-page body reads Foundry's `foundry` global, stood in here.
  globalThis.foundry = { utils: { deepClone: (value) => structuredClone(value) } };
  // ratchet-exempt(lint): the in-page body reads Foundry's `game` global, stood in here.
  globalThis.game = {
    actors: { get: (id) => (id === 'actor-1' ? actor : null) },
    fabricate: { getGatheringRunManager: () => ({ invalidateCache: () => {} }) },
  };
  return flags;
}

const startedRun = () => ({
  active: {
    'run-1': {
      id: 'run-1',
      economyEvidence: {
        runtimeSnapshot: {
          routing: 'tierIds',
          rules: { progressiveEvents: true },
          task: {
            resultGroups: [
              { id: 'set-other', checkOutcomeIds: ['tier-other'] },
              { id: 'set-success', checkOutcomeIds: ['tier-success'] },
            ],
          },
        },
      },
    },
  },
});

describe("GA110's run stored as the released build stored it", () => {
  it('clears the routing marker, the events stamp and every set’s ids, and says so', async () => {
    const flags = standIn(startedRun());
    const stored = await storeRunAsReleasedBuild({ actorId: 'actor-1', runId: 'run-1' });
    assert.equal(stored, true);
    const snapshot = flags.gatheringRuns.active['run-1'].economyEvidence.runtimeSnapshot;
    assert.ok(snapshot.routing === null, 'no routing marker');
    assert.ok(snapshot.rules.progressiveEvents === null, 'no Progressive events stamp');
    assert.deepEqual(
      snapshot.task.resultGroups.map((group) => group.checkOutcomeIds),
      [[], []]
    );
  });

  it('says false for a run it cannot find', async () => {
    standIn(startedRun());
    assert.equal(await storeRunAsReleasedBuild({ actorId: 'actor-1', runId: 'run-2' }), false);
  });
});
