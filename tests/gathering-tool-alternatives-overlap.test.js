/**
 * Where a task's Tool requirements overlap, each held item takes wear once: a group naming a Tool
 * the task already requires is met by it, and a Tool two groups choose is one entry. Also the
 * blocked-reference refusal of an opaque blind task, and the no-service presence fallback.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveTaskTools } from '../src/systems/gatheringTaskTools.js';

import {
  gatherTask,
  GROUP,
  held,
  start,
  usesOf,
  viewer,
  world,
} from './helpers/gatheringToolAlternativesWorld.js';

/** Both Tools held, Tool-specific authority so each use counts; the wear each item took. */
async function wearFor(task) {
  const [pick, shovel] = [held('comp-pick'), held('comp-shovel')];
  const { engine, planned } = world({
    task,
    items: [pick, shovel],
    system: { toolBreakage: { authority: 'toolSpecific' } },
  });
  assert.equal((await start(engine)).accepted, true);
  return { uses: [usesOf(pick), usesOf(shovel)], planned: planned[0].map((entry) => entry.toolId) };
}

test('a group naming a required Tool is met by it, and the item is worn once', async () => {
  const task = gatherTask({ toolIds: ['tool-pick'] });
  const { environment } = world({ task });

  assert.deepEqual(
    resolveTaskTools({ environment, task }).tools.map((tool) => tool.id),
    ['tool-pick']
  );
  assert.deepEqual(await wearFor(task), { uses: [1, 0], planned: ['tool-pick'] });
});

test('a Tool two groups both choose is worn once', async () => {
  const twin = { ...GROUP, id: 'dig-again' };

  const worn = await wearFor(gatherTask({ toolAlternatives: [GROUP, twin] }));

  assert.deepEqual(worn, { uses: [1, 0], planned: ['tool-pick'] });
});

test('an opaque blind task refuses a blocked reference without its data', async () => {
  const stale = gatherTask({ toolAlternatives: [], toolIds: ['tool-gone'] });
  for (const task of [gatherTask(), stale]) {
    const { engine, environment } = world({ task, library: [], blind: true });
    environment.rules = { blindCandidateGate: 'allMatching' };

    const result = await start(engine, { taskId: null });
    const listing = await engine.listForActor({ viewer });

    assert.deepEqual(
      result.blockedReasons.map(({ code, data }) => [code, data]),
      [['TOOL_BLOCKED', null]]
    );
    // The blind listing names no task's Tools at all, only that nothing can be drawn.
    const listed = listing.environments[0].blockedReasons;
    assert.deepEqual(
      listed.map(({ code, data }) => [code, data]),
      [['BLIND_NO_CANDIDATE', null]]
    );
  }
});

test('with no availability service, a station supplying any alternative meets the group', async () => {
  const { engine } = world({ task: gatherTask() });
  engine.toolAvailability = null;
  const presentTools = { systemId: 'system-a', toolIds: ['tool-shovel'] };

  assert.equal((await start(engine)).accepted, false);
  assert.equal((await start(engine, { presentTools })).accepted, true);
});
