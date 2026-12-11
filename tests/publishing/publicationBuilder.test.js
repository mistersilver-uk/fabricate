import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { readEntries } from '../../scripts/lib/zipRead.js';
import { compareStrings } from '../../src/publishing/codePointOrder.js';
import { parseNedbPack } from '../../src/publishing/nedbPack.js';
import {
  PUBLICATION_FORMAT_VERSION,
  buildPublication,
  planPublication,
  suggestExportVersion,
} from '../../src/publishing/publicationBuilder.js';
import { SHARED_PACK_NAME, stableDocumentId } from '../../src/publishing/stableIds.js';

import { createSeams, sourceItem } from './publicationSeams.js';

const MODULE_ID = 'my-module';
const MODULE = {
  id: MODULE_ID,
  title: 'My Module',
  description: 'Two systems',
  authors: 'Ann',
  version: '1.0.0',
  url: '',
};

const ITEMS = {
  'Item.ore': sourceItem('ore', 'Ore'),
  'Item.herb': sourceItem('herb', 'Herb', {
    system: { description: { value: '<p>Grows near @UUID[Item.gem]{a gem}</p>' } },
  }),
  'Item.book': sourceItem('book', 'Book'),
  'Item.root': sourceItem('root', 'Root'),
  'Item.gem': sourceItem('gem', 'Gem'),
  'Compendium.addon.items.Item.charm': sourceItem('charm', 'Charm'),
};

const link = (uuid) => ({ originItemUuid: uuid, registeredItemUuid: uuid, aliasItemUuids: [] });
const scope = (membership = [], entities = []) => ({ entities, defaults: [], membership });
const member = (entityId, systemId) => ({ entityId, systemId });

function payloadA() {
  return {
    schemaVersion: 1,
    fabricateVersion: '1.15.0',
    exportedAt: '2026-01-01T00:00:00.000Z',
    system: {
      id: 'sys-a',
      name: 'Alpha',
      exportVersion: '1.0.0',
      components: [
        { id: 'comp-ore', name: 'Ore', ...link('Item.ore') },
        { id: 'comp-herb', name: 'Herb', ...link('Item.herb') },
      ],
      tools: [
        { id: 'tool-sickle', name: 'Sickle', componentId: 'comp-herb', ...link('Item.herb') },
      ],
      essenceDefinitions: [{ id: 'earth', name: 'Earth', sourceComponentId: 'comp-ore' }],
      recipeItemDefinitions: [{ id: 'rb-1', name: 'Book', ...link('Item.book') }],
    },
    recipes: [
      { id: 'r1', name: 'Tonic', resultGroups: [{ id: 'g', results: { 'comp-herb': 1 } }] },
    ],
    gatheringEnvironments: [{ id: 'env', tasks: [{ dropRows: [{ itemUuid: 'Item.root' }] }] }],
    componentScope: scope(
      [member('comp-ore', 'sys-a'), member('comp-herb', 'sys-a')],
      [{ id: 'comp-ore', name: 'Ore', ...link('Item.ore') }]
    ),
    essenceScope: scope(),
    toolScope: scope([member('tool-sickle', 'sys-a')]),
  };
}

function payloadB() {
  return {
    schemaVersion: 1,
    fabricateVersion: '1.15.0',
    exportedAt: '2026-01-02T00:00:00.000Z',
    system: {
      id: 'sys-b',
      name: 'Beta',
      exportVersion: '2.0.0',
      components: [
        { id: 'comp-ore', name: 'Ore', ...link('Item.ore') },
        { id: 'comp-charm', name: 'Charm', ...link('Compendium.addon.items.Item.charm') },
      ],
      tools: [],
      essenceDefinitions: [],
      recipeItemDefinitions: [{ id: 'rb-2', name: 'Book', ...link('Item.book') }],
    },
    recipes: [],
    gatheringEnvironments: [],
    componentScope: scope([member('comp-ore', 'sys-b'), member('comp-charm', 'sys-b')]),
    essenceScope: scope(),
    toolScope: scope(),
  };
}

function input(overrides = {}) {
  return {
    module: MODULE,
    systems: [
      { payload: payloadA(), exportVersion: '1.0.0' },
      { payload: payloadB(), exportVersion: '2.0.0' },
    ],
    seams: createSeams({ items: ITEMS }),
    priorRecord: null,
    publishedModuleIds: [],
    installedPackageIds: ['addon'],
    gameSystem: { id: 'dnd5e' },
    coreVersion: '14.365',
    fabricateVersion: '1.15.0',
    publishedAt: '2026-02-01T00:00:00.000Z',
    ...overrides,
  };
}

