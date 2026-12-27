/**
 * A Progressive gathering start refuses, as TASK_MISCONFIGURED and before anything is spent or a
 * run is made, a task with an award step whose component has no finite difficulty of at least 1,
 * naming that step's component. A difficulty that goes bad after start still reaches the award,
 * which refuses it as INVALID_PROGRESSIVE_DIFFICULTY.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gatheringFixture, runRealGatheringAttempt } from './helpers/real-gathering-attempt.js';

function world(costs) {
  const fixture = gatheringFixture({
    mode: 'progressive',
    components: Object.entries(costs).map(([id, difficulty]) => ({
      id,
      name: `${id} name`,
      difficulty,
    })),
    resultGroups: [
      {
        id: 'group-steps',
        name: 'Steps',
        results: Object.keys(costs).map((id) => ({
          id: `step-${id}`,
          componentId: id,
          quantity: 1,
        })),
      },
    ],
  });
  fixture.system.gatheringCraftingCheck.progressive = { rollFormula: '1d20', awardMode: 'equal' };
  fixture.environment.rules.progressiveEvents = false;
  return fixture;
}

const rolled = { success: true, status: 'success', value: 20, data: { total: 20 } };

async function start(costs, options = {}) {
  const result = await runRealGatheringAttempt({
    ...world(costs),
    versioned: true,
    resolvedCheckResult: rolled,
    ...options,
  });
  assert.equal(result.error, null, JSON.stringify(result.error));
  return result;
}

describe('the Progressive start gate', () => {
  for (const [label, cost] of [
    ['zero', 0],
    ['a fraction', 0.5],
    ['no number', null],
    ['a negative', -2],
  ]) {
    it(`refuses a step whose difficulty is ${label}, before anything is spent`, async () => {
      const result = await start({ ore: 2, coal: cost });
      const [reason] = result.response.blockedReasons;
      assert.equal(reason.code, 'TASK_MISCONFIGURED');
      assert.ok(
        reason.data.errors.some((error) => error.includes('coal name')),
        JSON.stringify(reason.data)
      );
      assert.equal(result.runManagerCalls.createTerminalRun.length, 0, 'no run is made');
      assert.equal(result.flagWrites.length, 0, 'nothing on the actor is written');
      assert.deepEqual(result.actor.items, []);
    });
  }

  it('starts a task whose every step can be spent', async () => {
    const result = await start({ ore: 2, coal: 3 });
    assert.equal(result.record?.status, 'succeeded');
  });

  it('leaves a difficulty changed after start to the award', async () => {
    const fixture = world({ ore: 2, coal: 3 });
    const result = await runRealGatheringAttempt({
      ...fixture,
      versioned: true,
      resolvedCheckResult: rolled,
      beforeExecute: () => {
        fixture.system.components[1].difficulty = 0;
      },
    });
    const blocked = (result.response?.blockedReasons ?? []).map((reason) => reason.data?.code);
    assert.deepEqual(blocked, ['INVALID_PROGRESSIVE_DIFFICULTY']);
  });
});
