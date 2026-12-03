/**
 * The recipe editor's tab ids (issues 3013, 3088): every visibility mode crossed with the iterative
 * Requirements and Preview tabs, in strip order, so a deep link to a tab the strip does not draw falls back to Overview.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  RECIPE_ISSUE_TABS,
  recipeTabIds,
  statesRunCount,
} from '../src/ui/svelte/apps/manager/recipe/recipeEditTabs.js';

import { repoRoot } from './helpers/sourceScan.js';

const BASE = ['overview', 'ingredients', 'results', 'tools'];
const LANG = JSON.parse(readFileSync(join(repoRoot, 'lang/en.json'), 'utf8'));
const shipped = (key) => key.split('.').reduce((node, part) => node?.[part], LANG);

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
            ...(preview ? ['requirements'] : []),
            ...(showAccess ? ['access'] : []),
            ...(showBooksScrolls ? ['books-scrolls'] : []),
            ...(preview ? ['preview'] : []),
            'validation',
          ]);
          assert.equal(landOn(ids, 'preview'), preview ? 'preview' : 'overview');
          assert.equal(landOn(ids, 'requirements'), preview ? 'requirements' : 'overview');
        });
      }
    }
  }

  it('offers no Requirements or Preview without the option, and reads a missing effect as neither mode tab', () => {
    assert.deepEqual(recipeTabIds(null), [...BASE, 'validation']);
    assert.equal(recipeTabIds({ showAccess: true }).indexOf('preview'), -1);
    assert.equal(recipeTabIds({ showAccess: true }).indexOf('requirements'), -1);
  });

  it('states the workpieces in progress on every tab but Preview and Validation', () => {
    const ids = recipeTabIds({ showAccess: true, showBooksScrolls: true }, { preview: true });
    assert.deepEqual(ids.filter(statesRunCount), [
      ...BASE,
      'requirements',
      'access',
      'books-scrolls',
    ]);
  });

  it('routes a validation row only to the four authoring tabs and Requirements', () => {
    assert.deepEqual(Object.keys(RECIPE_ISSUE_TABS), [...BASE, 'requirements']);
  });

  it('labels each route with a shipped key that reads as its tab', () => {
    for (const [tab, { key, fallback }] of Object.entries(RECIPE_ISSUE_TABS)) {
      assert.equal(shipped(key), fallback, `${tab}: the key resolves to the fallback`);
      assert.equal(fallback.toLowerCase(), tab, `${tab}: and names the tab`);
    }
  });
});
