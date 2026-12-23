/** Drives one raw gathering task through the store, library and runtime projections. */
import { SETTING_KEYS } from '../../src/config/settings.js';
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
  const createAdminStore = await loadAdminStore();
  const settings = new Map([
    ['gatheringConfig', { systems: { 'sys-1': { tasks: [task] } } }],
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
  return get(store.viewState).gatheringConfig.systems['sys-1'].tasks[0];
}

export async function projectGatheringTask(task) {
  const service = richService(task);
  return {
    store: await storeTask(structuredClone(task)),
    library: service._config().systems['sys-1'].tasks[0],
    runtime: service._libraryTaskToRuntimeTask(structuredClone(task)),
  };
}
