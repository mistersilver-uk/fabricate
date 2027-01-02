/**
 * Saving recipes to collections on the mounted Crafting view, with the real crafting store and the
 * real recipe lists: Add to collection in the details, its ticks and its New collection field, Save
 * all on a narrowed library, the workshop's My collections shelf, and what a user who may not edit,
 * a failed write or a change of character leaves on screen.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { recipe } from '../helpers/crafting-fixtures.js';
import { installKeyedI18n, localized, mentions } from '../helpers/localizedCopy.js';
import {
  COLLECTION_VIEW_RUNE_MODULES,
  mountCollectionsWorld,
  settle,
} from '../helpers/recipeCollectionsWorld.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-add-to-collection-',
  rawModules: [...CRAFTING_APP_RAW_MODULES, 'src/ui/svelte/util/shoppingListAggregator.js'],
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  runeModules: COLLECTION_VIEW_RUNE_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
  rootClass: 'fabricate-app',
});

const SUMMARIES = [
  recipe({ id: 'stew', name: 'Stew', browseStatus: 'available' }),
  recipe({ id: 'lantern', name: 'Lantern', browseStatus: 'missingMaterials' }),
  recipe({
    id: 'secret',
    name: 'Undiscovered recipe',
    browseStatus: 'available',
    redaction: { redacted: true, hiddenFields: ['name'] },
  }),
  recipe({ id: 'tea', name: 'Tea', browseStatus: 'available' }),
];
const KIT = { id: 'kit', name: 'Ruins kit', note: '', icon: 'fas fa-water' };
const CAMP = { id: 'camp', name: 'Camp', note: '', icon: 'fas fa-campground' };
const hydrate = ({ recipeId }) => SUMMARIES.find((item) => item.id === recipeId) ?? null;

let createCraftingStore;
const mount = (options) =>
  mountCollectionsWorld(harness, createCraftingStore, {
    summaries: SUMMARIES,
    hydrate,
    ...options,
  });

const doc = (target) => target.ownerDocument;
const find = (target, selector) => doc(target).querySelector(selector);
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
const openDetails = async (store, id) => {
  store.select(id);
  await settle();
};
const saveButton = (target) => find(target, '[data-recipe-save]');
const box = (target, id) => find(target, `[data-crafting-save-collection="${id}"]`);
const createNamed = async (target, name) => {
  await type(target, '[data-crafting-save-name]', name);
  find(target, '[data-crafting-save] form').dispatchEvent(
    new Event('submit', { bubbles: true, cancelable: true })
  );
  await settle();
  await settle();
};
const undoNotice = (target) => find(target, '[data-crafting-undo]');

describe('Saving recipes to collections on the mounted crafting view', () => {
  before(async () => {
    await harness.setup();
    ({ createCraftingStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
  });
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('labels Add to collection by the collections holding the recipe', async (t) => {
    t.after(installKeyedI18n());
    const { target, store } = await mount({
      collections: [
        { ...KIT, recipeIds: ['stew', 'tea'] },
        { ...CAMP, recipeIds: ['tea'] },
      ],
    });
    await openDetails(store, 'lantern');
    assert.ok(
      mentions(saveButton(target).textContent, 'FABRICATE.App.Crafting.Collections.AddToCollection')
    );
    await openDetails(store, 'stew');
    assert.ok(saveButton(target).textContent.includes(KIT.name), 'one collection, by its name');
    await openDetails(store, 'tea');
    assert.ok(
      saveButton(target).textContent.includes(
        localized('FABRICATE.App.Crafting.Collections.InCount', { count: 2 })
      ),
      'more than one, by how many'
    );
    assert.equal(saveButton(target).getAttribute('aria-haspopup'), 'dialog');
  });

  it('ticks a collection to save the recipe in one write, and Undo takes it out', async (t) => {
    t.after(installKeyedI18n());
    const { target, store, world, stored } = await mount({
      collections: [{ ...KIT, recipeIds: ['stew', 'gone'] }],
    });
    await openDetails(store, 'lantern');
    await press(target, '[data-recipe-save]');
    assert.equal(box(target, 'kit').checked, false);
    const count = box(target, 'kit').closest('label').querySelector('.crafting-save-count');
    assert.equal(count.textContent.trim(), '1', 'an id the listing lacks is not counted');
    box(target, 'kit').click();
    await settle();
    assert.deepEqual(stored()[0].recipeIds, ['stew', 'gone', 'lantern']);
    assert.deepEqual(world.writes, ['changeRecipes']);
    assert.equal(box(target, 'kit').checked, true, 'the box shows what is stored');
    const notice = undoNotice(target);
    assert.ok(mentions(notice.textContent, 'FABRICATE.App.Crafting.Collections.Saved'));
    notice.querySelector('[data-notice-action]').click();
    await settle();
    assert.deepEqual(stored()[0].recipeIds, ['stew', 'gone']);
  });

  it('undoes nothing for a tick made before the character changed', async (t) => {
    t.after(installKeyedI18n());
    const { target, store, world } = await mount({
      collections: [{ ...KIT, recipeIds: ['stew'] }],
    });
    await openDetails(store, 'lantern');
    await press(target, '[data-recipe-save]');
    box(target, 'kit').click();
    await settle();
    world.actorId = 'actor-2';
    store.collections.read();
    await settle();
    const writes = world.writes.length;
    undoNotice(target)?.querySelector('[data-notice-action]')?.click();
    await settle();
    assert.equal(world.writes.length, writes, 'no write reaches the other character');
  });

  it('unticks a collection holding the recipe, and Undo puts it back in its place', async (t) => {
    t.after(installKeyedI18n());
    const { target, store, stored } = await mount({
      collections: [{ ...KIT, recipeIds: ['stew', 'lantern', 'tea'] }],
    });
    await openDetails(store, 'lantern');
    await press(target, '[data-recipe-save]');
    box(target, 'kit').click();
    await settle();
    assert.deepEqual(stored()[0].recipeIds, ['stew', 'tea']);
    const notice = undoNotice(target);
    assert.ok(mentions(notice.textContent, 'FABRICATE.App.Crafting.Collections.RemovedFrom'));
    notice.querySelector('[data-notice-action]').click();
    await settle();
    assert.deepEqual(stored()[0].recipeIds, ['stew', 'lantern', 'tea']);
  });

  it('makes a new collection holding the recipe, then offers to open it', async (t) => {
    t.after(installKeyedI18n());
    const { target, store, world, stored } = await mount({
      collections: [{ ...KIT, recipeIds: [] }],
    });
    await openDetails(store, 'stew');
    await press(target, '[data-recipe-save]');
    await createNamed(target, ' '.repeat(3));
    assert.deepEqual(world.writes, [], 'a blank name sends nothing');
    assert.ok(doc(target).activeElement === find(target, '[data-crafting-save-name]'));
    await createNamed(target, 'ruins KIT');
    const error = find(target, '[data-crafting-save-error]').textContent;
    assert.ok(
      mentions(error, 'FABRICATE.App.Crafting.Collections.NameTaken'),
      'a taken name says so'
    );
    await createNamed(target, 'Supper');
    const made = stored().find((entry) => entry.name === 'Supper');
    assert.deepEqual(made.recipeIds, ['stew']);
    assert.ok(!find(target, '[data-crafting-save]'), 'the panel closes');
    assert.ok(doc(target).activeElement === saveButton(target), 'focus is back on the button');
    const open = undoNotice(target).querySelectorAll('button');
    const openCollection = [...open].find((button) =>
      mentions(button.textContent, 'FABRICATE.App.Crafting.Collections.OpenCollection')
    );
    openCollection.click();
    await settle();
    assert.equal(store.screen, `collection:${made.id}`);
  });

  it('undoes a new collection by deleting it', async (t) => {
    t.after(installKeyedI18n());
    const { target, store, stored } = await mount({ collections: [] });
    await openDetails(store, 'stew');
    await press(target, '[data-recipe-save]');
    await createNamed(target, 'Supper');
    assert.equal(stored().length, 1);
    const undo = [...undoNotice(target).querySelectorAll('button')].find((button) =>
      mentions(button.textContent, 'FABRICATE.App.Crafting.Undo.Undo')
    );
    undo.click();
    await settle();
    assert.deepEqual(stored(), []);
  });

  it('offers Save all only on a narrowed library, counting and saving only named recipes', async (t) => {
    t.after(installKeyedI18n());
    const { target, store, stored } = await mount({ collections: [{ ...KIT, recipeIds: [] }] });
    store.setScreen('library');
    await settle();
    assert.ok(!find(target, '[data-crafting-save-all]'), 'nothing narrows the list');
    store.setSearch('e');
    await settle();
    const all = find(target, '[data-crafting-save-all]');
    assert.ok(
      all.textContent.includes(
        localized('FABRICATE.App.Crafting.Collections.SaveAll', { count: 3 })
      ),
      'the teaser is never counted'
    );
    all.click();
    await settle();
    assert.ok(
      find(target, '[data-crafting-save] h3').textContent.includes(
        localized('FABRICATE.App.Crafting.Collections.SaveCount', { count: 3 })
      )
    );
    box(target, 'kit').click();
    await settle();
    assert.deepEqual(stored()[0].recipeIds, ['lantern', 'stew', 'tea'], 'in the order listed');
    assert.ok(!stored()[0].recipeIds.includes('secret'), 'the teaser is never stored');
  });

  it('shows a collection holding some of them as part-ticked, and a tick then adds the rest', async (t) => {
    t.after(installKeyedI18n());
    const { target, store, stored } = await mount({
      collections: [{ ...KIT, recipeIds: ['tea'] }],
    });
    store.setScreen('library');
    store.setSearch('e');
    await settle();
    await press(target, '[data-crafting-save-all]');
    assert.equal(box(target, 'kit').indeterminate, true);
    box(target, 'kit').click();
    await settle();
    assert.deepEqual(stored()[0].recipeIds, ['tea', 'lantern', 'stew']);
  });

  it('puts a failed tick back, says so, and the box shows what is stored', async (t) => {
    t.after(installKeyedI18n());
    const { target, store, world, stored } = await mount({
      collections: [{ ...KIT, recipeIds: [] }],
      fail: 'changeRecipes',
    });
    await openDetails(store, 'stew');
    await press(target, '[data-recipe-save]');
    box(target, 'kit').click();
    await settle();
    await settle();
    assert.deepEqual(stored()[0].recipeIds, []);
    assert.deepEqual(world.notices, ['FABRICATE.App.Crafting.Collections.NotSaved']);
    assert.equal(box(target, 'kit').checked, false);
  });

  it('says so under the field when a new collection fails to save', async (t) => {
    t.after(installKeyedI18n());
    const { target, store, stored } = await mount({ collections: [], fail: 'create' });
    await openDetails(store, 'stew');
    await press(target, '[data-recipe-save]');
    await createNamed(target, 'Supper');
    const error = find(target, '[data-crafting-save-error]').textContent;
    assert.ok(mentions(error, 'FABRICATE.App.Crafting.Collections.NotSaved'));
    assert.deepEqual(stored(), []);
  });

  it('offers no saving control to a user who may not edit the character', async (t) => {
    t.after(installKeyedI18n());
    const { target, store } = await mount({
      collections: [{ ...KIT, recipeIds: ['stew'] }],
      canEdit: false,
    });
    assert.ok(Boolean(find(target, '[data-workshop-collection="kit"]')), 'the shelf still shows');
    assert.ok(!find(target, '[data-workshop-new-collection]'), 'with no New collection');
    await openDetails(store, 'stew');
    assert.ok(!saveButton(target), 'no Add to collection');
    store.select(null);
    store.setScreen('library');
    store.setSearch('e');
    await settle();
    assert.ok(!find(target, '[data-crafting-save-all]'), 'no Save all');
  });

  it('draws nothing of My collections for a user who may not edit and has none', async (t) => {
    t.after(installKeyedI18n());
    const { target } = await mount({ collections: [], canEdit: false });
    assert.ok(!find(target, '[data-workshop-shelf="collections"]'));
  });

  it('offers no Add to collection on a teaser', async (t) => {
    t.after(installKeyedI18n());
    const { target, store } = await mount({ collections: [{ ...KIT, recipeIds: [] }] });
    await openDetails(store, 'secret');
    assert.ok(Boolean(find(target, '[data-recipe-favourite]')), 'the details are open');
    assert.ok(!saveButton(target));
  });

  it('offers nothing for a new collection whose write settles after the character changed', async (t) => {
    t.after(installKeyedI18n());
    const { target, store, world } = await mount({ collections: [] });
    await openDetails(store, 'stew');
    await press(target, '[data-recipe-save]');
    let release;
    world.hold = new Promise((done) => (release = done));
    const input = find(target, '[data-crafting-save-name]');
    input.value = 'Supper';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    find(target, '[data-crafting-save] form').dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );
    await settle();
    world.actorId = 'actor-2';
    store.collections.read();
    release();
    world.hold = null;
    await settle();
    await settle();
    assert.ok(!undoNotice(target), 'no notice, Undo or Open collection for the other character');
  });

  it('draws My collections on the workshop, with an Add another collection card', async (t) => {
    t.after(installKeyedI18n());
    const { target, store } = await mount({
      collections: [
        { ...KIT, recipeIds: ['stew', 'lantern', 'gone'] },
        { ...CAMP, recipeIds: [] },
      ],
    });
    const shelf = find(target, '[data-workshop-shelf="collections"]');
    const kit = shelf.querySelector('[data-workshop-collection="kit"]');
    assert.ok(
      kit.textContent.includes(
        localized('FABRICATE.App.Crafting.Workshop.SystemCounts', { craftable: 1, total: 2 })
      ),
      'only listed recipes are counted'
    );
    const camp = shelf.querySelector('[data-workshop-collection="camp"]');
    assert.ok(mentions(camp.textContent, 'FABRICATE.App.Crafting.Workshop.Collections.TileEmpty'));
    const add = shelf.querySelector('[data-workshop-add-collection]');
    assert.ok(mentions(add.textContent, 'FABRICATE.App.Crafting.Workshop.Collections.AddAnother'));
    kit.querySelector('button').click();
    await settle();
    assert.equal(store.screen, 'collection:kit');
  });

  it('opens New collection from the workshop, with and without collections', async (t) => {
    t.after(installKeyedI18n());
    const { target } = await mount({ collections: [] });
    const none = find(target, '[data-workshop-shelf="collections"]');
    assert.ok(mentions(none.textContent, 'FABRICATE.App.Crafting.Workshop.Collections.NoneTitle'));
    await press(target, '[data-workshop-new-collection]');
    assert.ok(Boolean(find(target, '[data-crafting-collection-name]')), 'the dialog opens');
  });
});
