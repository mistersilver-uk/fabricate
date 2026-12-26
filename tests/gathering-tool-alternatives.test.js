/**
 * A gathering task's any-one-of Tool groups (`toolAlternatives`): the start and listing gates, the
 * alternative that takes usage and breakage, the completion re-check against the start snapshot,
 * and the stale-member rule, through the real availability and breakage runtimes.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  classifyGatheringToolStates,
  createGatheringToolAvailability,
} from '../src/gatheringToolRuntime.js';
import { resolveTaskTools } from '../src/systems/gatheringTaskTools.js';

import { routedRoll, routedSystemCheck } from './helpers/gathering.js';
import {
  gatherTask,
  held,
  matcher,
  PICK,
  SHOVEL,
  start,
  viewer,
  world,
} from './helpers/gatheringToolAlternativesWorld.js';

const toolRow = async (engine) => {
  const listing = await engine.listForActor({ viewer });
  return listing.environments[0].tasks[0];
};

test('owning only the second alternative starts the attempt, and only it takes wear', async () => {
  const { engine, planned } = world({ task: gatherTask(), items: [held('comp-shovel')] });

  const result = await start(engine);

  assert.equal(result.accepted, true);
  assert.deepEqual(
    planned[0].map((entry) => entry.toolId),
    ['tool-shovel']
  );
  assert.equal(planned[0][0].itemRef.itemUuid, 'item-comp-shovel');
});

test('holding every alternative wears the first in authored order', async () => {
  const reversed = gatherTask({
    toolAlternatives: [{ id: 'dig', toolIds: ['tool-shovel', 'tool-pick'] }],
  });
  for (const [task, first] of [
    [gatherTask(), 'tool-pick'],
    [reversed, 'tool-shovel'],
  ]) {
    const { engine, planned } = world({ task, items: [held('comp-pick'), held('comp-shovel')] });
    assert.equal((await start(engine)).accepted, true);
    assert.deepEqual(
      planned[0].map((entry) => entry.toolId),
      [first]
    );
  }
});

test('owning no alternative refuses the start with TOOL_BLOCKED naming the group', async () => {
  const { engine, planned } = world({ task: gatherTask(), items: [held('comp-axe')] });

  const result = await start(engine);

  assert.equal(result.accepted, false);
  assert.deepEqual(
    result.blockedReasons.map((reason) => reason.code),
    ['TOOL_BLOCKED']
  );
  assert.deepEqual(
    result.blockedReasons[0].data.missing.map((tool) => tool.id),
    ['alternatives:dig']
  );
  assert.deepEqual(planned, []);
});

test('a group whose members are all deleted or switched off is a blocked reference', async () => {
  const disabled = (tool) => ({ ...tool, enabled: false });
  for (const library of [[], [disabled(PICK), disabled(SHOVEL)], [disabled(PICK)]]) {
    const { engine } = world({
      task: gatherTask(),
      library,
      items: [held('comp-pick'), held('comp-shovel')],
    });

    const result = await start(engine);

    assert.equal(result.accepted, false);
    assert.equal(result.blockedReasons[0].code, 'TOOL_BLOCKED');
    assert.deepEqual(result.blockedReasons[0].data.missingToolIds, ['alternatives:dig']);
  }
});

test('a group with one usable member resolves to that Tool itself', () => {
  const { environment } = world({
    task: gatherTask(),
    library: [{ ...PICK, enabled: false }, SHOVEL],
  });

  const resolved = resolveTaskTools({ environment, task: gatherTask() });

  assert.deepEqual(resolved.tools, [SHOVEL]);
  assert.deepEqual(resolved.missingToolIds, []);
});

test('a stand-in built from usable members leaves a switched-off member out', () => {
  const third = { id: 'tool-hoe', componentId: 'comp-hoe', enabled: false };
  const task = gatherTask({
    toolAlternatives: [{ id: 'dig', toolIds: ['tool-pick', 'tool-hoe', 'tool-shovel'] }],
  });
  const { environment } = world({ task, library: [PICK, third, SHOVEL] });

  const [standIn] = resolveTaskTools({ environment, task }).tools;

  assert.equal(standIn.id, 'alternatives:dig');
  assert.deepEqual(
    standIn.alternatives.map((tool) => tool.id),
    ['tool-pick', 'tool-shovel']
  );
});

test('a presence-only match satisfies the group and is spared wear', async () => {
  const { engine, planned } = world({ task: gatherTask(), items: [held('comp-shovel', false)] });

  assert.equal((await start(engine)).accepted, true);
  assert.deepEqual(planned[0], []);
});

test("a station's virtual member satisfies the group with no wear", async () => {
  const { engine, planned } = world({ task: gatherTask() });
  const presentTools = { systemId: 'system-a', toolIds: ['tool-shovel'] };

  assert.equal((await start(engine)).accepted, false);
  assert.equal((await start(engine, { presentTools })).accepted, true);
  assert.deepEqual(planned.at(-1), []);
});

test('availability items hold only the chosen alternative', async () => {
  const availability = createGatheringToolAvailability({
    craftingSystemManager: matcher,
    evaluator: null,
  });
  const { environment, system } = world({ task: gatherTask() });
  const [standIn] = resolveTaskTools({ environment, task: gatherTask() }).tools;
  const actor = { items: [held('comp-pick'), held('comp-shovel')] };

  const result = await availability.check({ actor, system, task: gatherTask(), tools: [standIn] });

  assert.equal(result.available, true);
  assert.deepEqual(
    result.items.map((item) => item.id),
    ['item-comp-pick']
  );
});

test('the listing shows one row per group, agreeing with the start', async () => {
  for (const items of [[held('comp-shovel')], []]) {
    const { engine } = world({ task: gatherTask(), items });

    const row = await toolRow(engine);
    const started = await start(engine);

    assert.deepEqual(
      row.tools.map((tool) => tool.id),
      ['alternatives:dig']
    );
    assert.equal(row.tools[0].state, items.length > 0 ? 'present' : 'missing');
    assert.equal(
      row.blockedReasons.some((reason) => reason.code === 'TOOL_BLOCKED'),
      !started.accepted
    );
  }
});

test('a broken alternative reads damaged only when no other works', () => {
  const broken = {
    ...held('comp-pick'),
    getFlag: (ns, flag) => ns === 'fabricate' && flag === 'toolBroken',
  };
  const { environment } = world({ task: gatherTask() });
  const [standIn] = resolveTaskTools({ environment, task: gatherTask() }).tools;
  const state = (items) =>
    classifyGatheringToolStates({
      actor: { items },
      tools: [standIn],
      craftingSystemManager: matcher,
    })[0].state;

  assert.equal(state([broken]), 'damaged');
  assert.equal(state([broken, held('comp-shovel')]), 'present');
  assert.equal(state([]), 'missing');
});

test('an opaque blind task nulls the refusal data', async () => {
  const { engine } = world({ task: gatherTask(), blind: true });

  const result = await start(engine);

  assert.equal(result.blockedReasons[0].code, 'TOOL_BLOCKED');
  assert.equal(result.blockedReasons[0].data, null);
});

test('timed completion re-checks the start snapshot, not the live task', async () => {
  const { engine, environment, actor } = world({
    task: gatherTask({ timeRequirement: { minutes: 10 } }),
    items: [held('comp-shovel')],
  });
  // The live task now needs a Tool nobody holds; the run's snapshot still holds the group.
  environment.tasks[0] = gatherTask({ toolAlternatives: [{ id: 'dig', toolIds: ['tool-pick'] }] });
  const run = {
    id: 'run-waiting',
    actorUuid: actor.uuid,
    status: 'waitingTime',
    craftingSystemId: 'system-a',
    environmentId: 'env-a',
    taskId: 'task-a',
    economyEvidence: { runtimeSnapshot: { task: gatherTask(), check: routedSystemCheck() } },
  };
  engine.runManager.getMaturedWaitingRuns = async () => [{ actor, run }];

  routedRoll(true);
  let result;
  try {
    result = await engine.processWorldTime(100);
  } finally {
    delete globalThis.Roll;
  }

  assert.equal(result.completed.length, 1);
  assert.deepEqual(
    result.completed[0].run.usedTools.map((entry) => entry.toolId),
    ['tool-shovel']
  );
});
