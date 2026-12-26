/**
 * An any-one-of Tool group across a run's life: only the chosen alternative's item is worn when
 * usage applies, a versioned timed run re-checks the group when it resolves, a blind draw leaves
 * out a task whose group the actor cannot meet, and a blocked group is listed by name.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { createGatheringToolAvailability } from '../src/gatheringToolRuntime.js';

import {
  gatherTask,
  held,
  matcher,
  PICK,
  SHOVEL,
  start,
  usesOf,
  viewer,
  world,
} from './helpers/gatheringToolAlternativesWorld.js';
import {
  compendiumSourceItem,
  GatheringDocumentActor,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

test('applying usage wears only the alternative the attempt used', async () => {
  for (const [owned, worn] of [
    [['comp-shovel'], [0, 1]],
    [
      ['comp-pick', 'comp-shovel'],
      [1, 0],
    ],
  ]) {
    const [pick, shovel] = [held('comp-pick'), held('comp-shovel')];
    const items = [pick, shovel].filter((item) => owned.includes(item.componentId));
    const { engine } = world({
      task: gatherTask(),
      items,
      // Only Tool-specific authority counts each use.
      system: { toolBreakage: { authority: 'toolSpecific' } },
    });

    assert.equal((await start(engine)).accepted, true);

    assert.deepEqual([usesOf(pick), usesOf(shovel)], worn);
  }
});

/** A versioned timed run of a task needing the group, held as a Shovel; `beforeMature` drifts it. */
async function versionedTimedRun(beforeMature) {
  const ore = { id: 'ore', name: 'Ore', img: null, registeredItemUuid: 'Item.ore', difficulty: 1 };
  const fixture = gatheringFixture({
    timeRequirement: { minutes: 1 },
    components: [ore],
    dropRows: [{ id: 'row-ore', componentId: 'ore', quantity: 1, dropRate: 100, enabled: true }],
  });
  fixture.task.toolAlternatives = gatherTask().toolAlternatives;
  const library = new Map([PICK, SHOVEL].map((tool) => [tool.id, tool]));
  Object.defineProperty(fixture.environment, '__libraryTools', {
    value: library,
    enumerable: false,
  });
  const actor = new GatheringDocumentActor('Gatherer', { ownerIds: ['user-gathering'] });
  actor.items.push(held('comp-shovel'));
  const result = await runRealGatheringAttempt({
    ...fixture,
    actor,
    versioned: true,
    rolls: [50],
    sources: { 'Item.ore': compendiumSourceItem({ uuid: 'Item.ore', name: 'Ore', img: null }) },
    matureWorldTime: 1000,
    beforeStart: ({ engine }) => {
      engine.systemManager = matcher;
      engine.toolAvailability = createGatheringToolAvailability({ craftingSystemManager: matcher });
    },
    beforeMature: () => beforeMature({ actor, library }),
  });
  assert.equal(result.error, null, JSON.stringify(result.error));
  assert.equal(result.response.accepted, true);
  return result.maturedResult;
}

test('a versioned run that resolves after its actor lost every alternative is refused', async () => {
  const kept = await versionedTimedRun(() => {});
  const lost = await versionedTimedRun(({ actor }) => {
    actor.items.length = 0;
  });

  assert.equal(kept.state, 'succeeded');
  assert.equal(lost.code, 'GATHERING_EXECUTION_REFUSED');
});

test('a versioned run whose group lost every library member is cleared as invalid', async () => {
  const matured = await versionedTimedRun(({ library }) => library.clear());

  assert.equal(matured.state, 'cleared');
  assert.equal(matured.blockedReasons[0].code, 'TASK_MISCONFIGURED');
});

test('a blind draw leaves out a task whose group the actor cannot meet', async () => {
  const free = gatherTask({ id: 'task-free', toolAlternatives: [] });
  const { engine, environment } = world({ task: gatherTask(), blind: true });
  environment.tasks.push(free);
  // The draw takes the first task left in the pool.
  engine.random = () => 0;

  const result = await start(engine, { taskId: null });

  // The gated task, drawn, would be refused for its Tools.
  assert.equal(result.accepted, true);
});

test('a blocked group is listed by its known members’ names, never its reference', async () => {
  const off = (tool, name) => ({ ...tool, name, enabled: false });
  const rowName = async (library) => {
    const { engine } = world({ task: gatherTask(), library });
    const listing = await engine.listForActor({ viewer });
    const [row] = listing.environments[0].tasks[0].tools;
    assert.deepEqual([row.id, row.state], ['alternatives:dig', 'missing']);
    return row.name;
  };

  assert.equal(await rowName([off(PICK, 'Pick')]), 'Pick');
  const both = await rowName([off(PICK, 'Pick'), off(SHOVEL, 'Shovel')]);
  assert.ok(both.includes('Pick') && both.includes('Shovel'), both);
  assert.equal(await rowName([]), 'FABRICATE.App.Gathering.Detail.UnavailableTool');
});
