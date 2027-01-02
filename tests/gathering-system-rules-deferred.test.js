/**
 * A `1.41.0` gathering rules pass that was deferred, then a save before it retries (F1). Until the
 * world's version reaches `1.41.0`, every write keeps what the pass votes on as stored: a place's
 * own event rules, a task's own reward selection, and a slice that stored no rules stays without
 * them. So the retry settles exactly as a clean run would have, whether a weather change, a node
 * count or a Manager edit came between. From `1.41.0` on, writes strip as before.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { migrateGatheringSystemModes } from '../src/migration/migrateGatheringSystemModes.js';
import { MigrationRunner } from '../src/migration/MigrationRunner.js';
import { RETIRED_PLACE_RULE_KEYS } from '../src/systems/gatheringAwaitedRules.js';
import { GatheringEnvironmentStore } from '../src/systems/GatheringEnvironmentStore.js';
import { GatheringRichStateService } from '../src/systems/GatheringRichStateService.js';
import { createAdminStore } from '../src/ui/svelte/stores/adminStore.js';

import { createServices, makeSystem } from './helpers/adminStoreServices.js';
import { dispatchMigrationSummary } from './helpers/migrationPassDriver.js';

const S = 'sys1';
const place = (id, own = {}) => ({
  id,
  name: `Place ${id}`,
  craftingSystemId: S,
  enabled: false,
  ...own,
});
const task = (id, itemSelectionMode) => ({
  id,
  name: `Task ${id}`,
  dropRows: [],
  itemSelectionMode,
});

/**
 * A world at `version` whose d100 system stored no rules: two of three places fail on an event and
 * two of three tasks award every drop, so a pass writes both; a Simple system holds the Progressive
 * switch alone. The admin store, the rich state service and the environment store share its
 * settings, as a GM's client does.
 */
function world(version = '1.40.0') {
  const settings = {
    migrationVersion: version,
    lastManagedCraftingSystem: S,
    craftingSystems: [{ id: S, name: 'Wildwood' }],
    gatheringConfig: {
      systems: {
        [S]: {
          resolutionMode: 'd100',
          tasks: [task('t1', 'allDrops'), task('t2', 'allDrops'), task('t3', 'highestRankedDrop')],
        },
        sys2: { resolutionMode: 'simple', rules: { progressiveEvents: false }, tasks: [] },
      },
    },
    gatheringEnvironments: [
      place('fen', { eventPolicy: 'failureWithEvent', hazardLimit: 2 }),
      place('moor', { eventPolicy: 'failureWithEvent' }),
      place('glade', { eventSelectionMode: 'allDrops' }),
    ],
  };
  const getSetting = (key) => settings[key];
  const setSetting = async (key, value) => {
    settings[key] = structuredClone(value);
  };
  let ids = 0;
  const system = makeSystem({ features: { gathering: true } });
  const services = createServices(system, [], [], {
    settings,
    systemWrites: [],
    isGM: () => true,
    confirmDialog: async () => true,
    randomID: () => `id${++ids}`,
  });
  services.setSetting = setSetting;
  const warnings = [];
  const environments = new GatheringEnvironmentStore({
    getSetting,
    setSetting,
    systemManager: services.getCraftingSystemManager(),
    warn: (message) => {
      warnings.push(message);
    },
  });
  services.getGatheringEnvironmentStore = () => environments;
  const rich = new GatheringRichStateService({
    getSetting,
    setSetting,
    environmentStore: environments,
    hooks: null,
  });
  return { settings, rich, environments, admin: createAdminStore(services), warnings };
}

/** A pass over the world, its recipe corpus unreadable when `unreadable`. */
function runPass({ settings }, { unreadable = false } = {}) {
  const corpus = {
    loadAll: async () => {
      throw new Error('probe: the recipe corpus could not be read');
    },
    createOrUpdateAll: async () => {},
  };
  return new MigrationRunner({
    getSetting: (key) => settings[key],
    setSetting: async (key, value) => {
      settings[key] = structuredClone(value);
    },
    ...(unreadable && { recipeCorpus: corpus }),
  }).run();
}

/** What the pass settled: each slice's rules, which records still hold their own, and the lines. */
async function settled(probe, summary) {
  const { systems } = probe.settings.gatheringConfig;
  const { logged } = await dispatchMigrationSummary(summary);
  return {
    version: probe.settings.migrationVersion,
    rules: Object.fromEntries(Object.entries(systems).map(([id, slice]) => [id, slice.rules])),
    ownTasks: systems[S].tasks.filter((entry) => Object.hasOwn(entry, 'itemSelectionMode')),
    ownPlaces: probe.settings.gatheringEnvironments.filter((entry) =>
      RETIRED_PLACE_RULE_KEYS.some((key) => Object.hasOwn(entry, key))
    ),
    lines: logged.map((entry) => entry.join(' ')).join('\n'),
  };
}

const clean = async () => {
  const probe = world();
  return settled(probe, await runPass(probe));
};

/** A deferred pass, then `between`, then the retry. */
async function deferredThen(between) {
  const probe = world();
  const deferred = await runPass(probe, { unreadable: true });
  assert.equal(deferred.deferred, true, 'the unreadable corpus defers the pass');
  await between(probe);
  return { probe, after: await settled(probe, await runPass(probe)) };
}

