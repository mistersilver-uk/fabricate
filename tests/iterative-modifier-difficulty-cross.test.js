/**
 * The modifier model (#3018) and the difficulty model (#3019) both add keys to the iterative
 * library, and neither may shed the other's: one library holding both survives normalizing,
 * export and import in both modes, a Counter or Action write, and the begun-terms snapshot.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { writable } from 'svelte/store';

const { makeHarness, exportCurrent } = await import('./helpers/authoringExportHarness.js');
const { prepareForImport } = await import('../src/systems/CraftingSystemExporter.js');
const { Recipe } = await import('../src/models/Recipe.js');
const { iterativeTermsEntry } = await import('../src/systems/iterative/iterativeTerms.js');
const { normalizeIterativeLibrary } = await import('../src/systems/normalize/iterativeLibrary.js');
const { createIterativeLibrarySection } =
  await import('../src/ui/svelte/stores/adminIterativeLibrarySection.js');
const { FIXTURE_SYSTEM_ID } = await import('./helpers/fullAuthoringFixture.js');
const { buildIterativeAuthoringFixture, ITERATIVE_SINGLE_RECIPE_ID } =
  await import('./helpers/iterativeAuthoringFixture.js');
const { emptyCopyOptions } = await import('./helpers/worldEntityIndex.js');

const MODIFIER_KEYS = ['actionAdjustments', 'recipeValues', 'componentRules'];

const authoredLibrary = () => buildIterativeAuthoringFixture().system.iterative;

/** `library` with the two component-id references the copy remap moves put back to `ember`. */
function withComponentIdsRestored(library, componentId) {
  const restored = structuredClone(library);
  for (const rule of restored.componentRules) rule.componentId = componentId;
  for (const action of restored.actions) {
    for (const material of action.materials ?? []) {
      for (const option of material.options) {
        if (option.match.type === 'component') option.match.componentId = componentId;
      }
    }
  }
  return restored;
}

describe('the modifier and difficulty keys of one library', () => {
  it('the premise: the fixture authors every key of both models', () => {
    const library = authoredLibrary();
    for (const key of MODIFIER_KEYS) assert.equal(library[key].length, 1, key);
    assert.deepEqual(library.check, { enabled: false, landingOutcomeId: 'tier-hit' });
    assert.ok(library.actions.every((action) => action.difficulty !== undefined));
    assert.ok(library.actions.some((action) => action.prerequisiteIds?.length > 0));
  });

  it('normalizes unchanged, so neither model sheds the other', () => {
    const library = authoredLibrary();
    assert.deepEqual(normalizeIterativeLibrary(structuredClone(library)), library);
  });

  it('exports and imports in keep mode with both sets of keys deep-equal', () => {
    const authored = authoredLibrary();
    const first = exportCurrent(makeHarness(buildIterativeAuthoringFixture()), FIXTURE_SYSTEM_ID);
    const kept = prepareForImport(first, 'keep');
    assert.deepEqual(first.system.iterative, authored);
    assert.deepEqual(kept.system.iterative, authored);
  });

  it('exports and imports in copy mode with both sets of keys deep-equal', () => {
    const authored = authoredLibrary();
    const first = exportCurrent(makeHarness(buildIterativeAuthoringFixture()), FIXTURE_SYSTEM_ID);
    const copy = prepareForImport(first, 'copy', emptyCopyOptions());
    const ember = copy.system.components.find((component) => component.name === 'Ember').id;
    assert.notEqual(ember, 'ember', 'the premise: copy mode re-keyed the component');
    assert.deepEqual(withComponentIdsRestored(copy.system.iterative, 'ember'), authored);
    const blade = copy.recipes.find((recipe) => recipe.name === 'Tempered Blade').iterative;
    const keptBlade = first.recipes.find((recipe) => recipe.name === 'Tempered Blade').iterative;
    assert.ok(blade.prerequisiteIds.length > 0 && blade.actionDifficulty.length > 0);
    assert.deepEqual(blade.prerequisiteIds, keptBlade.prerequisiteIds);
    assert.deepEqual(blade.actionDifficulty, keptBlade.actionDifficulty);
  });

  it('keeps both on a recipe that names a prerequisite and an action difficulty', () => {
    const { recipes } = buildIterativeAuthoringFixture();
    const blade = recipes.find((recipe) => recipe.id === ITERATIVE_SINGLE_RECIPE_ID);
    const authored = blade.iterative;
    assert.ok(authored.prerequisiteIds.length > 0);
    assert.ok(authored.actionDifficulty.length > 0);
    const read = Recipe.fromJSON(structuredClone(blade)).toJSON();
    assert.deepEqual(read.iterative.prerequisiteIds, authored.prerequisiteIds);
    assert.deepEqual(read.iterative.actionDifficulty, authored.actionDifficulty);
  });

  it('survives a Counter or Action write, because the library is cloned whole', async () => {
    const authored = authoredLibrary();
    const system = { id: 'sys', iterative: structuredClone(authored) };
    const updates = [];
    const section = createIterativeLibrarySection({
      services: {
        notify: { error: () => {} },
        getCraftingSystemManager: () => ({
          getSystem: () => system,
          updateSystem: async (id, patch) => {
            updates.push(patch.iterative);
            Object.assign(system, structuredClone(patch));
          },
        }),
      },
      selectedSystemId: writable('sys'),
      refresh: async () => {},
      confirmDiscardDirty: () => 'discard',
    });
    await section.addCounter();
    await section.duplicateAction('hammer');
    assert.equal(updates.length, 2);
    for (const written of updates) {
      for (const key of [...MODIFIER_KEYS, 'check']) {
        assert.deepEqual(written[key], authored[key], key);
      }
      assert.deepEqual(written.actions[0].difficulty, authored.actions[0].difficulty);
      assert.deepEqual(written.actions[1].difficulty, authored.actions[1].difficulty);
    }
  });

  it('is snapshotted whole in the begun terms of a recipe that reaches it', () => {
    const fixture = buildIterativeAuthoringFixture();
    const recipe = fixture.recipes.find((entry) => entry.id === ITERATIVE_SINGLE_RECIPE_ID);
    const { iterative } = iterativeTermsEntry(recipe, fixture.system);
    const library = fixture.system.iterative;
    for (const key of MODIFIER_KEYS) {
      assert.ok(iterative[key].length > 0, `${key} is in the terms snapshot`);
    }
    assert.deepEqual(iterative.check, library.check);
    assert.deepEqual(
      iterative.actions.map((action) => action.difficulty),
      library.actions.map((action) => action.difficulty)
    );
  });
});
