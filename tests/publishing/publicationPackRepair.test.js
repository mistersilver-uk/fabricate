/**
 * Pack Reconciliation (index-hash comparison, delete then `keepId` create, batching, the restored
 * lock, the GM gate) and the Repair menu, which re-offers every publication with opt-in
 * `alreadyPresent` rows and does nothing in the authoring world.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  RECONCILE_BATCH_SIZE,
  reconcilePublicationPack,
} from '../../src/publishing/publicationPackRepair.js';
import { readPromptOptIns } from '../../src/publishing/publicationPrompt.js';
import { byCodePoint } from '../helpers/codePointOrder.js';
import { localized } from '../helpers/localizedCopy.js';

import {
  createInstallerHarness,
  HASH_A,
  manifestOf,
  packDocument,
  shippedSystem,
} from './publicationInstallerHarness.js';

const HASH_B = 'b'.repeat(64);
const id = (seed) => String(seed).padStart(16, '0');

/** A pack whose `configure` stores like Foundry's: an `undefined` value deletes the key. */
function recordingPack(documents, config = { locked: true }) {
  const calls = [];
  const held = new Map(documents.map((document) => [document._id, document]));
  const pack = {
    collection: 'moda.moda-items',
    config: { ...config },
    getIndex: async (options) => {
      calls.push(['index', options.fields]);
      return new Map([...held].map(([key, document]) => [key, document]));
    },
    configure: async (changes) => {
      calls.push(['configure', changes.locked]);
      for (const [key, value] of Object.entries(changes)) {
        if (value === undefined) delete pack.config[key];
        else pack.config[key] = value;
      }
    },
  };
  return { calls, held, pack };
}

function reconcile(pack, bundled, overrides = {}) {
  return reconcilePublicationPack({
    pack: pack.pack,
    bundled,
    isGM: () => true,
    deleteItems: async (ids, options) => {
      pack.calls.push(['delete', ids, options]);
    },
    createItems: async (documents, options) => {
      pack.calls.push(['create', documents.map((document) => document._id), options]);
    },
    ...overrides,
  });
}

test('an in-sync pack is read once and written zero times', async () => {
  const bundled = [packDocument(id(1)), packDocument(id(2))];
  const pack = recordingPack(bundled);
  assert.equal(await reconcile(pack, bundled), 0);
  assert.deepEqual(pack.calls, [['index', ['flags.fabricate.publication.hash']]]);
});

test('stray and changed documents are deleted, missing and changed created with keepId', async () => {
  const pack = recordingPack([packDocument(id(1)), packDocument(id(2)), packDocument(id(9))]);
  const bundled = [packDocument(id(1)), packDocument(id(2), HASH_B), packDocument(id(3))];
  const writes = await reconcile(pack, bundled);
  assert.equal(writes, 4);
  const options = { pack: 'moda.moda-items' };
  assert.deepEqual(pack.calls.slice(1), [
    ['configure', false],
    ['delete', [id(2), id(9)], options],
    ['create', [id(2), id(3)], { ...options, keepId: true }],
    ['configure', true],
  ]);
});

test('writes are batched', async () => {
  const documents = Array.from({ length: RECONCILE_BATCH_SIZE * 2 + 1 }, (_, index) =>
    packDocument(id(index))
  );
  const batchSizes = (pack, kind) =>
    pack.calls.filter(([call]) => call === kind).map(([, ids]) => ids.length);
  const filling = recordingPack([]);
  await reconcile(filling, documents);
  assert.deepEqual(batchSizes(filling, 'create'), [RECONCILE_BATCH_SIZE, RECONCILE_BATCH_SIZE, 1]);

  const emptying = recordingPack(documents);
  assert.equal(await reconcile(emptying, []), documents.length);
  assert.deepEqual(batchSizes(emptying, 'delete'), [RECONCILE_BATCH_SIZE, RECONCILE_BATCH_SIZE, 1]);
});

test('an unset lock is restored unset, so the module pack keeps its default lock', async () => {
  const pack = recordingPack([], {});
  assert.equal(await reconcile(pack, [packDocument(id(1))]), 1);
  assert.deepEqual(pack.calls.at(-1), ['configure', undefined]);
  assert.equal(Object.hasOwn(pack.pack.config, 'locked'), false);
});

test('the prior lock is restored when a write fails', async () => {
  for (const locked of [true, false]) {
    const pack = recordingPack([], { locked });
    await assert.rejects(
      reconcile(pack, [packDocument(id(1))], {
        createItems: async () => {
          throw new Error('create refused');
        },
      }),
      /create refused/
    );
    assert.deepEqual(pack.calls.at(-1), ['configure', locked]);
  }
});

