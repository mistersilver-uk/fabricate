/** A `straight` task the mode election converts validates as d100 and, through real composition
 * and the real engine, awards, spends, depletes, rolls events and hands tools to breakage exactly
 * as it did before, at the lowest and highest face, immediate and timed. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { migrateGatheringSystemModes } from '../src/migration/migrateGatheringSystemModes.js';
import { migrateGatheringSystemRules } from '../src/migration/migrateGatheringSystemRules.js';
import { GatheringEngine } from '../src/systems/GatheringEngine.js';

import { COMPONENTS, systemCheck } from './fixtures/gatheringModeWorldCases.js';
import {
  GatheringDocumentActor,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';
import { composeAsReleasedBuild } from './helpers/releasedBuildComposition.js';

const SYSTEM_ID = 'system-convert';
const TASK_ID = 'dig';
const HERB = 'Compendium.x.Item.herb';
const SOURCES = {
  [HERB]: {
    uuid: HERB,
    name: 'Herb',
    type: 'loot',
    system: { quantity: 1 },
    toObject: () => ({ name: 'Herb', type: 'loot', system: { quantity: 1 } }),
  },
};

/** The authored straight task: a component, an item-only result and one with a stray unit, a
 * leftover enabled row, a positive modifier, a tool and a pool that depletes on success. */
const STRAIGHT_TASK = {
  id: TASK_ID,
  name: 'Dig',
  enabled: true,
  resolutionMode: 'straight',
  staminaCost: 1,
  toolIds: ['pick'],
  nodes: { enabled: true, max: 3, depletionTiming: 'onSuccess' },
  gatheringModifier: { value: 3 },
  resultGroups: [
    {
      id: 'dig-g',
      name: 'Yield',
      results: [
        { id: 'r1', componentId: 'scrap', quantity: 2 },
        { id: 'r2', itemUuid: HERB },
        { id: 'r3', componentId: 'ore', quantity: 1, label: 'Ore', unit: 'kg' },
      ],
    },
  ],
  dropRows: [{ id: 'old', componentId: 'ore', quantity: 5, dropRate: 100, enabled: true }],
};

/** A -100 adjustment keyed on the id the first converted row would take unsuffixed, switched on
 * after migration; an event that fails the attempt on a high face. */
function legacyWorld({ systemRules }) {
  const task = { ...structuredClone(STRAIGHT_TASK), itemSelectionMode: 'allDrops' };
  const policy = { eventPolicy: 'failureWithEvent' };
  return {
    systems: [
      {
        id: SYSTEM_ID,
        name: 'Convert',
        gatheringCraftingCheck: systemCheck(),
        components: COMPONENTS,
        tools: [{ id: 'pick', name: 'Pick', componentId: 'scrap', enabled: true }],
      },
    ],
    gatheringConfig: {
      systems: {
        [SYSTEM_ID]: {
          ...(systemRules && { rules: { rewardSelectionMode: 'allDrops', ...policy } }),
          economy: { stamina: { enabled: true }, nodes: { enabled: true } },
          events: [{ id: 'ambush', name: 'Ambush', enabled: true, dropRate: 50 }],
          tasks: [task, ...['a', 'b'].map((id) => ({ id, resolutionMode: 'd100', dropRows: [] }))],
        },
      },
    },
    environments: [
      {
        id: 'env-convert',
        craftingSystemId: SYSTEM_ID,
        name: 'Quarry',
        enabled: true,
        selectionMode: 'targeted',
        compositionMode: 'automatic',
        tasks: [],
        events: [],
        conditions: {},
        ...(!systemRules && policy),
        taskDropRateAdjustments: { [TASK_ID]: { 'dig-drop-r1': -100, old: -100 } },
        taskDropRateAdjustmentsEnabled: { [TASK_ID]: false },
      },
    ],
  };
}

/** The world after the `1.38.0` election and the `1.41.0` rules, as the runner applies them, and
 * the rules pass's report. */
function migrate(options) {
  const world = legacyWorld(options);
  const { _gatheringModeReport: report, ...changes } = migrateGatheringSystemModes(world);
  assert.equal(report.converted.length, 1);
  const elected = { ...world, ...changes };
  const { _gatheringSystemRulesReport: rules, ...settled } = migrateGatheringSystemRules(elected);
  const migrated = { ...elected, ...settled };
  migrated.environments[0].taskDropRateAdjustmentsEnabled = { [TASK_ID]: true };
  return { migrated, rules };
}
const migratedWorld = (options) => migrate(options).migrated;

/** What the real tool-breakage runtime decides from: the harness stubs tool availability and this
 * double stands in for breakage, so only these inputs are compared. */
function recordingToolBreakage(calls) {
  const record = (stage) => async (args) => {
    const { outcomeStatus, checkBreakage, checkResult, tools } = args;
    const engineEvaluated = checkResult?.engineEvaluated ?? null;
    const breakTools = checkResult?.data?.breakTools ?? null;
    const ids = tools.map((tool) => tool.id);
    calls.push({ stage, outcomeStatus, checkBreakage, engineEvaluated, breakTools, ids });
    return [];
  };
  return { plan: record('plan'), apply: record('apply') };
}

