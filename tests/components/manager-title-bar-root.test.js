/**
 * The whole manager's title bar across routes: a gathering route, the environments browser and the
 * task editor alike, counts tasks and environments under the Gathering sprout and names no mode,
 * even for a system awaiting its gathering upgrade; the recipes and tool routes keep the system's
 * mode and recipe count under the information glyph.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { createKeyedI18n, mentions } from '../helpers/localizedCopy.js';
import { createStore } from '../helpers/manager/managerStoreFake.js';

import {
  disposeManagerSuite,
  managerComponents,
  useKeyedLocalization,
} from './manager-mounted-shared.js';

const T = 'FABRICATE.Admin.Manager.Titlebar';
let Component;
let restoreCopy;
let mounted;
let target;

async function visit(selector) {
  target.querySelector(selector).click();
  await tick();
  flushSync();
}

/** The status line's text and glyph. */
function status() {
  const line = target.querySelector('[data-manager-titlebar-status]');
  const glyph = line?.querySelector('i.manager-titlebar-status-icon');
  return {
    text: line?.querySelector('.manager-titlebar-status-text')?.textContent ?? '',
    sprout: Boolean(glyph?.classList.contains('fa-seedling')),
  };
}

/** The counts alone under the sprout: two parts, tasks then environments, and no mode word. */
function assertGathering(where) {
  const { text, sprout } = status();
  const parts = text.split(' · ');
  assert.equal(parts.length, 2, `${where}: the counts alone, ${text}`);
  const count = (part, key) => mentions(part, `${key}One`) || mentions(part, `${key}Other`);
  assert.ok(count(parts[0], `${T}.GatheringTasks`), `${where}: the task count`);
  assert.ok(count(parts[1], `${T}.GatheringEnvironments`), `${where}: the environments`);
  assert.ok(sprout, `${where}: the Gathering sprout`);
}

function assertCrafting(where) {
  const { text, sprout } = status();
  const recipes =
    mentions(text, `${T}.RecipesInSystemOne`) || mentions(text, `${T}.RecipesInSystemOther`);
  assert.ok(recipes, `${where}: the recipe count`);
  assert.ok(!mentions(text, `${T}.GatheringTasksOther`), `${where}: no task count`);
  assert.ok(!sprout, `${where}: the information glyph`);
}

/**
 * The whole manager over a fake store; `stored`, where given, is the alchemy system's stored
 * gathering mode, `undefined` removing it.
 */
function mountManager(...stored) {
  const store = createStore([]);
  if (stored.length > 0) {
    store.viewState.update((state) => {
      const alchemy = { ...state.gatheringConfig.systems.alchemy, resolutionMode: stored[0] };
      if (stored[0] === undefined) delete alchemy.resolutionMode;
      const systems = { ...state.gatheringConfig.systems, alchemy };
      return { ...state, gatheringConfig: { ...state.gatheringConfig, systems } };
    });
  }
  store.gatheringWorld = () => ({ getSetting: () => null });
  store.previewGatheringModeChange = () => null;
  target = document.createElement('div');
  document.body.appendChild(target);
  mounted = mount(Component, { target, props: { store, services: {} } });
  flushSync();
}

describe('the manager title bar on each route', () => {
  before(async () => {
    ({ Component } = await managerComponents());
    restoreCopy = useKeyedLocalization(createKeyedI18n({ fillSlots: true }));
  });
  afterEach(() => {
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
  });
  after(() => {
    restoreCopy?.();
    disposeManagerSuite();
  });

  it('counts tasks and environments on the environments route and in the task editor', async () => {
    mountManager();
    await visit('#manager-nav-gathering');
    assertGathering('environments');
    await visit('#manager-gathering-nav-tasks');
    await visit(
      '.manager-action-group [class*="icon-button"]:has(.fa-edit), .manager-action-group button:has(.fa-edit)'
    );
    assert.ok(target.querySelector('[data-gathering-task-core-editor]'), 'the task editor is open');
    assertGathering('task editor');
  });

  it('keeps the mode and recipe count on the recipes and tool routes', async () => {
    mountManager();
    await visit('#manager-nav-crafting');
    assertCrafting('recipes');
    await visit('#manager-nav-tool-rules');
    assertCrafting('tools');
  });

  // A system that stores no gathering mode, or an empty one, is a world waiting for its upgrade.
  for (const [label, stored] of [
    ['no', undefined],
    ['an empty', ''],
  ]) {
    it(`claims no gathering mode for a system with ${label} stored mode`, async () => {
      mountManager(stored);
      await visit('#manager-nav-gathering');
      assertGathering('environments');
      await visit('#manager-gathering-nav-settings');
      assertGathering('settings');
      await visit('#manager-nav-crafting');
      assertCrafting('recipes');
    });
  }
});
