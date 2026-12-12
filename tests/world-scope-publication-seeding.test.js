/** Which imports may seed an unseeded world-scope store (`import-export/spec.md`). */

import assert from 'node:assert/strict';
import test from 'node:test';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { destinationWorld, emptySeededScope } from './helpers/worldScopeImportHarness.js';

installFoundryUtilsEnv();

const { prepareForImport } = await import('../src/systems/CraftingSystemExporter.js');
const { FABRICATE_EXPORT_SCHEMA_VERSION } = await import('../src/systems/authoringExport.js');
const { readScopeMergeLegs } = await import('../src/systems/worldScopeImportWriter.js');

const ENTITY_TYPES = ['components', 'essences', 'tools'];
const PUBLICATION = Object.freeze({ moduleId: 'pub-module', installedEntityIds: [] });

/** An export envelope whose system carries one component, one essence and one tool. */
function populatedEnvelope() {
  return envelope({
    components: [{ id: 'c1', name: 'Component c1', originItemUuid: 'Item.c1' }],
    essenceDefinitions: [{ id: 'fire', name: 'Fire' }],
    tools: [{ id: 't1', name: 'Hammer', originItemUuid: 'Item.t1' }],
  });
}

function envelope(system = {}) {
  return {
    schemaVersion: FABRICATE_EXPORT_SCHEMA_VERSION,
    fabricateVersion: '9.9.9',
    runtimeStateIncluded: false,
    system: {
      id: 'sys-source',
      name: 'Source System',
      components: [],
      essenceDefinitions: [],
      tools: [],
      ...system,
    },
    recipes: [],
    gatheringEnvironments: [],
    gatheringConfig: { system: {}, shared: {} },
  };
}

async function runImport(world, payload, options = {}) {
  const packData = prepareForImport(payload, 'keep', {
    worldEntityIndex: world.worldEntityIndex(),
  });
  return world.importer.importFromPackData(packData, options);
}

function assertUnseeded(world, message) {
  for (const entityType of ENTITY_TYPES) {
    assert.equal(world.persisted(entityType), undefined, `${entityType}: ${message}`);
    assert.equal(world.stores[entityType].isSeeded('entities'), false, `${entityType}: ${message}`);
  }
}

test('a seeded store takes the merge whatever the world version', async () => {
  const world = await destinationWorld({
    componentScope: emptySeededScope(),
    essenceScope: emptySeededScope(),
    toolScope: emptySeededScope(),
  });
  await runImport(world, populatedEnvelope());
  for (const entityType of ENTITY_TYPES) {
    assert.equal(world.persisted(entityType).entities.length, 1, entityType);
  }
});

test('a publication import into a migrated world writes and seeds every unseeded store', async () => {
  const world = await destinationWorld({ migrationVersion: '1.30.0' });
  const summary = await runImport(world, populatedEnvelope(), { publication: PUBLICATION });
  for (const entityType of ENTITY_TYPES) {
    const persisted = world.persisted(entityType);
    assert.equal(persisted.entities.length, 1, `${entityType} roster landed`);
    assert.equal(Object.keys(persisted.membership).length, 1, `${entityType} membership landed`);
    assert.ok(
      Object.values(persisted.membership).every((record) => record.systemId === summary.system.id)
    );
    assert.equal(world.stores[entityType].isSeeded('entities'), true, `${entityType} seeded`);
  }
  assert.deepEqual(summary.worldScope.inserted.components, ['c1']);
});

test('the migrated-world check compares versions semantically, not as strings', async () => {
  const world = await destinationWorld({ migrationVersion: '1.4.0' });
  await runImport(world, populatedEnvelope(), { publication: PUBLICATION });
  assertUnseeded(world, 'a world below the world-scope migration is left unseeded');
});

test('a publication import into an unmigrated world declines every unseeded store', async () => {
  const world = await destinationWorld();
  await runImport(world, populatedEnvelope(), { publication: PUBLICATION });
  assertUnseeded(world, 'an unmigrated world is left unseeded');
});

test('an import without the publication option declines an unseeded store in a migrated world', async () => {
  const world = await destinationWorld({ migrationVersion: '1.30.0' });
  await runImport(world, populatedEnvelope());
  assertUnseeded(world, 'a plain import never seeds');
});

test('an empty incoming slice seeds nothing, even for a publication into a migrated world', async () => {
  const world = await destinationWorld({ migrationVersion: '1.30.0' });
  await runImport(world, envelope(), { publication: PUBLICATION });
  assertUnseeded(world, 'no record, no seed');
});

test('readScopeMergeLegs: a seedable unseeded leg is based on the store default', () => {
  const store = {
    isSeeded: () => false,
    get: () => ({ entities: [], defaults: {}, membership: {} }),
    save: async () => {},
  };
  const packData = {
    componentScope: { entities: [{ id: 'c1' }], defaults: [], membership: [] },
    essenceScope: { entities: [], defaults: [], membership: [] },
    toolScope: null,
  };
  const legs = readScopeMergeLegs(() => store, packData, { seedable: true });
  assert.equal(legs.components.writable, true);
  assert.deepEqual(legs.components.base, { entities: [], defaults: {}, membership: {} });
  assert.equal(legs.essences.writable, false, 'an empty slice is not writable');
  assert.equal(legs.tools.writable, false, 'an absent slice is not writable');

  const declined = readScopeMergeLegs(() => store, packData);
  assert.equal(declined.components.writable, false, 'without seedable the unseeded leg declines');
  assert.equal(declined.components.base, null);
});

test('readScopeMergeLegs: a store that resolves no value stays unwritable', () => {
  const store = { isSeeded: () => false, get: () => null, save: async () => {} };
  const packData = { componentScope: { entities: [{ id: 'c1' }] } };
  const legs = readScopeMergeLegs(() => store, packData, { seedable: true });
  assert.equal(legs.components.writable, false);
});