/** One attempt in `world`; `released` starts it as the released build did, before the upgrade. */
async function attempt(world, { face, timed, released = false }) {
  const [system] = world.systems;
  const environment = structuredClone(world.environments[0]);
  const config = structuredClone(world.gatheringConfig);
  if (timed) config.systems[SYSTEM_ID].tasks[0].timeRequirement = { minutes: 1 };
  const actor = new GatheringDocumentActor('Gatherer', { ownerIds: ['user-gathering'] });
  actor._flags = {
    fabricate: { gatheringState: { stamina: { [SYSTEM_ID]: { current: 5, max: 5 } } } },
  };
  const tools = [];
  let restore = () => {};
  const result = await runRealGatheringAttempt({
    system: { ...system, enabled: true, features: { gathering: true } },
    environment,
    taskId: TASK_ID,
    actor,
    rolls: Array.from({ length: 10 }, () => face),
    sources: SOURCES,
    matureWorldTime: timed ? 300 : null,
    toolBreakage: recordingToolBreakage(tools),
    richStateOptions: {
      environmentStore: {
        list: () => [environment],
        get: (id) => (id === environment.id ? environment : null),
        update: async (_id, patch) => Object.assign(environment, structuredClone(patch)),
      },
      getSetting: () => config,
      evaluateExpression: async () => 1,
    },
    richStateMethods: ['evaluateStart', 'composeEnvironment'],
    beforeStart: ({ engine }) => {
      if (released) restore = composeAsReleasedBuild(engine.richState, () => config);
    },
    beforeMature: () => restore(),
  });
  const record = result.record;
  return {
    error: result.error?.code ?? null,
    status: record?.status ?? null,
    mode: record?.resolutionSnapshot?.mode ?? null,
    awards: result.actor.items.map((item) => ({
      name: item.name,
      quantity: item.system?.quantity,
    })),
    stamina: result.actor.getFlag('fabricate', 'gatheringState')?.stamina?.[SYSTEM_ID] ?? null,
    nodes: environment.nodeRuntime ?? null,
    events: (record?.checkResult?.events ?? []).map((event) => event.id ?? event.eventId),
    tools,
  };
}

test('the converted task validates as a d100 task through the engine start gate', () => {
  const [converted] = migratedWorld({ systemRules: true }).gatheringConfig.systems[SYSTEM_ID].tasks;
  const validation = GatheringEngine.prototype._validateStartTask({
    ...converted,
    resolutionMode: 'd100',
  });
  assert.deepEqual(validation, { valid: true, errors: [] });
});

for (const timed of [false, true]) {
  test(`the converted task behaves as the straight task did: system rules${timed ? ', timed' : ''}`, async () => {
    const outcomes = new Set();
    for (const face of [1, 100]) {
      const options = { systemRules: true };
      const before = await attempt(legacyWorld(options), { face, timed, released: true });
      const after = await attempt(migratedWorld(options), { face, timed });
      assert.equal(before.mode, 'straight');
      assert.ok(before.error === null && before.tools.length > 0, `face ${face}`);
      assert.deepEqual(after, { ...before, mode: 'd100' }, `face ${face}`);
      outcomes.add(`${before.status}:${before.awards.length}:${before.events.length}`);
    }
    assert.equal(outcomes.size, 2, 'one face succeeds and awards, the other fails on the event');
  });

  // With no rules object the converted task counts as any d100 task: its two siblings award the
  // best row only, so it is outvoted, named to the GM, and then awards its best row alone.
  test(`an outvoted converted task is named and awards its best row: no rules object${timed ? ', timed' : ''}`, async () => {
    const options = { systemRules: false };
    const { migrated, rules } = migrate(options);
    assert.deepEqual(
      rules.tasks.map(({ taskId, from, to }) => [taskId, from, to]),
      [[TASK_ID, 'allDrops', 'highestRankedDrop']]
    );
    for (const face of [1, 100]) {
      const before = await attempt(legacyWorld(options), { face, timed, released: true });
      const after = await attempt(migrated, { face, timed });
      assert.ok(before.error === null && before.tools.length > 0, `face ${face}`);
      if (face === 1) assert.ok(before.awards.length > 1, 'it awarded every hit before');
      const best = before.awards.slice(0, 1);
      assert.deepEqual(after, { ...before, mode: 'd100', awards: best }, `face ${face}`);
    }
  });
}

test('a negative modifier on the converted task makes its drops miss at the lowest face', async () => {
  const world = migratedWorld({ systemRules: true });
  world.gatheringConfig.systems[SYSTEM_ID].tasks[0].gatheringModifier = { value: -1 };
  const missed = await attempt(world, { face: 1, timed: false });
  assert.equal(missed.mode, 'd100');
  assert.deepEqual(missed.awards, []);
});
