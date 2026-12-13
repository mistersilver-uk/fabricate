/**
 * `refreshComponentMetadataForUpdatedItem` returns early for a non-GM, through
 * `globalThis.game?.user?.isGM` in `manager/itemSources.js`: nothing is renamed, saved or announced.
 * A later GM edit must see members replaced after that call, so the `io` bag is never cached.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.foundry = { utils: { randomID: () => 'rid' } };
globalThis.game = { user: { isGM: false }, system: { id: 'dnd5e' }, actors: [], fabricate: null };
globalThis.ui = { notifications: { warn: () => {}, error: () => {} } };

const { CraftingSystemManager } = await import('../../src/systems/CraftingSystemManager.js');
const { ITEM_SOURCE_ERROR_CODES } = await import('../../src/systems/manager/itemSourceCodes.js');

test('a non-GM item edit changes nothing, and a later GM edit sees replaced members', async () => {
  const manager = new CraftingSystemManager({ getRecipes: () => [] });
  const herbSystem = (id) =>
    manager._normalizeSystem({
      id,
      name: id,
      items: [{ id: 'comp-herb', name: 'Old Herb', registeredItemUuid: 'Item.herb' }],
    });
  const counting = (calls) => {
    manager.save = async () => void calls.save++;
    manager._notifySystemsChanged = () => void calls.notify++;
  };
  const edit = () =>
    manager.refreshComponentMetadataForUpdatedItem(
      { uuid: 'Item.herb', name: 'Fresh Herb' },
      { name: 'Fresh Herb' }
    );
  manager.systems.set('sys1', herbSystem('sys1'));
  const early = { save: 0, notify: 0 };
  counting(early);

  assert.deepEqual(await edit(), { updated: 0 });
  assert.equal(manager.getSystem('sys1').components[0].name, 'Old Herb');
  assert.deepEqual(early, { save: 0, notify: 0 });

  const later = { save: 0, notify: 0 };
  counting(later);
  manager.systems = new Map([['sys2', herbSystem('sys2')]]);
  globalThis.game.user.isGM = true;
  assert.deepEqual(await edit(), { updated: 1 });
  assert.equal(manager.getSystem('sys2').components[0].name, 'Fresh Herb');
  assert.deepEqual([early, later], [{ save: 0, notify: 0 }, { save: 1, notify: 1 }]);
});

const gatedSystem = (manager) =>
  manager._normalizeSystem({
    id: 'sys-gate',
    name: 'Sys Gate',
    items: [{ id: 'comp-1', name: 'Comp One', registeredItemUuid: 'Item.comp-1' }],
  });

/** A plain `Error`, which carries no stable code yet, whose message names `action`. */
const gateRefusal = (action) => (error) =>
  error.constructor === Error && error.message.includes(action);

test('non-GM: each writer rejects at the GM gate naming its own action', async () => {
  globalThis.game.user.isGM = false;
  const manager = new CraftingSystemManager({ getRecipes: () => [] });
  manager.systems.set('sys-gate', gatedSystem(manager));

  await assert.rejects(
    manager.addRecipeItemFromUuid('sys-gate', 'Item.recipe-1'),
    gateRefusal('add recipe item from uuid')
  );
  await assert.rejects(
    manager.addItemFromUuid('sys-gate', 'Item.comp-2'),
    gateRefusal('add component from uuid')
  );
  await assert.rejects(
    manager.replaceItemSource('sys-gate', 'comp-1', 'Item.comp-3'),
    gateRefusal('replace component source')
  );
});

test('GM: a resolved non-Item document is refused by each writer with its code', async () => {
  globalThis.game.user.isGM = true;
  globalThis.fromUuid = async () => ({ documentName: 'Actor' });
  const manager = new CraftingSystemManager({ getRecipes: () => [] });
  manager.systems.set('sys-gate', gatedSystem(manager));
  const nonItem = (error) =>
    error.code === ITEM_SOURCE_ERROR_CODES.NON_ITEM_DOCUMENT && error.message.includes('Actor');

  await assert.rejects(manager.addRecipeItemFromUuid('sys-gate', 'Actor.a'), nonItem);
  await assert.rejects(manager.addItemFromUuid('sys-gate', 'Actor.a'), nonItem);
  await assert.rejects(manager.replaceItemSource('sys-gate', 'comp-1', 'Actor.a'), nonItem);
});

test('addItemFromUuid reaches _resolveImportedComponentSourceData through the manager, so an instance patch is observed exactly once', async () => {
  globalThis.game.user.isGM = true;
  globalThis.fromUuid = async () => ({ documentName: 'Item', uuid: 'Item.new-1', name: 'New Item' });
  const manager = new CraftingSystemManager({ getRecipes: () => [] });
  manager.save = async () => {};
  manager.systems.set('sys-gate', manager._normalizeSystem({ id: 'sys-gate', name: 'Sys Gate' }));

  let calls = 0;
  const original = manager._resolveImportedComponentSourceData.bind(manager);
  manager._resolveImportedComponentSourceData = async (itemUuid, source) => {
    calls++;
    return original(itemUuid, source);
  };

  await manager.addItemFromUuid('sys-gate', 'Item.new-1');
  assert.equal(calls, 1);
});

test('a non-GM flush of world registrations answers nothing registered, writes nothing and never throws', async () => {
  const { makeScopeSettings, makeScopeStore } = await import('../helpers/worldScopeCorpus.js');
  const settings = makeScopeSettings(undefined);
  const manager = new CraftingSystemManager(
    { getRecipes: () => [] },
    { componentScopeStore: makeScopeStore('components', settings.value, settings) }
  );
  const system = gatedSystem(manager);
  manager.systems.set('sys-gate', system);
  // The persisted setting holds the row, so only the gate decides.
  manager._repository = { readReplicatedSnapshot: () => [system] };
  const registrations = [{ systemId: 'sys-gate', componentId: 'comp-1', added: false }];

  globalThis.game.user.isGM = false;
  assert.deepEqual(await manager.flushWorldComponentRegistrations(registrations), {
    registered: 0,
    error: null,
  });
  assert.equal(settings.writes.length, 0);

  // A batch owner flushes in `finally`, so the gate must leave the import's own refusal standing.
  const { applyFolderImportDecisions } =
    await import('../../src/ui/svelte/util/importFolderGroups.js');
  await assert.rejects(
    applyFolderImportDecisions(manager, 'sys-gate', [{ itemUuids: ['Item.comp-2'] }]),
    gateRefusal('add component from uuid')
  );
  await assert.rejects(
    manager.addItemsFromPack('sys-gate', 'world.any'),
    gateRefusal('bulk import from compendium')
  );

  globalThis.game.user.isGM = true;
  assert.deepEqual(await manager.flushWorldComponentRegistrations(registrations), {
    registered: 1,
    error: null,
  });
  assert.equal(settings.writes.length, 1);
});
