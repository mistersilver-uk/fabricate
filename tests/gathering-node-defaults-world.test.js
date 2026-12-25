/**
 * Node pool defaults in a whole world: changing them touches no task and no pool, a pool keeps
 * its task's own rule, an economy patch loses no overlapping write, and they travel with a
 * system's export and import as the rest of its gathering slice does.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { CompendiumImporter } from '../src/systems/CompendiumImporter.js';
import { prepareForImport } from '../src/systems/CraftingSystemExporter.js';
import { GatheringRichStateService } from '../src/systems/GatheringRichStateService.js';

import { exportCurrent, makeHarness } from './helpers/authoringExportHarness.js';
import { buildFullAuthoringFixture, FIXTURE_SYSTEM_ID } from './helpers/fullAuthoringFixture.js';
import { openGatheringWorld } from './helpers/gatheringConfigWriters.js';
import { createPoolWorld, POOL_SYSTEM, poolServices } from './helpers/gatheringPoolWorld.js';
import { emptyCopyOptions } from './helpers/worldEntityIndex.js';

const HOUR = 3600;
const MANUAL = { max: 2, respawn: { policy: 'manual' } };
const REFILL = {
  max: 8,
  respawn: { policy: 'overTime', gainMode: 'refill', intervalUnit: 'hours', intervalAmount: 1 },
};
const fixed = (gainAmount) => ({
  policy: 'overTime',
  gainMode: 'guaranteed',
  gainAmount,
  intervalSeconds: HOUR,
});

/** A pool world whose system stores `defaults`, two tasks (one pooled) and two stored pools. */
function pooledWorld(defaults) {
  const world = createPoolWorld();
  const nodes = { enabled: true, max: 9, current: 9, respawn: fixed(3) };
  const tasks = [
    { id: 'task-a', name: 'task-a', nodes },
    { id: 'task-b', name: 'task-b' },
  ];
  const stored = (current) => ({
    ...nodes,
    current,
    respawn: { ...nodes.respawn, lastEvaluatedWorldTime: 0 },
  });
  const environment = {
    id: 'env-1',
    craftingSystemId: POOL_SYSTEM,
    name: 'env-1',
    enabled: false,
    nodeRuntime: { 'task-a': stored(1), 'task-b': stored(4) },
  };
  const config = {
    systems: { [POOL_SYSTEM]: { economy: { nodes: { enabled: true, defaults } }, tasks } },
  };
  return { world, ...poolServices(world, { environments: [environment], config }) };
}

const tasksOf = (seam) => seam.getSetting(SETTING_KEYS.GATHERING_CONFIG).systems[POOL_SYSTEM].tasks;

describe('changing the defaults', () => {
  it('leaves every task and every stored pool as it was', async () => {
    const { world, store, service, seam } = pooledWorld(MANUAL);
    const before = { tasks: tasksOf(seam), pools: store.get('env-1').nodeRuntime };
    assert.equal(before.tasks.length, 2, 'the fixture has tasks');
    assert.equal(Object.keys(before.pools).length, 2, 'the fixture has pools');
    await world.settle(
      service.setSystemEconomy({ systemId: POOL_SYSTEM, patch: { nodes: { defaults: REFILL } } })
    );
    assert.deepEqual(tasksOf(seam), before.tasks);
    assert.deepEqual(store.get('env-1').nodeRuntime, before.pools);
  });

  it("leaves a pool regaining its own task's amount", async () => {
    const { world, store, service } = pooledWorld(MANUAL);
    await world.settle(
      service.setSystemEconomy({ systemId: POOL_SYSTEM, patch: { nodes: { defaults: REFILL } } })
    );
    await world.settle(service.respawnNodes({ environment: store.get('env-1'), worldTime: HOUR }));
    assert.equal(store.get('env-1').nodeRuntime['task-a'].current, 4, 'the stored 1 plus 3');
  });
});

