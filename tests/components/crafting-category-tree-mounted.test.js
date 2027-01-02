/**
 * The recipe library's category tree in the left column, on the mounted Crafting view with the real
 * crafting store: ticks, a part-ticked parent, tags, folds and keys.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import { recipe } from '../helpers/crafting-fixtures.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-crafting-category-tree-',
  rawModules: [...CRAFTING_APP_RAW_MODULES, 'src/ui/svelte/util/shoppingListAggregator.js'],
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  runeModules: [
    'src/ui/svelte/stores/browseListing.svelte.js',
    'src/ui/svelte/stores/playerResultOrder.svelte.js',
    'src/ui/svelte/stores/favouriteRecipes.svelte.js',
    'src/ui/svelte/stores/recipeScope.svelte.js',
    'src/ui/svelte/stores/craftingStore.svelte.js',
  ],
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
  rootClass: 'fabricate-app',
});

const filed = (id, category, categoryParent, fields = {}) =>
  recipe({
    id,
    name: id,
    systemId: 'alch',
    systemName: 'Alchemy',
    category,
    categoryLabel: category,
    categoryParent,
    categoryRank: 1,
    browseStatus: 'missingMaterials',
    ...fields,
  });
const SUMMARIES = [
  filed('heal', 'Healing', 'Potions', { browseStatus: 'available' }),
  filed('swim', 'Underwater', 'Potions', { categoryRank: 2 }),
  filed('stew', 'Potions', '', { systemId: 'cook', systemName: 'Cooking' }),
  filed('secret', 'Healing', 'Potions', {
    browseStatus: 'available',
    redaction: { redacted: true, hiddenFields: ['ingredients'] },
  }),
];
const POTIONS = 'alch/potions';
const HEALING = 'alch/potions/healing';
const COOK = 'cook/potions';

let createCraftingStore;

async function mountWithStore() {
  const services = {
    getSelectedCraftingActorId: () => 'actor-1',
    setSelectedCraftingActorId: () => {},
    getCraftingComponentSourceIds: () => [],
    getFavouriteRecipeIds: () => [],
    canEditFavouriteRecipes: () => true,
    listCraftingForActor: async () => ({
      selectedActorId: 'Actor.actor-1',
      summaries: SUMMARIES,
      total: SUMMARIES.length,
      counts: { available: 2, total: SUMMARIES.length },
    }),
    hydrateCraftingRecipe: () => null,
  };
  services.crafting = createCraftingStore({ services });
  services.crafting.setScreen('library');
  const target = await harness.mount({ services });
  return { target, store: services.crafting };
}

const settle = async () => {
  flushSync();
  await tick();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
};
const treeRow = (target, id) =>
  [...target.querySelectorAll(':scope [data-crafting-category-tree] [data-tree-table-row]')].find(
    (row) => row.dataset.treeTableRow === id
  );
const boxOf = (row) => row?.querySelector('input[type="checkbox"]');
const countOf = (row) =>
  row?.querySelector('.fabricate-tree-table-cell.is-align-end')?.textContent.trim();
const tags = (target) =>
  [...target.querySelectorAll(':scope [data-crafting-filter-tag="category"]')].length;
const listed = (target) =>
  [...target.querySelectorAll(':scope [data-recipe-id]')].map((row) => row.dataset.recipeId);
const byText = (a, b) => a.localeCompare(b);
const key = (element, name) =>
  element.dispatchEvent(
    new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
  );

describe('The library category tree', () => {
  before(async () => {
    await harness.setup();
    ({ createCraftingStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
  });
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('draws one section per system with craftable / all counts, a teaser never craftable', async () => {
    const { target } = await mountWithStore();
    await settle();
    const sections = target.querySelectorAll(':scope [data-crafting-category-section]');
    assert.equal(sections.length, 2, 'Alchemy and Cooking apart');
    assert.ok(Boolean(treeRow(target, COOK)), 'the same-named category in its own section');
    assert.equal(countOf(treeRow(target, HEALING)), '1 / 2', 'the teaser counts, not as craftable');
  });

  it('ticks a subcategory, draws its parent part-ticked, and lists only its recipes', async () => {
    const { target, store } = await mountWithStore();
    await settle();
    boxOf(treeRow(target, HEALING)).click();
    await settle();
    assert.deepEqual(store.categoryTicks, [HEALING]);
    assert.equal(boxOf(treeRow(target, POTIONS)).indeterminate, true, 'the parent is part-ticked');
    assert.equal(boxOf(treeRow(target, POTIONS)).checked, false);
    assert.deepEqual(listed(target).sort(byText), ['heal', 'secret']);
    assert.equal(tags(target), 1);
  });

  it('ticks a parent whole from a row press, as one tag, and Untick all clears it', async () => {
    const { target, store } = await mountWithStore();
    await settle();
    treeRow(target, POTIONS).querySelector('.fabricate-tree-table-label').click();
    await settle();
    assert.deepEqual(store.categoryTicks, [POTIONS]);
    assert.equal(boxOf(treeRow(target, HEALING)).checked, true, 'its rows draw ticked');
    assert.equal(tags(target), 1, 'a parent ticked whole is one tag');
    boxOf(treeRow(target, COOK)).click();
    await settle();
    assert.deepEqual(listed(target).sort(byText), ['heal', 'secret', 'stew', 'swim']);
    assert.equal(tags(target), 2, 'a tick in another system is its own tag');
    target.querySelector(':scope [data-crafting-categories-clear]').click();
    await settle();
    assert.deepEqual(store.categoryTicks, []);
    assert.equal(tags(target), 0);
  });

  it('opens and closes a parent from the keyboard, and keeps the fold through another page', async () => {
    const { target, store } = await mountWithStore();
    await settle();
    const parent = treeRow(target, POTIONS);
    parent.focus();
    key(parent, 'ArrowLeft');
    await settle();
    assert.ok(!treeRow(target, HEALING), 'Left closes the parent');
    assert.equal(store.categoryFolds[POTIONS], false);
    key(treeRow(target, POTIONS), ' ');
    await settle();
    assert.deepEqual(store.categoryTicks, [POTIONS], 'Space ticks');
    store.setScreen('workshop');
    await settle();
    assert.ok(!target.querySelector(':scope [data-crafting-category-tree]'));
    store.setScreen('library');
    await settle();
    assert.ok(!treeRow(target, HEALING), 'the parent is still closed after the trip');
    key(treeRow(target, POTIONS), 'ArrowRight');
    await settle();
    assert.ok(Boolean(treeRow(target, HEALING)), 'Right opens it again');
  });

  it('hands `/` from the tree to the search', async () => {
    const { target } = await mountWithStore();
    await settle();
    const row = treeRow(target, POTIONS);
    row.focus();
    key(row, '/');
    await settle();
    assert.ok(
      document.activeElement === target.querySelector(':scope .crafting-browser-search input'),
      'the search takes focus'
    );
  });
});