const idOf = (kind, key) => stableDocumentId(MODULE_ID, kind, key);
const uuidOf = (pack, kind, key) => `Compendium.${MODULE_ID}.${pack}.Item.${idOf(kind, key)}`;
const packIds = (result, pack) =>
  result.publication.items[pack].map(({ _id }) => _id).sort(compareStrings);
const systemOf = (result, systemId) => result.summary.systems.find((s) => s.systemId === systemId);
const publishedPayload = (result, systemId) =>
  result.publication.systems.find((s) => s.systemId === systemId).payload;

test('two systems build one module with a pack each and a shared pack', async () => {
  const result = await buildPublication(input());
  assert.equal(result.ok, true, JSON.stringify(result.summary.blockers));
  assert.deepEqual(
    result.files.map(({ path: file }) => file),
    [
      `${MODULE_ID}/module.json`,
      `${MODULE_ID}/packs/shared-items.db`,
      `${MODULE_ID}/packs/sys-a-items.db`,
      `${MODULE_ID}/packs/sys-b-items.db`,
      `${MODULE_ID}/publication.json`,
      `${MODULE_ID}/scripts/register.js`,
    ]
  );
  assert.deepEqual(
    result.manifest.packs.map(({ name }) => name),
    [SHARED_PACK_NAME, 'sys-a-items', 'sys-b-items']
  );
  assert.deepEqual(
    result.publication.systems.map(({ systemId }) => systemId),
    ['sys-a', 'sys-b']
  );
  assert.equal(result.publication.formatVersion, PUBLICATION_FORMAT_VERSION);
  assert.equal(result.publication.moduleId, MODULE_ID);
});

test('one document per packaged Item, keyed by precedence and placed by use', async () => {
  const result = await planPublication(input());
  assert.deepEqual(
    packIds(result, SHARED_PACK_NAME),
    [idOf('component', 'comp-ore'), idOf('recipeItem', 'rb-1')].sort(compareStrings)
  );
  assert.deepEqual(
    packIds(result, 'sys-a-items'),
    [idOf('component', 'comp-herb'), idOf('item', 'Item.root'), idOf('item', 'Item.gem')].sort(
      compareStrings
    )
  );
  assert.deepEqual(packIds(result, 'sys-b-items'), []);
  const count = Object.values(result.publication.items).flat().length;
  assert.equal(count, 5);
});

test('a component-backed tool and a component-sourced essence resolve to the component document', async () => {
  const result = await planPublication(input());
  const tool = publishedPayload(result, 'sys-a').system.tools[0];
  const herb = uuidOf('sys-a-items', 'component', 'comp-herb');
  assert.equal(tool.registeredItemUuid, herb);
  assert.equal(tool.originItemUuid, herb);
  assert.equal(publishedPayload(result, 'sys-a').system.components[1].originItemUuid, herb);
  const ids = Object.values(result.publication.items)
    .flat()
    .map(({ _id }) => _id);
  assert.equal(ids.includes(idOf('tool', 'tool-sickle')), false);
  assert.equal(ids.includes(idOf('essence', 'earth')), false);
});

test('a component-backed tool in a second system shares its component document', async () => {
  const b = payloadB();
  b.system.tools.push({ id: 'tool-b', name: 'Sickle', componentId: 'comp-herb' });
  b.toolScope.membership.push(member('tool-b', 'sys-b'));
  const result = await planPublication(
    input({ systems: [input().systems[0], { payload: b, exportVersion: '2.0.0' }] })
  );
  assert.ok(packIds(result, SHARED_PACK_NAME).includes(idOf('component', 'comp-herb')));
});

test('a book used by two systems ships once in shared-items, linked from both payloads', async () => {
  const result = await planPublication(input());
  const book = uuidOf(SHARED_PACK_NAME, 'recipeItem', 'rb-1');
  assert.equal(
    publishedPayload(result, 'sys-a').system.recipeItemDefinitions[0].originItemUuid,
    book
  );
  assert.equal(
    publishedPayload(result, 'sys-b').system.recipeItemDefinitions[0].originItemUuid,
    book
  );
  assert.deepEqual(result.publicationRecord.packs[SHARED_PACK_NAME].systemIds, ['sys-a', 'sys-b']);
});

test('links inside pack documents are rewritten and the linked Item is packaged', async () => {
  const result = await planPublication(input());
  const herb = result.publication.items['sys-a-items'].find(
    ({ _id }) => _id === idOf('component', 'comp-herb')
  );
  assert.ok(herb.system.description.value.includes(uuidOf('sys-a-items', 'item', 'Item.gem')));
  assert.equal(herb.folder, null);
  assert.match(herb.flags.fabricate.publication.hash, /^[0-9a-f]{64}$/);
});

