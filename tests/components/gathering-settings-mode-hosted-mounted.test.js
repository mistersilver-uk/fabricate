/** Gathering settings hosts the mode cards for a system that stores a mode, else the callout that
 * says the world has not finished its upgrade. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { writable } from 'svelte/store';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { createServices, makeSystem } from '../helpers/adminStoreServices.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';
import {
  PAGINATION_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const VIEW = 'src/ui/svelte/apps/manager/GatheringEconomyView.svelte';
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-mode-hosted-',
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
    VIEW,
  ],
  componentPath: VIEW,
});

const PREVIEW = Object.freeze({ taskCount: 2, needsResults: ['Fell a Tree'], ready: ['Forage'] });

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

const settle = () => new Promise((done) => setTimeout(done, 0));
async function settled(act) {
  act();
  flushSync();
  await settle();
  await settle();
}

/** A store method that logs each request into `calls` and answers `value`. */
function recorder(calls, value) {
  return (request) => {
    calls.push(request);
    return value;
  };
}

/** The admin store's surface the section reads, over one system's gathering `slice`. */
function fakeStore(slice, answer = true) {
  const calls = { preview: [], save: [] };
  const gatheringConfig = { systems: { 'sys-1': slice } };
  const store = {
    viewState: writable({ selectedSystem: { id: 'sys-1', name: 'Wilds' }, gatheringConfig }),
    gatheringWorld: () => ({ getSetting: () => null }),
    previewGatheringModeChange: recorder(calls.preview, PREVIEW),
    setGatheringSystemMode: recorder(calls.save, answer),
  };
  return { store, calls };
}

const services = { getGatheringEconomy: () => null, getGatheringStaminaState: () => [] };
const mountHost = (store) => harness.mount({ services, systemId: 'sys-1', store });
const section = (root) => root.querySelector('[data-gathering-mode-section]');
const panel = (root) => root.querySelector('[data-gathering-mode-change]');
const card = (root, mode) => root.querySelector(`[data-gathering-mode-option="${mode}"]`);

describe('Gathering settings resolution mode section (hosted)', () => {
  it('is the first card, above Limitation mode, for a system that stores a mode', async () => {
    const root = await mountHost(fakeStore({ resolutionMode: 'routed', tasks: [] }).store);
    const view = root.querySelector('[data-gathering-economy-view]');
    assert.ok(section(root), 'the section is mounted');
    assert.ok(view.firstElementChild === section(root), 'it comes first');
    assert.ok(card(root, 'routed').classList.contains('is-active'), 'the stored mode is chosen');
  });

  it('draws the not-upgraded callout, and no cards, for a system with no valid stored mode', async () => {
    for (const slice of [{ tasks: [] }, { resolutionMode: 'straight', tasks: [] }]) {
      const root = await mountHost(fakeStore(slice).store);
      const callout = section(root)?.querySelector('[data-gathering-not-upgraded]');
      assert.equal(callout?.dataset.calloutTone, 'neutral', 'the section says the world awaits it');
      assert.equal(
        callout.textContent.trim(),
        '⟦FABRICATE.Admin.Manager.GatheringMode.NotUpgraded⟧',
        'the shared key'
      );
      assert.ok(!card(root, 'd100'), 'no mode cards');
      harness.remount();
    }
  });

  it('is absent with no store, and economy comes first', async () => {
    const root = await mountHost(null);
    assert.ok(!section(root), 'no section');
    const view = root.querySelector('[data-gathering-economy-view]');
    assert.ok(view.firstElementChild.matches('[data-economy-mode-card]'), 'economy comes first');
  });

  it('stages without writing, previews the change and saves it to the store', async () => {
    const { store, calls } = fakeStore({ resolutionMode: 'd100', tasks: [] });
    const root = await mountHost(store);
    await settled(() => card(root, 'routed').click());
    assert.deepEqual(calls.save, [], 'staging writes nothing');
    assert.deepEqual(calls.preview.at(-1), { systemId: 'sys-1', mode: 'routed' });
    assert.ok(panel(root).querySelector('[data-mode-change-row="needs"]'), 'the preview is drawn');
    await settled(() => panel(root).querySelector('[data-mode-change-apply]').click());
    assert.deepEqual(calls.save, [{ systemId: 'sys-1', mode: 'routed' }]);
    assert.ok(!panel(root), 'a landed save clears the selection');
  });

  it("keeps a staged mode with its system, never showing it on another's cards", async () => {
    const { store } = fakeStore({ resolutionMode: 'd100', tasks: [] });
    store.viewState.update((state) => {
      const systems = { ...state.gatheringConfig.systems, 'sys-2': { resolutionMode: 'd100' } };
      return { ...state, gatheringConfig: { systems } };
    });
    const root = await mountHost(store);
    await settled(() => card(root, 'routed').click());
    await settled(() => harness.setProps({ systemId: 'sys-2' }));
    assert.ok(!panel(root), 'the other system stages nothing');
    await settled(() => harness.setProps({ systemId: 'sys-1' }));
    assert.ok(panel(root), 'the staged mode is back with its system');
  });

  it('keeps the confirmation open when the store refuses', async () => {
    const { store, calls } = fakeStore({ resolutionMode: 'd100', tasks: [] }, { refused: 'x' });
    const root = await mountHost(store);
    await settled(() => card(root, 'simple').click());
    await settled(() => panel(root).querySelector('[data-mode-change-apply]').click());
    assert.equal(calls.save.length, 1);
    assert.ok(panel(root), 'the staged mode stays');
  });
});

