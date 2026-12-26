/**
 * The mounted harness for Gathering settings' tab view, and the store and snapshot stand-ins its
 * suites drive: a fake store that logs every preview and save, and the real admin store over one
 * system whose settings and system writes a suite reads back.
 */
import { resolve } from 'node:path';

import { writable } from 'svelte/store';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';

import { createServices, makeSystem } from './adminStoreServices.js';
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';
import {
  PAGINATION_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from './svelte-component-harness.js';

export const SETTINGS_VIEW =
  'src/ui/svelte/apps/manager/gathering-settings/GatheringSettingsView.svelte';

/** A harness mounting the tab view; `tmpPrefix` keeps each suite's compile directory its own. */
export function gatheringSettingsHarness(tmpPrefix) {
  return createMountedComponentHarness({
    repoRoot: resolve(import.meta.dirname, '../..'),
    tmpPrefix,
    rawModules: [
      ...FOUNDRY_BRIDGE_RAW_MODULES,
      ...LOCALIZE_OR_RAW_MODULES,
      ...SEARCHABLE_POPOVER_RAW_MODULES,
      'src/ui/svelte/util/listReorderAnnouncement.js',
      'src/ui/svelte/components/stepperLabels.js',
    ],
    compiledModules: [
      ...PAGINATION_COMPILED_MODULES,
      ...SELECT_COMPILED_MODULES,
      'src/ui/svelte/components/Stepper.svelte',
      'src/ui/svelte/components/Chip.svelte',
      'src/ui/svelte/components/Medallion.svelte',
      'src/ui/svelte/components/InspectorCard.svelte',
      'src/ui/svelte/components/Kicker.svelte',
      'src/ui/svelte/components/SearchField.svelte',
      'src/ui/svelte/components/Well.svelte',
      'src/ui/svelte/components/IconButton.svelte',
      SETTINGS_VIEW,
    ],
    componentPath: SETTINGS_VIEW,
  });
}

const settle = () => new Promise((done) => setTimeout(done, 0));

/** Runs `act`, then lets Svelte and the store's promises settle. */
export async function settled(act) {
  act();
  flushSync();
  await settle();
  await settle();
}

export const PREVIEW = Object.freeze({
  taskCount: 2,
  needsResults: ['Fell a Tree'],
  ready: ['Forage'],
});

/** The admin store's surface the view reads, over `sys-1`'s gathering `slice` and `sys-2`'s. */
export function fakeStore(slice, answer = true) {
  const calls = { preview: [], save: [] };
  const record = (log, value) => (request) => {
    log.push(request);
    return value;
  };
  const gatheringConfig = { systems: { 'sys-1': slice, 'sys-2': { resolutionMode: 'd100' } } };
  const store = {
    viewState: writable({ selectedSystem: { id: 'sys-1', name: 'Wilds' }, gatheringConfig }),
    gatheringWorld: () => ({ getSetting: () => null }),
    previewGatheringModeChange: record(calls.preview, PREVIEW),
    setGatheringSystemMode: record(calls.save, answer),
  };
  return { store, calls };
}

/** The real admin store over `sys-1` (in `mode`, its gathering `check` stored), its config also
 * holding `sys-2` (simple), with what it writes: the world settings and the system writes. */
export async function realStore({ mode = 'd100', check = { enabled: true } } = {}) {
  const settings = {
    lastManagedCraftingSystem: 'sys-1',
    gatheringConfig: {
      systems: {
        'sys-1': { resolutionMode: mode, tasks: [] },
        'sys-2': { resolutionMode: 'simple', tasks: [] },
      },
    },
  };
  const systemWrites = [];
  const system = makeSystem({ id: 'sys-1', gatheringCraftingCheck: check });
  const store = createAdminStore(
    createServices(system, [], [], { settings, systemWrites, isGM: () => true })
  );
  await store.refresh();
  return { settings, systemWrites, store, system };
}

export const ECONOMY_SERVICES = Object.freeze({
  getGatheringEconomy: () => null,
  getGatheringStaminaState: () => [],
});

/** A snapshot source over `issues` for `sys-1`, ready to run. */
export function snapshotOf(issues = []) {
  return {
    validation: { issues },
    resolution: { mode: 'd100', source: 'system' },
    slice: { tasks: [{ id: 't1', enabled: true }] },
    environments: [{ id: 'e1', enabled: true }],
    environmentTaskCounts: { e1: { availableTaskCount: 1 } },
  };
}

/** `harness`'s view on its Rules tab for a system in `mode`, with its stored `rules` and failure
 * `policy`; `answer` is what each write returns, and `writes` and `notices` log the writes and
 * the error notices the GM was shown. */
export async function mountModeRules(
  harness,
  { mode, rules = {}, policy, checkOn = false, answer = () => undefined } = {}
) {
  const { store } = fakeStore(mode ? { resolutionMode: mode } : {});
  const writes = [];
  const notices = [];
  store.updateGatheringRules = (systemId, patch) => {
    writes.push(['rules', systemId, patch]);
    return answer();
  };
  store.saveGatheringCheckFailureResultPolicy = (next) => {
    writes.push(['policy', next]);
    return answer();
  };
  const error = (message) => {
    notices.push(message);
  };
  const services = { ...ECONOMY_SERVICES, notify: { error } };
  const snapshot = { ...snapshotOf(), rules, failurePolicy: policy, checkOn };
  const root = await harness.mount({ services, systemId: 'sys-1', store, snapshot });
  await settled(() => root.querySelector('#manager-gathering-settings-tab-rules').click());
  return { root, writes, notices };
}
