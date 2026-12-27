/**
 * What a player's browser receives for a blind place: the listing, the drop breakdown and the
 * start response, serialised whole, against sentinels whose open-gate controls must hold them.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { d100Rule } from '../src/systems/gatheringD100Rule.js';

import {
  ENVIRONMENT_ID,
  GM,
  MODES,
  PLAYER,
  SENTINEL,
  TIERS,
  composedWorld,
  holds,
  keyPaths,
  plainTask,
  playerPayload,
  playerWorld,
  sentinelTask,
} from './helpers/gatheringPlayerWorld.js';

const opaqueRow = (payload) => payload.listing.environments[0].tasks[0];
const place = (payload) => payload.listing.environments[0];
const codes = (reasons) => reasons.map((reason) => reason.code);

// The secrets of the sentinel task a player must never receive before discovering it.
const TASK_SECRETS = [
  SENTINEL.task,
  SENTINEL.name,
  SENTINEL.description,
  SENTINEL.cost,
  SENTINEL.nodeMax,
  SENTINEL.tool,
  SENTINEL.drop,
  SENTINEL.minutes * 60,
  SENTINEL.yield,
  SENTINEL.amount,
];
// What only a transparent Simple or Routed row previews: its outcomes; no other mode holds them.
const OUTCOME_SECRETS = new Set([SENTINEL.yield, SENTINEL.amount]);
const PREVIEWS_OUTCOMES = (mode) => mode.startsWith('simple') || mode === 'routed';
// Secrets no transparent row carries, the DC aside; the control is the world the engine reads.
const WORLD_SECRETS = [SENTINEL.dc, SENTINEL.failure, SENTINEL.modifier];

test('an opaque row carries no opaque task fact in any mode or tier', async () => {
  for (const mode of MODES) {
    for (const tier of TIERS) {
      const label = `${mode} at ${tier}`;
      const world = await playerWorld({ mode, tier });
      const hidden = JSON.stringify(await playerPayload(world));
      const gm = JSON.stringify(await playerPayload(world, GM));
      const targeted = JSON.stringify(
        await playerPayload(await playerWorld({ mode, tier, selectionMode: 'targeted' }))
      );
      for (const secret of TASK_SECRETS) {
        if (secret === SENTINEL.drop && mode !== 'd100') continue;
        assert.equal(holds(hidden, secret), false, `${label}: ${secret} leaks`);
        // A blind place's GM row previews no Progressive steps either, so it is no control there.
        if (OUTCOME_SECRETS.has(secret) && !PREVIEWS_OUTCOMES(mode)) continue;
        assert.ok(holds(gm, secret), `${label}: the GM control holds ${secret}`);
      }
      assert.ok(holds(targeted, SENTINEL.cost), `${label}: a targeted row names its cost`);
      assert.ok(holds(targeted, SENTINEL.name), `${label}: a targeted row names its task`);
      const seeds = `${JSON.stringify(composedWorld(world))}${JSON.stringify(world.system)}`;
      for (const secret of WORLD_SECRETS) {
        assert.equal(holds(hidden, secret), false, `${label}: ${secret} leaks`);
        // A rolling Simple or Routed row's check card names its DC; nothing else names a secret.
        const sent = secret === SENTINEL.dc && ['simple-on', 'routed'].includes(mode);
        assert.equal(holds(targeted, secret), sent, `${label}: ${secret} sent is ${sent}`);
        assert.ok(holds(seeds, secret), `${label}: the world holds ${secret}`);
      }
      if (mode !== 'd100') {
        assert.equal(holds(targeted, SENTINEL.drop), false, `${label}: inactive drop rows`);
        assert.ok(holds(seeds, SENTINEL.drop), `${label}: the world holds its drop rows`);
      }
    }
  }
});

test('an opaque row sends no event entry at any tier, and a GM sees every event', async () => {
  for (const tier of TIERS) {
    const world = await playerWorld({ tier });
    const hidden = await playerPayload(world);
    assert.deepEqual(opaqueRow(hidden).rich.events, [], tier);
    assert.deepEqual(place(hidden).events, [], tier);
    assert.equal(holds(JSON.stringify(hidden), SENTINEL.event), false, tier);
    const gm = await playerPayload(world, GM);
    assert.equal(place(gm).tasks[0].rich.events.length, 2, `${tier}: the GM control`);
  }
});

const OPAQUE_KEYS = [
  'action',
  'attemptable',
  'blind',
  'blockedReasons',
  'description',
  'label',
  'name',
  'rich.conditions.timeOfDay',
  'rich.conditions.weather',
  'rich.events',
  'rich.risk',
  'visibility.description',
  'visibility.diagnostic',
  'visibility.reasonCode',
  'visible',
];

test('an opaque row has exactly the allowed keys, at any depth', async () => {
  for (const mode of MODES) {
    const row = opaqueRow(await playerPayload(await playerWorld({ mode })));
    assert.deepEqual(keyPaths(row), OPAQUE_KEYS, mode);
    assert.equal(row.action, 'blindGather');
    assert.equal(row.name, null);
  }
});

// The d100 failure rules a system may store: none, a natural 1, and a bar.
const FAILURE_RULES = [
  { failureRule: 'none', failureBelow: 12 },
  { failureRule: 'natural1', failureBelow: 40 },
  { failureRule: 'threshold', failureBelow: 12 },
];

// Each pair differs only in an opaque task's facts that leave every task attemptable.
const PAIRS = {
  'event count': [
    { events: [{ id: 'event-a', name: 'One', enabled: true, dropRate: 10 }] },
    {
      events: [
        { id: 'event-a', name: 'One', enabled: true, dropRate: 10 },
        { id: 'event-b', name: 'Two', enabled: true, dropRate: 20 },
        { id: 'event-c', name: 'Three', enabled: true, dropRate: 30 },
      ],
    },
  ],
  'drop row count': [
    { tasks: [plainTask('plain-task')] },
    {
      tasks: [
        plainTask('plain-task', {
          dropRows: [1, 2, 3].map((n) => ({
            id: `r${n}`,
            componentId: 'herb',
            quantity: 1,
            dropRate: 20,
          })),
        }),
      ],
    },
  ],
  'stamina cost': [
    { tasks: [plainTask('plain-task', { staminaCost: 2 })] },
    { tasks: [plainTask('plain-task', { staminaCost: 7 })] },
  ],
  'node pool': [
    {
      tasks: [
        plainTask('plain-task', {
          nodes: { enabled: true, max: 9, current: 5, respawn: { policy: 'manual' } },
        }),
      ],
    },
    {
      tasks: [
        plainTask('plain-task', {
          nodes: { enabled: true, max: 20, current: 20, respawn: { policy: 'nonRegenerating' } },
        }),
      ],
    },
  ],
  tools: [
    { tasks: [plainTask('plain-task')] },
    { tasks: [plainTask('plain-task', { toolIds: ['tool-axe'] })] },
  ],
  'character modifier': [
    { tasks: [plainTask('plain-task')] },
    {
      tasks: [
        plainTask('plain-task', {
          dropRows: [
            {
              id: 'plain-task-row',
              componentId: 'herb',
              quantity: 1,
              dropRate: 40,
              characterModifiers: [{ id: 'ref', modifierId: SENTINEL.modifier, operator: '+' }],
            },
          ],
        }),
      ],
    },
  ],
  'time requirement': [
    { tasks: [plainTask('plain-task')] },
    { tasks: [plainTask('plain-task', { timeRequirement: { minutes: 30 } })] },
  ],
  'simple check': [{ mode: 'simple-off' }, { mode: 'simple-on' }],
  'failure rule': FAILURE_RULES.slice(0, 2).map((d100) => ({ d100 })),
  'simple outcomes': [
    { mode: 'simple-on', tasks: [plainTask('plain-task')] },
    {
      mode: 'simple-on',
      tasks: [
        plainTask('plain-task', {
          resultGroups: [
            {
              id: 'g',
              name: 'Yield',
              results: [{ id: 'r', componentId: 'herb', quantityFormula: '2d6' }],
            },
            {
              id: 'f',
              name: 'Miss',
              role: 'failure',
              results: [{ id: 'm', componentId: 'herb', quantity: 3 }],
            },
          ],
        }),
      ],
    },
  ],
  'simple difficulty': [
    { mode: 'simple-on', tasks: [plainTask('plain-task', { dcOverride: 11 })] },
    { mode: 'simple-on', tasks: [plainTask('plain-task', { dcOverride: 23 })] },
  ],
};

/** A world's blind start response with its run id cleared, so two worlds compare. */
async function startResponse(world) {
  const result = await world.engine.startAttempt({
    viewer: PLAYER,
    actor: world.actor,
    environmentId: ENVIRONMENT_ID,
    interactive: false,
  });
  return { ...result, runId: null, run: result.run && { ...result.run, id: null } };
}

