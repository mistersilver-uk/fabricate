/** What the collection pages and the column read: counts, "Shop for", and what Add recipes offers. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  collectionIdOf,
  collectionScreen,
  isScopeScreen,
  scopeKeyOf,
  screenOrLibrary,
} from '../src/ui/model/craftingScreens.js';
import {
  ADDABLE_SHOWN,
  addableRecipes,
  collectionFacts,
  collectionRows,
  nextCollectionColour,
} from '../src/ui/model/recipeCollectionView.js';
import { scopeSummaries } from '../src/ui/model/recipeScopeList.js';
import { MANAGER_COLOR_TOKEN_KEYS } from '../src/ui/svelte/util/managerColorTokens.js';

const row = (id, extra = {}) => ({
  id,
  name: id,
  browseStatus: 'missingMaterials',
  requirementGap: { almost: false },
  redaction: { redacted: false, hiddenFields: [] },
  ...extra,
});
const craftable = (id) => row(id, { browseStatus: 'available' });
const teaser = (id) =>
  row(id, { browseStatus: 'available', redaction: { redacted: true, hiddenFields: ['name'] } });

const LISTING = [craftable('stew'), row('lantern'), teaser('secret'), craftable('tea')];

describe('a collection over the listing', () => {
  it('counts only the recipes the listing holds, a teaser as a row that is never craftable', () => {
    const kit = { id: 'kit', name: 'Kit', recipeIds: ['stew', 'gone', 'secret', 'lantern'] };
    const [counted] = collectionRows([kit], LISTING);
    assert.equal(counted.count, 3, 'an id the listing lacks is not counted');
    const facts = collectionFacts(scopeSummaries(LISTING, kit.recipeIds));
    assert.equal(facts.total, 3);
    assert.equal(facts.craftable, 1, 'the teaser is not counted as craftable');
    assert.deepEqual(facts.toShop, ['lantern'], 'nor shopped for');
  });

  it('shops only for recipes not already on the list', () => {
    const held = scopeSummaries(LISTING, ['lantern', 'stew']);
    assert.deepEqual(collectionFacts(held, ['lantern']).toShop, []);
  });

  it('offers by name only the recipes the player can name, seven at a time', () => {
    assert.ok(addableRecipes(LISTING).every((item) => item.id !== 'secret'));
    assert.deepEqual(
      addableRecipes(LISTING, 'sec').map((item) => item.id),
      [],
      'a search never finds a teaser by its name'
    );
    const many = Array.from({ length: ADDABLE_SHOWN + 3 }, (_, at) => row(`r${at}`));
    assert.equal(addableRecipes(many).length, ADDABLE_SHOWN);
    assert.deepEqual(
      addableRecipes(many, 'r9').map((item) => item.id),
      ['r9']
    );
  });

  it('colours a new collection by how many there are', () => {
    assert.equal(nextCollectionColour([]), MANAGER_COLOR_TOKEN_KEYS[0]);
    assert.equal(nextCollectionColour([{}, {}]), MANAGER_COLOR_TOKEN_KEYS[2]);
  });
});

describe('a collection page as a screen', () => {
  it('is its own page that shares the collection view', () => {
    const screen = collectionScreen('kit');
    assert.equal(collectionIdOf(screen), 'kit');
    assert.equal(screenOrLibrary(screen), screen);
    assert.equal(scopeKeyOf(screen), 'collection');
    assert.equal(isScopeScreen(screen), true);
    assert.equal(collectionIdOf('favourites'), null);
    assert.equal(screenOrLibrary(collectionScreen('')), 'library');
    assert.equal(screenOrLibrary('collection'), 'library');
  });
});
