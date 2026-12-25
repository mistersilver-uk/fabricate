/**
 * The per-task `resolutionMode` and the economy's `resolutionMode`, which the `1.38.0` election
 * deletes, are never written back to a slice that stores a system mode, by the admin store's
 * writes, the rich state's condition write or the economy write. A slice that stores none keeps
 * each task's authored mode, which only the election reads, and no economy mode, which nothing does.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { GatheringRichStateService } from '../src/systems/GatheringRichStateService.js';
import { createAdminStore } from '../src/ui/svelte/stores/adminStore.js';

import { createServices, makeSystem } from './helpers/adminStoreServices.js';

const drops = [{ id: 'r1', componentId: 'c1', quantity: 1, dropRate: 50, enabled: true }];
const authoredTask = (id, resolutionMode) => ({ id, name: id, resolutionMode, dropRows: drops });

/** A config of an elected slice and a legacy one, each with an economy and one task. */
const config = () => ({
  systems: {
    elected: {
      resolutionMode: 'routed',
      economy: { stamina: { enabled: true } },
      tasks: [{ id: 'kept', name: 'Kept', dropRows: drops }],
    },
    legacy: {
      economy: { resolutionMode: 'routed', stamina: { enabled: false } },
      tasks: [authoredTask('own', 'routed')],
    },
  },
});

function richWorld() {
  const settings = new Map([
    ['gatheringConfig', config()],
    ['migrationVersion', '1.38.0'],
  ]);
  const hooks = [];
  const service = new GatheringRichStateService({
    getSetting: (key) => settings.get(key),
    setSetting: async (key, value) => settings.set(key, structuredClone(value)),
    hooks: {
      callAll: (name, payload) => {
        hooks.push([name, payload]);
      },
    },
  });
  return { service, slice: (id) => settings.get('gatheringConfig').systems[id], hooks };
}

test('a condition write keeps no deleted key on an elected slice and the task mode on another', async () => {
  const { service, slice } = richWorld();
  await service.setWeather('rain');
  assert.equal(Object.hasOwn(slice('elected').tasks[0], 'resolutionMode'), false);
  assert.equal(Object.hasOwn(slice('elected').economy, 'resolutionMode'), false);
  assert.equal(slice('legacy').tasks[0].resolutionMode, 'routed', 'the election reads it');
  assert.equal(Object.hasOwn(slice('legacy').economy, 'resolutionMode'), false);
});

test('the economy write and its read report no mode, and drop an unelected slice its own', async () => {
  const { service, slice, hooks } = richWorld();
  const economy = { stamina: { enabled: false }, resolutionMode: 'progressive' };
  const answered = await service.setSystemEconomy({ systemId: 'elected', economy });
  assert.equal(Object.hasOwn(answered, 'resolutionMode'), false);
  assert.equal(Object.hasOwn(slice('elected').economy, 'resolutionMode'), false);
  const [[, payload]] = hooks;
  assert.equal(Object.hasOwn(payload.economy, 'resolutionMode'), false);
  assert.equal(Object.hasOwn(service.systemEconomy('elected'), 'resolutionMode'), false);
  await service.setSystemEconomy({ systemId: 'legacy', economy });
  assert.equal(Object.hasOwn(slice('legacy').economy, 'resolutionMode'), false);
  assert.equal(Object.hasOwn(service.systemEconomy('legacy'), 'resolutionMode'), false);
});

test("the admin store's write keeps no task mode on an elected slice and the own one elsewhere", async () => {
  const settings = { lastManagedCraftingSystem: 'elected', gatheringConfig: config() };
  const services = createServices(makeSystem({ id: 'elected' }), [], [], {
    settings,
    systemWrites: [],
  });
  const store = createAdminStore(services);
  await store.updateGatheringRules('elected', { rewardSelectionMode: 'allDrops' });
  const written = settings.gatheringConfig.systems;
  assert.equal(written.elected.rules.rewardSelectionMode, 'allDrops', 'the premise: it wrote');
  assert.equal(Object.hasOwn(written.elected.tasks[0], 'resolutionMode'), false);
  assert.equal(written.legacy.tasks[0].resolutionMode, 'routed');
});
