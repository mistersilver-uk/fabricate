/**
 * By component on the mounted Crafting view with the real crafting store: the column's tree of
 * components, ticking a component or a whole category, the page's title, tags, groups and row
 * notes, Any or All of these, Untick all and Close all, and undiscovered recipes.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import { recipe } from '../helpers/crafting-fixtures.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-by-component-',
  rawModules: [...CRAFTING_APP_RAW_MODULES, 'src/ui/svelte/util/shoppingListAggregator.js'],
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  runeModules: [
    'src/ui/svelte/stores/browseListing.svelte.js',
    'src/ui/svelte/stores/playerResultOrder.svelte.js',
    'src/ui/svelte/stores/favouriteRecipes.svelte.js',
    'src/ui/svelte/stores/recipeScope.svelte.js',
    'src/ui/svelte/stores/componentPicks.svelte.js',
    'src/ui/svelte/stores/craftingStore.svelte.js',
    'src/ui/svelte/stores/undoNotice.svelte.js',
  ],
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
  rootClass: 'fabricate-app',
});

const component = (id, name, category, categoryLabel, categoryParent, held) => ({
  id,
  name,
  img: null,
  held,
  category,
  categoryLabel,
  categoryParent,
  categoryRank: 0,
});
const COMPONENTS = [
  component('wax', 'Beeswax', 'parts', 'Creature parts', '', 3),
  component('feather', 'Raven Feather', 'parts', 'Creature parts', '', 0),
  component('leather', 'Tanned Leather', 'hides', 'Hides', 'Creature parts', 9),
  component('spirit', 'Clear Spirit', 'liquids', 'Liquids', '', 2),
  component('rune', 'Rune Shard', 'liquids', 'Liquids', '', 0),
];
const make = (id, uses, makes = [], extra = {}) =>
  recipe({
    id,
    name: `Recipe ${id}`,
    systemId: 'alchemy',
    systemName: 'Alchemy',
    browseStatus: 'available',
    usesComponentIds: uses,
    makesComponentIds: makes,
    ...extra,
  });
const asked = (quantity, more = {}) => ({ quantity, alternativeTo: null, routeId: null, ...more });
const part = (id, quantity) => ({ id, quantity });
const SUMMARIES = [
  // Two beeswax with one clear spirit, or three raven feathers instead.
  make('candle', ['wax', 'spirit', 'feather'], [], {
    componentUses: {
      wax: asked(2, { with: [part('spirit', 1)], or: [[part('feather', 3)]] }),
    },
  }),
  make('boots', ['leather', 'spirit']),
  make('arrows', ['feather']),
  make('tonic', ['spirit'], ['wax'], { componentMakes: { wax: { quantity: 2, always: true } } }),
  // Asks for "2 of any runic item": the index lists the shard as used, with the tag row's amount.
  make('ward', ['rune'], [], { componentUses: { rune: asked(2) } }),
  // Asks for an essence the shard carries, which gives it no amount of its own.
  make('glow', ['rune'], [], { componentUses: { rune: asked(null) } }),
  recipe({
    id: 'secret',
    name: 'Recipe secret',
    systemId: 'alchemy',
    redaction: { redacted: true, hiddenFields: [] },
  }),
];

let createCraftingStore;

async function mountPage() {
  let actorId = 'actor-1';
  let summaries = SUMMARIES;
  const services = {
    getSelectedCraftingActorId: () => actorId,
    setSelectedCraftingActorId: () => {},
    getCraftingComponentSourceIds: () => [],
    getFavouriteRecipeIds: () => [],
    canEditFavouriteRecipes: () => true,
    listCraftingForActor: async () => ({
      selectedActorId: 'Actor.actor-1',
      summaries,
      systems: [{ id: 'alchemy', name: 'Alchemy', description: '', img: null }],
      components: COMPONENTS,
      recentlyCraftedIds: [],
      total: SUMMARIES.length,
      counts: { available: 0, total: SUMMARIES.length },
    }),
    hydrateCraftingRecipe: () => null,
    getWorldTime: () => 0,
    getWorldTimeComponents: () => ({ secondsPerDay: 86_400 }),
    actorBar: { selectedActorId: 'actor-1', selectedActor: { name: 'Brenna' } },
  };
  services.crafting = createCraftingStore({ services });
  const target = await harness.mount({ services });
  await settle();
  services.crafting.openScreen('components');
  await settle();
  const switchActor = async (next) => {
    actorId = next;
    await services.crafting.load(true);
    await settle();
  };
  const relist = async (next) => {
    summaries = next;
    await services.crafting.load(true);
    await settle();
  };
  return { target, store: services.crafting, switchActor, relist };
}

const settle = async () => {
  flushSync();
  await tick();
  await new Promise((done) => setTimeout(done, 5));
  flushSync();
};
const press = async (node) => {
  node.click();
  await settle();
};
const tree = (target) => target.querySelector(':scope [data-crafting-components-tree]');
const treeRow = (target, id) =>
  [...tree(target).querySelectorAll('[data-tree-table-row]')].find(
    (row) => row.dataset.treeTableRow === id
  );
const treeIds = (target) =>
  [...tree(target).querySelectorAll('[data-tree-table-row]')].map(
    (row) => row.dataset.treeTableRow
  );
const listed = (target) =>
  [...target.querySelectorAll(':scope [data-crafting-scope-list] [data-recipe-id]')].map(
    (row) => row.dataset.recipeId
  );
const boxOf = (target, id) => treeRow(target, id).querySelector('input[type="checkbox"]');
const titleOf = (target) => target.querySelector(':scope .crafting-scope-title').textContent.trim();
const TOP = 'cat:creature%20parts';
const byId = (left, right) => left.localeCompare(right);

describe('By component on the mounted crafting view', () => {
  let restoreI18n = () => {};
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
    ({ createCraftingStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it('lists every recipe, undiscovered ones too, under "Every component" with nothing ticked', async () => {
    const { target } = await mountPage();
    assert.equal(titleOf(target), localized('FABRICATE.App.Crafting.Components.PageEvery'));
    assert.deepEqual(
      listed(target).toSorted(byId),
      SUMMARIES.map((item) => item.id).toSorted(byId)
    );
    assert.ok(Boolean(target.querySelector(':scope [data-crafting-components]')));
    assert.ok(!target.querySelector(':scope [data-recipe-note]'), 'no row names a component');
  });

  it('draws the owned components three levels deep, with held amounts and recipe counts', async () => {
    const { target } = await mountPage();
    assert.deepEqual(treeIds(target), [
      TOP,
      'item:wax',
      'cat:creature%20parts/hides',
      'item:leather',
      'cat:liquids',
      'item:spirit',
    ]);
    assert.equal(treeRow(target, 'item:leather').getAttribute('aria-level'), '3');
    assert.equal(tree(target).querySelectorAll('[tabindex="0"]').length, 1, 'one tab stop');
    const leather = treeRow(target, 'item:leather').textContent;
    assert.ok(leather.includes(localized('FABRICATE.App.Crafting.Components.RecipesOne')));
    assert.ok(
      leather.includes(localized('FABRICATE.App.Crafting.Components.HeldLabel', { count: '9' }))
    );
    await press(target.querySelector(':scope [data-crafting-components-shown="all"]'));
    assert.ok(treeIds(target).includes('item:feather'), 'All shows what is not held');
  });

  it('ticks a whole category as one term that only holds the owned members', async () => {
    const { target, store } = await mountPage();
    await press(boxOf(target, TOP));
    assert.equal(store.componentPicks.terms.length, 1);
    assert.equal(
      titleOf(target),
      localized('FABRICATE.App.Crafting.Components.TermOwned', { name: 'Creature parts' })
    );
    assert.deepEqual(listed(target).toSorted(byId), ['boots', 'candle', 'tonic']);
    assert.equal(boxOf(target, 'item:wax').checked, true);
    const tags = target.querySelectorAll(':scope [data-crafting-filter-tag="term"]');
    assert.equal(tags.length, 1);
    const page = target.querySelector(':scope [data-crafting-page-link="components"]');
    assert.ok(!page, 'the column holds the picker, not the page rows');
  });

  it('leaves a category ticked, part-ticked, when one of its components is unticked', async () => {
    const { target, store } = await mountPage();
    await press(boxOf(target, TOP));
    await press(boxOf(target, 'item:wax'));
    assert.equal(store.componentPicks.terms.length, 1);
    assert.equal(boxOf(target, TOP).indeterminate, true);
    assert.deepEqual(listed(target), ['boots']);
  });

  it('asks Any or All of two terms, and names what each row uses', async () => {
    const { target } = await mountPage();
    await press(boxOf(target, 'item:wax'));
    await press(boxOf(target, 'item:spirit'));
    assert.equal(titleOf(target), localized('FABRICATE.App.Crafting.Components.PageChosen'));
    assert.deepEqual(listed(target).toSorted(byId), ['boots', 'candle', 'tonic']);
    const note = target.querySelector(':scope [data-recipe-id="tonic"] [data-recipe-note]');
    assert.ok(note.textContent.includes('Clear Spirit'));
    const groups = [...target.querySelectorAll(':scope [data-crafting-group]')];
    assert.deepEqual(
      groups.map((group) => group.dataset.craftingGroup),
      ['uses:2', 'uses:1']
    );
    await press(target.querySelector(':scope [data-crafting-components-mode="all"]'));
    assert.deepEqual(listed(target), ['candle'], 'only the candle uses both');
    await press(boxOf(target, 'item:leather'));
    assert.deepEqual(listed(target), [], 'no recipe uses all three');
    assert.ok(Boolean(target.querySelector(':scope [data-crafting-scope-empty]')));
  });

  it("says how much one ticked component a row uses and makes, in the prototype's words", async () => {
    const { target, store } = await mountPage();
    store.componentPicks.setTerms([{ kind: 'component', id: 'wax' }]);
    await settle();
    const noteOf = (id) =>
      target.querySelector(`:scope [data-recipe-id="${id}"] [data-recipe-note]`).textContent;
    const K = 'FABRICATE.App.Crafting.Components';
    // The words nest, so each part is found by its key and the names it carries.
    const candle = noteOf('candle');
    for (const piece of [
      `${K}.OrOne`,
      `${K}.UsesWith`,
      `${K}.Amount`,
      'Clear Spirit',
      'Raven Feather',
    ]) {
      assert.ok(candle.includes(piece), `the candle's note holds ${piece}`);
    }
    assert.equal(noteOf('tonic'), localized(`${K}.MakesCount`, { count: '2' }));
    store.componentPicks.setTerms([
      { kind: 'component', id: 'wax' },
      { kind: 'component', id: 'spirit' },
    ]);
    await settle();
    assert.ok(
      noteOf('tonic').includes(localized(`${K}.MakesAmount`, { count: '2', name: 'Beeswax' }))
    );
  });

  it('keeps a row that stops matching on a refresh, under "No longer matches", last', async () => {
    const { target, store, relist } = await mountPage();
    store.componentPicks.setTerms([{ kind: 'component', id: 'wax' }]);
    await settle();
    await relist(
      SUMMARIES.map((item) => (item.id === 'candle' ? make('candle', ['spirit']) : item))
    );
    const groups = [...target.querySelectorAll(':scope [data-crafting-group]')].map(
      (group) => group.dataset.craftingGroup
    );
    assert.equal(groups.at(-1), 'gone');
    const gone = target.querySelector(':scope [data-crafting-group="gone"]');
    assert.ok(Boolean(gone.querySelector('[data-recipe-id="candle"]')));
  });

  it('keeps focus after Untick all, Close all and removing a tag', async () => {
    const { target, store } = await mountPage();
    await press(boxOf(target, 'item:wax'));
    await press(boxOf(target, 'item:spirit'));
    const tag = target.querySelector(':scope [data-crafting-filter-tag="term"] button');
    tag.focus();
    await press(tag);
    assert.equal(store.componentPicks.terms.length, 1);
    assert.ok(target.contains(target.ownerDocument.activeElement), 'focus stays in the page');
    const fold = target.querySelector(':scope [data-crafting-components-fold]');
    fold.focus();
    await press(fold);
    assert.equal(target.ownerDocument.activeElement === fold, true, 'Close all keeps focus');
    assert.deepEqual(treeIds(target), [TOP, 'cat:liquids']);
    await press(target.querySelector(':scope [data-crafting-components-clear]'));
    assert.equal(store.componentPicks.terms.length, 0);
    assert.ok(
      target.ownerDocument.activeElement?.classList.contains('crafting-components-title'),
      'focus goes to the heading'
    );
  });

  it('lists what uses a component through a tag with its amount, and through an essence with none', async () => {
    const { target, store } = await mountPage();
    store.componentPicks.setTerms([{ kind: 'component', id: 'rune' }]);
    await settle();
    assert.deepEqual(listed(target).toSorted(byId), ['glow', 'ward']);
    const noteOf = (id) =>
      target.querySelector(`:scope [data-recipe-id="${id}"] [data-recipe-note]`).textContent;
    assert.equal(
      noteOf('ward'),
      localized('FABRICATE.App.Crafting.Components.UsesCount', { count: '2' })
    );
    assert.ok(noteOf('glow').includes('Rune Shard'));
    assert.equal(/\d/.test(noteOf('glow')), false, 'an essence row claims no amount');
  });

  it('says so when no component has the name searched for', async () => {
    const { target, store } = await mountPage();
    store.componentPicks.setQuery('zzz');
    await settle();
    assert.ok(Boolean(target.querySelector(':scope [data-crafting-components-empty]')));
    assert.ok(!tree(target));
  });

  it('keeps the ticks across a trip to another page and starts them over for another character', async () => {
    const { store, switchActor } = await mountPage();
    store.componentPicks.setTerms([{ kind: 'component', id: 'wax' }]);
    store.openScreen('favourites');
    store.openScreen('components');
    assert.equal(store.componentPicks.terms.length, 1);
    await switchActor('actor-2');
    assert.equal(store.componentPicks.terms.length, 0);
  });
});
