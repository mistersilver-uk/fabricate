/**
 * A Discovery Mode teaser in the recipe details: the sections its hidden fields do not name, and
 * one tile for the requirements it hides, which states nothing about them.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { craftability, recipe } from '../helpers/crafting-fixtures.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-recipe-detail-undiscovered-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/RecipeDetail.svelte',
});

const teaser = (hiddenFields, overrides = {}) =>
  recipe({
    redaction: { redacted: true, hiddenFields },
    browseStatus: 'discovery',
    blockingReasons: ['Discover this recipe to reveal its details.'],
    ingredientSets: [],
    defaultSetId: null,
    ...overrides,
  });

describe('A requirement not yet discovered', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('draws one tile and a callout where the ingredients are hidden, beside the results', async () => {
    const target = await harness.mount({ recipe: teaser(['ingredients']) });

    assert.equal(
      target.querySelectorAll(':scope [data-requirement-undiscovered] .fab-slot-tile').length,
      1
    );
    assert.ok(Boolean(target.querySelector('[data-recipe-undiscovered-note]')));
    assert.ok(Boolean(target.querySelector('[data-io-group="outputs"]')), 'the results still show');
  });

  it('states no count, gap, shopping action or requirement reading for it', async () => {
    const target = await harness.mount({
      recipe: teaser(['ingredients'], {
        ingredientSets: [
          { id: 'a', label: 'One', craftability: null },
          { id: 'b', label: 'Two', craftability: null },
        ],
      }),
      craftability: craftability(),
    });

    assert.equal(target.querySelectorAll('.fab-slot-pip').length, 0);
    assert.equal(target.querySelectorAll('[data-recipe-section="ingredient-sets"]').length, 0);
    assert.equal(target.querySelectorAll('[data-recipe-add-to-list]').length, 0);
    assert.equal(target.querySelectorAll('[data-recipe-blocking]').length, 0);
    assert.equal(target.querySelectorAll('[data-io-group="tools"]').length, 0);
  });

  it('draws no tile and no callout where the ingredients are not hidden', async () => {
    const target = await harness.mount({ recipe: teaser(['description']) });

    assert.equal(target.querySelectorAll('[data-requirement-undiscovered]').length, 0);
    assert.equal(target.querySelectorAll('[data-recipe-undiscovered-note]').length, 0);
  });

  it('withholds the results a teaser hides and keeps the tile', async () => {
    const target = await harness.mount({
      recipe: teaser(['ingredients', 'results'], {
        result: { items: [], timeLabel: null, xp: null },
      }),
    });

    assert.equal(target.querySelectorAll('[data-io-group="outputs"]').length, 0);
    assert.equal(target.querySelectorAll('[data-requirement-undiscovered]').length, 1);
  });
});
