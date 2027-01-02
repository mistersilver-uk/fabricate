/**
 * The Checks Studio's route model over one stored system, for the save clash suites (#3847). The
 * store's savers write as the admin store's do, `{ ...stored check, [slot]: value }` onto the
 * system read at call time, then refresh the shown system. `outside(patch)` is a write from
 * another client: it lands in storage at once and reaches the shown system only on `refresh()`,
 * as the shell's `$effect` runs `reseed()`.
 */
import { SvelteMap } from 'svelte/reactivity';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';

import { createSvelteModuleCompiler } from './compile-svelte-module.js';

const MODULE_PATH = 'src/ui/svelte/apps/manager/checks/checksRouteModel.svelte.js';

/** The store saver name, the stored check key and the slot key each slot save writes. */
const SAVERS = Object.freeze({
  saveCraftingCheckSimple: ['craftingCheck', 'simple'],
  saveCraftingCheckRouted: ['craftingCheck', 'routed'],
  saveCraftingCheckProgressive: ['craftingCheck', 'progressive'],
  saveCraftingCheckActive: ['craftingCheck', 'enabled'],
  saveSalvageCheckSimple: ['salvageCraftingCheck', 'simple'],
  saveSalvageCheckRouted: ['salvageCraftingCheck', 'routed'],
  saveSalvageCheckProgressive: ['salvageCraftingCheck', 'progressive'],
  saveSalvageCheckActive: ['salvageCraftingCheck', 'enabled'],
  saveGatheringCheckSimple: ['gatheringCraftingCheck', 'simple'],
  saveGatheringCheckRouted: ['gatheringCraftingCheck', 'routed'],
  saveGatheringCheckProgressive: ['gatheringCraftingCheck', 'progressive'],
  saveGatheringCheckD100: ['gatheringCraftingCheck', 'd100'],
  saveGatheringCheckActive: ['gatheringCraftingCheck', 'enabled'],
});

export const CLASH_SYSTEM = Object.freeze({
  id: 'wildwood',
  resolutionMode: 'simple',
  salvageResolutionMode: 'simple',
  features: { salvage: true, gathering: true },
  craftingCheck: { enabled: true, simple: { rollFormula: '1d20', dc: 12 } },
  salvageCraftingCheck: { enabled: true, simple: { rollFormula: '1d12', dc: 10 } },
  gatheringCraftingCheck: { enabled: true, simple: { rollFormula: '1d20', dc: 12 } },
});

export function openClashCompiler() {
  const compiler = createSvelteModuleCompiler('fabricate-checks-clash-');
  return {
    load: async () => (await compiler.loadWithClosure(MODULE_PATH)).createChecksRouteModel,
    cleanup: () => compiler.cleanup(),
  };
}

/** One model over `system`, with `gatheringMode`; answers the model, its storage and its writes. */
export function openClashWorld(
  createChecksRouteModel,
  { system = CLASH_SYSTEM, gatheringMode = 'simple', onWrite = (value) => value } = {}
) {
  let stored = structuredClone(system);
  const shown = new SvelteMap([['system', structuredClone(system)]]);
  const writes = [];
  const refresh = () => {
    shown.set('system', structuredClone(stored));
    flushSync();
    model.reseed();
    flushSync();
  };
  const store = Object.fromEntries(
    Object.entries(SAVERS).map(([name, [check, slot]]) => [
      name,
      async (value) => {
        writes.push([name, structuredClone(value)]);
        // `onWrite` is the manager's normalize and validate on write: it may reshape or throw.
        const landed = onWrite(structuredClone(value), name);
        stored = { ...stored, [check]: { ...stored[check], [slot]: landed } };
        refresh();
      },
    ])
  );
  const dialogs = [];
  const services = {
    // The three-way route-exit dialog: logs what it was asked and answers its default.
    choiceDialog: async (options) => {
      dialogs.push(options);
      return options.defaultAction;
    },
    getCraftingSystemManager: () => ({
      getSystem: (id) => (id === stored.id ? structuredClone(stored) : null),
    }),
  };
  const model = createChecksRouteModel({
    store: () => store,
    services: () => services,
    selectedSystem: () => shown.get('system'),
    selectedSystemId: () => shown.get('system')?.id || '',
    salvageResolutionMode: () => shown.get('system')?.salvageResolutionMode || 'simple',
    gatheringResolutionMode: () => gatheringMode,
    gatheringModeFromSystem: () => false,
    selectedSystemModifiers: () => [],
    currentView: () => 'checks-gathering',
    components: () => [],
    gatheringTasks: () => [],
  });
  store.confirmDiscardDirtyChecksDraft = async (names) => {
    dialogs.push({ store: names });
    return 'save';
  };
  return {
    model,
    store,
    dialogs,
    writes,
    refresh,
    stored: () => stored,
    /** Another client's write of `check`'s `slot`, merged onto what is stored there. */
    outside(check, slot, patch) {
      const current = stored[check]?.[slot];
      const next =
        patch && typeof patch === 'object' && !Array.isArray(patch)
          ? { ...current, ...patch }
          : patch;
      stored = { ...stored, [check]: { ...stored[check], [slot]: next } };
    },
  };
}

/** A trigger as the Triggers section adds one. */
export const trigger = (id) => ({
  id,
  condition: { type: 'total', op: '>=', value: 18 },
  outcome: 'success',
  breakTools: false,
  tierStep: { mode: 'none', steps: 1, tierId: null },
});
