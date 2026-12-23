/**
 * Every client writer of the `gatheringConfig` setting over one shared world, for the write queue
 * suite. `openGatheringWorld` answers each `setSetting` after `latency` ms, as a server does.
 */
import { CompendiumImporter } from '../../src/systems/CompendiumImporter.js';
import { GatheringEnvironmentStore } from '../../src/systems/GatheringEnvironmentStore.js';
import { GatheringRichStateService } from '../../src/systems/GatheringRichStateService.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';

import { createServices, makeSystem } from './adminStoreServices.js';

const ref = (id) => ({ id, modifierId: 'm1', operator: '+', min: null, max: null });
const row = {
  id: 'r1',
  componentId: 'c1',
  quantity: 1,
  dropRate: 50,
  characterModifiers: [ref('d1')],
};

/** A raw setting where every record already has its id, so a write mints none but its own. */
export const baseGatheringConfig = () => ({
  vocabularies: { weather: ['clear', 'rain'], timeOfDay: ['day', 'night'] },
  conditions: { weather: 'clear', timeOfDay: 'day' },
  systems: {
    sys1: {
      resolutionMode: 'd100',
      vocabularies: { biomes: { values: [{ id: 'forest' }, { id: 'swamp' }] } },
      tasks: [
        { id: 't1', name: 'Fell', biomes: ['forest'], dropRows: [structuredClone(row)] },
        { id: 't2', name: 'Forage', dropRows: [] },
      ],
      events: [{ id: 'e1', name: 'Wolves', dropRate: 10, characterModifiers: [ref('v1')] }],
    },
    sys2: { resolutionMode: 'simple', tasks: [] },
  },
});

/**
 * One world: the admin store, the rich state service and an importer over one setting, with a
 * real environment store when `environments` is given. `failWrite(key)` refuses a setting write.
 */
export function openGatheringWorld({
  latency = 0,
  confirm = async () => true,
  failWrite,
  environments,
} = {}) {
  const settings = { lastManagedCraftingSystem: 'sys1', gatheringConfig: baseGatheringConfig() };
  const stored = [];
  let ids = 0;
  const setSetting = async (key, value) => {
    if (latency) await new Promise((done) => setTimeout(done, latency));
    if (failWrite?.(key)) throw new Error('write refused');
    if (key === 'gatheringConfig') stored.push(JSON.stringify(value));
    settings[key] = structuredClone(value);
  };
  const getSetting = (key) => settings[key];
  const system = makeSystem({ gatheringCraftingCheck: { enabled: true } });
  const services = createServices(system, [], [], {
    settings,
    systemWrites: [],
    isGM: () => true,
    confirmDialog: confirm,
    randomID: () => `id${++ids}`,
  });
  services.setSetting = setSetting;
  if (environments) {
    settings.gatheringEnvironments = structuredClone(environments);
    const systemManager = services.getCraftingSystemManager();
    const environmentStore = new GatheringEnvironmentStore({
      getSetting,
      setSetting,
      systemManager,
    });
    services.getGatheringEnvironmentStore = () => environmentStore;
  }
  const rich = new GatheringRichStateService({ getSetting, setSetting, hooks: null });
  const importer = new CompendiumImporter(null, null, { getSetting, setSetting });
  const sys1 = () => settings.gatheringConfig.systems.sys1;
  return { store: createAdminStore(services), rich, importer, settings, stored, sys1 };
}

const S = 'sys1';

/** Each writer, called once as a GM's edit would call it. */
export const GATHERING_CONFIG_WRITERS = Object.freeze({
  updateGatheringConditions: ({ store }) =>
    store.updateGatheringConditions({ systemId: S, weather: 'rain' }),
  updateGatheringVocabulary: ({ store }) =>
    store.updateGatheringVocabulary('weather', ['clear', 'rain', 'snow']),
  toggleGatheringConditionEnabled: ({ store }) =>
    store.toggleGatheringConditionEnabled('weather', false, S),
  addGatheringConditionValue: ({ store }) => store.addGatheringConditionValue('weather', 'fog', S),
  updateGatheringConditionValue: ({ store }) =>
    store.updateGatheringConditionValue('weather', 'rain', { label: 'Downpour' }, S),
  deleteGatheringConditionValue: ({ store }) =>
    store.deleteGatheringConditionValue('weather', 'rain', S),
  addGatheringVocabularyValue: ({ store }) =>
    store.addGatheringVocabularyValue('biomes', 'tundra', S),
  updateGatheringVocabularyValue: ({ store }) =>
    store.updateGatheringVocabularyValue('biomes', 'forest', { label: 'Woods' }, S),
  deleteGatheringVocabularyValue: ({ store }) =>
    store.deleteGatheringVocabularyValue('biomes', 'forest', S),
  updateGatheringRules: ({ store }) => store.updateGatheringRules(S, { maxAttempts: 3 }),
  addGatheringLibraryTask: ({ store }) => store.addGatheringLibraryTask(S),
  updateGatheringLibraryTask: ({ store }) =>
    store.updateGatheringLibraryTask(S, 't1', { img: 'icons/fell.webp' }),
  deleteGatheringLibraryTask: ({ store }) => store.deleteGatheringLibraryTask(S, 't2'),
  duplicateGatheringLibraryTask: ({ store }) => store.duplicateGatheringLibraryTask(S, 't1'),
  addGatheringLibraryEvent: ({ store }) => store.addGatheringLibraryEvent(S),
  updateGatheringLibraryEvent: ({ store }) =>
    store.updateGatheringLibraryEvent(S, 'e1', { name: 'Bears' }),
  deleteGatheringLibraryEvent: ({ store }) => store.deleteGatheringLibraryEvent(S, 'e1'),
  duplicateGatheringLibraryEvent: ({ store }) => store.duplicateGatheringLibraryEvent(S, 'e1'),
  addGatheringDropRowCharacterModifier: ({ store }) =>
    store.addGatheringDropRowCharacterModifier(S, 't1', 'r1', { modifierId: 'm2' }),
  updateGatheringDropRowCharacterModifier: ({ store }) =>
    store.updateGatheringDropRowCharacterModifier(S, 't1', 'r1', 'd1', { operator: '-' }),
  deleteGatheringDropRowCharacterModifier: ({ store }) =>
    store.deleteGatheringDropRowCharacterModifier(S, 't1', 'r1', 'd1'),
  addGatheringEventCharacterModifier: ({ store }) =>
    store.addGatheringEventCharacterModifier(S, 'e1', { modifierId: 'm2' }),
  updateGatheringEventCharacterModifier: ({ store }) =>
    store.updateGatheringEventCharacterModifier(S, 'e1', 'v1', { operator: '-' }),
  deleteGatheringEventCharacterModifier: ({ store }) =>
    store.deleteGatheringEventCharacterModifier(S, 'e1', 'v1'),
  setConditions: ({ rich }) => rich.updateConditions({ conditions: { weather: 'rain' } }),
  setSystemEconomy: ({ rich }) =>
    rich.setSystemEconomy({ systemId: S, economy: { stamina: { enabled: true } } }),
  removeSystem: ({ rich }) => rich.removeSystem('sys2'),
  importGatheringConfig: ({ importer }) =>
    importer._persistGatheringConfig('sys2', {
      system: { resolutionMode: 'routed', tasks: [] },
      shared: { vocabularies: { danger: ['hazardous'] } },
    }),
});
