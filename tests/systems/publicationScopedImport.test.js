/**
 * A publication-scoped import (`importFromPackData(packData, { publication })`): inserts are
 * reported, installed ids are replaced, other collisions get only the additive source-link merge,
 * and the imported system's membership set is replaced.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { byCodePoint } from '../helpers/codePointOrder.js';
import { installFoundryUtilsEnv } from '../helpers/foundryEnv.js';
import { destinationWorld, emptySeededScope } from '../helpers/worldScopeImportHarness.js';

installFoundryUtilsEnv();

const { prepareForImport } = await import('../../src/systems/CraftingSystemExporter.js');
const { FABRICATE_EXPORT_SCHEMA_VERSION } = await import('../../src/systems/authoringExport.js');
const { mergeSourceLinks, normalizePublicationImport } =
  await import('../../src/systems/worldScopeImportWriter.js');

const SYSTEM_ID = 'sys-pub';
const OTHER_SYSTEM_ID = 'sys-other';
const MODULE_ID = 'my-mod';
const OLD_PACK_UUID = `Compendium.${MODULE_ID}.sys-pub-items.Item.aaaaaaaaaaaaaaaa`;
const SHARED_UUID = `Compendium.${MODULE_ID}.shared-items.Item.aaaaaaaaaaaaaaaa`;

function envelope(componentScope) {
  return {
    schemaVersion: FABRICATE_EXPORT_SCHEMA_VERSION,
    fabricateVersion: '9.9.9',
    runtimeStateIncluded: false,
    system: { id: SYSTEM_ID, name: 'Published', components: [], essenceDefinitions: [], tools: [] },
    recipes: [],
    gatheringEnvironments: [],
    gatheringConfig: { system: {}, shared: {} },
    componentScope,
    essenceScope: { entities: [], defaults: [], membership: [] },
    toolScope: { entities: [], defaults: [], membership: [] },
  };
}

function member(entityId, systemId = SYSTEM_ID, extra = {}) {
  return { entityId, systemId, ...extra };
}

/** The destination: `installed` was inserted by the module, `local` and `moved` were not. */
async function destination() {
  return destinationWorld({
    componentScope: {
      entities: [
        { id: 'installed', name: 'Old definition', originItemUuid: 'Item.old' },
        { id: 'local', name: 'GM edit', originItemUuid: 'Item.local' },
        { id: 'moved', name: 'GM moved', originItemUuid: OLD_PACK_UUID },
        { id: 'dropped', name: 'No longer shipped', originItemUuid: 'Item.dropped' },
      ],
      defaults: {
        installed: { id: 'installed', category: 'old-cat' },
        local: { id: 'local', category: 'gm-cat' },
      },
      membership: {
        [`dropped|${SYSTEM_ID}`]: member('dropped'),
        [`local|${SYSTEM_ID}`]: member('local', SYSTEM_ID, { category: 'gm-member' }),
        [`dropped|${OTHER_SYSTEM_ID}`]: member('dropped', OTHER_SYSTEM_ID),
      },
    },
    essenceScope: emptySeededScope(),
    toolScope: emptySeededScope(),
    systems: [
      { id: SYSTEM_ID, name: 'Published', components: [] },
      { id: OTHER_SYSTEM_ID, name: 'Other', components: [] },
    ],
  });
}

function incomingScope() {
  return {
    entities: [
      { id: 'installed', name: 'New definition', originItemUuid: 'Item.new' },
      { id: 'local', name: 'Publisher name', originItemUuid: SHARED_UUID },
      {
        id: 'moved',
        name: 'Publisher moved',
        originItemUuid: SHARED_UUID,
        aliasItemUuids: [OLD_PACK_UUID],
      },
      { id: 'fresh', name: 'Fresh', originItemUuid: 'Item.fresh' },
    ],
    defaults: [
      { id: 'installed', category: 'new-cat' },
      { id: 'local', category: 'publisher-cat' },
      { id: 'fresh', category: 'fresh-cat' },
      { id: 'moved', category: 'moved-cat' },
      { id: 'orphan', category: 'orphan-cat' },
    ],
    membership: [
      member('installed', SYSTEM_ID, { category: 'new-cat' }),
      member('local', SYSTEM_ID, { category: 'publisher-member' }),
      member('moved', SYSTEM_ID, { category: 'moved-cat' }),
      member('fresh', SYSTEM_ID, { category: 'fresh-cat' }),
    ],
  };
}

async function runImport(world, options) {
  const packData = prepareForImport(envelope(incomingScope()), 'keep', {
    worldEntityIndex: world.worldEntityIndex(),
  });
  return world.importer.importFromPackData(packData, { overwriteExisting: true, ...options });
}

const publication = {
  moduleId: MODULE_ID,
  installedEntityIds: { components: ['installed'], essences: [], tools: [] },
};

function entity(world, id) {
  return world.persisted('components').entities.find((record) => record.id === id);
}

