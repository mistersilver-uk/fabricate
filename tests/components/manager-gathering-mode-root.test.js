/**
 * The manager root carries the store and a system's stored gathering mode through: Gathering
 * settings hosts the mode cards only for a system that stores its mode, and the task editor draws
 * no per-task picker for any system.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { createStore } from '../helpers/manager/managerStoreFake.js';

import { disposeManagerSuite, managerComponents } from './manager-mounted-shared.js';

let Component;

/** The whole manager on Gathering, over a fake store whose alchemy slice stores Progressive or nothing. */
async function mountStoredMode(stored) {
  const store = createStore([]);
  store.viewState.update((state) => {
    const alchemy = { ...state.gatheringConfig.systems.alchemy };
    // A task authored as Progressive, from before the election.
    alchemy.tasks = alchemy.tasks.map((task) => ({ ...task, resolutionMode: 'progressive' }));
    if (stored) alchemy.resolutionMode = 'progressive';
    else delete alchemy.resolutionMode;
    const systems = { ...state.gatheringConfig.systems, alchemy };
    return { ...state, gatheringConfig: { ...state.gatheringConfig, systems } };
  });
  store.gatheringWorld = () => ({ getSetting: () => null });
  store.previewGatheringModeChange = () => null;
  const target = document.createElement('div');
  document.body.appendChild(target);
  const props = { store, services: { openCurrentAdmin: () => {} } };
  const mounted = mount(Component, { target, props });
  flushSync();
  await visit(target, '#manager-nav-gathering');
  return { target, mounted };
}

async function visit(root, selector) {
  root.querySelector(selector).click();
  await tick();
  flushSync();
}

describe('the manager root and a stored gathering mode', () => {
  before(async () => {
    ({ Component } = await managerComponents());
  });
  after(disposeManagerSuite);

  for (const stored of [true, false]) {
    it(`carries the store and the stored mode through: stored ${stored}`, async () => {
      const { target, mounted } = await mountStoredMode(stored);
      try {
        await visit(target, '#manager-gathering-nav-settings');
        const section = target.querySelector('[data-gathering-mode-section]');
        const cards = section?.querySelector('[data-gathering-mode-cards]');
        assert.equal(Boolean(cards), stored, 'Gathering settings hosts the cards');
        const pending = section?.querySelector('[data-gathering-not-upgraded]');
        assert.equal(Boolean(pending), !stored, 'else the not-upgraded callout');
        await visit(target, '#manager-gathering-nav-tasks');
        await visit(target, '[aria-label="Edit Gather Moon Herbs"]');
        const picker = target.querySelector('[data-gathering-task-resolution]');
        assert.equal(picker, null, 'the task editor draws no per-task picker');
        const note = target.querySelector('[data-gathering-progressive-legacy]');
        assert.equal(note, null, 'nor the legacy Progressive note');
        assert.ok(target.querySelector('[data-gathering-task-core-editor]'), 'the rest stays');
      } finally {
        unmount(mounted);
        target.remove();
      }
    });
  }
});