test("paired worlds that differ only in an opaque task's facts send a player identical payloads", async () => {
  for (const [fact, [left, right]] of Object.entries(PAIRS)) {
    for (const tier of fact === 'event count' ? ['dangerLevelOnly'] : TIERS) {
      const label = `${fact} at ${tier}`;
      const worlds = [await playerWorld({ tier, ...left }), await playerWorld({ tier, ...right })];
      const [a, b] = await Promise.all(worlds.map((world) => playerPayload(world)));
      assert.equal(place(a).attemptable, true, label);
      assert.equal(JSON.stringify(a), JSON.stringify(b), `${label}: the player payloads differ`);
      const [gmA, gmB] = await Promise.all(worlds.map((world) => playerPayload(world, GM)));
      assert.notEqual(JSON.stringify(gmA), JSON.stringify(gmB), `${label}: the GM control`);
    }
  }
});

// The player sees their own stamina fall, so a start response may report what the attempt cost; a
// timed start waits on the run manager this world doubles, and its surfaces have their own test.
const STARTED_SAME = Object.keys(PAIRS).filter(
  (fact) => !['stamina cost', 'time requirement'].includes(fact)
);
// The sentinel task's two result sets are more than a progressive task may hold.
const STARTABLE_MODES = MODES.filter((mode) => mode !== 'progressive');

