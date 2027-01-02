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
  let components = COMPONENTS;
  let sourceIds = [];
  const services = {
    getSelectedCraftingActorId: () => actorId,
    setSelectedCraftingActorId: () => {},
    getCraftingComponentSourceIds: () => sourceIds,
    getFavouriteRecipeIds: () => [],
    canEditFavouriteRecipes: () => true,
    listCraftingForActor: async () => ({
      selectedActorId: 'Actor.actor-1',
      summaries,
      systems: [{ id: 'alchemy', name: 'Alchemy', description: '', img: null }],
      components,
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
  // A fresh listing: other recipes, other components, or the stock of other sources.
  const relist = async (next = summaries, { index = components, sources = sourceIds } = {}) => {
    summaries = next;
    components = index;
    sourceIds = sources;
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

  it('offers Save all once a component is ticked, for the matching rows only', async () => {
    const { target, store, relist } = await mountPage();
    const saveAll = () => target.querySelector(':scope [data-crafting-save-all]');
    assert.ok(!saveAll(), 'not with nothing ticked');
    store.componentPicks.setTerms([{ kind: 'component', id: 'wax' }]);
    await settle();
    assert.ok(
      saveAll().textContent.includes(
        localized('FABRICATE.App.Crafting.Collections.SaveAll', { count: '2' })
      ),
      'the two recipes that use or make it'
    );
    await relist(
      SUMMARIES.map((item) => (item.id === 'candle' ? make('candle', ['spirit']) : item))
    );
    assert.ok(Boolean(target.querySelector(':scope [data-crafting-group="gone"]')));
    assert.ok(
      saveAll().textContent.includes(localized('FABRICATE.App.Crafting.Collections.SaveIt')),
      'a row under No longer matches is not counted'
    );
    await press(saveAll());
    const heading = target.querySelector('.crafting-save-title');
    assert.ok(heading.textContent.includes('Recipe tonic'), 'nor saved');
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

  it('says so when no component has the name searched for, in one status line always drawn', async () => {
    const { target, store } = await mountPage();
    const statuses = () =>
      [...target.querySelectorAll(':scope [data-crafting-components] [role="status"]')].filter(
        (node) => node.classList.contains('crafting-components-status')
      );
    assert.equal(statuses().length, 1, 'drawn before there is anything to say');
    assert.equal(statuses()[0].textContent.trim(), '');
    store.componentPicks.setQuery('zzz');
    await settle();
    assert.ok(Boolean(target.querySelector(':scope [data-crafting-components-empty]')));
    assert.ok(!tree(target));
    assert.equal(statuses().length, 1);
    assert.equal(
      statuses()[0].textContent.trim(),
      localized('FABRICATE.App.Crafting.Components.NoMatch')
    );
  });

  it('says so in the status line when the character owns no components', async () => {
    const { target, relist } = await mountPage();
    await relist(SUMMARIES, { index: COMPONENTS.map((item) => ({ ...item, held: 0 })) });
    const status = target.querySelector(':scope .crafting-components-status');
    assert.equal(status.getAttribute('role'), 'status');
    assert.equal(
      status.textContent.trim(),
      localized('FABRICATE.App.Crafting.Components.NoneOwned')
    );
    assert.ok(!tree(target));
  });

  it('puts focus on the picker heading when the page opens and its row leaves the column', async () => {
    const { target } = await mountPage();
    assert.ok(
      target.ownerDocument.activeElement?.classList.contains('crafting-components-title'),
      'not left on the body'
    );
  });

  it('gives each tree name its full text as a tooltip, for a name the column cuts short', async () => {
    const long = 'Powdered Moonstone from the Deepest Vaults';
    const { target, relist } = await mountPage();
    await relist(SUMMARIES, {
      index: COMPONENTS.map((item) => (item.id === 'wax' ? { ...item, name: long } : item)),
    });
    const label = treeRow(target, 'item:wax').querySelector('.fabricate-tree-table-label');
    assert.equal(label.dataset.tooltipText === long, true);
    const category = treeRow(target, TOP).querySelector('.fabricate-tree-table-label');
    assert.equal(category.dataset.tooltipText === 'Creature parts', true);
  });

  it('keeps a ticked component that runs out on You own, ticked and drawn, with its recipes', async () => {
    const { target, store, relist } = await mountPage();
    await press(boxOf(target, 'item:wax'));
    const spent = COMPONENTS.map((item) => (item.id === 'wax' ? { ...item, held: 0 } : item));
    await relist(SUMMARIES, { index: spent });
    assert.equal(store.componentPicks.owned, true);
    assert.deepEqual(store.componentPicks.terms, [{ kind: 'component', id: 'wax' }]);
    assert.equal(boxOf(target, 'item:wax').checked, true, 'still drawn, and ticked');
    assert.ok(listed(target).includes('candle'));
    await press(boxOf(target, 'item:wax'));
    assert.ok(!treeRow(target, 'item:wax'), 'unticked, it leaves the owned tree');
  });

  it('keeps an owned category whose last held member runs out, its rows no longer matching', async () => {
    const { target, store, relist } = await mountPage();
    await press(boxOf(target, 'cat:liquids'));
    assert.deepEqual(listed(target).toSorted(byId), ['boots', 'candle', 'tonic']);
    const dry = COMPONENTS.map((item) => (item.id === 'spirit' ? { ...item, held: 0 } : item));
    await relist(SUMMARIES, { index: dry });
    const gone = target.querySelector(':scope [data-crafting-group="gone"]');
    const kept = [...gone.querySelectorAll('[data-recipe-id]')].map((row) => row.dataset.recipeId);
    assert.deepEqual(kept.toSorted(byId), ['boots', 'candle', 'tonic'], 'all no longer match');
    assert.equal(store.componentPicks.terms.length, 1, 'the tick waits for the stock to return');
    assert.ok(!treeRow(target, 'cat:liquids'), 'nothing under it is held or ticked');
  });

  it('forgets a ticked component the listing no longer names, and never shows its id', async () => {
    const { target, store, relist } = await mountPage();
    store.componentPicks.setTerms([
      { kind: 'component', id: 'wax' },
      { kind: 'component', id: 'spirit' },
    ]);
    await settle();
    await relist(
      SUMMARIES.map((item) =>
        item.id === 'candle'
          ? make('candle', ['spirit', 'feather'])
          : item.id === 'tonic'
            ? make('tonic', ['spirit'])
            : item
      ),
      { index: COMPONENTS.filter((item) => item.id !== 'wax') }
    );
    assert.equal(titleOf(target), 'Clear Spirit', 'one term is left, so the page takes its name');
    const tags = [...target.querySelectorAll(':scope [data-crafting-filter-tag="term"]')];
    assert.equal(tags.length, 1);
    assert.ok(!target.querySelector(':scope [data-crafting-components-mode]'), 'no Any or All');
    assert.ok(!tags[0].textContent.includes('wax'), 'no raw id');
  });

  it('follows a ticked component to its new category, still ticked', async () => {
    const { target, relist } = await mountPage();
    await press(boxOf(target, 'item:wax'));
    const moved = COMPONENTS.map((item) =>
      item.id === 'wax' ? { ...item, category: 'liquids', categoryLabel: 'Liquids' } : item
    );
    await relist(SUMMARIES, { index: moved });
    const wax = treeRow(target, 'item:wax');
    assert.equal(wax.getAttribute('aria-level'), '2');
    assert.ok(treeIds(target).indexOf('item:wax') > treeIds(target).indexOf('cat:liquids'));
    assert.equal(boxOf(target, 'item:wax').checked, true);
    assert.ok(listed(target).includes('candle'));
  });

  it('keeps the ticks when the component sources change, and draws the new stock', async () => {
    const { target, store, relist } = await mountPage();
    await press(boxOf(target, 'item:wax'));
    const lent = COMPONENTS.map((item) => (item.id === 'feather' ? { ...item, held: 4 } : item));
    await relist(SUMMARIES, { index: lent, sources: ['actor-9'] });
    assert.deepEqual(store.componentPicks.terms, [{ kind: 'component', id: 'wax' }]);
    assert.ok(treeIds(target).includes('item:feather'), 'a lent component is owned now');
    assert.ok(listed(target).includes('candle'));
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
