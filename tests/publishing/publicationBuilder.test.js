import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { readEntries } from '../../scripts/lib/zipRead.js';
import { nedbIllegalKeyPath, parseNedbPack } from '../../src/publishing/nedbPack.js';
import {
  PUBLICATION_FORMAT_VERSION,
  buildPublication,
  planPublication,
} from '../../src/publishing/publicationBuilder.js';
import { SHARED_PACK_NAME } from '../../src/publishing/stableIds.js';
import { compareCodePoints as compareStrings } from '../../src/utils/canonicalJson.js';

import {
  ITEMS,
  MODULE,
  MODULE_ID,
  idOf,
  input,
  link,
  member,
  packIds,
  payloadA,
  payloadB,
  publishedPayload,
  systemOf,
  uuidOf,
} from './publicationFixture.js';
import { createSeams, sourceItem } from './publicationSeams.js';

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

function readZip(t, zipBytes) {
  const directory = mkdtempSync(path.join(tmpdir(), 'fab-pub-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'module.zip');
  writeFileSync(file, zipBytes);
  return readEntries(file, () => true);
}

/** Each `.db` holds exactly its pack's documents that NeDB can store. */
function assertPackFiles(read) {
  const publication = JSON.parse(read.get(`${MODULE_ID}/publication.json`).toString('utf8'));
  for (const [pack, documents] of Object.entries(publication.items)) {
    const lines = parseNedbPack(read.get(`${MODULE_ID}/packs/${pack}.db`).toString('utf8'));
    const storable = documents.filter((document) => !nedbIllegalKeyPath(document));
    assert.deepEqual(lines, storable, pack);
  }
  return publication;
}

test('the ZIP holds exactly the files, and publication.json matches the .db lines', async (t) => {
  const result = await buildPublication(input());
  const read = readZip(t, result.zipBytes);
  assert.deepEqual(
    [...read.keys()],
    result.files.map(({ path: member }) => member)
  );
  for (const { path: member, text } of result.files) {
    assert.equal(read.get(member).toString('utf8'), text, member);
  }
  const publication = assertPackFiles(read);
  assert.deepEqual(publication.systems[0].payload.system.exportVersion, '1.0.0');
});

test('a document with a key NeDB refuses ships in publication.json only, with a warning', async (t) => {
  const flags = { other: { 'dotted.key': 1 } };
  const items = { ...ITEMS, 'Item.root': sourceItem('root', 'Root', { flags }) };
  const result = await buildPublication(input({ seams: createSeams({ items }) }));
  assert.equal(result.ok, true);
  const rootId = idOf('item', 'Item.root');
  const publication = assertPackFiles(readZip(t, result.zipBytes));
  assert.ok(publication.items['sys-a-items'].some(({ _id }) => _id === rootId));
  const db = result.files.find(({ path: file }) => file.endsWith('sys-a-items.db')).text;
  assert.ok(parseNedbPack(db).every(({ _id }) => !(_id === rootId)));
  const deferred = systemOf(result, 'sys-a').warnings.filter(
    ({ code }) => code === 'nedbDeferredDocument'
  );
  assert.deepEqual(
    deferred.map(({ documentId, pack, path: at }) => [documentId, pack, at]),
    [[rootId, 'sys-a-items', 'flags.other.dotted.key']]
  );
});

test('a blank system name labels its pack with the system id', async () => {
  const a = payloadA();
  a.system.name = ' '.repeat(3);
  const result = await planPublication(
    input({ systems: [{ payload: a, exportVersion: '1.0.0' }, input().systems[1]] })
  );
  assert.equal(result.manifest.packs.find(({ name }) => name === 'sys-a-items').label, 'sys-a');
  assert.equal(systemOf(result, 'sys-a').name, 'sys-a');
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

test('volatile fields and the export version change no id, pack line or content hash', async () => {
  const first = await planPublication(input());
  const a = payloadA();
  a.exportedAt = '2030-01-01T00:00:00.000Z';
  a.fabricateVersion = '9.9.9';
  a.system.exportVersion = '1.0.1';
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
  const base = await planPublication(input());
  const swapped = await planPublication(
    input({ systems: [{ payload: a, exportVersion: '1.0.0' }, input().systems[1]] })
  );
  const herbId = idOf('component', 'comp-herb');
  const documentOf = (result) =>
    result.publication.items['sys-a-items'].find(({ _id }) => _id === herbId);
  assert.equal(documentOf(base).name, 'Herb');
  assert.equal(documentOf(swapped).name, 'Gem');
  assert.equal(documentOf(swapped)._id, documentOf(base)._id);
});

test('precedence: a component outranks an unbacked tool, an essence outranks a recipe item', async () => {
  const a = payloadA();
  a.system.tools.push({ id: 'aaa-tool', name: 'Pick', ...link('Item.ore') });
  a.system.essenceDefinitions.push({ id: 'ink', name: 'Ink', sourceItemUuid: 'Item.book' });
  const result = await planPublication(
    input({ systems: [{ payload: a, exportVersion: '1.0.0' }, input().systems[1]] })
  );
  const ids = Object.values(result.publication.items)
    .flat()
    .map(({ _id }) => _id);
  assert.ok(ids.includes(idOf('component', 'comp-ore')));
  assert.ok(!ids.includes(idOf('tool', 'aaa-tool')));
  assert.ok(ids.includes(idOf('essence', 'ink')));
  assert.ok(!ids.includes(idOf('recipeItem', 'rb-1')));
});

test('a duplicate embedded id in a pack document blocks the build', async () => {
  const effects = [
    { _id: 'EffectEffect0001', name: 'One' },
    { _id: 'EffectEffect0001', name: 'Two' },
  ];
  const items = { ...ITEMS, 'Item.root': sourceItem('root', 'Root', { effects }) };
  const result = await buildPublication(input({ seams: createSeams({ items }) }));
  assert.equal(result.ok, false);
  assert.equal(result.zipBytes, null);
  assert.deepEqual(
    result.summary.blockers.map(({ code, documentId }) => [code, documentId]),
    [['duplicateId', idOf('item', 'Item.root')]]
  );
});

test('a blocker on a shared document counts as one problem', async () => {
  const result = await planPublication(
    input({ seams: createSeams({ items: ITEMS, unloadable: ['Item.book'] }) })
  );
  assert.equal(systemOf(result, 'sys-a').blockers.length, 1);
  assert.equal(systemOf(result, 'sys-b').blockers.length, 1);
  assert.equal(result.summary.problemCount, 1);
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

test('a system picture ships in the published payload verbatim', async () => {
  const withPicture = payloadA();
  withPicture.system.img = 'icons/svg/book.svg';
  const result = await planPublication(
    input({
      systems: [
        { payload: withPicture, exportVersion: '1.0.0' },
        { payload: payloadB(), exportVersion: '2.0.0' },
      ],
    })
  );
  assert.equal(publishedPayload(result, 'sys-a').system.img, 'icons/svg/book.svg');
  assert.equal(Object.hasOwn(publishedPayload(result, 'sys-b').system, 'img'), false);
});