test('paired worlds send a player identical blind start responses', async () => {
  for (const fact of STARTED_SAME) {
    const responses = [];
    for (const overrides of PAIRS[fact]) {
      // One candidate, so the draw is the same in both worlds.
      const tasks = [plainTask('plain-task')];
      const world = await playerWorld({ tier: 'dangerLevelOnly', tasks, ...overrides });
      const result = await startResponse(world);
      assert.equal(result.accepted, true, `${fact}: ${JSON.stringify(result.blockedReasons)}`);
      responses.push(JSON.stringify(result));
    }
    assert.equal(responses[0], responses[1], `${fact}: the start responses differ`);
  }
});

test('a blind start response names no task secret but the cost the player paid', async () => {
  for (const mode of STARTABLE_MODES) {
    const world = await playerWorld({ mode, tasks: [sentinelTask({ timeRequirement: null })] });
    const started = await startResponse(world);
    assert.equal(started.accepted, true, `${mode}: ${JSON.stringify(started.blockedReasons)}`);
    const text = JSON.stringify(started);
    for (const secret of [...TASK_SECRETS, ...WORLD_SECRETS]) {
      if (secret === SENTINEL.cost) continue;
      assert.equal(holds(text, secret), false, `${mode}: ${secret} leaks from the start`);
    }
    const gm = JSON.stringify(await playerPayload(world, GM));
    assert.ok(holds(gm, SENTINEL.name), `${mode}: the GM control names the task`);
  }
});

test('a discovered task is clear, and another actor or scope reveals nothing', async () => {
  for (const mode of ['d100', 'simple-on', 'routed', 'progressive']) {
    await discoveredOnlyByItsActor(mode);
  }
});

