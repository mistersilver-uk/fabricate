/**
 * The parity capture's gathering seeds, run through the real crafting managers with Foundry's
 * documents stubbed: the mode-card and switched-off seeds store what their rows expect, through
 * the shared gathering writes, the upgrade seed stores a 1.37.0 world and edits its runs as a
 * release left them, and every image they write is one core Foundry ships.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { seedWorld } from './helpers/paritySeedWorld.js';

/** A page that runs each evaluated body in this process, over the stubbed Foundry globals. */
const inProcess = { evaluate: async (body, arg) => body(arg) };

/** `seedGathering` over `seedWorld`, its environment and attempt recorded; `started` is the reply. */
async function seedGatheringWorld(started = { accepted: true, state: 'waitingTime', runId: 'r1' }) {
  const world = await seedWorld();
  globalThis.foundry.utils.deepClone = structuredClone;
  const recorded = { environments: [], attempts: [] };
  Object.assign(globalThis.game.fabricate, {
    getGatheringEnvironmentStore: () => ({
      create: async (data) => {
        recorded.environments.push(data);
      },
    }),
    setSelectedGatheringActorId: async () => {},
    getGatheringRunManager: () => ({
      getActiveRun: (actor, runId) =>
        actor && runId === 'r1' ? { id: runId, status: 'waitingTime' } : null,
    }),
    startGatheringAttempt: async (options) => {
      recorded.attempts.push(options);
      return started;
    },
  });
  const { gatheringSeedSpec, seedGathering } =
    await import('../scripts/foundry-smoke/parity/gatheringSeed.mjs');
  const spec = gatheringSeedSpec();
  const seed = () => seedGathering(inProcess, { actorId: 'akra', spec });
  return { world, recorded, spec, seed };
}

test('the gathering seed stores d100 on one system only, and its tasks grade as the rows expect', async () => {
  const { world, recorded, spec, seed } = await seedGatheringWorld();
  const { systemId, legacyId, runId } = await seed();
  const { savableGatheringMode } = await import('../src/systems/gatheringModeChoice.js');
  const { gatheringModeChangeInput } =
    await import('../src/systems/manager/gatheringModeChange.js');
  const { validateTaskConfiguration } = await import('../src/systems/GatheringEngine.js');
  const slices = globalThis.game.settings.get('fabricate', 'gatheringConfig').systems;
  const world2 = { getSetting: () => null };
  assert.equal(savableGatheringMode(slices[systemId], world2), 'd100');
  assert.equal(savableGatheringMode(slices[legacyId], world2), null, 'Hedgerow stores no mode');
  const system = world.systemManager.getSystem(systemId);
  assert.equal(system.features.gathering, true);
  assert.equal(world.systemManager.getSystem(legacyId).features.gathering, true);
  const change = (toMode) =>
    gatheringModeChangeInput({ tasks: slices[systemId].tasks, fromMode: 'd100', toMode, system });
  const routed = change('routed');
  assert.deepEqual(routed.needsResults, ['Forage Wild Herbs', 'Dig Bitterroot']);
  assert.deepEqual(routed.ready, ['Scrape Ridge Moss', 'Cut Icecap Fronds']);
  assert.equal(routed.formulaMissing, false);
  assert.equal(change('progressive').formulaMissing, true, 'the formula warning row');
  const timed = slices[systemId].tasks.find((task) => task.id === spec.timedTaskId);
  assert.deepEqual(validateTaskConfiguration({ ...timed, resolutionMode: 'd100' }, system), []);
  const components = new Set(system.components.map((component) => component.id));
  for (const task of slices[systemId].tasks) {
    for (const row of task.dropRows) assert.ok(components.has(row.componentId), row.id);
  }
  assert.deepEqual(
    recorded.environments[0].enabledTaskIds,
    spec.tasks.map((task) => task.id)
  );
  assert.equal(recorded.environments[0].craftingSystemId, systemId);
  assert.deepEqual(recorded.attempts, [
    { rememberedActorId: 'akra', environmentId: spec.environmentId, taskId: spec.timedTaskId },
  ]);
  assert.equal(runId, 'r1');
});

