/**
 * Disabling the multi-step feature (issue 710) is NON-destructive and behaviour- changing, so
 * `adminStore.toggleFeature('multiStepRecipes', false)` opens a warning/confirm dialog when the
 * system has multi-step recipes: only on confirm does the toggle persist, the step data is never
 * rewritten, and enabling never prompts.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { isMultiStepRecipe } from '../../src/ui/svelte/stores/multiStepDisableConfirm.js';
import { createServices } from '../helpers/adminStoreServices.js';
import { createLangBackedI18n } from '../helpers/langBackedI18n.js';
import { repoRoot } from '../helpers/sourceScan.js';

const LANG = createLangBackedI18n(repoRoot);
const english = (key, data) => (data ? LANG.format(key, data) : LANG.localize(key));

function multiStepRecipe(id) {
  return {
    id,
    name: `Layered ${id}`,
    craftingSystemId: 'sys-ms',
    enabled: true,
    // Two authored steps — a genuine multi-step recipe that collapses when the
    // feature is off. The bytes here are snapshotted to prove they survive a toggle.
    steps: [
      {
        id: `${id}-a`,
        name: 'Prep',
        ingredientSets: [],
        resultGroups: [{ id: 'g-a', results: [] }],
      },
      {
        id: `${id}-b`,
        name: 'Finish',
        ingredientSets: [],
        resultGroups: [{ id: 'g-b', results: [] }],
      },
    ],
    ingredientSets: [],
    resultGroups: [],
    toJSON() {
      return { id: this.id, name: this.name, craftingSystemId: this.craftingSystemId };
    },
  };
}

function buildStore({ recipes, confirmResult = true, resolutionMode = 'simple', localize }) {
  const system = {
    id: 'sys-ms',
    name: 'Multi System',
    resolutionMode,
    description: '',
    features: { multiStepRecipes: true },
    categories: [],
    itemTags: [],
    essenceDefinitions: [],
    items: [],
    requirements: { time: { enabled: false }, currency: { enabled: false, units: [] } },
    craftingCheck: { mode: 'passFail', macroUuid: null, outcomes: [] },
    recipeVisibility: { listMode: 'global' },
  };
  const updateCalls = [];
  const confirmCalls = [];

  const services = createServices(system, recipes, [], {
    settings: { lastManagedCraftingSystem: 'sys-ms' },
    systemWrites: updateCalls,
    dialogCapture: { confirmations: confirmCalls, confirm: confirmResult },
    copyToClipboard: async () => {},
    openRecipeEditor: () => {},
    renderImportDialog: async () => {},
    ...(localize && { localize }),
  });

  return { store: createAdminStore(services), services, updateCalls, confirmCalls, recipes };
}

describe('adminStore — disable multi-step confirm (issue 710)', () => {
  it('opens the confirm and does NOT persist when the GM declines', async () => {
    const { store, updateCalls, confirmCalls, recipes } = buildStore({
      recipes: [multiStepRecipe('r1')],
      confirmResult: false,
    });
    await store.selectSystem('sys-ms');
    const before = JSON.stringify(recipes[0].steps);

    const result = await store.toggleFeature('multiStepRecipes', false);

    assert.equal(result, false, 'the toggle is refused');
    assert.equal(confirmCalls.length, 1, 'the warning dialog was shown');
    assert.equal(updateCalls.length, 0, 'the feature flag is NOT written when declined');
    assert.equal(JSON.stringify(recipes[0].steps), before, 'step data is untouched');
  });

  it('persists the disable when the GM confirms, leaving step data byte-for-byte intact', async () => {
    const { store, services, updateCalls, confirmCalls, recipes } = buildStore({
      recipes: [multiStepRecipe('r1')],
      confirmResult: true,
    });
    await store.selectSystem('sys-ms');
    const before = JSON.stringify(recipes[0].steps);

    const result = await store.toggleFeature('multiStepRecipes', false);

    assert.equal(result, true, 'the toggle proceeds');
    assert.equal(
      services.getCraftingSystemManager().getSystem('sys-ms').features.multiStepRecipes,
      false,
      'the write is applied to the system the store reads back'
    );
    assert.equal(confirmCalls.length, 1, 'the warning dialog was shown once');
    assert.equal(updateCalls.length, 1, 'the feature flag is written after confirm');
    assert.deepEqual(updateCalls[0].updates, { features: { multiStepRecipes: false } });
    assert.equal(
      JSON.stringify(recipes[0].steps),
      before,
      'the multi-step recipe steps are preserved verbatim through the toggle'
    );
  });

  it('does NOT prompt when there are no multi-step recipes to collapse', async () => {
    const singleStep = { ...multiStepRecipe('r1'), steps: [] };
    const { store, updateCalls, confirmCalls } = buildStore({
      recipes: [singleStep],
      confirmResult: true,
    });
    await store.selectSystem('sys-ms');

    await store.toggleFeature('multiStepRecipes', false);

    assert.equal(confirmCalls.length, 0, 'no dialog for a system with no multi-step recipes');
    assert.equal(updateCalls.length, 1, 'the flag is written directly');
  });

  it('never prompts when ENABLING the feature', async () => {
    const { store, updateCalls, confirmCalls } = buildStore({
      recipes: [multiStepRecipe('r1')],
      confirmResult: true,
    });
    await store.selectSystem('sys-ms');

    await store.toggleFeature('multiStepRecipes', true);

    assert.equal(confirmCalls.length, 0, 'enabling the feature is never gated by a dialog');
    assert.equal(updateCalls.length, 1, 'the flag is written directly');
    assert.deepEqual(updateCalls[0].updates, { features: { multiStepRecipes: true } });
  });

  // Pins the shared services double to the real manager's `updateSystem`; the store never reaches
  // either path.
  it('the services double throws on an unknown system id and merges features', async () => {
    const { services } = buildStore({ recipes: [] });
    const manager = services.getCraftingSystemManager();

    await assert.rejects(
      () => manager.updateSystem('absent', { name: 'x' }),
      /Crafting system not found: absent/,
      'the real manager throws for an unknown id rather than resolving null'
    );
    await manager.updateSystem('sys-ms', { features: { extraFeature: true } });
    assert.deepEqual(
      manager.getSystem('sys-ms').features,
      { multiStepRecipes: true, extraFeature: true },
      'features merge into the stored set, as the real manager spreads them'
    );
  });

  it('names its title and both buttons in every system, and keeps the shipped body outside iterative', async () => {
    for (const resolutionMode of ['simple', 'iterative']) {
      const { store, confirmCalls } = buildStore({
        recipes: [multiStepRecipe('r1')],
        resolutionMode,
        localize: english,
      });
      await store.selectSystem('sys-ms');
      await store.toggleFeature('multiStepRecipes', false);
      const [dialog] = confirmCalls;
      assert.equal(dialog.title, 'Disable multi-step recipes?', resolutionMode);
      assert.equal(dialog.yes.label, 'Disable multi-step', resolutionMode);
      assert.equal(dialog.no.label, 'Keep on', resolutionMode);
      assert.deepEqual([dialog.yes.callback(), dialog.no.callback()], [true, false]);
      if (resolutionMode === 'simple') {
        assert.equal(
          dialog.content,
          '<p>Existing multi-step recipes will run as one combined action and show only their final results for editing. Their steps are kept and restored if you turn multi-step recipes back on. No recipe data is deleted.</p>'
        );
      }
    }
  });

  it('lists each multi-step recipe of an iterative system with its step count, each name escaped once', async () => {
    const tricky = { ...multiStepRecipe('r2'), name: 'A & <b>B</b>' };
    tricky.steps = [...tricky.steps, { id: 'r2-c', name: 'Quench', resultGroups: [] }];
    const single = { ...multiStepRecipe('r3'), steps: [] };
    const { store, confirmCalls } = buildStore({
      recipes: [multiStepRecipe('r1'), tricky, single],
      resolutionMode: 'iterative',
      localize: english,
    });
    await store.selectSystem('sys-ms');
    await store.toggleFeature('multiStepRecipes', false);
    assert.equal(
      confirmCalls[0].content,
      "<p>These recipes keep their steps but can't be started until you turn multi-step recipes back on. Workpieces already in progress keep working. No recipe data is deleted.</p>" +
        '<ul><li><strong>Layered r1</strong> · 2 steps</li>' +
        '<li><strong>A &amp; &lt;b&gt;B&lt;/b&gt;</strong> · 3 steps</li></ul>'
    );
  });

  it('lists a one-step recipe of an iterative system, which the start gate refuses once the feature is off', async () => {
    const oneStep = { ...multiStepRecipe('r1'), steps: [multiStepRecipe('r1').steps[0]] };
    const { store, confirmCalls } = buildStore({
      recipes: [oneStep],
      resolutionMode: 'iterative',
      localize: english,
    });
    await store.selectSystem('sys-ms');
    await store.toggleFeature('multiStepRecipes', false);
    assert.equal(confirmCalls.length, 1, 'the only stepped recipe has one step and still asks');
    assert.ok(
      confirmCalls[0].content.endsWith('<li><strong>Layered r1</strong> · 1 step</li></ul>')
    );
  });

  it('asks nothing for a one-step recipe outside an iterative system, where it does not collapse', async () => {
    const oneStep = { ...multiStepRecipe('r1'), steps: [multiStepRecipe('r1').steps[0]] };
    const { store, confirmCalls, updateCalls } = buildStore({ recipes: [oneStep] });
    await store.selectSystem('sys-ms');
    assert.equal(await store.toggleFeature('multiStepRecipes', false), true);
    assert.deepEqual([confirmCalls.length, updateCalls.length], [0, 1]);
  });

  it('counts a recipe multi-step only when it carries more than one step', () => {
    assert.equal(isMultiStepRecipe(multiStepRecipe('r1')), true);
    for (const steps of [[], [{ id: 'only' }], undefined, 'two']) {
      assert.equal(isMultiStepRecipe({ steps }), false, JSON.stringify(steps));
    }
    assert.equal(isMultiStepRecipe(null), false);
  });

  it('refuses turning the feature on while the saved mode is alchemy, writing nothing and asking nothing', async () => {
    for (const resolutionMode of ['alchemy', 'cauldron']) {
      const { store, updateCalls, confirmCalls } = buildStore({
        recipes: [multiStepRecipe('r1')],
        resolutionMode,
      });
      await store.selectSystem('sys-ms');
      assert.equal(await store.toggleFeature('multiStepRecipes', true), false, resolutionMode);
      assert.deepEqual([updateCalls.length, confirmCalls.length], [0, 0], resolutionMode);
    }
    const { store, updateCalls } = buildStore({ recipes: [], resolutionMode: 'alchemy' });
    await store.selectSystem('sys-ms');
    assert.equal(
      await store.toggleFeature('multiStepRecipes', false),
      true,
      'turning it off still writes'
    );
    assert.equal(updateCalls.length, 1);
  });

  it('writes the enable in every mode but alchemy, asking nothing', async () => {
    for (const resolutionMode of ['simple', 'routedByIngredients', 'routedByCheck', 'iterative']) {
      const { store, updateCalls, confirmCalls } = buildStore({
        recipes: [multiStepRecipe('r1')],
        resolutionMode,
      });
      await store.selectSystem('sys-ms');
      assert.equal(await store.toggleFeature('multiStepRecipes', true), true, resolutionMode);
      assert.deepEqual([updateCalls.length, confirmCalls.length], [1, 0], resolutionMode);
    }
  });

  it('keeps the collapse statement in every non-iterative mode, and counts only its own system recipes', async () => {
    for (const resolutionMode of ['routedByIngredients', 'routedByCheck', 'alchemy']) {
      const { store, confirmCalls } = buildStore({
        recipes: [multiStepRecipe('r1')],
        resolutionMode,
        localize: english,
      });
      await store.selectSystem('sys-ms');
      await store.toggleFeature('multiStepRecipes', false);
      assert.match(
        confirmCalls[0].content,
        /^<p>Existing multi-step recipes will run as one combined action/,
        resolutionMode
      );
      assert.doesNotMatch(confirmCalls[0].content, /<ul>/, resolutionMode);
    }
    const foreign = { ...multiStepRecipe('r9'), craftingSystemId: 'other' };
    const own = { ...multiStepRecipe('r1'), steps: [] };
    const { store, updateCalls, confirmCalls } = buildStore({ recipes: [own, foreign] });
    await store.selectSystem('sys-ms');
    assert.equal(await store.toggleFeature('multiStepRecipes', false), true);
    assert.deepEqual(
      [confirmCalls.length, updateCalls.length],
      [0, 1],
      'a foreign multi-step recipe is not counted'
    );
    const iterative = buildStore({
      recipes: [multiStepRecipe('r1'), foreign],
      resolutionMode: 'iterative',
      localize: english,
    });
    await iterative.store.selectSystem('sys-ms');
    await iterative.store.toggleFeature('multiStepRecipes', false);
    assert.doesNotMatch(iterative.confirmCalls[0].content, /r9/, 'nor listed');
  });

  it('a dismissed dialog (null) refuses the disable and writes nothing', async () => {
    const { store, services, updateCalls } = buildStore({ recipes: [multiStepRecipe('r1')] });
    services.confirmDialog = async () => null;
    await store.selectSystem('sys-ms');
    assert.equal(await store.toggleFeature('multiStepRecipes', false), false);
    assert.equal(updateCalls.length, 0);
  });

  it('falls back to the shipped English with no localization', async () => {
    for (const resolutionMode of ['simple', 'iterative']) {
      const { store, confirmCalls } = buildStore({
        recipes: [multiStepRecipe('r1')],
        resolutionMode,
        localize: () => '',
      });
      await store.selectSystem('sys-ms');
      await store.toggleFeature('multiStepRecipes', false);
      const [dialog] = confirmCalls;
      assert.deepEqual(
        [dialog.title, dialog.yes.label, dialog.no.label],
        ['Disable multi-step recipes?', 'Disable multi-step', 'Keep on'],
        resolutionMode
      );
      const key =
        resolutionMode === 'simple'
          ? 'FABRICATE.Admin.Manager.DisableMultiStep.Body'
          : 'FABRICATE.Admin.Manager.DisableMultiStep.BodyIterative';
      assert.ok(dialog.content.startsWith('<p>' + LANG.localize(key) + '</p>'), resolutionMode);
      if (resolutionMode === 'iterative') assert.ok(dialog.content.endsWith('· 2 steps</li></ul>'));
    }
  });
});