async function discoveredOnlyByItsActor(mode) {
  const discover = async (reveal) => {
    const world = await playerWorld({ mode, tier: 'full' });
    await reveal(world);
    return place(await playerPayload(world));
  };
  const own = await discover(({ service, actor }) =>
    service.revealTask(actor, { environmentId: ENVIRONMENT_ID, taskId: SENTINEL.task })
  );
  const [row] = own.discoveredTasks;
  assert.equal(row?.id, SENTINEL.task, `${mode}: the discovered task is listed`);
  assert.equal(row.rich.stamina.cost, SENTINEL.cost, 'a discovered task names its cost');
  assert.equal(row.rich.nodes.max, SENTINEL.nodeMax, 'a discovered task names its pool');
  assert.deepEqual(row.rich.events, [], "a discovered task sends no event, as its place doesn't");
  assert.equal(row.visibility.diagnostic, null, "a player's transparent row has no diagnostic");
  assert.equal(own.tasks[0].action, 'blindGather', 'the generic row stays opaque');
  assert.equal(own.discoveredTaskCount, 1);
  assert.equal(own.discoveredTasks.length, 1, `${mode}: no task it has not found is listed`);
  const simple = ['simple-on', 'routed'].includes(mode);
  if (simple) assert.equal(row.check.dc, SENTINEL.dc, 'the control: its own card names the DC');
  if (mode === 'routed') {
    const yields = row.outcomes.tiers.flatMap((tier) => tier.yields.map(({ id }) => id));
    assert.deepEqual(yields, [SENTINEL.yield], 'a discovered Routed task sends its outcomes');
  }
  if (mode === 'progressive') {
    assert.equal(row.check.rolls, true, 'a discovered Progressive task sends its check');
    assert.equal('progressive' in row, false, 'and no award steps in a blind place');
    assert.deepEqual(row.blockedReasons, [], 'and no step or static refusal reason');
  }

  const other = await discover(({ service }) =>
    service.revealTask(
      {
        id: 'actor-other',
        uuid: 'Actor.actor-other',
        getFlag: () => null,
        setFlag: async () => null,
      },
      { environmentId: ENVIRONMENT_ID, taskId: SENTINEL.task }
    )
  );
  const scoped = await discover(({ service, actor }) =>
    service.revealTask(actor, {
      environmentId: ENVIRONMENT_ID,
      taskId: SENTINEL.task,
      scope: 'global',
    })
  );
  for (const [label, entry] of [
    [`${mode}: another actor`, other],
    [`${mode}: another scope`, scoped],
  ]) {
    assert.deepEqual(entry.discoveredTasks, [], `${label} reveals nothing`);
    assert.equal(entry.discoveredTaskCount, 0, label);
    const text = JSON.stringify(entry);
    const secrets = {
      'simple-on': [SENTINEL.cost, SENTINEL.dc, SENTINEL.yield, '"outcomes"', '"check"'],
      routed: [SENTINEL.cost, SENTINEL.dc, SENTINEL.yield, '"outcomes"', '"check"'],
      progressive: [SENTINEL.cost, '"check"'],
    }[mode] ?? [SENTINEL.cost];
    for (const secret of secrets) {
      assert.equal(holds(text, secret), false, `${label}: ${secret}`);
    }
  }
}

function blockedWorld(toolCheck, options = {}) {
  return playerWorld({
    tasks: [sentinelTask(), plainTask('plain-task', { toolIds: ['tool-axe'] })],
    toolCheck,
    ...options,
  });
}

const missingTool = () => ({
  available: false,
  missing: [{ componentId: 'herb', note: SENTINEL.provider }],
  failedRequirements: [{ code: SENTINEL.provider }],
});