test('the gathering seed fails loudly when the timed run does not start waiting', async () => {
  const blocked = { accepted: false, blockedReasons: [{ code: 'TOOL_BLOCKED' }] };
  await assert.rejects((await seedGatheringWorld(blocked)).seed(), /waiting: "TOOL_BLOCKED"/);
  // Accepted, but settled at once: no run is left waiting for the Routed confirmation to count.
  const settled = { accepted: true, state: 'completed', runId: 'r2' };
  await assert.rejects((await seedGatheringWorld(settled)).seed(), /waiting: "completed"/);
});

/** The switched-off seed over the gathering seed: `{ systems, slices, world, spec, legacyId }`. */
async function seedSwitchedOffWorld() {
  const { world, seed } = await seedGatheringWorld();
  const { systemId, legacyId } = await seed();
  const settings = () => globalThis.game.settings.get('fabricate', 'gatheringConfig').systems;
  const wildwood = structuredClone(settings()[systemId]);
  const { seedSwitchedOff, switchedOffSeedSpec } =
    await import('../scripts/foundry-smoke/parity/switchedOffSeed.mjs');
  const spec = switchedOffSeedSpec();
  const systems = await seedSwitchedOff(inProcess, { spec, legacyId });
  return { world, spec, systems, legacyId, systemId, wildwood, slices: settings() };
}

test('the switched-off seed stores each system’s mode and marked task as the rows expect', async () => {
  const { world, spec, systems, legacyId, systemId, wildwood, slices } =
    await seedSwitchedOffWorld();
  const { savableGatheringMode } = await import('../src/systems/gatheringModeChoice.js');
  const { switchOffReadiness } = await import('../src/systems/manager/gatheringSwitchOff.js');
  const noWorld = { getSetting: () => null };
  const readiness = {};
  for (const [key, entry] of Object.entries(spec.systems)) {
    const { id, name } = systems[key];
    const system = world.systemManager.getSystem(id);
    assert.equal(name, system.name);
    assert.equal(savableGatheringMode(slices[id], noWorld), entry.mode, key);
    assert.equal(system.gatheringCraftingCheck.enabled, entry.check, key);
    assert.equal(system.features.gathering, true, key);
    const components = new Set(system.components.map((component) => component.id));
    for (const task of slices[id].tasks) {
      const used = [
        ...(task.dropRows ?? task.itemDrops).map((row) => row.componentId),
        ...task.resultGroups.flatMap((group) => group.results.map((result) => result.componentId)),
      ];
      assert.ok(used.length > 0 && used.every((cid) => components.has(cid)), task.id);
    }
    const marked = slices[id].tasks.find((task) => task.modeSwitchOff);
    if (!entry.markedTaskId) {
      assert.equal(marked, undefined, `${key} marks no task`);
      continue;
    }
    assert.equal(marked.id, entry.markedTaskId);
    assert.equal(marked.enabled, false, 'stored off, as a conversion leaves it');
    // Graded as the store's normalized reading grades it: `dropRows`, else the legacy `itemDrops`.
    const read = { ...marked, dropRows: marked.dropRows ?? marked.itemDrops };
    readiness[key] = switchOffReadiness({
      task: read,
      slice: slices[id],
      system,
      world: noWorld,
    });
  }
  assert.equal(readiness.waiting.ready, false, 'd100 cannot read the waiting task');
  assert.equal(readiness.long.ready, false);
  assert.equal(readiness.long.marker.reason, 'limitedRewards');
  assert.equal(readiness.ready.ready, true, 'd100 reads the ready task’s legacy drops');
  const sloe = slices[systems.ready.id].tasks.find((task) => task.id === 'parity-thorn-sloe');
  assert.equal('dropRows' in sloe, false, 'its drops are stored under itemDrops alone');
  assert.equal(sloe.itemDrops.length, 1);
  assert.equal(savableGatheringMode(slices[systems.simple.id], noWorld), 'simple');
  const burdock = slices[legacyId].tasks.find((task) => task.id === spec.legacyTask.id);
  assert.ok(burdock.modeSwitchOff, 'Hedgerow holds a marked task');
  const hedgerow = world.systemManager.getSystem(legacyId);
  assert.equal(
    switchOffReadiness({
      task: burdock,
      slice: slices[legacyId],
      system: hedgerow,
      world: noWorld,
    }),
    null,
    'a system with no stored mode shows nothing new'
  );
  assert.deepEqual(slices[systemId], wildwood, 'Wildwood is left as the mode-card rows saw it');
  const { default: en } = await import('../lang/en.json', { with: { type: 'json' } });
  const reasons = Object.entries(en.FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason);
  const longest = reasons.toSorted(([, a], [, b]) => b.length - a.length)[0][0];
  assert.equal(longest, 'limitedRewards', 'the narrow editor row carries the longest reason');
});

