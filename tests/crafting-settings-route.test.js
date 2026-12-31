/**
 * Crafting Settings' route model: staging a resolution mode writes nothing, its warning follows
 * the store, and Save, Keep and the route-exit guard each end the selection their own way. The
 * system, view and store republish sit in a `SvelteMap` behind their thunks, as the shell's are.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { untrack } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { writable } from 'svelte/store';

import { flushSync } from '../node_modules/svelte/src/index-client.js';

import { createSvelteModuleCompiler } from './helpers/compile-svelte-module.js';
import { installKeyedI18n, localized, rendered } from './helpers/localizedCopy.js';

const MODULE_PATH = 'src/ui/svelte/apps/manager/crafting-settings/craftingSettingsRoute.svelte.js';
const TITLE = 'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.Title';
/** The shell's `(key, fallback)` localizer in slots mode, so copy is compared by key and slots. */
const keyedText = (key) => rendered(key);
/** A mode's label by its key, e.g. `Progressive` for `FABRICATE…ResolutionProgressive`. */
const modeLabel = (name) => rendered(`FABRICATE.Admin.SystemSettings.Resolution${name}`);
const titleFor = (system, mode) => rendered(TITLE, { system, mode: modeLabel(mode) });

const SUMMARY = Object.freeze({
  migrated: 2,
  deleted: [],
  droppedIngredientSets: [],
  droppedFailureSets: [],
  inertTierLinks: 0,
  needsSetup: 0,
  inertLibrary: { counters: 0, actions: 0 },
  incompleteAfter: 0,
  multiStepOff: false,
});