test('an opaque row collapses task reasons to one generic answer, in the place reasons too', async () => {
  const blocked = await playerPayload(await blockedWorld(missingTool));
  assert.equal(place(blocked).attemptable, false);
  assert.deepEqual(codes(opaqueRow(blocked).blockedReasons), ['BLIND_NO_CANDIDATE']);
  assert.deepEqual(codes(place(blocked).blockedReasons), ['BLIND_NO_CANDIDATE']);
  assert.deepEqual(codes(blocked.listing.blockedReasons), ['BLIND_NO_CANDIDATE']);
  assert.equal(holds(JSON.stringify(blocked), 'TOOL_BLOCKED'), false);
  const gm = await playerPayload(await blockedWorld(missingTool), GM);
  assert.ok(codes(place(gm).tasks[0].blockedReasons).includes('TOOL_BLOCKED'), 'GM control');
});

test('an opaque row keeps a world reason first and adds no generic one beside it', async () => {
  const world = await blockedWorld(missingTool);
  world.engine.isGamePaused = () => true;
  const payload = await playerPayload(world);
  assert.deepEqual(codes(opaqueRow(payload).blockedReasons), ['GAME_PAUSED']);
  assert.deepEqual(codes(place(payload).blockedReasons), ['GAME_PAUSED']);
});

test('an attemptable place sends an opaque row with no reasons, even when its first task is blocked', async () => {
  const world = await playerWorld({
    tasks: [sentinelTask(), plainTask('plain-task')],
    toolCheck: ({ task }) => (task.id === SENTINEL.task ? missingTool() : { available: true }),
  });
  const row = opaqueRow(await playerPayload(world));
  assert.equal(row.attemptable, true);
  assert.deepEqual(row.blockedReasons, []);
});

test('a scene-gated blind place keeps the scene reason its banner reads', async () => {
  const world = await playerWorld({ env: { sceneUuid: 'Scene.sentinel' } });
  world.engine.sceneAccess = {
    canAttempt: () => ({ allowed: false, code: 'SCENE_TOKEN_BLOCKED' }),
  };
  const payload = await playerPayload(world);
  assert.deepEqual(codes(place(payload).blockedReasons), ['SCENE_TOKEN_BLOCKED']);
  assert.deepEqual(codes(opaqueRow(payload).blockedReasons), ['SCENE_TOKEN_BLOCKED']);
});

test("a player's listed tool reason carries tool ids, never the provider records", async () => {
  const world = await blockedWorld(missingTool, { selectionMode: 'targeted' });
  const payload = JSON.stringify(await playerPayload(world));
  assert.ok(holds(payload, 'TOOL_BLOCKED'), 'the targeted row names its tool reason');
  assert.equal(holds(payload, SENTINEL.provider), false, 'the provider records leak');
  const gm = JSON.stringify(await playerPayload(world, GM));
  assert.ok(holds(gm, SENTINEL.provider), 'the GM control keeps the provider records');
});

test('a place counts only the tasks its viewer may see, and discoveries among them', async () => {
  for (const selectionMode of ['targeted', 'blind']) {
    const world = await playerWorld({ selectionMode });
    world.engine.evaluator = {
      evaluateVisibility: async ({ task }) => ({ visible: task.id !== SENTINEL.task }),
    };
    await world.service.revealTask(world.actor, {
      environmentId: ENVIRONMENT_ID,
      taskId: SENTINEL.task,
    });
    const entry = place(await playerPayload(world));
    assert.equal(entry.composedTaskCount, 1, selectionMode);
    assert.equal(entry.discoveredTaskCount, 0, `${selectionMode}: a gated reveal is not counted`);
    assert.equal(place(await playerPayload(world, GM)).composedTaskCount, 2, 'GM control');
  }
});

test('the start refusal after Attempt is unchanged by the collapsed listing reasons', async () => {
  for (const [gate, expected] of [
    ['attemptableOnly', ['BLIND_NO_CANDIDATE']],
    ['allMatching', ['TOOL_BLOCKED']],
  ]) {
    const world = await playerWorld({
      tasks: [sentinelTask()],
      rules: { blindCandidateGate: gate },
      toolCheck: missingTool,
    });
    const listing = await playerPayload(world, PLAYER, []);
    assert.deepEqual(codes(opaqueRow(listing).blockedReasons), ['BLIND_NO_CANDIDATE'], gate);
    const refusal = await world.engine.startAttempt({
      viewer: PLAYER,
      actor: world.actor,
      environmentId: ENVIRONMENT_ID,
      interactive: false,
    });
    assert.deepEqual(codes(refusal.blockedReasons), expected, gate);
    assert.equal(refusal.blockedReasons[0].data ?? null, null, `${gate}: the code, not its data`);
  }
});

