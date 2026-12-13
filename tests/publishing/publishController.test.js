/** The publish controller: what a plan answers, and the order and absence of a publish's writes. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildPublication } from '../../src/publishing/publicationBuilder.js';
import { PUBLICATIONS_SETTING_KEY } from '../../src/publishing/publicationRecords.js';
import {
  PUBLICATION_ZIP_TYPE,
  createPublishController,
} from '../../src/publishing/publishController.js';

import { ITEMS, MODULE, MODULE_ID, input, payloadA, payloadB } from './publicationFixture.js';
import { createSeams } from './publicationSeams.js';

const NOW = '2026-02-01T00:00:00.000Z';
const ENVIRONMENT = Object.freeze({
  gameSystem: { id: 'dnd5e', title: 'D&D' },
  coreVersion: '14.365',
  fabricateVersion: '1.15.0',
  installedPackageIds: ['addon'],
  worldTitle: 'My World',
});

/** A world of the two fixture systems whose Export Versions and settings the seams change. */
function createWorld({
  items = ITEMS,
  failDownload = false,
  failExport = false,
  failRecord = false,
  failVersionOf = null,
} = {}) {
  const journal = [];
  let exports = 0;
  const payloads = { 'sys-a': payloadA(), 'sys-b': payloadB() };
  const settings = new Map();
  const { classifierSeams } = createSeams({ items });
  const loadItemSource = createSeams({ items }).loadItemSource;
  const controller = createPublishController({
    exportSystem: (systemId) => {
      if (failExport) throw new Error('export failed');
      exports += 1;
      return payloads[systemId] ? structuredClone(payloads[systemId]) : null;
    },
    foundry: () => ({ ...classifierSeams, loadItemSource, environment: () => ENVIRONMENT }),
    getSetting: (key) => settings.get(key),
    setSetting: async (key, value) => {
      journal.push(['setSetting', key]);
      if (failRecord) throw new Error('setting refused');
      settings.set(key, value);
    },
    updateSystem: async (systemId, patch) => {
      journal.push(['updateSystem', systemId, patch]);
      if (systemId === failVersionOf) throw new Error('update refused');
      payloads[systemId].system.exportVersion = patch.exportVersion;
    },
    downloadBytes: async (bytes, filename, type) => {
      if (failDownload) throw new Error('download refused');
      journal.push(['download', filename, type, bytes]);
    },
    now: () => NOW,
  });
  return { controller, journal, settings, payloads, exports: () => exports };
}

const request = (versions = { 'sys-a': '1.0.0', 'sys-b': '2.0.0' }) => ({
  module: MODULE,
  selections: Object.entries(versions).map(([systemId, exportVersion]) => ({
    systemId,
    exportVersion,
  })),
});

test('a publish downloads, then writes the record, then persists changed versions', async () => {
  const { controller, journal } = createWorld();
  const outcome = await controller.publish(request({ 'sys-a': '1.0.1', 'sys-b': '2.0.0' }));
  assert.equal(outcome.ok, true, JSON.stringify(outcome.summary.blockers));
  assert.deepEqual(
    journal.map(([kind]) => kind),
    ['download', 'setSetting', 'updateSystem']
  );
  assert.equal(journal[1][1], PUBLICATIONS_SETTING_KEY);
  assert.deepEqual(journal[2].slice(1), ['sys-a', { exportVersion: '1.0.1' }]);
});

test('a record that fails after the download still attempts every version, and says so', async () => {
  const { controller, journal } = createWorld({ failRecord: true });
  const outcome = await controller.publish(request({ 'sys-a': '1.0.1', 'sys-b': '2.0.1' }));
  assert.deepEqual(
    { ok: outcome.ok, downloaded: outcome.downloaded, stage: outcome.stage },
    { ok: false, downloaded: true, stage: 'record' }
  );
  assert.deepEqual(
    journal.map(([kind, id]) => (kind === 'updateSystem' ? id : kind)),
    ['download', 'setSetting', 'sys-a', 'sys-b']
  );
});

