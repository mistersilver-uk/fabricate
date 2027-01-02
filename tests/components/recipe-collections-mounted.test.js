/**
 * Collections on the mounted Crafting view with the real crafting store and the real recipe lists:
 * My collections in the column, the New and Edit dialog with its name errors, a collection's page
 * with Add recipes, Shop for and its rows, delete with Undo, and what a user who may not edit the
 * character, or a write that fails, leaves on screen.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import {
  changeCollectionRecipes,
  createCollection,
  deleteCollection,
  orderCollectionRecipes,
  readCollections,
  restoreCollection,
  updateCollection,
} from '../../src/systems/playerRecipeLists.js';
import { recipe } from '../helpers/crafting-fixtures.js';
import { installKeyedI18n, localized, mentions } from '../helpers/localizedCopy.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-recipe-collections-',
  rawModules: [...CRAFTING_APP_RAW_MODULES, 'src/ui/svelte/util/shoppingListAggregator.js'],
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  runeModules: [
    'src/ui/svelte/stores/browseListing.svelte.js',
    'src/ui/svelte/stores/playerResultOrder.svelte.js',
    'src/ui/svelte/stores/favouriteRecipes.svelte.js',
    'src/ui/svelte/stores/recipeCollections.svelte.js',
    'src/ui/svelte/stores/recipeScope.svelte.js',
    'src/ui/svelte/stores/componentPicks.svelte.js',
    'src/ui/svelte/stores/craftingStore.svelte.js',
    'src/ui/svelte/stores/undoNotice.svelte.js',
  ],
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
  rootClass: 'fabricate-app',
});

const SUMMARIES = [
  recipe({ id: 'stew', name: 'Stew', browseStatus: 'available' }),
  recipe({ id: 'lantern', name: 'Lantern', browseStatus: 'missingMaterials' }),
  // A teaser's summary carries the generic name the listing gives it, never the real one.
  recipe({
    id: 'secret',
    name: 'Undiscovered recipe',
    browseStatus: 'available',
    redaction: { redacted: true, hiddenFields: ['name'] },
  }),
  recipe({ id: 'tea', name: 'Tea', browseStatus: 'available' }),
  recipe({ id: 'rope', name: 'Rope', browseStatus: 'missingMaterials' }),
];
const WRITES = {
  create: createCollection,
  update: updateCollection,
  delete: deleteCollection,
  orderRecipes: orderCollectionRecipes,
  changeRecipes: changeCollectionRecipes,
  restore: restoreCollection,
};
const KIT = { id: 'kit', name: 'Ruins kit', note: 'For the ruin.', icon: 'fas fa-water' };

let createCraftingStore;

/** A world actor whose `update` applies dotted paths, as Foundry does. */
function makeActor(collections) {
  const actor = {
    flags: { fabricate: { fabricate: { recipeLists: { collections } } } },
    getFlag: (scope, key) =>
      key.split('.').reduce((node, part) => node?.[part], actor.flags[scope]),
    testUserPermission: () => true,
    update: async (record) => {
      for (const [path, value] of Object.entries(record)) {
        const segments = path.split('.');
        let node = actor;
        for (const segment of segments.slice(0, -1)) node = node[segment] ??= {};
        node[segments.at(-1)] = structuredClone(value);
      }
    },
  };
  return actor;
}

function mountWith(collections = [], { canEdit = true, fail = null } = {}) {
  const actor = makeActor(structuredClone(collections));
  const world = { actor, notices: [], writes: [], fail };
  const user = { id: 'owner', isGM: false };
  const services = {
    getSelectedCraftingActorId: () => 'actor-1',
    setSelectedCraftingActorId: () => {},
    getCraftingComponentSourceIds: () => [],
    getFavouriteRecipeIds: () => [],
    canEditFavouriteRecipes: () => canEdit,
    getRecipeCollections: () => readCollections(actor),
    writeRecipeCollection: async (operation, input) => {
      world.writes.push(operation);
      await new Promise((done) => setTimeout(done, 0));
      if (world.fail === operation) throw new Error('offline');
      return WRITES[operation](actor, { ...input, user });
    },
    notify: (message) => {
      world.notices.push(message);
    },
    localize: (key) => key,
    listCraftingForActor: async () => ({
      selectedActorId: 'Actor.actor-1',
      summaries: SUMMARIES,
      total: SUMMARIES.length,
      counts: { available: 3, total: SUMMARIES.length },
    }),
    hydrateCraftingRecipe: () => null,
    getWorldTime: () => 100,
    getWorldTimeComponents: () => ({ secondsPerDay: 86_400 }),
  };
  services.crafting = createCraftingStore({ services });
  return harness
    .mount({ services })
    .then((target) => ({ target, store: services.crafting, world }));
}

