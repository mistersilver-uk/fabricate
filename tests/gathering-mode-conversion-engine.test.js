/** A `straight` task the mode election converts validates as d100 and awards exactly what it
 * awarded before, through real composition and the real engine, at the lowest and highest face. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { migrateGatheringSystemModes } from '../src/migration/migrateGatheringSystemModes.js';
import { GatheringEngine } from '../src/systems/GatheringEngine.js';

import { COMPONENTS, systemCheck } from './fixtures/gatheringModeWorldCases.js';
import {
  GatheringDocumentActor,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const SYSTEM_ID = 'system-convert';
const TASK_ID = 'dig';

/** The authored straight task: two results, a leftover enabled drop row, and a modifier with a
 * formula alone, which adds nothing to a d100 roll. */
const STRAIGHT_TASK = {
  id: TASK_ID,
  name: 'Dig',
  enabled: true,
  resolutionMode: 'straight',
  staminaCost: 1,
  gatheringModifier: { provider: 'formula', formula: '1d4' },
  resultGroups: [
    {
      id: 'dig-g',
      name: 'Yield',
      results: [
        { id: 'r1', componentId: 'scrap', quantity: 2 },
        { id: 'r2', componentId: 'ore', quantity: 1, label: 'Ore' },
      ],
    },
  ],
  dropRows: [{ id: 'old', componentId: 'ore', quantity: 5, dropRate: 100, enabled: true }],
};

/** A disabled -100 adjustment keyed on the id the first converted row would take unsuffixed. */
const ENVIRONMENT = {
  id: 'env-convert',
  craftingSystemId: SYSTEM_ID,
  name: 'Quarry',
  enabled: true,
  selectionMode: 'targeted',
  compositionMode: 'automatic',
  tasks: [],
  events: [],
  conditions: {},
  taskDropRateAdjustments: { [TASK_ID]: { 'dig-drop-r1': -100, old: -100 } },
  taskDropRateAdjustmentsEnabled: { [TASK_ID]: false },
};

function legacyWorld() {
  return {
    systems: [
      {
        id: SYSTEM_ID,
        name: 'Convert',
        gatheringCraftingCheck: systemCheck(),
        components: COMPONENTS,
      },
    ],
    gatheringConfig: {
      systems: {
        [SYSTEM_ID]: {
          rules: { rewardSelectionMode: 'allDrops' },
          economy: { stamina: { enabled: true }, nodes: { enabled: false } },
          tasks: [
            structuredClone(STRAIGHT_TASK),
            { id: 'a', name: 'A', resolutionMode: 'd100', dropRows: [] },
            { id: 'b', name: 'B', resolutionMode: 'd100', dropRows: [] },
          ],
        },
      },
    },
    environments: [structuredClone(ENVIRONMENT)],
  };
}

function migratedWorld() {
  const world = legacyWorld();
  const { _gatheringModeReport: report, ...changes } = migrateGatheringSystemModes(world);
  assert.equal(report.converted.length, 1);
  const migrated = { ...world, ...changes };
  // The GM switches the leftover adjustment back on: it must still miss the converted rows.
  migrated.environments[0].taskDropRateAdjustmentsEnabled = { [TASK_ID]: true };
  return migrated;
}

async function attempt(world, { roll, timed }) {
  const [system] = world.systems;
  const environment = structuredClone(world.environments[0]);
  const config = structuredClone(world.gatheringConfig);
  if (timed) config.systems[SYSTEM_ID].tasks[0].timeRequirement = { minutes: 1 };
  const actor = new GatheringDocumentActor('Gatherer', { ownerIds: ['user-gathering'] });
  actor._flags = {
    fabricate: { gatheringState: { stamina: { [SYSTEM_ID]: { current: 5, max: 5 } } } },
  };
  const result = await runRealGatheringAttempt({
    system: { ...system, enabled: true, features: { gathering: true } },
    environment,
    taskId: TASK_ID,
    actor,
    rolls: [roll],
    matureWorldTime: timed ? 300 : null,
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
  });
  return {
    error: result.error?.code ?? null,
    status: result.record?.status ?? null,
    mode: result.record?.resolutionSnapshot?.mode ?? null,
    awards: result.actor.items.map((item) => ({
      name: item.name,
      quantity: item.system?.quantity,
    })),
    stamina: result.actor.getFlag('fabricate', 'gatheringState')?.stamina?.[SYSTEM_ID] ?? null,
  };
}

test('the converted task validates as a d100 task through the engine start gate', () => {
  const [converted] = migratedWorld().gatheringConfig.systems[SYSTEM_ID].tasks;
  const validation = GatheringEngine.prototype._validateStartTask({
    ...converted,
    resolutionMode: 'd100',
  });
  assert.deepEqual(validation, { valid: true, errors: [] });
});

for (const timed of [false, true]) {
  test(`the converted task awards what the straight task awarded${timed ? ', timed' : ''}`, async () => {
    const before = await attempt(legacyWorld(), { roll: 50, timed });
    assert.equal(before.mode, 'straight');
    assert.ok(before.error === null && before.awards.length > 0);
    for (const roll of [1, 100]) {
      const after = await attempt(migratedWorld(), { roll, timed });
      assert.deepEqual(after, { ...before, mode: 'd100' }, `roll ${roll}`);
    }
  });
}

test('a negative modifier on the converted task makes its drops miss at the lowest face', async () => {
  const world = migratedWorld();
  world.gatheringConfig.systems[SYSTEM_ID].tasks[0].gatheringModifier = { value: -1 };
  const missed = await attempt(world, { roll: 1, timed: false });
  assert.equal(missed.mode, 'd100');
  assert.deepEqual(missed.awards, []);
});