test('the switched-off restores put back the marker and the check the rows switch on', async () => {
  const { world, spec, systems } = await seedSwitchedOffWorld();
  const { restoreCheck, restoreTask, storedTask } =
    await import('../scripts/foundry-smoke/parity/switchedOffSeed.mjs');
  const ids = { systemId: systems.ready.id, taskId: spec.systems.ready.markedTaskId };
  const marker = storedTask(ids).marker;
  await restoreTask(inProcess, { ...ids, stored: { enabled: true, marker: null } });
  assert.deepEqual(storedTask(ids), { enabled: true, marker: null });
  await restoreTask(inProcess, { ...ids, stored: { enabled: false, marker } });
  assert.deepEqual(storedTask(ids), { enabled: false, marker });
  const check = () => world.systemManager.getSystem(systems.d100Off.id).gatheringCraftingCheck;
  await restoreCheck(inProcess, { systemId: systems.d100Off.id, enabled: true });
  assert.equal(check().enabled, true);
  await restoreCheck(inProcess, { systemId: systems.d100Off.id, enabled: false });
  assert.equal(check().enabled, false);
  assert.equal(check().routed.rollFormula, spec.routed.rollFormula, 'the rest of the check kept');
});

test('the shared gathering writes pick the loot type, create only missing items and patch in place', async () => {
  const world = await seedWorld();
  globalThis.foundry.utils.deepClone = structuredClone;
  const { createParityItems, patchGatheringSlice, storeGatheringSlices, withComponents } =
    await import('../scripts/foundry-smoke/parity/gatheringWrites.mjs');
  const made = await createParityItems({
    items: [{ _id: 'parityA', name: 'A', img: 'icons/svg/item-bag.svg' }],
  });
  assert.deepEqual(made, ['parityA']);
  assert.equal(world.calls[0].list[0].type, 'loot', 'the loot type, never base');
  assert.deepEqual(
    await createParityItems({ items: [{ _id: 'parityA', name: 'A', img: 'x' }] }),
    [],
    'an item the world holds is not made again'
  );
  const ids = { herb: 'c-herb' };
  assert.deepEqual(
    withComponents({ id: 't', itemDrops: [{ id: 'd', item: 'herb' }] }, ids),
    { id: 't', itemDrops: [{ id: 'd', componentId: 'c-herb' }], resultGroups: [] },
    'a task stored under itemDrops keeps that key alone'
  );
  await storeGatheringSlices({
    slices: { s1: { resolutionMode: 'd100', tasks: [{ id: 't', enabled: false, keep: 1 }] } },
  });
  const patched = await patchGatheringSlice({
    systemId: 's1',
    set: { resolutionMode: 'routed' },
    unset: ['resolutionMode'],
    tasks: { t: { enabled: true } },
    append: [{ id: 'u' }],
  });
  assert.deepEqual(patched, { tasks: [{ id: 't', enabled: true, keep: 1 }, { id: 'u' }] });
  await assert.rejects(patchGatheringSlice({ systemId: 'none' }), {
    missingSlice: 'none',
  });
});