describe('createCraftingSettingsRoute', () => {
  let compiler;
  let createCraftingSettingsRoute;
  let restoreI18n;

  before(async () => {
    restoreI18n = installKeyedI18n();
    compiler = createSvelteModuleCompiler('fabricate-crafting-settings-route-');
    ({ createCraftingSettingsRoute } = await compiler.loadWithClosure(MODULE_PATH));
  });

  after(() => {
    restoreI18n();
    compiler.cleanup();
  });

  /**
   * One model over a live `routedByCheck` system. `setResolutionMode` answers `result(mode)`
   * after `gate` settles, landing the mode in the system first when `lands(mode)` says so.
   */
  function open({
    mode = 'routedByCheck',
    result = () => true,
    lands = (_mode, answer) => answer === true,
    gate = null,
    counts = {},
    text = keyedText,
    summary = SUMMARY,
  } = {}) {
    const live = new SvelteMap([
      ['system', { id: 'sys1', name: 'Forge', resolutionMode: mode }],
      ['view', 'crafting-settings'],
      ['republish', 0],
      ['recipes', []],
    ]);
    const runCounts = writable(counts);
    const calls = [];
    const store = {
      iterative: { activeRunCounts: { subscribe: runCounts.subscribe } },
      previewResolutionModeChange: (toMode) => {
        // The real store reads `get(viewState)`, which no rune tracks; only the republish does.
        const system = untrack(() => live.get('system'));
        calls.push(['previewResolutionModeChange', toMode, system.resolutionMode]);
        if (toMode === system.resolutionMode) return null;
        return {
          fromMode: system.resolutionMode,
          toMode,
          systemName: system.name,
          summary,
        };
      },
      setResolutionMode: async (toMode) => {
        calls.push(['setResolutionMode', toMode]);
        if (gate) await gate;
        const answer = result(toMode);
        if (answer instanceof Error) throw answer;
        if (lands(toMode, answer)) {
          live.set('system', { ...live.get('system'), resolutionMode: toMode });
        }
        return answer;
      },
      updateSystem: (...args) => {
        calls.push(['updateSystem', ...args]);
      },
      toggleFeature: (key, next) => {
        calls.push(['toggleFeature', key, next]);
        live.set('system', { ...live.get('system'), features: { [key]: next } });
        live.set('republish', live.get('republish') + 1);
        return true;
      },
      confirmDiscardDirtyResolutionModeDraft: (label) => {
        calls.push(['confirmDiscardDirtyResolutionModeDraft', label]);
        return 'cancel';
      },
    };
    const views = [];
    const model = createCraftingSettingsRoute({
      store: () => store,
      selectedSystem: () => live.get('system'),
      currentView: () => live.get('view'),
      viewState: () => ({ revision: live.get('republish'), recipes: live.get('recipes') }),
      setView: (view) => {
        views.push(view);
      },
      text,
    });
    const writes = () =>
      calls.filter(([name]) => name === 'setResolutionMode' || name === 'updateSystem');
    return { model, live, calls, writes, views, runCounts };
  }

  it('reads the published recipes and the system’s routed check, live', () => {
    const { model, live } = open();
    assert.deepEqual([model.recipes, model.routedCheck], [[], null]);
    const routed = { type: 'fixed', rollFormula: '1d20' };
    const recipes = [{ id: 'r1', steps: [] }];
    live.set('recipes', recipes);
    live.set('system', { ...live.get('system'), craftingCheck: { routed } });
    flushSync();
    assert.ok(model.recipes === recipes, 'the published list itself');
    assert.ok(model.routedCheck === routed, 'the saved routed check');
    live.set('recipes', null);
    assert.deepEqual(model.recipes, [], 'a missing list reads empty');
  });

  it('stages a mode with no write, and pressing the saved mode clears it', () => {
    const { model, writes } = open();
    model.stage('simple');
    flushSync();
    assert.deepEqual([model.mode, model.saved, model.isDirty], ['simple', 'routedByCheck', true]);
    assert.equal(model.warning.title, titleFor('Forge', 'Simple'));
    assert.deepEqual(writes(), []);
    model.stage('routedByCheck');
    assert.deepEqual([model.staged, model.warning, model.isDirty], [null, null, false]);
    assert.equal(model.mode, 'routedByCheck');
  });

  it('reads clean once an external update saves the staged mode, and on another system', () => {
    const { model, live } = open();
    model.stage('simple');
    live.set('system', { ...live.get('system'), resolutionMode: 'simple' });
    flushSync();
    assert.equal(model.isDirty, false, 'staged equal to saved');
    assert.equal(model.warning, null);

    model.stage('progressive');
    live.set('system', { id: 'sys2', name: 'Loom', resolutionMode: 'simple' });
    flushSync();
    assert.deepEqual(
      [model.isDirty, model.mode, model.warning],
      [false, 'simple', null],
      'a selection on A reads clean on B'
    );
  });

  it('clears on a Save out of Iterative and opens nothing', async () => {
    const { model, writes, views } = open({ mode: 'iterative' });
    model.stage('simple');
    assert.equal(await model.save({ openCounters: true }), true);
    assert.deepEqual(writes(), [['setResolutionMode', 'simple']]);
    assert.deepEqual(
      [model.staged, model.isDirty, model.saved, views],
      [null, false, 'simple', []]
    );
  });

  it('opens Counters once after a Save into Iterative from the panel, and never from the guard', async () => {
    const fromPanel = open();
    fromPanel.model.stage('iterative');
    assert.equal(await fromPanel.model.save({ openCounters: true }), true);
    assert.deepEqual(fromPanel.views, ['iterative-counters']);

    const fromGuard = open();
    fromGuard.model.stage('iterative');
    assert.equal(await fromGuard.model.exitGuard.finish('save'), true);
    assert.deepEqual(fromGuard.views, []);
    assert.equal(fromGuard.model.staged, null);
  });

  it('keeps the selection on a refused Save, and hides the panel when the write landed first', async () => {
    const refused = open({ result: () => false });
    refused.model.stage('simple');
    assert.equal(await refused.model.save({ openCounters: true }), false);
    assert.deepEqual(
      [refused.model.isDirty, refused.model.mode, refused.views],
      [true, 'simple', []]
    );
    assert.ok(refused.model.warning, 'the panel stays');

    const landed = open({ result: () => false, lands: () => true });
    landed.model.stage('iterative');
    assert.equal(await landed.model.save({ openCounters: true }), false);
    assert.deepEqual(
      [landed.model.isDirty, landed.model.warning, landed.model.staged],
      [false, null, null]
    );
    assert.deepEqual(landed.views, [], 'a refused Save opens nothing');
  });

  it('leaves saving false and the selection kept when the store rejects', async () => {
    const { model } = open({ result: () => new Error('boom') });
    model.stage('simple');
    assert.equal(await model.save(), false);
    assert.deepEqual([model.saving, model.isDirty, model.mode], [false, true, 'simple']);
  });

  it('makes one store call for a second Save while saving, and ignores stage and discard', async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const { model, writes } = open({ gate });
    model.stage('simple');
    const first = model.save();
    assert.equal(model.saving, true);
    assert.equal(await model.save(), false, 'the second Save is refused while the first runs');
    model.stage('progressive');
    model.discard();
    assert.equal(model.mode, 'simple', 'neither stage nor discard moved the selection');
    release();
    assert.equal(await first, true);
    assert.deepEqual(writes(), [['setResolutionMode', 'simple']]);
    assert.equal(model.saving, false);
  });

  it('refuses an exit-guard Discard while a save is in flight, and opens Counters on its system only', async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const { model, live, views } = open({ gate });
    model.stage('iterative');
    const pending = model.save({ openCounters: true });
    assert.equal(
      await model.exitGuard.finish('discard'),
      false,
      'the in-flight write is not discarded'
    );
    assert.deepEqual([model.isDirty, model.mode], [true, 'iterative']);
    live.set('system', { id: 'sys2', name: 'Loom', resolutionMode: 'simple' });
    release();
    assert.equal(await pending, true);
    assert.deepEqual(views, [], 'Counters never opens on the system swapped to');
  });

  it('answers true from a clean Save with no write', async () => {
    const { model, writes } = open();
    assert.equal(await model.save(), true);
    assert.deepEqual(writes(), []);
  });

  it('keeps the selection across a Features toggle, re-reading the preview and the run count', () => {
    const { model, calls, runCounts } = open();
    model.stage('iterative');
    flushSync();
    assert.ok(model.warning);
    const previews = () => calls.filter(([name]) => name === 'previewResolutionModeChange').length;
    const before = previews();
    model.toggleFeature('multiStepRecipes', false);
    runCounts.set({ sys1: 2 });
    flushSync();
    assert.deepEqual([model.isDirty, model.mode], [true, 'iterative']);
    assert.equal(model.runCount, 2);
    assert.equal(
      model.warning.blocked,
      localized('FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.BlockedIntoMany', {
        count: 2,
      })
    );
    assert.ok(previews() > before, 'the preview is asked again after the republish');
    assert.deepEqual(
      calls.find(([name]) => name === 'toggleFeature'),
      ['toggleFeature', 'multiStepRecipes', false]
    );
  });

  describe('a press of a mode card', () => {
    const NONE = Object.freeze({ ...SUMMARY, migrated: 0 });
    const outcome = ({ model, writes }) => [model.isDirty, Boolean(model.warning), writes()];

    it('writes a switch with nothing to confirm at once, showing no warning while it saves', async () => {
      let release;
      const gate = new Promise((resolve) => {
        release = resolve;
      });
      const opened = open({ summary: NONE, gate });
      const pressed = opened.model.press('alchemy', { openCounters: true });
      flushSync();
      assert.deepEqual([opened.model.saving, opened.model.warning], [true, null]);
      release();
      assert.equal(await pressed, true);
      assert.deepEqual(outcome(opened), [false, false, [['setResolutionMode', 'alchemy']]]);
      assert.equal(opened.model.saved, 'alchemy');
    });

    it('opens Counters on such a switch into Iterative', async () => {
      const { model, views } = open({ summary: NONE });
      assert.equal(await model.press('iterative', { openCounters: true }), true);
      assert.deepEqual(views, ['iterative-counters']);
    });

    it('keeps the saved mode with no selection when that write is refused', async () => {
      const { model } = open({ summary: NONE, result: () => false });
      assert.equal(await model.press('alchemy'), false);
      assert.deepEqual([model.staged, model.mode], [null, 'routedByCheck']);
    });

    for (const [why, options, mode] of [
      ['a recipe to migrate', { summary: SUMMARY }, 'alchemy'],
      ['a recipe to delete', { summary: { ...NONE, deleted: ['Sword'] } }, 'simple'],
      ['multi-step recipes to turn off', { summary: { ...NONE, multiStepOff: true } }, 'alchemy'],
      ['runs that refuse it', { summary: NONE, counts: { sys1: 1 } }, 'iterative'],
    ]) {
      it(`stages a switch with ${why}, with its warning and no write`, async () => {
        const opened = open(options);
        assert.equal(await opened.model.press(mode), null);
        flushSync();
        assert.deepEqual(outcome(opened), [true, true, []]);
      });
    }

    it('keeps the warning of a staged switch once the runs that refused it end', async () => {
      const opened = open({ summary: NONE, counts: { sys1: 1 } });
      await opened.model.press('iterative');
      opened.runCounts.set({});
      flushSync();
      assert.deepEqual(outcome(opened), [true, true, []]);
    });
  });

  it('reads the selected system’s run count only', () => {
    const { model, runCounts } = open({ counts: { other: 4 } });
    assert.equal(model.runCount, 0);
    runCounts.set({ other: 4, sys1: 1 });
    flushSync();
    assert.equal(model.runCount, 1);
  });

  it('opens Checks through the guarded navigation', () => {
    const { model, views } = open();
    model.openChecks();
    assert.deepEqual(views, ['checks']);
  });

  it('re-reads the preview on a republish that leaves the run count alone', () => {
    const { model, live, calls } = open();
    model.stage('iterative');
    flushSync();
    assert.equal(model.warning.title, titleFor('Forge', 'Iterative'));
    const previews = () => calls.filter(([name]) => name === 'previewResolutionModeChange').length;
    const before = previews();
    live.set('system', { ...live.get('system'), name: 'Forge II' });
    live.set('republish', live.get('republish') + 1);
    flushSync();
    assert.equal(model.warning.title, titleFor('Forge II', 'Iterative'));
    assert.ok(previews() > before, 'asked again');
    assert.deepEqual([model.isDirty, model.mode], [true, 'iterative']);
  });

  it('reads a system with no saved mode as simple', () => {
    const { model } = open({ mode: '' });
    assert.equal(model.saved, 'simple');
    model.stage('simple');
    assert.equal(model.isDirty, false);
    model.stage('progressive');
    assert.equal(model.isDirty, true);
  });

  describe('the route-exit guard', () => {
    it('is active on Crafting Settings alone and dirty while a selection is staged', () => {
      const { model, live } = open();
      const guard = model.exitGuard;
      assert.deepEqual([guard.active(), guard.isDirty()], [true, false]);
      model.stage('simple');
      assert.equal(guard.isDirty(), true);
      live.set('view', 'recipes');
      assert.equal(guard.active(), false);
    });

    it('asks over the staged mode’s label', () => {
      const { model, calls } = open();
      model.stage('progressive');
      assert.equal(model.exitGuard.confirm(), 'cancel');
      const label = modeLabel('Progressive');
      assert.deepEqual(calls.at(-1), ['confirmDiscardDirtyResolutionModeDraft', label]);
    });

    it('discards on discard, stays on cancel or no answer, and saves on save', async () => {
      const { model, writes } = open({ result: () => false });
      model.stage('simple');
      for (const action of ['cancel', false, undefined]) {
        assert.equal(await model.exitGuard.finish(action), false, String(action));
        assert.equal(model.isDirty, true);
      }
      assert.equal(await model.exitGuard.finish('save'), false, 'a refused Save stays');
      assert.equal(model.isDirty, true);
      assert.equal(await model.exitGuard.finish('discard'), true);
      assert.equal(model.isDirty, false);
      assert.deepEqual(writes(), [['setResolutionMode', 'simple']]);
    });
  });
});