function storedRunWorld(snapshot) {
  const run = {
    id: 'run-1',
    status: 'succeeded',
    craftingSystemId: 'system-test',
    environmentId: ENVIRONMENT_ID,
    taskId: 'blind',
    economyEvidence: {
      risk: 'safe',
      events: [{ id: 'event-a' }],
      characterModifierSnapshot: snapshot,
    },
  };
  return playerWorld().then((world) => {
    world.engine.runManager = {
      ...world.engine.runManager,
      getActiveRuns: () => [],
      getRunHistory: () => [run],
      findActiveRunForTask: () => null,
    };
    world.engine.listingBuilder.runManager = world.engine.runManager;
    return world;
  });
}

test('an opaque history entry sends no character modifier contribution and no event', async () => {
  const snapshot = {
    rows: [
      { rowId: SENTINEL.drop, contributions: [{ contribution: 2, modifierId: SENTINEL.modifier }] },
      { rowId: 'row-b', contributions: [{ contribution: 3 }] },
    ],
    events: [{ eventId: 'event-a', contributions: [{ contribution: -1 }] }],
  };
  const player = (await playerPayload(await storedRunWorld(snapshot), PLAYER, [])).listing;
  const evidence = player.history[0].economyEvidence;
  assert.equal('characterModifierSnapshot' in evidence, false, 'not even a sum');
  assert.deepEqual(evidence.events, []);
  assert.equal(evidence.risk, 'safe', "the place's risk");
  const gm = (await playerPayload(await storedRunWorld(snapshot), GM, [])).listing;
  assert.equal(
    gm.history[0].economyEvidence.characterModifierSnapshot.rows.length,
    2,
    'GM control'
  );
});

const rowOf = (payload, id) => place(payload).tasks.find((task) => task.id === id);

test('a clear row says whether its check rolls, and a d100 row sends no check', async () => {
  const expected = { 'simple-on': true, 'simple-off': false, routed: true, progressive: true };
  for (const mode of MODES) {
    const world = await playerWorld({ mode, selectionMode: 'targeted' });
    const payload = await playerPayload(world);
    const row = rowOf(payload, SENTINEL.task);
    if (mode in expected) {
      assert.equal(row.check.rolls, expected[mode], mode);
    } else {
      assert.equal('check' in row, false, `${mode} sends no check`);
    }
    if (mode.startsWith('simple')) {
      assert.equal(row.successChance, null, `${mode}: no chance on the row`);
      assert.equal(holds(JSON.stringify(payload), 'successChance":0'), false, mode);
      for (const breakdown of payload.breakdowns) {
        assert.equal(breakdown.successChance ?? null, null, `${mode}: no chance in the breakdown`);
      }
    }
  }
});

test('a clear row names the seconds its wait takes, and null when it takes no time', async () => {
  const world = await playerWorld({ selectionMode: 'targeted' });
  const payload = await playerPayload(world);
  assert.deepEqual(rowOf(payload, SENTINEL.task).duration, { seconds: SENTINEL.minutes * 60 });
  assert.equal(rowOf(payload, SENTINEL.task).hasTimeRequirement, true);
  assert.equal(rowOf(payload, 'plain-task').duration, null);
  assert.equal(rowOf(payload, 'plain-task').hasTimeRequirement, false);
});

test('a discovered task names its duration, as a targeted task does', async () => {
  const world = await playerWorld({ tier: 'full' });
  await world.service.revealTask(world.actor, {
    environmentId: ENVIRONMENT_ID,
    taskId: SENTINEL.task,
  });
  const [row] = place(await playerPayload(world)).discoveredTasks;
  assert.deepEqual(row.duration, { seconds: SENTINEL.minutes * 60 });
});