test('a client that is not a GM reconciles nothing', async () => {
  const pack = recordingPack([]);
  assert.equal(await reconcile(pack, [packDocument(id(1))], { isGM: () => false }), 0);
  assert.deepEqual(pack.calls, []);
});

test('the bundled documents are created as copies', async () => {
  const bundled = [packDocument(id(1), HASH_A)];
  let created = null;
  await reconcile(recordingPack([]), bundled, {
    createItems: async (documents) => {
      created = documents;
    },
  });
  assert.notEqual(created[0], bundled[0]);
  assert.deepEqual(created[0], bundled[0]);
});

const repairModules = (systems) => ({
  moda: { manifest: manifestOf('moda', systems), version: '1.1.0', title: 'Module A' },
});

test('Repair restores a damaged pack to exactly the bundled ids', async () => {
  const manifest = manifestOf('moda', [shippedSystem('sys-a')], {
    'moda-items': [packDocument(id(1)), packDocument(id(2))],
  });
  const harness = createInstallerHarness({
    modules: {
      moda: {
        manifest,
        packDocuments: { 'moda-items': [packDocument(id(1)), packDocument(id(7))] },
      },
    },
    prompt: async () => null,
  });
  await harness.installer.run({ repair: true });
  assert.deepEqual([...harness.packs.get('moda.moda-items').documents.keys()].sort(byCodePoint), [
    id(1),
    id(2),
  ]);
});

test('Repair offers recorded systems as update and imports them over the world', async () => {
  const harness = createInstallerHarness({
    modules: repairModules([shippedSystem('sys-a'), shippedSystem('sys-b')]),
    systems: [{ id: 'sys-a', name: 'sys-a name' }],
    records: {
      moda: {
        moduleVersion: '1.1.0',
        declined: '1.1.0',
        entities: { components: ['c1'], essences: [], tools: [] },
        systems: {
          'sys-a': { status: 'installed', exportVersion: '1.0.0', installedAt: 5 },
          'sys-b': { status: 'installed', exportVersion: '1.0.0', installedAt: 5 },
        },
      },
    },
  });
  const summary = await harness.installer.run({ repair: true });
  const statuses = Object.values(summary.modules.moda.systems).map((entry) => entry.status);
  assert.deepEqual(statuses, ['update', 'install'], 'current as update, missing as install');
  assert.equal(harness.prompts.length, 1, 'a decline recorded at this version is ignored');
  assert.deepEqual(
    harness.imports.map(({ options }) => options.overwriteExisting),
    [true, false]
  );
  assert.equal(harness.record().moda.declined, undefined);
});

test('an alreadyPresent system is an unchecked opt-in row, imported only when ticked', async () => {
  const optInRows = (content) => content.match(/data-fabricate-publication-opt-in/g) ?? [];
  const untouched = createInstallerHarness({
    modules: repairModules([shippedSystem('sys-a')]),
    systems: [{ id: 'sys-a', name: 'sys-a name' }],
  });
  await untouched.installer.run({ repair: true });
  assert.equal(optInRows(untouched.prompts[0]).length, 1);
  assert.ok(!untouched.prompts[0].includes(' checked'), 'the opt-in row starts unchecked');
  assert.equal(untouched.imports.length, 0);

  const optedIn = createInstallerHarness({
    modules: repairModules([shippedSystem('sys-a')]),
    systems: [{ id: 'sys-a', name: 'sys-a name' }],
    // The module installed other entities, which an opt-in must not treat as its own.
    records: {
      moda: {
        moduleVersion: '1.0.0',
        entities: { components: ['c-installed'], essences: ['e-installed'], tools: [] },
        systems: {},
      },
    },
    prompt: async () => ({ optIns: [{ moduleId: 'moda', systemId: 'sys-a' }] }),
  });
  await optedIn.installer.run({ repair: true });
  const [{ options }] = optedIn.imports;
  assert.equal(options.overwriteExisting, true);
  assert.deepEqual(options.publication.installedEntityIds, {
    components: [],
    essences: [],
    tools: [],
  });
});

test('a system another module of the run imports is never an opt-in row in Repair', async () => {
  const harness = createInstallerHarness({
    modules: {
      moda: { manifest: manifestOf('moda', [shippedSystem('sys-a')]), version: '1.0.0' },
      modb: { manifest: manifestOf('modb', [shippedSystem('sys-a')]), version: '1.0.0' },
    },
    prompt: async () => ({ optIns: [{ moduleId: 'modb', systemId: 'sys-a' }] }),
  });
  const summary = await harness.installer.run({ repair: true });
  assert.equal(summary.modules.modb.systems['sys-a'].status, 'alreadyPresent');
  assert.equal(harness.prompts[0].match(/data-fabricate-publication-opt-in/g), null);
  assert.deepEqual(
    harness.imports.map(({ options }) => options.publication.moduleId),
    ['moda'],
    'a forged opt-in for the claimed row imports nothing'
  );
});