const WRITES = {
  'a weather change': ({ rich }) => rich.setConditions({ weather: 'rain' }),
  'a node count write': ({ environments }) =>
    environments.patchNodeRuntime('fen', (runtime) => ({ ...runtime, t1: { current: 1 } })),
  'a Manager edit through the admin store': async ({ admin }) => {
    await admin.updateGatheringLibraryTask(S, 't1', { img: 'icons/fell.webp' });
    await admin.updateGatheringConditions({ systemId: S, weather: 'rain' });
  },
};

for (const [name, write] of Object.entries(WRITES)) {
  test(`a deferred pass retried after ${name} settles as a clean run`, async () => {
    // Break: drop the retired keys on that write, and the retry votes on nothing.
    const expected = await clean();
    assert.equal(expected.rules[S].eventPolicy, 'failureWithEvent', 'the clean run votes');
    assert.equal(expected.rules[S].rewardSelectionMode, 'allDrops');

    const { after } = await deferredThen(write);

    assert.deepEqual(after, expected);
  });
}

test('while the pass waits, a write leaves a slice that stored no rules without them', async () => {
  // Break: keep the retired keys but write the normalized rules, and the retry finds rules.
  for (const [name, write] of Object.entries(WRITES)) {
    const probe = world();
    await runPass(probe, { unreadable: true });
    await write(probe);
    const { systems } = probe.settings.gatheringConfig;
    assert.equal(Object.hasOwn(systems[S], 'rules'), false, `${name}: no rules are written`);
    assert.deepEqual(systems.sys2.rules, { progressiveEvents: false }, `${name}: the switch alone`);
  }
});

test('while the pass waits, a rule the GM edits is stored as the GM set it', async () => {
  // Break: treat every slice that stored no rules as unedited, and the GM's rule is lost.
  const edit = ({ admin }) =>
    admin.updateGatheringRules(S, { eventPolicy: 'successWithEvent', eventLimit: 3 });
  const { probe, after } = await deferredThen(edit);
  assert.equal(after.rules[S].eventPolicy, 'successWithEvent', 'the retry keeps the GM’s rule');
  assert.equal(after.rules[S].eventLimit, 3);
  assert.deepEqual(after.ownPlaces, [], 'the places still lose their own');
  assert.equal(probe.settings.migrationVersion, '1.41.0');
});

test('while the pass waits, a write keeps the stored keys without a warning', async () => {
  const probe = world();
  // Break: warn whatever the version, and a save of the stored list names the kept keys.
  await probe.environments.update('fen', { name: 'Fen of Sighs' });
  await probe.environments.save(probe.environments.list());
  const fen = probe.settings.gatheringEnvironments.find((entry) => entry.id === 'fen');
  assert.deepEqual([fen.eventPolicy, fen.hazardLimit], ['failureWithEvent', 2], 'kept as stored');
  assert.deepEqual(probe.warnings, []);
});

test('a place’s kept event rules never reach a composed place', async () => {
  // Break: compose the place as stored, and its own rules ride along.
  const probe = world();
  const fen = probe.environments.get('fen');
  assert.equal(fen.eventPolicy, 'failureWithEvent', 'the store keeps it while the pass waits');
  const composed = probe.rich.composeEnvironment(fen, { id: S });
  for (const key of RETIRED_PLACE_RULE_KEYS) assert.equal(Object.hasOwn(composed, key), false, key);
  assert.equal(composed.rules.eventPolicy, 'successWithEvent', 'the system’s rules apply');
});

test('from 1.41.0 a write strips the retired keys and writes the rules', async () => {
  const probe = world('1.41.0');
  await probe.environments.patchNodeRuntime('fen', (runtime) => ({
    ...runtime,
    t1: { current: 1 },
  }));
  await probe.rich.setConditions({ weather: 'rain' });
  const after = await settled(probe, { ran: 0 });
  assert.deepEqual(after.ownPlaces, []);
  assert.deepEqual(after.ownTasks, []);
  assert.equal(Object.hasOwn(probe.settings.gatheringConfig.systems[S], 'rules'), true);
});

test('a 1.37.0 world elects the same modes before and after a weather change', async () => {
  // Break: drop a task's own reward selection on that write, and a straight task is switched off.
  const straight = {
    id: 'dig',
    name: 'Dig',
    resolutionMode: 'straight',
    itemSelectionMode: 'allDrops',
    resultGroups: [
      {
        id: 'g',
        name: 'Yield',
        results: [
          { id: 'r1', componentId: 'ore', quantity: 1 },
          { id: 'r2', componentId: 'ore', quantity: 2 },
        ],
      },
    ],
  };
  const probe = world('1.37.0');
  probe.settings.gatheringConfig.systems[S] = {
    tasks: [straight, task('a', 'allDrops'), task('b', 'allDrops')],
  };
  const elect = () =>
    migrateGatheringSystemModes(
      structuredClone({
        systems: [{ id: S, name: 'Wildwood' }],
        gatheringConfig: probe.settings.gatheringConfig,
        environments: [],
      })
    )._gatheringModeReport;
  const summary = ({ converted, switchedOff }) => ({
    converted: converted.length,
    switchedOff: switchedOff.map((entry) => entry.reason),
  });
  const before = summary(elect());
  assert.equal(before.converted, 1, 'the straight task converts to d100');

  await probe.rich.setConditions({ weather: 'rain' });

  assert.deepEqual(summary(elect()), before);
});