const settle = async () => {
  flushSync();
  await tick();
  await new Promise((done) => setTimeout(done, 10));
  flushSync();
};
const find = (target, selector) => target.ownerDocument.querySelector(selector);
const press = async (target, selector) => {
  find(target, selector).click();
  await settle();
};
const type = async (target, selector, value) => {
  const input = find(target, selector);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
};
const submit = (target) => press(target, '[data-crafting-collection-save]');
const rows = (target) =>
  [...target.querySelectorAll(':scope [data-crafting-scope-list] [data-recipe-id]')].map(
    (row) => row.dataset.recipeId
  );
const stored = (world) => readCollections(world.actor);
const openKit = (target) => press(target, '[data-crafting-collection-link="kit"]');
const focused = (target) => target.ownerDocument.activeElement;
const removeOf = (target, id) =>
  find(target, `[data-crafting-scope-list] [data-recipe-id="${id}"] .crafting-recipe-row-remove`);

describe('Collections on the mounted crafting view', () => {
  before(async () => {
    await harness.setup();
    ({ createCraftingStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
  });
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('lists My collections, counting only the recipes the listing holds', async (t) => {
    t.after(installKeyedI18n());
    const { target } = await mountWith([{ ...KIT, recipeIds: ['stew', 'gone', 'secret'] }]);
    await settle();
    const link = find(target, '[data-crafting-collection-link="kit"]');
    assert.ok(Boolean(link), 'the column has the collection row');
    assert.match(link.querySelector('.manager-nav-count').textContent, /^\s*2\s*$/);
    assert.ok(Boolean(find(target, '[data-crafting-collection-new]')), 'with a + button');
  });

  it('words the empty column as the prototype does', async (t) => {
    t.after(installKeyedI18n());
    const { target } = await mountWith([]);
    await settle();
    const none = find(target, '[data-crafting-collections-none]');
    assert.ok(mentions(none.textContent, 'FABRICATE.App.Crafting.Collections.ColumnEmpty'));
  });

  it('refuses an empty or taken name under Name, then creates and opens the page', async (t) => {
    t.after(installKeyedI18n());
    const { target, world } = await mountWith([{ ...KIT, recipeIds: [] }]);
    await settle();
    await press(target, '[data-crafting-collection-new]');
    const name = () => find(target, '[data-crafting-collection-name]');
    assert.ok(Boolean(name()), 'the New collection dialog opens');
    await submit(target);
    const error = () => find(target, '[data-crafting-collection-error]').textContent;
    assert.ok(mentions(error(), 'FABRICATE.App.Crafting.Collections.NameEmpty'));
    assert.equal(name().getAttribute('aria-invalid'), 'true');
    assert.equal(world.writes.length, 0, 'an empty name sends nothing');
    await type(target, '[data-crafting-collection-name]', ' ruins KIT ');
    await submit(target);
    assert.ok(mentions(error(), 'FABRICATE.App.Crafting.Collections.NameTaken'));
    assert.ok(target.ownerDocument.activeElement === name(), 'focus goes back to Name');
    await type(target, '[data-crafting-collection-name]', 'Camp');
    await submit(target);
    await settle();
    assert.ok(!name(), 'the dialog closes');
    assert.deepEqual(
      stored(world).map((entry) => entry.name),
      ['Ruins kit', 'Camp']
    );
    const add = find(target, '[data-crafting-collection-add]');
    assert.ok(Boolean(add), 'the new page opens');
    assert.ok(target.ownerDocument.activeElement === add, 'with focus on Add recipes');
  });

  it('names the icon and colour choices', async (t) => {
    t.after(installKeyedI18n());
    const { target } = await mountWith([]);
    await settle();
    await press(target, '[data-crafting-collection-new]');
    const icon = find(target, '[data-crafting-collection-icon]');
    const colour = find(target, '[data-crafting-collection-colour]');
    assert.ok(mentions(icon.getAttribute('aria-label'), 'FABRICATE.App.Crafting.Collections.Icon'));
    assert.ok(
      mentions(colour.getAttribute('aria-label'), 'FABRICATE.App.Crafting.Collections.Colour')
    );
  });

  it('heads the page with its facts, adds and removes recipes, and shops for the rest', async (t) => {
    t.after(installKeyedI18n());
    const { target, world, store } = await mountWith([
      { ...KIT, recipeIds: ['stew', 'lantern', 'secret'] },
    ]);
    await settle();
    await openKit(target);
    const head = find(target, '[data-crafting-collection="kit"]');
    assert.ok(
      head.textContent.includes(
        localized('FABRICATE.App.Crafting.Collections.Craftable', { craftable: 1, total: 3 })
      ),
      'a teaser is a row, never craftable'
    );
    assert.deepEqual(rows(target), ['stew', 'lantern', 'secret']);
    await press(target, '[data-crafting-collection-add]');
    const offered = [...target.ownerDocument.querySelectorAll('[data-crafting-add-recipe]')];
    assert.ok(offered.every((box) => box.dataset.craftingAddRecipe !== 'secret'));
    await press(target, '[data-crafting-add-recipe="tea"]');
    await settle();
    assert.deepEqual(stored(world)[0].recipeIds, ['stew', 'lantern', 'secret', 'tea']);
    await press(target, '[data-crafting-add-recipes-done]');
    await press(target, '[data-recipe-id="stew"] .crafting-recipe-row-remove');
    await settle();
    assert.deepEqual(stored(world)[0].recipeIds, ['lantern', 'secret', 'tea']);
    await press(target, '[data-crafting-collection-shop]');
    assert.deepEqual(
      store.shoppingEntries.map((entry) => entry.recipeId),
      ['lantern'],
      'only the recipe not craftable, and never the teaser'
    );
    assert.ok(Boolean(find(target, '[data-crafting-undo]')), 'with an Undo');
  });

  it('saves a move of one row, one write at a time', async (t) => {
    t.after(installKeyedI18n());
    const { target, world } = await mountWith([{ ...KIT, recipeIds: ['stew', 'lantern', 'tea'] }]);
    await settle();
    await openKit(target);
    await press(target, '[data-recipe-id="stew"] .crafting-recipe-row-down');
    assert.deepEqual(rows(target), ['lantern', 'stew', 'tea']);
    await settle();
    assert.deepEqual(stored(world)[0].recipeIds, ['lantern', 'stew', 'tea']);
  });

  it('shows no control that would fail to a user who may not edit', async (t) => {
    t.after(installKeyedI18n());
    const { target } = await mountWith([{ ...KIT, recipeIds: ['stew', 'lantern'] }], {
      canEdit: false,
    });
    await settle();
    await openKit(target);
    assert.deepEqual(rows(target), ['stew', 'lantern'], 'the page still lists its recipes');
    for (const selector of [
      '[data-crafting-collection-new]',
      '[data-crafting-collection-edit]',
      '[data-crafting-collection-add]',
      '.crafting-recipe-row-remove',
      '.crafting-recipe-row-down',
    ]) {
      assert.ok(!find(target, selector), `no ${selector}`);
    }
  });

  it('puts a failed change back and says so', async (t) => {
    t.after(installKeyedI18n());
    const { target, world } = await mountWith([{ ...KIT, recipeIds: ['stew', 'lantern'] }], {
      fail: 'changeRecipes',
    });
    await settle();
    await openKit(target);
    await press(target, '[data-recipe-id="stew"] .crafting-recipe-row-remove');
    await settle();
    assert.deepEqual(stored(world)[0].recipeIds, ['stew', 'lantern']);
    assert.ok(
      Boolean(find(target, '[data-recipe-id="stew"] .crafting-recipe-row-remove')),
      'the row is back as stored, still in the collection'
    );
    assert.deepEqual(world.notices, ['FABRICATE.App.Crafting.Collections.NotSaved']);
  });

  it('says so in the dialog when a save fails, and keeps it open', async (t) => {
    t.after(installKeyedI18n());
    const { target } = await mountWith([{ ...KIT, recipeIds: [] }], { fail: 'update' });
    await settle();
    await openKit(target);
    await press(target, '[data-crafting-collection-edit]');
    await type(target, '[data-crafting-collection-name]', 'Flooded kit');
    await submit(target);
    await settle();
    assert.ok(Boolean(find(target, '[data-crafting-collection-failed]')));
    assert.ok(Boolean(find(target, '[data-crafting-collection-dialog="edit"]')));
    assert.ok(
      find(target, '[data-crafting-collection-link="kit"]').textContent.includes(KIT.name),
      'the column keeps the stored name'
    );
  });

  it('deletes from Edit to the workshop, and Undo brings the page back', async (t) => {
    t.after(installKeyedI18n());
    const { target, world, store } = await mountWith([{ ...KIT, recipeIds: ['stew'] }]);
    await settle();
    await openKit(target);
    await press(target, '[data-crafting-collection-edit]');
    await press(target, '[data-crafting-collection-delete]');
    await settle();
    assert.equal(store.screen, 'workshop');
    assert.deepEqual(stored(world), []);
    const notice = find(target, '[data-crafting-undo]');
    assert.ok(mentions(notice.textContent, 'FABRICATE.App.Crafting.Collections.Deleted'));
    notice.querySelector('button').click();
    await settle();
    await settle();
    assert.deepEqual(
      stored(world).map((entry) => entry.id),
      ['kit']
    );
    assert.equal(store.screen, 'collection:kit');
  });

  it('keeps what was typed through a background read, and saves only the changed field', async (t) => {
    t.after(installKeyedI18n());
    const { target, world, store } = await mountWith([{ ...KIT, recipeIds: [] }]);
    await settle();
    await openKit(target);
    await press(target, '[data-crafting-collection-edit]');
    await type(target, '[data-crafting-collection-note]', 'Typed here.');
    const lists = world.actor.flags.fabricate.fabricate.recipeLists.collections;
    lists[0] = { ...lists[0], name: 'Renamed elsewhere' };
    lists.push({ id: 'z', name: 'Elsewhere', recipeIds: [] });
    store.collections.read();
    await settle();
    assert.equal(find(target, '[data-crafting-collection-note]').value, 'Typed here.');
    await submit(target);
    await settle();
    const [kit] = stored(world);
    assert.equal(kit.note, 'Typed here.');
    assert.equal(kit.name, 'Renamed elsewhere', 'a field left alone is not written back');
  });

  it('ends an edit whose collection is deleted elsewhere, even once it is restored', async (t) => {
    t.after(installKeyedI18n());
    const { target, world, store } = await mountWith([{ ...KIT, recipeIds: [] }]);
    await settle();
    await openKit(target);
    await press(target, '[data-crafting-collection-edit]');
    const shown = () => find(target, '[data-crafting-collection-note]') !== null;
    assert.equal(shown(), true);
    const lists = world.actor.flags.fabricate.fabricate.recipeLists.collections;
    const kit = lists.shift();
    store.collections.read();
    await settle();
    assert.equal(shown(), false);
    lists.push(kit);
    store.collections.read();
    await settle();
    assert.equal(shown(), false);
  });

  it('gives the full preview note as a tooltip', async (t) => {
    t.after(installKeyedI18n());
    const { target } = await mountWith([]);
    await settle();
    await press(target, '[data-crafting-collection-new]');
    const note = 'A long note about the flooded ruin and the rope it needs.';
    await type(target, '[data-crafting-collection-note]', note);
    const preview = find(target, '[data-crafting-collection-preview-note]');
    assert.equal(preview.getAttribute('title'), note);
  });

  it('names each remove button for its recipe, a teaser by its teaser name', async (t) => {
    t.after(installKeyedI18n());
    const { target } = await mountWith([{ ...KIT, recipeIds: ['stew', 'secret'] }]);
    await settle();
    await openKit(target);
    const names = ['stew', 'secret'].map((id) => removeOf(target, id).getAttribute('aria-label'));
    assert.notEqual(names[0], names[1]);
    assert.ok(names[0].includes('Stew') && names[0].includes(KIT.name));
    assert.ok(names[1].includes('Undiscovered recipe'));
    assert.ok(!names[1].includes('Secret'), 'the real name never reaches the button');
  });

  it('moves focus after a removal to the next row, then the previous, then Add recipes', async (t) => {
    t.after(installKeyedI18n());
    const { target } = await mountWith([{ ...KIT, recipeIds: ['stew', 'lantern', 'tea'] }]);
    await settle();
    await openKit(target);
    removeOf(target, 'lantern').click();
    await settle();
    assert.ok(focused(target) === removeOf(target, 'tea'), 'the next row');
    removeOf(target, 'tea').click();
    await settle();
    assert.ok(focused(target) === removeOf(target, 'stew'), 'past the kept row, the previous');
    removeOf(target, 'stew').click();
    await settle();
    const add = find(target, '[data-crafting-collection-add]');
    assert.ok(focused(target) === add, 'with no row left to remove, Add recipes');
  });

  it('keeps an id the listing lacks in its place when a row moves', async (t) => {
    t.after(installKeyedI18n());
    const { target, world } = await mountWith([
      { ...KIT, recipeIds: ['stew', 'gone', 'lantern', 'tea'] },
    ]);
    await settle();
    await openKit(target);
    await press(target, '[data-recipe-id="tea"] .crafting-recipe-row-up');
    await settle();
    assert.deepEqual(stored(world)[0].recipeIds, ['stew', 'gone', 'tea', 'lantern']);
  });

  it('undoes Shop for by taking off only the recipes it added', async (t) => {
    t.after(installKeyedI18n());
    const { target, store } = await mountWith([{ ...KIT, recipeIds: ['lantern', 'rope'] }]);
    await settle();
    store.addToShoppingList('rope', 1);
    await settle();
    await openKit(target);
    await press(target, '[data-crafting-collection-shop]');
    const onList = () =>
      store.shoppingEntries.map((entry) => entry.recipeId).sort((a, b) => a.localeCompare(b));
    assert.deepEqual(onList(), ['lantern', 'rope']);
    find(target, '[data-crafting-undo] [data-notice-action]').click();
    await settle();
    assert.deepEqual(onList(), ['rope']);
  });

  it('puts focus on the workshop after Delete', async (t) => {
    t.after(installKeyedI18n());
    const { target, store } = await mountWith([{ ...KIT, recipeIds: [] }]);
    await settle();
    await openKit(target);
    await press(target, '[data-crafting-collection-edit]');
    await press(target, '[data-crafting-collection-delete]');
    await settle();
    assert.equal(store.screen, 'workshop');
    const page = find(target, '[data-crafting-page]');
    await new Promise((done) => setTimeout(done, 50));
    assert.ok(page.contains(focused(target)), 'focus is on the opened page, not the window');
    assert.ok(
      Boolean(focused(target).closest('.crafting-browser-search, .workshop-search')),
      'the workshop has no row to take it, so its search does'
    );
  });

  it('leaves a page whose collection is deleted elsewhere', async (t) => {
    t.after(installKeyedI18n());
    const { target, world, store } = await mountWith([{ ...KIT, recipeIds: [] }]);
    await settle();
    await openKit(target);
    world.actor.flags.fabricate.fabricate.recipeLists.collections = [];
    await store.load(true);
    await settle();
    assert.equal(store.screen, 'workshop');
  });
});
