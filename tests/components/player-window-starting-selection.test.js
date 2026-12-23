/**
 * `show('crafting', { recipeId })` and `show('gathering', { taskId })` hand the open or opening
 * player window a starting selection, which every later `show` replaces and which the window drops
 * when it leaves that tab or closes.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { withFabricateLifecycleReplay } from '../helpers/extension-composition-harness.js';

/** The live singleton, rendered on `tab`, recording every prop push. */
function openWindow(App, tab = 'crafting') {
  const app = Object.create(App.prototype);
  const pushes = [];
  Object.assign(app, {
    rendered: true,
    _activeTab: tab,
    _activeCanvasTool: null,
    _startingSelection: null,
    bringToFront: () => {},
    updateProps: (props) => {
      pushes.push(props);
    },
  });
  App._instance = app;
  const last = () => pushes.findLast((props) => 'startingSelection' in props);
  return { app, pushes, last };
}

test('show hands an open window a starting selection, and every later show replaces it', async (t) => {
  await withFabricateLifecycleReplay(async ({ loadModule }) => {
    const { SvelteFabricateApp: App } = await loadModule('/src/ui/SvelteFabricateApp.svelte.js');
    try {
      await t.test('a recipe on Crafting, opened from another tab', async () => {
        const { app, last } = openWindow(App, 'gathering');
        await App.show('crafting', { recipeId: 'recipe-1' });
        assert.equal(app._activeTab, 'crafting');
        assert.equal(last().startingSelection.recipeId, 'recipe-1');
        assert.equal(last().startingSelection.tab, 'crafting');
      });

      await t.test('a task without an environment on Gathering', async () => {
        const { last } = openWindow(App);
        await App.show('gathering', { taskId: 'task-1' });
        assert.equal(last().startingSelection.taskId, 'task-1');
      });

      await t.test('a task with an environment stays an interactable scope', async () => {
        const { app, last } = openWindow(App);
        await App.show('gathering', { environmentId: 'env-1', taskId: 'task-1' });
        assert.equal(last().startingSelection, null);
        assert.equal(app._scopedEnvironmentId, 'env-1');
        assert.equal(app._scopedTaskId, 'task-1');
      });

      await t.test('an id for another tab, or no id, makes no request', async () => {
        const { last } = openWindow(App);
        for (const [tab, options] of [
          ['gathering', { recipeId: 'recipe-1' }],
          ['crafting', { taskId: 'task-1' }],
          ['crafting', { recipeId: '' }],
          ['crafting', {}],
        ]) {
          await App.show(tab, options);
          assert.equal(last().startingSelection, null, `${tab} ${JSON.stringify(options)}`);
        }
      });

      await t.test('each request is new, and a plain show clears it', async () => {
        const { app, last } = openWindow(App);
        await App.show('crafting', { recipeId: 'recipe-1' });
        const first = last().startingSelection.requestId;
        await App.show('crafting', { recipeId: 'recipe-1' });
        assert.notEqual(last().startingSelection.requestId, first, 'a repeat is a new request');
        await App.show('crafting');
        assert.equal(last().startingSelection, null);
        assert.equal(app._startingSelection, null);
      });

      await t.test(
        'leaving the tab drops the request, and coming back does not restore it',
        async () => {
          const { app, last } = openWindow(App);
          await App.show('gathering', { taskId: 'task-1' });
          app._selectTab('journal');
          assert.equal(last().startingSelection, null);
          app._selectTab('gathering');
          assert.equal(last().startingSelection, null);
        }
      );

      await t.test('a closed window opens fresh with the request', async () => {
        App._instance = null;
        const app = new App({
          startingSelection: { tab: 'crafting', recipeId: 'r', requestId: 1 },
        });
        assert.equal(app._startingSelection.recipeId, 'r');
        app._onClose({});
        assert.equal(app._startingSelection, null, 'closing drops it');
      });
    } finally {
      App._instance = null;
    }
  });
});
