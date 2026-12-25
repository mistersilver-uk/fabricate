/** Drives one raw gathering task through the store, library and runtime projections. */
import { SETTING_KEYS } from '../../src/config/settings.js';
import {
  GATHERING_SYSTEM_MODE_VERSION,
  runtimeResolutionStamp,
} from '../../src/systems/gatheringResolutionMode.js';
import { GatheringRichStateService } from '../../src/systems/GatheringRichStateService.js';

let counter = 0;

async function loadAdminStore() {
  Object.assign(globalThis, {
    foundry: { utils: { randomID: () => `rid-${++counter}` } },
    game: { user: { isGM: true }, system: { id: 'dnd5e' }, actors: [], fabricate: null },
    ui: { notifications: { warn: () => {}, error: () => {} } },
  });
  const { createAdminStore } = await import('../../src/ui/svelte/stores/adminStore.js');
  return createAdminStore;
}

function richService(task) {
  const settings = new Map([
    [SETTING_KEYS.GATHERING_CONFIG, { systems: { 'sys-1': { tasks: [task] } } }],
  ]);
  return new GatheringRichStateService({
    getSetting: (key) => settings.get(key),
    setSetting: async (key, value) => settings.set(key, value),
    settingKey: SETTING_KEYS.GATHERING_CONFIG,
  });
}

async function storeTask(task) {
  return (await openStore({ tasks: [task] })).projectedSlice().tasks[0];
}

/** An admin store over one system's raw gathering `slice`, its projected slice and its settings. */
async function openStore(slice) {
  const createAdminStore = await loadAdminStore();
  const settings = new Map([
    ['gatheringConfig', { systems: { 'sys-1': slice } }],
    ['lastManagedCraftingSystem', ''],
  ]);
  const store = createAdminStore({
    getSetting: (key) => settings.get(key),
    setSetting: async (key, value) => settings.set(key, value),
    getCraftingSystemManager: () => ({ getSystems: () => [], getSystem: () => null }),
    getRecipeManager: () => ({ getRecipes: () => [] }),
  });
  await store.refresh();
  const { get } = await import('svelte/store');
  const projectedSlice = () => get(store.viewState).gatheringConfig.systems['sys-1'];
  return { store, settings, projectedSlice };
}

/** One raw gathering slice through the rich-state read, the store projection and a store save. */
export async function projectGatheringSlice(slice) {
  const { store, settings, projectedSlice } = await openStore(structuredClone(slice));
  const read = projectedSlice();
  await store.updateGatheringRules('sys-1', { eventLimit: 2 });
  const service = new GatheringRichStateService({
    getSetting: () => ({ systems: { 'sys-1': structuredClone(slice) } }),
  });
  return {
    library: service._config().systems['sys-1'],
    store: read,
    saved: settings.get('gatheringConfig').systems['sys-1'],
  };
}

/** The stamp composition writes for an upgraded system that stores no mode: d100, check on. */
const UPGRADED_STAMP = runtimeResolutionStamp({ migrationVersion: GATHERING_SYSTEM_MODE_VERSION });

export async function projectGatheringTask(task) {
  const service = richService(task);
  return {
    store: await storeTask(structuredClone(task)),
    library: service._config().systems['sys-1'].tasks[0],
    runtime: service._libraryTaskToRuntimeTask(structuredClone(task), null, UPGRADED_STAMP),
  };
}
