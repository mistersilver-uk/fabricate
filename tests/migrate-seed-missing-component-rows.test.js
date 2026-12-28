/** The `1.37.0` component row reconciliation: seeding the in-system row a membership names. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { runMigrations } from '../src/bootstrap/migrations.js';
import { MIGRATIONS } from '../src/migration/migrationRegistry.js';
import { MigrationRunner } from '../src/migration/MigrationRunner.js';
import { seedMissingComponentRows } from '../src/migration/seedMissingComponentRows.js';
import { COMPANION_OUTCOMES } from '../src/systems/companionContract.js';
import { readPooledHoldings } from '../src/systems/companionPooledHoldings.js';
import {
  normalizeComponentMemberships,
  normalizeComponentWorldDefaults,
  worldComponentAdoptionSeed,
} from '../src/systems/componentScope.js';
import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import { membershipKey } from '../src/systems/scopedDefinitions.js';
import { createScopedDefinitionStore } from '../src/systems/scopedDefinitionStore.js';

import { ACTIVE_GM, PLAYER } from './helpers/migrationPassDriver.js';
import { PooledActorFake } from './helpers/pooled-currency-fixtures.js';

const THATCH = Object.freeze({
  id: 'OLjD6fME1AKCgQEY',
  name: 'Thatch Bundle',
  img: 'icons/commodities/materials/straw.webp',
  description: 'Dry reed, bound.',
  originItemUuid: 'Item.u8Xnpvz5IhXGFkpP',
  registeredItemUuid: 'Item.u8Xnpvz5IhXGFkpP',
  aliasItemUuids: ['Compendium.world.items.Item.thatch'],
});
const RESIN = Object.freeze({ id: 'resin', name: 'Pine Resin', originItemUuid: 'Item.resin' });
const IRON = Object.freeze({ id: 'iron', name: 'Iron Ingot', registeredItemUuid: 'Item.iron' });

const member = (entityId, systemId) => [
  membershipKey(entityId, systemId),
  { entityId, systemId, inherit: {} },
];

/** Iron is healthy in the forge; thatch is orphaned in both systems; resin in the loom only. */
function world() {
  return {
    systems: [
      { id: 'forge', name: 'Forge', components: [{ id: 'iron', name: 'Iron Ingot' }] },
      { id: 'loom', name: 'Loom', components: [] },
      { id: 'idle', name: 'Idle', components: [{ id: 'iron' }] },
    ],
    componentScope: {
      entities: [THATCH, RESIN, IRON],
      defaults: {},
      membership: Object.fromEntries([
        member('iron', 'forge'),
        member(THATCH.id, 'forge'),
        member(THATCH.id, 'loom'),
        member('resin', 'loom'),
        member('resin', 'gone-system'),
        member('no-such-entity', 'loom'),
      ]),
    },
  };
}

test('every orphan membership gains the join seed, beside its healthy neighbours', () => {
  const data = world();
  const { systems } = seedMissingComponentRows(data);
  const [forge, loom, idle] = systems;
  assert.deepEqual(forge.components, [
    data.systems[0].components[0],
    worldComponentAdoptionSeed(THATCH),
  ]);
  assert.equal(forge.components[0], data.systems[0].components[0], 'the held row is untouched');
  assert.deepEqual(loom.components, [
    worldComponentAdoptionSeed(THATCH),
    worldComponentAdoptionSeed(RESIN),
  ]);
  assert.equal(idle, data.systems[2], 'a system with no membership answers by reference');
  assert.equal(data.systems[1].components.length, 0, 'the input is not mutated');
});

test('a rerun over the seeded roster answers it by reference and writes nothing new', () => {
  const data = world();
  const seeded = { ...data, ...seedMissingComponentRows(data) };
  const again = seedMissingComponentRows(seeded);
  assert.equal(again.systems, seeded.systems);
});

test('a world with no orphan answers its roster by reference', () => {
  const data = world();
  data.componentScope.membership = Object.fromEntries([member('iron', 'forge')]);
  assert.equal(seedMissingComponentRows(data).systems, data.systems);
  assert.deepEqual(seedMissingComponentRows({ componentScope: {} }), {});
});

test('a seed whose source another row of the system claims is declined', () => {
  const data = world();
  data.systems[1].components = [{ id: 'old-thatch', registeredItemUuid: THATCH.originItemUuid }];
  const [, loom] = seedMissingComponentRows(data).systems;
  assert.deepEqual(
    loom.components.map((row) => row.id),
    ['old-thatch', RESIN.id]
  );
});

/** The rows the pass seeds into one empty system, for these entities and membership records. */
function seededRows(entities, membership, systemId = 'loom') {
  const data = {
    systems: [{ id: systemId, components: [] }],
    componentScope: { entities, membership },
  };
  return seedMissingComponentRows(data).systems[0].components;
}

const record = (entityId, systemId) => ({ entityId, systemId, inherit: {} });

test('the first of two entities sharing an id is the one seeded', () => {
  const second = { ...RESIN, name: 'Spruce Resin', originItemUuid: 'Item.spruce' };
  const rows = seededRows([RESIN, second], [record(RESIN.id, 'loom')]);
  assert.deepEqual(rows, [worldComponentAdoptionSeed(RESIN)]);
});

