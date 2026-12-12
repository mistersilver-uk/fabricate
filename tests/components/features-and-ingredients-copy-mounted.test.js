/**
 * Parity copy: Crafting Settings names the Property macros switch "Result macros"
 * in an Iterative system only, and each multi-step Ingredients body is headed by an "Ingredients"
 * Kicker that a single-step recipe does not draw.
 */
import assert from 'node:assert/strict';
import { after, afterEach, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { createKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { useKeyedLocalization } from '../helpers/manager/managerLocalization.js';

import {
  disposeManagerSuite,
  managerComponent,
  settleBetweenTests,
} from './manager-mounted-shared.js';

const keyed = createKeyedI18n();
const text = (key, fallback) => (keyed.has(key) ? keyed.localize(key) : fallback);
const FEATURES = 'FABRICATE.Admin.Manager.Crafting.Settings.Features';

let mounted;
let target;

async function render(path, props) {
  const Component = await managerComponent(`src/ui/svelte/apps/manager/${path}`);
  useKeyedLocalization(keyed);
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(Component, { target, props: { text, ...props } });
  await tick();
  flushSync();
  return target;
}

afterEach(async () => {
  if (mounted) await unmount(mounted);
  target?.remove();
  mounted = null;
  target = null;
  await settleBetweenTests();
});
after(disposeManagerSuite);

describe('the Property macros switch name', () => {
  const nameOf = async (resolutionMode) => {
    const root = await render('crafting-settings/CraftingSettingsFeatures.svelte', {
      selectedSystem: { resolutionMode, features: { propertyMacros: false } },
    });
    const toggle = root.querySelector('[data-crafting-feature-property-macros]');
    const card = toggle.closest('.fabricate-toggle-card');
    return {
      label: toggle.getAttribute('aria-label'),
      title: card.querySelector('.manager-recipe-status-title')?.textContent.trim(),
    };
  };

  it('reads "Result macros" in an Iterative system, title and accessible name', async () => {
    const { label, title } = await nameOf('iterative');
    assert.equal(label, localized(`${FEATURES}.PropertyMacrosIterativeTitle`));
    assert.equal(title, label);
  });

  it('keeps "Property macros" in every other mode', async () => {
    for (const mode of ['alchemy', 'recipe']) {
      const { label } = await nameOf(mode);
      assert.equal(label, localized('FABRICATE.Admin.Manager.Feature.PropertyMacros'), mode);
      await unmount(mounted);
      target.remove();
      mounted = null;
    }
  });
});

describe('the Ingredients Kicker', () => {
  const steps = [
    { id: 's1', name: 'Forge the blade', ingredientSets: [] },
    { id: 's2', name: 'Hilt and fit', ingredientSets: [] },
  ];

  it('heads each step body of a multi-step recipe', async () => {
    const root = await render('recipe/RecipeIngredientsTab.svelte', {
      recipe: { steps },
      isMultiStep: true,
    });
    const kickers = [...root.querySelectorAll('[data-recipe-ingredients-heading]')];
    assert.deepEqual(
      kickers.map((kicker) => kicker.textContent.trim()),
      Array.from({ length: steps.length }, () =>
        localized('FABRICATE.Admin.Manager.Recipe.IngredientsKicker')
      )
    );
    for (const kicker of kickers) {
      assert.ok(kicker.closest('[data-recipe-step-id]'), 'inside a step body');
    }
  });

  it('is absent from a single-step recipe', async () => {
    const root = await render('recipe/RecipeIngredientsTab.svelte', {
      recipe: { ingredientSets: [] },
      isMultiStep: false,
    });
    assert.ok(!root.querySelector('[data-recipe-ingredients-heading]'), 'drawn');
  });
});
