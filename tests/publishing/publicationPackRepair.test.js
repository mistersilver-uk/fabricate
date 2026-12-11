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

import {
  createInstallerHarness,
  HASH_A,
  manifestOf,
  packDocument,
  shippedSystem,
} from './publicationInstallerHarness.js';

const HASH_B = 'b'.repeat(64);
const id = (seed) => String(seed).padStart(16, '0');

function recordingPack(documents, locked = true) {
  const calls = [];
  const held = new Map(documents.map((document) => [document._id, document]));
  return {
    calls,
    held,
    pack: {
      collection: 'moda.moda-items',
      config: { locked },
      getIndex: async (options) => {
        calls.push(['index', options.fields]);
        return new Map([...held].map(([key, document]) => [key, document]));
      },
      configure: async (config) => {
        calls.push(['configure', config.locked]);
      },
    },
  };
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
  const bundled = Array.from({ length: RECONCILE_BATCH_SIZE * 2 + 1 }, (_, index) =>
    packDocument(id(index))
  );
  const pack = recordingPack([]);
  await reconcile(pack, bundled);
  const creates = pack.calls.filter(([kind]) => kind === 'create').map(([, ids]) => ids.length);
  assert.deepEqual(creates, [RECONCILE_BATCH_SIZE, RECONCILE_BATCH_SIZE, 1]);
});

test('the prior lock is restored when a write fails', async () => {
  for (const locked of [true, false]) {
    const pack = recordingPack([], locked);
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
