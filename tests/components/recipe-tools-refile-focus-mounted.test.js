/**
 * Focus in a recipe's Tools section when an edit re-files or removes a requirement: a group cut
 * down to one Tool becomes a single drawn after every group, and focus follows it there; a removed
 * requirement hands focus to the one in its place, else the adder.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';

import { withKeyedI18n } from '../helpers/recipeEditCopy.js';
import {
  createMountedComponentHarness,
  TYPEAHEAD_RUNE_MODULES,
} from '../helpers/svelte-component-harness.js';

import { RECIPE_COMPILED } from './recipe-edit-compiled-modules.js';
import { RECIPE_RAW } from './recipe-edit-raw-modules.js';

const harness = withKeyedI18n(
  createMountedComponentHarness({
    repoRoot: resolve(import.meta.dirname, '../..'),
    tmpPrefix: 'fabricate-recipe-tools-refile-',
    rawModules: RECIPE_RAW,
    runeModules: [
      ...TYPEAHEAD_RUNE_MODULES,
      'src/ui/svelte/apps/manager/recipe/iterative/preview/previewController.svelte.js',
    ],
    compiledModules: RECIPE_COMPILED,
    componentPath: 'src/ui/svelte/apps/manager/recipe/RecipeToolsSection.svelte',
  })
);

const LIBRARY = [
  { id: 't1', label: 'Tongs' },
  { id: 't2', label: 'Pliers' },
  { id: 't3', label: 'Bellows' },
];

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

const settle = async () => {
  await tick();
  flushSync();
  await tick();
  flushSync();
};

/** Mount a scope whose patches are written back, as the recipe editor does. */
async function mountScope(scope) {
  const patches = [];
  const root = await harness.mount({
    ...scope,
    toolsLibrary: LIBRARY,
    onChange: (patch) => {
      patches.push(patch);
      void harness.setProps(patch);
    },
  });
  return { root, patches, card: (id) => root.querySelector(`[data-recipe-group-id="${id}"]`) };
}

describe('the Tools section re-files a requirement', () => {
  it('moves focus to the single a group becomes when one Tool is left', async () => {
    const view = await mountScope({
      toolIds: ['t3'],
      toolAlternatives: [{ id: 'g1', toolIds: ['t1', 't2'] }],
    });
    const rows = view.card('g1').querySelectorAll('[data-recipe-option]');
    rows[1].querySelector('[data-recipe-remove]').click();
    await settle();
    assert.deepEqual(view.patches.at(-1), { toolIds: ['t3', 't1'], toolAlternatives: [] });
    const single = view.card('single:t1');
    assert.ok(single !== null, 'the Tool left is a single');
    assert.ok(single.contains(document.activeElement), 'focus follows it');
  });

  it('moves focus to the requirement in a removed one’s place, else to the adder', async () => {
    const view = await mountScope({ toolIds: ['t1', 't2'] });
    view.card('single:t1').querySelector('[data-recipe-remove]').click();
    await settle();
    assert.ok(view.card('single:t2').contains(document.activeElement), 'the next requirement');
    view.card('single:t2').querySelector('[data-recipe-remove]').click();
    await settle();
    const adder = view.root.querySelector('[data-recipe-add="tool"]');
    assert.ok(document.activeElement === adder, 'the adder, once none is left');
  });

  it('removes a group whole, the Tools it needs together included', async () => {
    const view = await mountScope({
      toolIds: [],
      toolAlternatives: [
        { id: 'g1', toolIds: ['t1'], allOf: [{ id: 'p', toolIds: ['t2', 't3'] }] },
      ],
    });
    view.card('g1').querySelector('[data-recipe-remove]').click();
    await settle();
    assert.deepEqual(view.patches.at(-1), { toolIds: [], toolAlternatives: [] });
  });
});