test('ids are matched and seeded trimmed: entity, membership and roster system alike', () => {
  const padded = { ...RESIN, id: ` ${RESIN.id} ` };
  assert.deepEqual(
    seededRows([padded], [record(RESIN.id, 'loom')]).map((row) => row.id),
    [RESIN.id]
  );
  assert.deepEqual(
    seededRows([RESIN], [record(` ${RESIN.id} `, ' loom ')]).map((row) => row.id),
    [RESIN.id]
  );
  assert.deepEqual(
    seededRows([RESIN], [record(RESIN.id, 'loom')], ' loom ').map((row) => row.id),
    [RESIN.id]
  );
});

test('one pair named by two records is seeded once, even with no source to collide on', () => {
  const bare = { id: 'bare', name: 'Bare' };
  const rows = seededRows([bare], { first: record('bare', 'loom'), again: record('bare', 'loom') });
  assert.deepEqual(rows, [worldComponentAdoptionSeed(bare)]);
});

test('of two new members sharing a source, only the first is seeded', () => {
  const twin = { id: 'twin', name: 'Twin', originItemUuid: RESIN.originItemUuid };
  const rows = seededRows([RESIN, twin], [record(RESIN.id, 'loom'), record('twin', 'loom')]);
  assert.deepEqual(
    rows.map((row) => row.id),
    [RESIN.id]
  );
});

test('a registered-only entity is seeded with that uuid as its origin too', () => {
  const [row] = seededRows([IRON], [record(IRON.id, 'loom')]);
  assert.equal(row.originItemUuid, IRON.registeredItemUuid);
  assert.equal(row.registeredItemUuid, IRON.registeredItemUuid);
});

test('a keyed-object entity roster is read like a keyed membership map', () => {
  const rows = seededRows({ [RESIN.id]: RESIN }, [record(RESIN.id, 'loom')]);
  assert.deepEqual(rows, [worldComponentAdoptionSeed(RESIN)]);
});

test('the registry runs the pass at 1.37.0, once, and a rerun writes no setting', async () => {
  const entry = MIGRATIONS.find((migration) => migration.version === '1.37.0');
  assert.equal(entry.downgradeTo, '1.36.0');
  assert.equal(entry.downgradeLosesData, false);

  const initial = world();
  const store = new Map([
    ['migrationVersion', '1.36.0'],
    ['craftingSystems', initial.systems],
    ['componentScope', initial.componentScope],
    // Stored gathering modes keep the 1.38.0 election that follows from writing the systems.
    [
      'gatheringConfig',
      {
        systems: Object.fromEntries(
          initial.systems.map(({ id }) => [id, { resolutionMode: 'd100' }])
        ),
      },
    ],
  ]);
  const writes = [];
  const runner = new MigrationRunner({
    getSetting: (key) => store.get(key),
    setSetting: async (key, value) => {
      writes.push(key);
      store.set(key, JSON.parse(JSON.stringify(value)));
    },
  });
  assert.equal(
    (await runner.run()).ran,
    5,
    'this pass, the 1.38.0 election, 1.39.0, 1.40.0 and 1.41.0'
  );
  assert.deepEqual(writes, ['craftingSystems', 'migrationVersion']);
  assert.equal(store.get('craftingSystems')[1].components.length, 2);

  store.set('migrationVersion', '1.36.0');
  writes.length = 0;
  await runner.run();
  assert.deepEqual(writes, ['migrationVersion'], 'a reconciled world writes no roster');
});

test('a client that is not the active GM runs no migration pass', async () => {
  const { run } = MigrationRunner.prototype;
  const saved = globalThis.game;
  let runs = 0;
  MigrationRunner.prototype.run = async () => {
    runs += 1;
    return {};
  };
  try {
    Object.assign(globalThis, { game: { user: PLAYER, users: { activeGM: ACTIVE_GM }, i18n: {} } });
    await runMigrations({ _promptMigrationRecovery: () => {} });
    assert.equal(runs, 0);
  } finally {
    MigrationRunner.prototype.run = run;
    Object.assign(globalThis, { game: saved });
  }
});

/** A real component scope store over `corpus`, published where the read seam probes for it. */
function publishComponentScope(corpus) {
  const store = createScopedDefinitionStore({
    settingKey: 'fabricate.componentScope',
    getSetting: () => corpus,
    setSetting: async () => {},
    normalizeDefaults: normalizeComponentWorldDefaults,
    normalizeMemberships: normalizeComponentMemberships,
  });
  store.load();
  Object.assign(globalThis, { game: { fabricate: { getComponentScopeStore: () => store } } });
}

test('readPooledHoldings resolves an orphaned component by name once the pass has run', async () => {
  const saved = globalThis.game;
  const data = world();
  const actor = new PooledActorFake('Idrin');
  actor.items = [
    {
      name: THATCH.name,
      uuid: THATCH.registeredItemUuid,
      system: { quantity: 3 },
      getFlag: () => undefined,
    },
  ];
  const read = (systems) =>
    readPooledHoldings(
      [actor],
      { costs: [{ type: 'component', name: THATCH.name, quantity: 2 }] },
      {
        listSystems: () => systems.filter((system) => system.id === 'loom'),
        findComponentItems: (owner, component, system) =>
          CraftingEngine.prototype.findComponentItems.call(null, owner, component, system),
        isGm: true,
      }
    );
  try {
    publishComponentScope(data.componentScope);
    const [before] = (await read(data.systems)).readings;
    assert.equal(before.outcome, COMPANION_OUTCOMES.componentNotFound);

    const [after] = (await read(seedMissingComponentRows(data).systems)).readings;
    assert.equal(after.outcome, COMPANION_OUTCOMES.read);
    assert.equal(after.componentId, THATCH.id);
    assert.equal(after.available, 3);
  } finally {
    Object.assign(globalThis, { game: saved });
  }
});