test('Repair never imports a nameCollision system', async () => {
  const harness = createInstallerHarness({
    modules: repairModules([shippedSystem('sys-a')]),
    systems: [{ id: 'gm-own', name: 'sys-a name' }],
  });
  const summary = await harness.installer.run({ repair: true });
  assert.equal(summary.modules.moda.systems['sys-a'].status, 'nameCollision');
  assert.equal(harness.imports.length, 0);
});

test('cancelling Repair records nothing', async () => {
  const harness = createInstallerHarness({
    modules: repairModules([shippedSystem('sys-a')]),
    prompt: async () => null,
  });
  await harness.installer.run({ repair: true });
  assert.equal(harness.writes.length, 0);
});

test('Repair does nothing in the authoring world', async () => {
  const harness = createInstallerHarness({
    modules: {
      moda: {
        manifest: manifestOf('moda', [shippedSystem('sys-a')]),
        packDocuments: { 'moda-items': [] },
      },
    },
    authored: { moda: { module: {}, systemIds: ['sys-a'] } },
  });
  const summary = await harness.installer.run({ repair: true });
  assert.equal(summary.modules.moda.outcome, 'authoringWorld');
  assert.equal(harness.prompts.length, 0);
  assert.equal(harness.packs.get('moda.moda-items').documents.size, 0);
  assert.deepEqual(harness.notices, [
    {
      level: 'info',
      message: localized('FABRICATE.Publications.Summary.AuthoringWorld', { module: 'moda' }),
    },
  ]);
});

test('a Repair asked during the load run runs once after it, never answering the load summary', async () => {
  let release = null;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const harness = createInstallerHarness({ modules: repairModules([shippedSystem('sys-a')]) });
  const fetchManifest = harness.seams.manifests.fetch;
  harness.seams.manifests.fetch = async (...args) => {
    await gate;
    return fetchManifest(...args);
  };
  const load = harness.installer.run();
  const repairs = [
    harness.installer.run({ repair: true }),
    harness.installer.run({ repair: true }),
  ];
  assert.equal(repairs[0], repairs[1], 'two clicks during the load queue one repair');
  release();
  const loadSummary = await load;
  const repairSummary = await repairs[0];
  assert.notEqual(repairSummary, loadSummary);
  assert.equal(harness.log.filter((entry) => entry.startsWith('fetch:')).length, 2);
  assert.equal(harness.prompts.length, 2);
  assert.equal(repairSummary.modules.moda.systems['sys-a'].status, 'update');
});

test('the ticked opt-in rows are read back from the dialog form', () => {
  const input = (moduleId, systemId) => ({
    dataset: { fabricatePublicationModule: moduleId, fabricatePublicationSystem: systemId },
  });
  const form = { querySelectorAll: () => [input('moda', 'sys-a')] };
  assert.deepEqual(readPromptOptIns(form), [{ moduleId: 'moda', systemId: 'sys-a' }]);
  assert.deepEqual(readPromptOptIns(null), []);
});

test('the Repair menu is a dialog settings entry whose button runs the injected repair', async () => {
  const original = { foundry: globalThis.foundry, game: globalThis.game };
  const menus = [];
  class ApplicationV2 {}
  Object.assign(globalThis, {
    foundry: { applications: { api: { ApplicationV2 } } },
    game: {
      settings: {
        registerMenu: (...args) => {
          menus.push(args);
        },
      },
    },
  });
  try {
    const { registerPublicationRepairMenu } =
      await import('../../src/config/publicationRepairMenu.js');
    let runs = 0;
    assert.equal(registerPublicationRepairMenu({ runRepair: async () => (runs += 1) }), true);
    const [[namespace, key, definition]] = menus;
    assert.deepEqual(
      [namespace, key, definition.restricted],
      ['fabricate', 'repairPublications', true]
    );
    await new definition.type().render();
    assert.equal(runs, 1);
  } finally {
    Object.assign(globalThis, original);
  }
});

test('a Repair queued behind a rejected load run still runs, and the queue clears', async () => {
  const harness = createInstallerHarness({ modules: repairModules([shippedSystem('sys-a')]) });
  const close = harness.registry.close;
  let reads = 0;
  harness.registry.close = () => {
    reads += 1;
    if (reads === 1) throw new Error('registry unreadable');
    return close();
  };
  const load = harness.installer.run();
  const queued = harness.installer.run({ repair: true });
  await assert.rejects(load, /registry unreadable/);
  assert.equal((await queued).modules.moda.systems['sys-a'].status, 'install');
  await harness.installer.run({ repair: true });
  assert.equal(harness.prompts.length, 2, 'a later Repair starts its own run');
});