describe('an economy patch among overlapping writes', () => {
  const nodesPatch = ({ rich }) =>
    rich.setSystemEconomy({ systemId: 'sys1', patch: { nodes: { defaults: REFILL } } });
  const staminaPatch = ({ rich }) =>
    rich.setSystemEconomy({ systemId: 'sys1', patch: { stamina: { enabled: true, max: '12' } } });
  const taskSave = ({ store }) =>
    store.updateGatheringLibraryTask('sys1', 't1', { img: 'fell.webp' });
  const rulesWrite = ({ store }) =>
    store.updateGatheringRules('sys1', { revealPolicy: 'onAttempt' });
  const macroWrite = ({ rich }) =>
    rich.setSystemEconomy({ systemId: 'sys1', economy: { nodes: { enabled: true } } });

  it('lands with each other writer, as the same writes made one by one', async () => {
    const writes = [nodesPatch, staminaPatch, taskSave, rulesWrite, macroWrite];
    const alone = openGatheringWorld({ latency: 1 });
    for (const write of writes) await write(alone);
    const together = openGatheringWorld({ latency: 1 });
    await Promise.all(writes.map((write) => write(together)));
    assert.deepEqual(together.settings.gatheringConfig, alone.settings.gatheringConfig);
    assert.equal(together.sys1().economy.nodes.defaults.max, REFILL.max);
    assert.equal(together.sys1().rules.revealPolicy, 'onAttempt');
    assert.equal(together.sys1().tasks[0].img, 'fell.webp');
  });

  it('keeps a stamina edit that whole-block writes from one earlier copy would lose', async () => {
    const run = async (asPatches) => {
      const world = openGatheringWorld({ latency: 1 });
      const copy = world.rich.systemEconomy('sys1');
      const stamina = { ...copy, stamina: { ...copy.stamina, enabled: true, max: '12' } };
      const nodes = { ...copy, nodes: { ...copy.nodes, defaults: REFILL } };
      await Promise.all(
        asPatches
          ? [staminaPatch(world), nodesPatch(world)]
          : [stamina, nodes].map((economy) =>
              world.rich.setSystemEconomy({ systemId: 'sys1', economy })
            )
      );
      return world.sys1().economy;
    };
    const patched = await run(true);
    assert.equal(patched.stamina.max, '12');
    assert.equal(patched.nodes.defaults.max, REFILL.max);
    assert.notEqual((await run(false)).stamina.max, '12', 'the control loses the stamina edit');
  });
});

describe("a system's export and import", () => {
  const holding = (defaults) => {
    const fixture = buildFullAuthoringFixture();
    const slice = fixture.gatheringConfig.systems[FIXTURE_SYSTEM_ID];
    slice.economy = {
      stamina: { enabled: false },
      nodes: { enabled: true, ...(defaults && { defaults }) },
    };
    slice.tasks[0].nodes = { enabled: true, max: 5, respawn: fixed(3) };
    if (slice.tasks[1])
      slice.tasks[1].nodes = {
        enabled: true,
        max: 5,
        respawn: { ...fixed(1), gainMode: 'refill' },
      };
    return fixture;
  };
  const importInto = async (harness, prepared) => {
    const importer = new CompendiumImporter(harness.systemManager, harness.recipeManager, {
      environmentStore: harness.environmentStore,
      getSetting: harness.getSetting,
      setSetting: harness.setSetting,
      isGM: () => true,
    });
    const { system } = await importer.importFromPackData(prepared, { overwriteExisting: true });
    const rich = new GatheringRichStateService({ getSetting: harness.getSetting });
    return { id: system.id, economy: rich.systemEconomy(system.id), rich };
  };

  it('round-trips the defaults, and the tasks keep their amount and refill', async () => {
    const harness = makeHarness(holding(REFILL));
    const exported = exportCurrent(harness, FIXTURE_SYSTEM_ID);
    const { economy } = await importInto(
      makeHarness(holding(MANUAL)),
      prepareForImport(exported, 'keep')
    );
    assert.equal(economy.nodes.defaults.max, REFILL.max, 'the bundle replaces the stored defaults');
    const tasks = exported.gatheringConfig.system.tasks;
    assert.equal(tasks[0].nodes.respawn.gainAmount, 3);
    if (tasks[1]) assert.equal(tasks[1].nodes.respawn.gainMode, 'refill');
  });

  it('clears stored defaults with a bundle that has none, as the rest of the slice is replaced', async () => {
    const exported = exportCurrent(makeHarness(holding(null)), FIXTURE_SYSTEM_ID);
    const { economy } = await importInto(
      makeHarness(holding(REFILL)),
      prepareForImport(exported, 'keep')
    );
    assert.equal(Object.hasOwn(economy.nodes, 'defaults'), false);
  });

  it('carries the defaults into a copy, leaving the original its own', async () => {
    const exported = exportCurrent(makeHarness(holding(REFILL)), FIXTURE_SYSTEM_ID);
    const copy = prepareForImport(exported, 'copy', emptyCopyOptions());
    const { id, economy, rich } = await importInto(makeHarness(holding(MANUAL)), copy);
    assert.notEqual(id, FIXTURE_SYSTEM_ID);
    assert.equal(economy.nodes.defaults.max, REFILL.max);
    assert.equal(rich.systemEconomy(FIXTURE_SYSTEM_ID).nodes.defaults.max, MANUAL.max);
  });
});
