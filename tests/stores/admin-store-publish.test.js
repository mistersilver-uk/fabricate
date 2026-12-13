/** The admin store's Publish members, composed over recording services: the seams each one reaches. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PUBLICATIONS_SETTING_KEY } from '../../src/publishing/publicationRecords.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { createRecordingServices } from '../helpers/adminSectionCorpus.js';
import { ITEMS, MODULE, MODULE_ID, payloadA } from '../publishing/publicationFixture.js';
import { createSeams } from '../publishing/publicationSeams.js';

const ENVIRONMENT = Object.freeze({
  gameSystem: { id: 'dnd5e', title: 'D&D' },
  coreVersion: '14.365',
  fabricateVersion: '1.15.0',
  installedPackageIds: ['addon'],
  worldTitle: 'My World',
});

async function storeOverSystemA() {
  const context = createRecordingServices({
    systems: [payloadA().system],
    settings: { lastManagedCraftingSystem: 'sys-a' },
  });
  const { classifierSeams, loadItemSource } = createSeams({ items: ITEMS });
  context.services.getPublishSeams = () => ({
    ...classifierSeams,
    loadItemSource,
    environment: () => ENVIRONMENT,
  });
  context.services.downloadBytes = async (bytes, filename, type) => {
    context.journal.record('downloadBytes', [filename, type, bytes instanceof Uint8Array]);
  };
  const store = createAdminStore(context.services);
  await store.refresh();
  context.journal.drain();
  return { ...context, store };
}

const request = (exportVersion) => ({
  module: MODULE,
  selections: [{ systemId: 'sys-a', exportVersion }],
});

test('a plan reads the system export and the Foundry seams, and writes nothing', async () => {
  const { store, journal } = await storeOverSystemA();
  const planned = await store.planPublication(request(null));
  assert.deepEqual(planned.versions, { 'sys-a': '1.0.0' });
  assert.equal(planned.summary.systems[0].counts.components, 2, 'the real system export');
  assert.deepEqual(journal.drain(), []);
  store.destroy();
});

test('a publish downloads, then records the publication, then saves the changed version', async () => {
  const { store, journal } = await storeOverSystemA();
  const outcome = await store.publishModule(request('1.0.1'));
  assert.equal(outcome.ok, true, JSON.stringify(outcome.summary?.blockers));
  const writes = journal.drain().filter(({ seam }) => seam !== 'notify.info');
  assert.deepEqual(
    writes.map(({ seam, args }) => [seam, args[0]]),
    [
      ['downloadBytes', `${MODULE_ID}-${MODULE.version}.zip`],
      ['setSetting', PUBLICATIONS_SETTING_KEY],
      ['systemManager.updateSystem', 'sys-a'],
    ]
  );
  assert.equal(writes[0].args[2], true, 'the bytes are a Uint8Array');
  assert.deepEqual(writes[2].args[1], { exportVersion: '1.0.1' });
  assert.ok(store.readPublications()[MODULE_ID], 'the record reads back through the store');
  store.destroy();
});

test('the environment and the records are read through the store', async () => {
  const { store } = await storeOverSystemA();
  assert.equal(store.publishEnvironment(), ENVIRONMENT);
  assert.deepEqual(store.readPublications(), {});
  store.destroy();
});
