/**
 * The recipe editor's tab ids (issue 3013): every visibility mode crossed with the iterative
 * Preview, in strip order, so a deep link to a tab the strip does not draw falls back to Overview.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  RECIPE_ISSUE_TABS,
  recipeTabIds,
  statesRunCount,
} from '../src/ui/svelte/apps/manager/recipe/recipeEditTabs.js';

const BASE = ['overview', 'ingredients', 'results', 'tools'];

/** The editor's guard: an id the strip does not draw resets to Overview. */
const landOn = (ids, requested) => (ids.includes(requested) ? requested : 'overview');

describe('recipeTabIds', () => {
  for (const showAccess of [false, true]) {
    for (const showBooksScrolls of [false, true]) {
      for (const preview of [false, true]) {
        it(`access ${showAccess}, books ${showBooksScrolls}, preview ${preview}`, () => {
          const ids = recipeTabIds({ showAccess, showBooksScrolls }, { preview });
          assert.deepEqual(ids, [
            ...BASE,
            ...(showAccess ? ['access'] : []),
            ...(showBooksScrolls ? ['books-scrolls'] : []),
            ...(preview ? ['preview'] : []),
            'validation',
          ]);
          assert.equal(landOn(ids, 'preview'), preview ? 'preview' : 'overview');
        });
      }
    }
  }

  it('offers no Preview without the option, and reads a missing effect as neither mode tab', () => {
    assert.deepEqual(recipeTabIds(null), [...BASE, 'validation']);
    assert.equal(recipeTabIds({ showAccess: true }).indexOf('preview'), -1);
  });

  it('states the workpieces in progress on every tab but Preview and Validation', () => {
    const ids = recipeTabIds({ showAccess: true, showBooksScrolls: true }, { preview: true });
    assert.deepEqual(ids.filter(statesRunCount), [...BASE, 'access', 'books-scrolls']);
  });

  it('routes a validation row only to the four authoring tabs', () => {
    assert.deepEqual(Object.keys(RECIPE_ISSUE_TABS), BASE);
  });
});