/**
 * Every image path the gathering parity seeds write: their specs' `img` fields and each literal
 * `icons/…` path in their source, which covers what the seeds write in the page.
 */
async function seededImagePaths() {
  const { readFileSync } = await import('node:fs');
  const { gatheringSeedSpec } = await import('../scripts/foundry-smoke/parity/gatheringSeed.mjs');
  const { switchedOffSeedSpec } =
    await import('../scripts/foundry-smoke/parity/switchedOffSeed.mjs');
  const { upgradeSeedSpec } = await import('../scripts/foundry-smoke/parity/upgradeSeed.mjs');
  const { progressiveSeedSpec } =
    await import('../scripts/foundry-smoke/parity/progressiveSeed.mjs');
  const paths = new Set();
  const walk = (value) => {
    if (Array.isArray(value)) {
      for (const entry of value) walk(entry);
    } else if (value && typeof value === 'object') {
      for (const [key, entry] of Object.entries(value)) {
        if (key === 'img') paths.add(entry);
        else walk(entry);
      }
    }
  };
  walk(gatheringSeedSpec());
  walk(switchedOffSeedSpec());
  walk(upgradeSeedSpec());
  walk(progressiveSeedSpec());
  for (const file of [
    'gatheringSeed.mjs',
    'gatheringWrites.mjs',
    'switchedOffSeed.mjs',
    'upgradeSeed.mjs',
    'progressiveSeed.mjs',
  ]) {
    const source = readFileSync(
      new URL(`../scripts/foundry-smoke/parity/${file}`, import.meta.url),
      'utf8'
    );
    for (const [literal] of source.matchAll(/icons\/[\w/-]+\.(?:webp|svg)/g)) paths.add(literal);
  }
  return [...paths].toSorted((a, b) => a.localeCompare(b));
}