describe('Gathering settings resolution mode, saved through the real admin store', () => {
  const badged = (root) => root.querySelector('.is-active[data-gathering-mode-option]');
  async function openReal() {
    const settings = {
      lastManagedCraftingSystem: 'sys-1',
      gatheringConfig: { systems: { 'sys-1': { resolutionMode: 'd100', tasks: [] } } },
    };
    const system = makeSystem({ id: 'sys-1', gatheringCraftingCheck: { enabled: true } });
    const store = createAdminStore(
      createServices(system, [], [], { settings, systemWrites: [], isGM: () => true })
    );
    await store.refresh();
    return { settings, store, root: await mountHost(store) };
  }

  it('moves the badge and closes the panel on a landed save, keeping focus on the card', async () => {
    const scrolled = [];
    const scrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (options) {
      scrolled.push([this.matches('[data-gathering-mode-change]'), options.block]);
    };
    try {
      const { settings, root } = await openReal();
      assert.equal(badged(root)?.dataset.gatheringModeOption, 'd100');
      const routed = card(root, 'routed').querySelector('input');
      routed.focus();
      await settled(() => routed.click());
      assert.deepEqual(scrolled, [[true, 'nearest']], 'the panel is scrolled into view');
      const announcement = panel(root).querySelector('[data-mode-change-announcement]');
      assert.ok(announcement.textContent.trim(), 'and its title is announced');
      const status = announcement.closest('[role="status"]');
      assert.equal(status.getAttribute('aria-atomic'), 'false', 'the title alone, not every row');
      assert.ok(document.activeElement === routed, 'focus stays on the pressed card');
      await settled(() => panel(root).querySelector('[data-mode-change-apply]').click());
      await settled(() => {});
      assert.equal(settings.gatheringConfig.systems['sys-1'].resolutionMode, 'routed');
      assert.equal(badged(root)?.dataset.gatheringModeOption, 'routed', 'the badge moved');
      assert.ok(!panel(root), 'the panel closed');
    } finally {
      Element.prototype.scrollIntoView = scrollIntoView;
    }
  });

  it("re-reads the mode when another client's change raises the mode hook", async () => {
    const listeners = new Map();
    // ratchet-exempt(lint): the route subscribes through the Foundry Hooks global; restored below.
    globalThis.Hooks = {
      on: (name, fn) => (listeners.set(name, fn), 1),
      off: (name) => listeners.delete(name),
    };
    try {
      const { settings, root } = await openReal();
      settings.gatheringConfig = { systems: { 'sys-1': { resolutionMode: 'simple', tasks: [] } } };
      await settled(() =>
        listeners.get('fabricate.gatheringModeChanged')?.({ systemIds: ['sys-1'] })
      );
      assert.equal(badged(root)?.dataset.gatheringModeOption, 'simple');
    } finally {
      delete globalThis.Hooks;
    }
  });
});