test('a version that fails after the download keeps the record and the other versions', async () => {
  const { controller, journal } = createWorld({ failVersionOf: 'sys-a' });
  const outcome = await controller.publish(request({ 'sys-a': '1.0.1', 'sys-b': '2.0.1' }));
  assert.deepEqual(
    { ok: outcome.ok, downloaded: outcome.downloaded, stage: outcome.stage },
    { ok: false, downloaded: true, stage: 'versions' }
  );
  assert.ok(controller.records()[MODULE_ID], 'the record was written first');
  assert.deepEqual(
    journal.filter(([kind]) => kind === 'updateSystem').map(([, id]) => id),
    ['sys-a', 'sys-b']
  );
});

test('the downloaded bytes are the builder ZIP, named by module id and version', async () => {
  const { controller, journal } = createWorld();
  await controller.publish(request());
  const [, filename, type, bytes] = journal[0];
  const built = await buildPublication(input());
  assert.ok(bytes instanceof Uint8Array);
  assert.deepEqual(bytes, built.zipBytes);
  assert.equal(type, PUBLICATION_ZIP_TYPE);
  assert.equal(filename, `${MODULE_ID}-${MODULE.version}.zip`);
});

test('the record is keyed by module id and dated by the publish time', async () => {
  const { controller } = createWorld();
  await controller.publish(request());
  const entry = controller.records()[MODULE_ID];
  assert.equal(entry.publishedAt, NOW);
  assert.deepEqual(entry.systemIds, ['sys-a', 'sys-b']);
  assert.equal(entry.systems['sys-b'].exportVersion, '2.0.0');
});

test('a blocked build downloads and writes nothing', async () => {
  const items = { ...ITEMS };
  delete items['Item.ore'];
  const { controller, journal } = createWorld({ items });
  const outcome = await controller.publish(request());
  assert.equal(outcome.ok, false);
  assert.ok(outcome.summary.problemCount > 0);
  assert.deepEqual(journal, []);
});

test('a build that throws, or a download that fails, writes nothing', async () => {
  const thrown = createWorld({ failExport: true });
  await assert.rejects(thrown.controller.publish(request()));
  assert.deepEqual(thrown.journal, []);
  const refused = createWorld({ failDownload: true });
  await assert.rejects(refused.controller.publish(request({ 'sys-a': '1.0.1', 'sys-b': '2.0.0' })));
  assert.deepEqual(refused.journal, []);
  assert.equal(refused.settings.has(PUBLICATIONS_SETTING_KEY), false);
});

test('a plan writes nothing and fills an untouched version with its suggestion', async () => {
  const { controller, journal } = createWorld();
  const planned = await controller.plan(request({ 'sys-a': null, 'sys-b': '3.0.0' }));
  assert.deepEqual(planned.versions, { 'sys-a': '1.0.0', 'sys-b': '3.0.0' });
  const blockerCodes = planned.summary.systems.flatMap(({ blockers }) =>
    blockers.map(({ code }) => code)
  );
  assert.ok(!blockerCodes.includes('exportVersionMissing'), blockerCodes.join(', '));
  assert.equal(planned.summary.problemCount, 0);
  assert.equal(planned.summary.ok, true);
  assert.equal(planned.summary.systems[0].exportVersion, '1.0.0');
  assert.deepEqual(journal, []);
});

test('a plan is one pass over the selection, untouched versions or not', async () => {
  const world = createWorld();
  await world.controller.plan(request({ 'sys-a': null, 'sys-b': null }));
  assert.equal(world.exports(), 2);
});

test('a typed version that is missing still blocks the plan', async () => {
  const { controller } = createWorld();
  const planned = await controller.plan(request({ 'sys-a': '', 'sys-b': '2.0.0' }));
  const codes = planned.summary.systems[0].blockers.map(({ code }) => code);
  assert.ok(codes.includes('exportVersionMissing'), codes.join(', '));
  assert.ok(planned.summary.problemCount > 0);
});

test('after a publish, reopening suggests the version just published as unchanged', async () => {
  const { controller } = createWorld();
  await controller.publish(request({ 'sys-a': '1.4.0', 'sys-b': '2.0.0' }));
  const planned = await controller.plan(request({ 'sys-a': null, 'sys-b': null }));
  assert.deepEqual(planned.versions, { 'sys-a': '1.4.0', 'sys-b': '2.0.0' });
  const reasons = planned.summary.systems.map(({ suggestionReason }) => suggestionReason);
  assert.deepEqual(reasons, ['unchanged', 'unchanged']);
});

test('the environment is read through the Foundry seam', () => {
  const { controller } = createWorld();
  assert.equal(controller.environment(), ENVIRONMENT);
});
