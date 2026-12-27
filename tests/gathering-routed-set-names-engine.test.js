/**
 * Set names decide nothing in Routed: a task routes by the outcome ids its sets list, so the
 * engine starts and awards a task whose set has no name, two sets that share one, or a set named
 * like a reserved failure word without the Failure role. A run started before the upgrade still
 * routes by name, as it did.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { validateTaskConfiguration } from '../src/systems/GatheringEngine.js';
import { routedGroupsFor } from '../src/systems/gatheringRoutedGroups.js';
import { runStartTask, takeRunSnapshot } from '../src/systems/gatheringRunSnapshot.js';

import {
  DEFAULT_TEST_ACTOR,
  DEFAULT_TEST_SYSTEM,
  environment,
  makeEngine,
  routedRoll,
  routedSystemCheck,
} from './helpers/gathering.js';

const CHECK = routedSystemCheck({ tierName: 'Iron', failureTierName: 'Barren' });
const SYSTEM = { ...DEFAULT_TEST_SYSTEM, gatheringCraftingCheck: CHECK };
const set = (id, name, extra = {}) => ({
  id,
  name,
  results: [{ id: `${id}-r`, componentId: 'herb', quantity: 1 }],
  ...extra,
});
const task = (resultGroups) => ({
  id: 'task-a',
  name: 'Gather',
  enabled: true,
  resolutionMode: 'routed',
  resultGroups,
});

const SHAPES = {
  'an unnamed set': [set('a', '', { checkOutcomeIds: ['tier-Iron'] })],
  'two sets of one name': [
    set('a', 'Ore', { checkOutcomeIds: ['tier-Iron'] }),
    set('b', 'ore', { checkOutcomeIds: [] }),
  ],
  'a set called Failure without the role': [
    set('a', 'Failure', { checkOutcomeIds: ['tier-Iron'] }),
  ],
};

afterEach(() => {
  delete globalThis.Roll;
});

describe('a Routed task routed by outcome ids', () => {
  for (const [shape, resultGroups] of Object.entries(SHAPES)) {
    it(`with ${shape} is valid, starts and awards the set its outcome is assigned to`, async () => {
      const routed = task(resultGroups);
      assert.deepEqual(validateTaskConfiguration(routed, SYSTEM), [], shape);
      const calls = {};
      const engine = makeEngine({
        env: environment({ craftingSystemId: SYSTEM.id, tasks: [routed] }),
        system: SYSTEM,
        calls,
      });
      routedRoll(true);
      const result = await engine.startAttempt({
        viewer: { id: 'user-1', isGM: false },
        actor: DEFAULT_TEST_ACTOR,
        environmentId: 'env-test',
        taskId: 'task-a',
      });
      assert.equal(result.accepted, true, JSON.stringify(result.blockedReasons ?? result));
      assert.equal(result.state, 'succeeded', shape);
      assert.deepEqual(
        calls.created[0].resultGroups.map((group) => group.id),
        ['a'],
        `${shape}: the assigned set is awarded`
      );
    });
  }

  it('still refuses a Simple task whose sets break the name rules', () => {
    const simple = { ...task([set('a', '')]), resolutionMode: 'straight' };
    assert.ok(validateTaskConfiguration(simple, SYSTEM).length > 0);
  });
});

describe('a run started before the upgrade', () => {
  it('routes by name as it did, its set named for the outcome', () => {
    const stored = task([set('a', 'Iron'), set('b', 'Copper')]);
    const { routing: _routing, ...released } = takeRunSnapshot({
      system: SYSTEM,
      environment: {},
      task: stored,
    });
    const start = runStartTask(released, SYSTEM);
    const route = routedGroupsFor({
      groups: start.task.resultGroups,
      tier: { id: 'tier-Iron', name: 'Iron', success: true },
    });
    assert.deepEqual([route.status, route.groups.map((group) => group.id)], ['succeeded', ['a']]);
  });
});