const breakdownOf = (payload, index = 0) => payload.breakdowns[index];

test('a d100 breakdown carries the normalised failure rule, and no other mode carries one', async () => {
  for (const mode of MODES) {
    const world = await playerWorld({ mode, selectionMode: 'targeted' });
    const breakdown = breakdownOf(await playerPayload(world));
    if (mode === 'd100') {
      // The stored bar of 150 is outside 2 to 99, so the rule reads the default bar.
      assert.deepEqual(breakdown.failureRule, { rule: 'threshold', below: 5 });
    } else {
      assert.equal('failureRule' in breakdown, false, `${mode} sends no failure rule`);
    }
  }
});

test("an undiscovered task's breakdown carries no failure rule at any setting", async () => {
  for (const d100 of FAILURE_RULES) {
    const payload = await playerPayload(await playerWorld({ d100 }));
    for (const breakdown of payload.breakdowns) {
      assert.equal('failureRule' in breakdown, false, `${d100.failureRule}: no failure rule`);
    }
    const gm = await playerPayload(await playerWorld({ d100 }), GM);
    assert.equal('failureRule' in breakdownOf(gm), true, `${d100.failureRule}: the GM control`);
  }
});

test('a d100 breakdown names a natural 1, and sends null when the rule is none', async () => {
  for (const [d100, expected] of [
    [
      { failureRule: 'natural1', failureBelow: 40 },
      { rule: 'natural1', below: 2 },
    ],
    [
      { failureRule: 'threshold', failureBelow: 12 },
      { rule: 'threshold', below: 12 },
    ],
    [{ failureRule: 'none', failureBelow: 12 }, null],
  ]) {
    const world = await playerWorld({ selectionMode: 'targeted' });
    world.system.gatheringCraftingCheck.d100 = d100;
    assert.deepEqual(
      breakdownOf(await playerPayload(world)).failureRule,
      expected,
      d100.failureRule
    );
  }
});

test("a find's listed chance counts the rule's failing faces, and a task modifier moves it not", async () => {
  for (const d100 of FAILURE_RULES.slice(1)) {
    for (const gatheringModifier of [0, 30]) {
      const label = `${d100.failureRule} with a modifier of ${gatheringModifier}`;
      const dropRows = [{ id: 'row', componentId: 'herb', quantity: 1, dropRate: 100 }];
      const tasks = [plainTask('plain-task', { dropRows, gatheringModifier })];
      const world = await playerWorld({ selectionMode: 'targeted', d100, tasks });
      const payload = await playerPayload(world, PLAYER, ['plain-task']);
      const faces = d100Rule.failingFaces(world.system);
      const listed = d100Rule.listedRate(100, faces) / 100;
      assert.ok(listed < 1, `${label}: the rule caps the find`);
      assert.equal(breakdownOf(payload).drops[0].finalChance, listed, label);
      assert.equal(place(payload).tasks[0].successChance, listed, `${label}: the row's chance`);
    }
  }
});

test('a Routed failing outcome lists its yields only where the failure policy permits', async () => {
  for (const [routedFailure, sent] of [
    ['never', false],
    ['perRecord', true],
  ]) {
    const targeted = await playerWorld({
      mode: 'routed',
      selectionMode: 'targeted',
      routedFailure,
    });
    const payload = await playerPayload(targeted);
    const spoil = rowOf(payload, SENTINEL.task).outcomes.tiers.find((tier) => tier.fail);
    assert.equal(spoil?.id, 'tier-spoil', `${routedFailure}: the failing outcome is listed`);
    const text = JSON.stringify(payload);
    assert.equal(holds(text, SENTINEL.failureYield), sent, `${routedFailure}: failure yield`);
    const opaque = JSON.stringify(
      await playerPayload(await playerWorld({ mode: 'routed', routedFailure }))
    );
    assert.equal(holds(opaque, SENTINEL.failureYield), false, `${routedFailure}: opaque row`);
    assert.equal(holds(opaque, SENTINEL.yield), false, `${routedFailure}: opaque success yield`);
  }
});
