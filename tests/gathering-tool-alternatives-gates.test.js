/**
 * An any-one-of Tool group uses the first alternative, in authored order, that is held and passes
 * its gates, as crafting does: at the start, at completion and for wear. When some are held and
 * none passes, the first held one's failure refuses the attempt.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { routedRoll, routedSystemCheck } from './helpers/gathering.js';
import {
  gatherTask,
  held,
  PICK,
  SHOVEL,
  start,
  world,
} from './helpers/gatheringToolAlternativesWorld.js';

const TRAINED = { id: 'trained', path: 'rank', op: 'gte', value: 2 };
const gated = (tool) => ({
  ...tool,
  prerequisites: { enabled: true, ids: ['trained'], gateMode: 'usability' },
});
const system = { characterPrerequisites: [TRAINED] };
const both = () => [held('comp-pick'), held('comp-shovel')];

test('a held first alternative that fails its gate gives way to the next that passes', async () => {
  const { engine, planned } = world({
    task: gatherTask(),
    library: [gated(PICK), SHOVEL],
    items: both(),
    system,
  });

  const result = await start(engine);

  assert.equal(result.accepted, true);
  assert.deepEqual(
    planned[0].map((entry) => entry.toolId),
    ['tool-shovel']
  );
});

test('the first alternative is used when it passes its gate', async () => {
  const { engine, planned } = world({
    task: gatherTask(),
    library: [gated(PICK), SHOVEL],
    items: both(),
    system,
    rank: 3,
  });

  assert.equal((await start(engine)).accepted, true);
  assert.deepEqual(
    planned[0].map((entry) => entry.toolId),
    ['tool-pick']
  );
});

test('when every held alternative fails, the first held one’s reason refuses the attempt', async () => {
  const library = [gated(PICK), gated(SHOVEL)];
  for (const [items, refused] of [
    [both(), 'tool-pick'],
    [[held('comp-shovel')], 'tool-shovel'],
  ]) {
    const { engine, planned } = world({ task: gatherTask(), library, items, system });

    const result = await start(engine);

    assert.equal(result.accepted, false);
    const [failure] = result.blockedReasons[0].data.failedRequirements;
    assert.deepEqual([failure.tool.id, failure.reasonCode], [refused, 'TOOL_PREREQUISITE_FAILED']);
    assert.deepEqual(result.blockedReasons[0].data.failedRequirements.length, 1);
    assert.deepEqual(planned, []);
  }
});

test('a failing legacy formula gate gives way to the next alternative', async () => {
  const formula = { ...PICK, requirement: { formula: '@rank' } };
  const { engine, planned } = world({
    task: gatherTask(),
    library: [formula, SHOVEL],
    items: both(),
    toolRequirement: async () => ({ allowed: false, reasonCode: 'REQUIREMENT_FAILED' }),
  });

  assert.equal((await start(engine)).accepted, true);
  assert.deepEqual(
    planned[0].map((entry) => entry.toolId),
    ['tool-shovel']
  );
});

test('timed completion wears the alternative that passes its gate', async () => {
  const task = gatherTask({ timeRequirement: { minutes: 10 } });
  const { engine, actor, planned } = world({
    task,
    library: [gated(PICK), SHOVEL],
    items: both(),
    system,
  });
  const run = {
    id: 'run-waiting',
    actorUuid: actor.uuid,
    status: 'waitingTime',
    craftingSystemId: 'system-a',
    environmentId: 'env-a',
    taskId: 'task-a',
    economyEvidence: { runtimeSnapshot: { task, check: routedSystemCheck() } },
  };
  engine.runManager.getMaturedWaitingRuns = async () => [{ actor, run }];

  routedRoll(true);
  try {
    assert.equal((await engine.processWorldTime(100)).completed.length, 1);
  } finally {
    delete globalThis.Roll;
  }
  assert.deepEqual(
    planned[0].map((entry) => entry.toolId),
    ['tool-shovel']
  );
});