test('every image the gathering parity seeds write is one core Foundry ships', async (t) => {
  const { existsSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { resolveChromeCache } = await import('../scripts/lib/foundryChromeCache.js');
  const paths = await seededImagePaths();
  assert.ok(paths.length > 5, `found only ${paths.length} seeded image paths`);
  for (const path of paths) assert.match(path, /^icons\//, `${path} is not under core icons/`);
  // The harvested chrome holds the release archive's whole `icons/` tree, so it is the list.
  const cache = resolveChromeCache(fileURLToPath(new URL('..', import.meta.url)));
  if (!cache) {
    t.skip('no local Foundry chrome harvest (.foundry-chrome): run npm run viewlab:chrome:harvest');
    return;
  }
  const missing = paths.filter((path) => !existsSync(join(cache.dir, path)));
  assert.deepEqual(
    missing,
    [],
    `Foundry ${cache.version} ships none of these, so they draw broken`
  );
});

test('the upgrade seed stores 1.37.0 slices through the shared writes, each run snapshot replaced in the flag', async () => {
  await seedWorld();
  globalThis.foundry.utils.deepClone = structuredClone;
  const { seedUpgradeWorld, storeRunSnapshot, upgradeSeedSpec } =
    await import('../scripts/foundry-smoke/parity/upgradeSeed.mjs');
  const { createParityItems } = await import('../scripts/foundry-smoke/parity/gatheringWrites.mjs');
  const spec = upgradeSeedSpec();
  // The items every earlier gathering seed made; the upgrade seed makes only its own.
  await createParityItems({
    items: Object.entries(spec.items)
      .filter(([key]) => !(key in spec.ownItems))
      .map(([key, id]) => ({ _id: id, name: key, img: 'icons/svg/item-bag.svg' })),
  });
  let stored = {};
  const environments = [];
  globalThis.game.settings = {
    get: () => stored,
    set: async (_, __, value) => {
      stored = value;
    },
  };
  globalThis.game.fabricate.getGatheringEnvironmentStore = () => ({
    create: async (environment) => {
      environments.push(environment);
    },
  });
  const inProcess = { evaluate: async (body, arg) => body(arg) };
  const made = await seedUpgradeWorld(inProcess, {
    spec,
    systems: spec.d100,
    environments: spec.d100Environments,
  });
  const [system] = Object.values(made);
  assert.equal(system.name, spec.d100.copperleaf.name);
  const slice = stored.systems[system.id];
  assert.deepEqual(
    environments.map((environment) => environment.craftingSystemId),
    [system.id]
  );
  assert.equal('resolutionMode' in slice, false, 'a 1.37.0 slice stores no mode');
  assert.equal(slice.tasks.length, spec.d100.copperleaf.tasks.length);
  // A run's start snapshot is replaced outright in the actor's run flag, never merged into, so a
  // key a release never wrote is gone; and removed outright for a run that kept none.
  const flags = {
    fabricate: {
      gatheringRuns: {
        active: {
          r: {
            id: 'r',
            economyEvidence: {
              runtimeSnapshot: { task: { resolutionMode: 'd100', checkEnabled: true } },
              other: 1,
            },
          },
        },
      },
    },
  };
  // Foundry's update: a dotted path merges into what is stored, and a `-=` segment deletes.
  const merge = (target, value) => {
    for (const [key, entry] of Object.entries(value)) {
      if (entry && typeof entry === 'object' && target[key] && typeof target[key] === 'object') {
        merge(target[key], entry);
      } else target[key] = structuredClone(entry);
    }
  };
  const actor = {
    id: 'akra',
    getFlag: (scope, key) => flags[scope]?.[key],
    update: async (changes) => {
      for (const [path, value] of Object.entries(changes)) {
        const keys = path.split('.').slice(1);
        const last = keys.pop();
        let at = flags;
        for (const key of keys) at = at[key] ??= {};
        if (last.startsWith('-=')) delete at[last.slice(2)];
        else if (value && typeof value === 'object' && at[last]) merge(at[last], value);
        else at[last] = structuredClone(value);
      }
      return actor;
    },
  };
  let invalidated = 0;
  let readAs = null;
  globalThis.game.fabricate.getGatheringRunManager = () => ({
    invalidateCache: () => {
      invalidated += 1;
    },
    getRun: () => readAs ?? flags.fabricate.gatheringRuns.active.r,
  });
  globalThis.game.actors = { get: () => actor };
  const released = { task: { resolutionMode: 'd100' } };
  const evidence = () => flags.fabricate.gatheringRuns.active.r.economyEvidence;
  assert.deepEqual(
    await storeRunSnapshot({ actorId: 'akra', runId: 'r', snapshot: released }),
    released
  );
  assert.deepEqual(evidence(), { runtimeSnapshot: released, other: 1 }, 'no stamp survives');
  assert.equal(await storeRunSnapshot({ actorId: 'akra', runId: 'r', snapshot: null }), null);
  assert.deepEqual(evidence(), { other: 1 });
  assert.equal(invalidated, 2, 'read back afresh each time');
  // A store that reads the run otherwise than as stored is a product defect, never passed over.
  readAs = { economyEvidence: { runtimeSnapshot: { task: { resolutionMode: 'simple' } } } };
  await assert.rejects(storeRunSnapshot({ actorId: 'akra', runId: 'r', snapshot: released }), {
    misreadRun: 'r',
    stored: released,
    read: readAs.economyEvidence.runtimeSnapshot,
  });
  await assert.rejects(storeRunSnapshot({ actorId: 'akra', runId: 'gone', snapshot: null }), {
    missingRun: 'gone',
  });
});