test('external references are kept and their module is required; the module itself never is', async () => {
  const items = { ...ITEMS, [`Compendium.${MODULE_ID}.old.Item.x`]: sourceItem('x', 'X') };
  const packages = {
    addon: { state: 'active', type: 'module' },
    [MODULE_ID]: { state: 'active', type: 'module' },
  };
  const b = payloadB();
  b.system.components.push({ id: 'comp-old', ...link(`Compendium.${MODULE_ID}.old.Item.x`) });
  const result = await planPublication(
    input({
      seams: createSeams({ items, packages }),
      systems: [
        { payload: payloadA(), exportVersion: '1.0.0' },
        { payload: b, exportVersion: '2.0.0' },
      ],
    })
  );
  assert.equal(
    publishedPayload(result, 'sys-b').system.components[1].originItemUuid,
    'Compendium.addon.items.Item.charm'
  );
  assert.deepEqual(
    result.summary.externalPackages.map(({ id }) => id),
    ['addon']
  );
  assert.deepEqual(result.summary.requires, ['addon', 'fabricate']);
  assert.equal(systemOf(result, 'sys-b').classes.external, 4);
});

test('the ZIP holds exactly the files, and publication.json matches the .db lines', async (t) => {
  const result = await buildPublication(input());
  const directory = mkdtempSync(path.join(tmpdir(), 'fab-pub-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'module.zip');
  writeFileSync(file, result.zipBytes);
  const read = readEntries(file, () => true);
  assert.deepEqual(
    [...read.keys()],
    result.files.map(({ path: member }) => member)
  );
  for (const { path: member, text } of result.files) {
    assert.equal(read.get(member).toString('utf8'), text, member);
  }
  const publication = JSON.parse(read.get(`${MODULE_ID}/publication.json`).toString('utf8'));
  for (const [pack, documents] of Object.entries(publication.items)) {
    const lines = parseNedbPack(read.get(`${MODULE_ID}/packs/${pack}.db`).toString('utf8'));
    assert.deepEqual(documents, lines, pack);
  }
  assert.deepEqual(publication.systems[0].payload.system.exportVersion, '1.0.0');
});

test('builds are deterministic under permuted selection and item enumeration order', async () => {
  const first = await buildPublication(input());
  const reversedItems = Object.fromEntries(Object.entries(ITEMS).toReversed());
  const second = await buildPublication(
    input({
      systems: input().systems.toReversed(),
      seams: createSeams({ items: reversedItems }),
    })
  );
  assert.deepEqual(second.files, first.files);
  assert.deepEqual(second.zipBytes, first.zipBytes);
  assert.deepEqual(second.publicationRecord, first.publicationRecord);
});

test('volatile fields change no id, pack line or content hash', async () => {
  const first = await planPublication(input());
  const a = payloadA();
  a.exportedAt = '2030-01-01T00:00:00.000Z';
  a.fabricateVersion = '9.9.9';
  const second = await planPublication(
    input({ systems: [{ payload: a, exportVersion: '1.0.1' }, input().systems[1]] })
  );
  assert.deepEqual(second.publication.items, first.publication.items);
  assert.equal(systemOf(second, 'sys-a').contentHash, systemOf(first, 'sys-a').contentHash);
});

test('a system content hash covers the shared documents it references and no others', async () => {
  const base = await planPublication(input());
  const changedHerb = { ...ITEMS, 'Item.herb': sourceItem('herb', 'Herb II') };
  const herb = await planPublication(input({ seams: createSeams({ items: changedHerb }) }));
  assert.notEqual(systemOf(herb, 'sys-a').contentHash, systemOf(base, 'sys-a').contentHash);
  assert.equal(systemOf(herb, 'sys-b').contentHash, systemOf(base, 'sys-b').contentHash);
  const changedBook = { ...ITEMS, 'Item.book': sourceItem('book', 'Book II') };
  const book = await planPublication(input({ seams: createSeams({ items: changedBook }) }));
  assert.notEqual(systemOf(book, 'sys-a').contentHash, systemOf(base, 'sys-a').contentHash);
  assert.notEqual(systemOf(book, 'sys-b').contentHash, systemOf(base, 'sys-b').contentHash);
});

test('a backing Item swap keeps the component document id', async () => {
  const a = payloadA();
  Object.assign(a.system.components[1], link('Item.gem'));
  Object.assign(a.system.tools[0], link('Item.gem'));
  a.system.description = '';
  const swapped = await planPublication(
    input({ systems: [{ payload: a, exportVersion: '1.0.0' }, input().systems[1]] })
  );
  assert.ok(packIds(swapped, 'sys-a-items').includes(idOf('component', 'comp-herb')));
});

test('earlier UUIDs from the prior record become aliases after the rewrite pass', async () => {
  const current = uuidOf('sys-a-items', 'component', 'comp-herb');
  const earlier = uuidOf(SHARED_PACK_NAME, 'component', 'comp-herb');
  const base = await planPublication(input());
  const priorRecord = {
    emittedItemUuids: { 'component:comp-herb': [current, earlier, earlier] },
    systems: {},
  };
  const result = await planPublication(input({ priorRecord }));
  const system = publishedPayload(result, 'sys-a').system;
  assert.deepEqual(system.components[1].aliasItemUuids, [earlier]);
  assert.deepEqual(system.tools[0].aliasItemUuids, [earlier]);
  assert.deepEqual(system.components[0].aliasItemUuids, []);
  assert.equal(systemOf(result, 'sys-a').contentHash, systemOf(base, 'sys-a').contentHash);
  assert.deepEqual(result.publicationRecord.emittedItemUuids['component:comp-herb'], [
    current,
    earlier,
  ]);
});

test('a component that becomes shared ships with its earlier pack UUID as an alias', async () => {
  const earlier = uuidOf('sys-a-items', 'component', 'comp-herb');
  const b = payloadB();
  b.system.components.push({ id: 'comp-herb', ...link('Item.herb') });
  b.componentScope.membership.push(member('comp-herb', 'sys-b'));
  const result = await planPublication(
    input({
      systems: [input().systems[0], { payload: b, exportVersion: '2.0.0' }],
      priorRecord: { emittedItemUuids: { 'component:comp-herb': [earlier] } },
    })
  );
  const shared = uuidOf(SHARED_PACK_NAME, 'component', 'comp-herb');
  const herbOfB = publishedPayload(result, 'sys-b').system.components[2];
  assert.equal(herbOfB.originItemUuid, shared);
  assert.deepEqual(herbOfB.aliasItemUuids, [earlier]);
  assert.deepEqual(result.publicationRecord.emittedItemUuids['component:comp-herb'], [
    earlier,
    shared,
  ]);
});

test('the publication record lists the systems, packs and emitted UUIDs', async () => {
  const result = await planPublication(input());
  const record = result.publicationRecord;
  assert.deepEqual(record.module.authors, ['Ann']);
  assert.deepEqual(record.systemIds, ['sys-a', 'sys-b']);
  assert.deepEqual(Object.keys(record.packs), [SHARED_PACK_NAME, 'sys-a-items', 'sys-b-items']);
  assert.deepEqual(record.packs['sys-a-items'], { label: 'Alpha', systemIds: ['sys-a'] });
  assert.equal(record.systems['sys-a'].exportVersion, '1.0.0');
  assert.equal(record.systems['sys-a'].contentHash, systemOf(result, 'sys-a').contentHash);
  assert.deepEqual(record.emittedItemUuids['recipeItem:rb-1'], [
    uuidOf(SHARED_PACK_NAME, 'recipeItem', 'rb-1'),
  ]);
  assert.equal(record.publishedAt, input().publishedAt);
});

test('summary counts per system', async () => {
  const { summary } = await planPublication(input());
  assert.deepEqual(systemOf({ summary }, 'sys-a').counts, {
    recipes: 1,
    components: 2,
    packItems: 3,
    sharedItems: 2,
  });
  assert.deepEqual(
    summary.packs.map(({ name, count }) => [name, count]),
    [
      [SHARED_PACK_NAME, 2],
      ['sys-a-items', 3],
      ['sys-b-items', 0],
    ]
  );
});

test('a missing or invalid export version blocks the build', async () => {
  for (const [exportVersion, code] of [
    [undefined, 'exportVersionMissing'],
    ['1.0', 'exportVersionInvalid'],
  ]) {
    const result = await buildPublication(
      input({ systems: [{ payload: payloadA(), exportVersion }, input().systems[1]] })
    );
    assert.equal(result.ok, false);
    assert.equal(result.zipBytes, null);
    assert.deepEqual(result.files, []);
    assert.deepEqual(
      systemOf(result, 'sys-a').blockers.map((blocker) => blocker.code),
      [code]
    );
  }
});

test('an unresolved Item reference and an unloadable source block', async () => {
  const a = payloadA();
  a.gatheringEnvironments[0].tasks[0].dropRows.push({ itemUuid: 'Item.deleted' });
  const result = await buildPublication(
    input({
      systems: [{ payload: a, exportVersion: '1.0.0' }, input().systems[1]],
      seams: createSeams({ items: ITEMS, unloadable: ['Item.root'] }),
    })
  );
  assert.equal(result.ok, false);
  const codes = systemOf(result, 'sys-a').blockers.map(({ code, uuid }) => `${code}:${uuid}`);
  assert.deepEqual(codes.toSorted(compareStrings), [
    'unresolvedItem:Item.deleted',
    'unresolvedItem:Item.root',
  ]);
  assert.equal(systemOf(result, 'sys-a').classes.unresolved, 1);
  assert.equal(systemOf(result, 'sys-b').blockers.length, 0);
});

test('pack-name, duplicate-id and empty-selection blockers are global', async () => {
  const twin = payloadB();
  twin.system.id = 'SYS-A';
  const collision = await planPublication(
    input({ systems: [input().systems[0], { payload: twin, exportVersion: '1.0.0' }] })
  );
  assert.deepEqual(
    collision.summary.blockers.map(({ code }) => code),
    ['packNameCollision']
  );
  const empty = await planPublication(input({ systems: [] }));
  assert.deepEqual(
    empty.summary.blockers.map(({ code }) => code),
    ['noSystems']
  );
  const duplicate = await planPublication(
    input({ systems: [input().systems[0], input().systems[0]] })
  );
  assert.deepEqual(
    duplicate.summary.blockers.map(({ code }) => code),
    ['duplicateSystem']
  );
});

test('invalid module fields are reported apart from blockers and stop the build', async () => {
  const result = await buildPublication(input({ module: { ...MODULE, id: 'fabricate' } }));
  assert.equal(result.ok, false);
  assert.equal(result.summary.problemCount, 0);
  assert.deepEqual(result.summary.fieldErrors, [{ field: 'id', code: 'reservedId' }]);
  const invalid = await buildPublication(input({ module: { ...MODULE, id: 'not valid' } }));
  assert.deepEqual(invalid.summary.fieldErrors, [{ field: 'id', code: 'invalidId' }]);
  assert.equal(invalid.zipBytes, null);
});

test('changed content at an unraised version warns and suggests a patch bump', async () => {
  const priorRecord = {
    emittedItemUuids: {},
    systems: { 'sys-a': { exportVersion: '1.0.0', contentHash: 'stale' } },
  };
  const result = await planPublication(input({ priorRecord }));
  const alpha = systemOf(result, 'sys-a');
  assert.deepEqual(
    alpha.warnings
      .filter(({ code }) => code === 'exportVersionNotRaised')
      .map((w) => w.recordedVersion),
    ['1.0.0']
  );
  assert.equal(alpha.suggestedExportVersion, '1.0.1');
  assert.equal(alpha.suggestionReason, 'changed');
  assert.equal(systemOf(result, 'sys-b').suggestionReason, 'new');
  assert.equal(result.ok, true);
});

test('suggested export versions follow the record', () => {
  assert.deepEqual(suggestExportVersion(undefined, null, 'h'), { version: '1.0.0', reason: 'new' });
  assert.deepEqual(suggestExportVersion('2.0.0', null, 'h'), { version: '2.0.0', reason: 'new' });
  const recorded = { exportVersion: '1.9.0', contentHash: 'h' };
  assert.deepEqual(suggestExportVersion('1.10.0', recorded, 'x'), {
    version: '1.10.1',
    reason: 'changed',
  });
  assert.deepEqual(suggestExportVersion('1.0.0', recorded, 'x'), {
    version: '1.9.1',
    reason: 'changed',
  });
  assert.deepEqual(suggestExportVersion('1.9.0', recorded, 'h'), {
    version: '1.9.0',
    reason: 'unchanged',
  });
});

test('an asset outside the allowed folders warns every system that uses the document', async () => {
  const items = {
    ...ITEMS,
    'Item.book': sourceItem('book', 'Book', { img: 'worlds/w/book.webp' }),
  };
  const result = await planPublication(input({ seams: createSeams({ items }) }));
  for (const systemId of ['sys-a', 'sys-b']) {
    const assets = systemOf(result, systemId).warnings.filter(({ code }) => code === 'assetPath');
    assert.deepEqual(
      assets.map(({ documentId }) => documentId),
      [idOf('recipeItem', 'rb-1')]
    );
  }
  assert.equal(result.ok, true);
});