test('records the destination lacks are inserted; inserts not tied to a held entity are reported', async () => {
  const world = await destination();
  const summary = await runImport(world, { publication });
  assert.deepEqual(summary.worldScope.inserted, {
    components: ['fresh', 'orphan'],
    essences: [],
    tools: [],
  });
  assert.equal(entity(world, 'fresh').name, 'Fresh');
  const { defaults } = world.persisted('components');
  assert.equal(defaults.fresh.category, 'fresh-cat');
  assert.equal(defaults.moved.category, 'moved-cat', 'a default for a held entity lands…');
  assert.equal(defaults.orphan.category, 'orphan-cat');
});

test('an installed entity and its default are replaced by the incoming records', async () => {
  const world = await destination();
  await runImport(world, { publication });
  assert.deepEqual(entity(world, 'installed'), {
    id: 'installed',
    name: 'New definition',
    originItemUuid: 'Item.new',
  });
  assert.equal(world.persisted('components').defaults.installed.category, 'new-cat');
});

test('a non-installed collision keeps its values and gains only the missing source links', async () => {
  const world = await destination();
  await runImport(world, { publication });
  const local = entity(world, 'local');
  assert.equal(local.name, 'GM edit');
  assert.equal(local.originItemUuid, 'Item.local', 'a non-module origin is never displaced');
  assert.deepEqual(local.aliasItemUuids, [SHARED_UUID]);
  assert.equal(world.persisted('components').defaults.local.category, 'gm-cat');

  const moved = entity(world, 'moved');
  assert.equal(moved.name, 'GM moved');
  assert.equal(moved.originItemUuid, SHARED_UUID, 'a module origin takes the new UUID');
  assert.deepEqual(moved.aliasItemUuids, [OLD_PACK_UUID], 'and keeps the displaced one');
});

test("the imported system's membership set is replaced; other systems' are untouched", async () => {
  const world = await destination();
  await runImport(world, { publication });
  const membership = world.persisted('components').membership;
  const keysFor = (systemId) =>
    Object.values(membership)
      .filter((record) => record.systemId === systemId)
      .map((record) => record.entityId)
      .sort(byCodePoint);
  assert.deepEqual(keysFor(SYSTEM_ID), ['fresh', 'installed', 'local', 'moved']);
  assert.equal(membership[`local|${SYSTEM_ID}`].category, 'publisher-member');
  assert.deepEqual(keysFor(OTHER_SYSTEM_ID), ['dropped']);
});

test('without the option the merge stays destination-wins and reports no worldScope', async () => {
  const world = await destination();
  const summary = await runImport(world, {});
  assert.equal(Object.hasOwn(summary, 'worldScope'), false);
  assert.equal(entity(world, 'installed').name, 'Old definition');
  assert.equal(Object.hasOwn(entity(world, 'local'), 'aliasItemUuids'), false);
  assert.equal(entity(world, 'moved').originItemUuid, OLD_PACK_UUID);
  const membership = world.persisted('components').membership;
  assert.ok(membership[`dropped|${SYSTEM_ID}`], 'no membership is removed');
  assert.equal(membership[`local|${SYSTEM_ID}`].category, 'gm-member');
});

test('normalizePublicationImport answers null without a module id and Sets per type', () => {
  assert.equal(normalizePublicationImport(), null);
  assert.equal(normalizePublicationImport({ moduleId: ' ' }), null);
  const flat = normalizePublicationImport({
    moduleId: MODULE_ID,
    installedEntityIds: ['a', ' b '],
  });
  assert.deepEqual([...flat.installed.tools], ['a', 'b']);
  const typed = normalizePublicationImport({
    moduleId: MODULE_ID,
    installedEntityIds: { components: ['c'], tools: 'nope' },
  });
  assert.deepEqual([...typed.installed.components], ['c']);
  assert.deepEqual([...typed.installed.tools], []);
});

test('mergeSourceLinks answers null when nothing is missing and never self-aliases', () => {
  const destinationRecord = {
    id: 'x',
    originItemUuid: SHARED_UUID,
    aliasItemUuids: [OLD_PACK_UUID],
  };
  assert.equal(
    mergeSourceLinks(destinationRecord, { originItemUuid: SHARED_UUID }, MODULE_ID),
    null
  );
  const merged = mergeSourceLinks(
    { id: 'x', originItemUuid: OLD_PACK_UUID },
    { originItemUuid: SHARED_UUID, registeredItemUuid: 'Item.reg' },
    MODULE_ID
  );
  assert.equal(merged.originItemUuid, SHARED_UUID);
  assert.deepEqual(merged.aliasItemUuids, [OLD_PACK_UUID, 'Item.reg']);
});

test('an option without a module id merges exactly as no option', async () => {
  const persistedAfter = async (options) => {
    const world = await destination();
    const summary = await runImport(world, options);
    assert.equal(Object.hasOwn(summary, 'worldScope'), false, 'no publication summary');
    return JSON.stringify(['components', 'essences', 'tools'].map((type) => world.persisted(type)));
  };
  const plain = await persistedAfter({});
  assert.equal(await persistedAfter({ publication: { installedEntityIds: ['installed'] } }), plain);
  assert.equal(await persistedAfter({ publication: null }), plain);
});
