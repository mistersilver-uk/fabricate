/** Gathering settings hosts the mode cards for a system that stores a mode, and only for one. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { writable } from 'svelte/store';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { ECONOMY_VIEW_MODULES } from '../helpers/gatheringEconomyViewModules.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const VIEW = 'src/ui/svelte/apps/manager/GatheringEconomyView.svelte';
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-mode-hosted-',
  rawModules: ECONOMY_VIEW_MODULES.rawModules,
  compiledModules: [...ECONOMY_VIEW_MODULES.compiledModules, VIEW],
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

  it('is absent for a system with no stored mode, an invalid one, or no store', async () => {
    for (const store of [
      fakeStore({ tasks: [] }).store,
      fakeStore({ resolutionMode: 'straight', tasks: [] }).store,
      null,
    ]) {
      const root = await mountHost(store);
      assert.ok(!section(root), 'no mode cards');
      const view = root.querySelector('[data-gathering-economy-view]');
      assert.ok(view.firstElementChild.matches('[data-economy-mode-card]'), 'economy comes first');
      harness.remount();
    }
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

  it('keeps the confirmation open when the store refuses', async () => {
    const { store, calls } = fakeStore({ resolutionMode: 'd100', tasks: [] }, { refused: 'x' });
    const root = await mountHost(store);
    await settled(() => card(root, 'simple').click());
    await settled(() => panel(root).querySelector('[data-mode-change-apply]').click());
    assert.equal(calls.save.length, 1);
    assert.ok(panel(root), 'the staged mode stays');
  });
});
