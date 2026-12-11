/**
 * The Publication and Installation Records normalize totally on read and on write: malformed
 * entries, prototype keys and invalid nested values drop to their documented fallbacks.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  INSTALLED_PUBLICATIONS_SETTING_KEY,
  normalizeInstallationRecords,
  normalizePublicationRecords,
  PUBLICATIONS_SETTING_KEY,
  readInstallationRecords,
  readPublicationRecords,
  writeInstallationRecords,
  writePublicationRecords,
} from '../../src/publishing/publicationRecords.js';

const HASH = 'a'.repeat(64);

function validPublication() {
  return {
    module: {
      id: 'ignored-id',
      title: ' My Module ',
      description: '<p>Desc</p>',
      authors: ['Ann', ' ', 'Bob', 'Ann'],
      version: '1.2.0',
      url: 'https://example.com',
    },
    systemIds: ['sys-a', 'sys-b'],
    packs: { 'sys-a-items': { label: 'A', systemIds: ['sys-a'] } },
    emittedItemUuids: {
      'component:comp-1': [
        'Compendium.my-mod.sys-a-items.Item.abc',
        'Compendium.my-mod.sys-a-items.Item.abc',
      ],
      'item:Item.xyz': ['Compendium.my-mod.shared-items.Item.def'],
    },
    systems: { 'sys-a': { exportVersion: '1.0.3', contentHash: HASH } },
    publishedAt: '2026-12-11T00:00:00.000Z',
  };
}

function validInstallation() {
  return {
    moduleVersion: '1.2.0',
    declined: '1.1.0',
    entities: { components: ['c1', 'c1', ' '], essences: ['e1'], tools: [] },
    systems: {
      'sys-a': { status: 'installed', exportVersion: '1.0.3', installedAt: 1_700_000_000_000 },
    },
  };
}

test('a valid Publication Record normalizes to its documented shape, keyed id winning', () => {
  const records = normalizePublicationRecords({ 'my-mod': validPublication() });
  assert.deepEqual(records, {
    'my-mod': {
      module: {
        id: 'my-mod',
        title: 'My Module',
        description: '<p>Desc</p>',
        authors: ['Ann', 'Bob'],
        version: '1.2.0',
        url: 'https://example.com',
      },
      systemIds: ['sys-a', 'sys-b'],
      packs: { 'sys-a-items': { label: 'A', systemIds: ['sys-a'] } },
      emittedItemUuids: {
        'component:comp-1': ['Compendium.my-mod.sys-a-items.Item.abc'],
        'item:Item.xyz': ['Compendium.my-mod.shared-items.Item.def'],
      },
      systems: { 'sys-a': { exportVersion: '1.0.3', contentHash: HASH } },
      publishedAt: '2026-12-11T00:00:00.000Z',
    },
  });
});

test('Publication Record fallbacks: malformed values drop or blank, never throw', () => {
  const raw = JSON.parse(
    JSON.stringify({
      'my-mod': {
        module: 'nope',
        systemIds: 'sys-a',
        packs: { 'bad pack': { label: 'x' }, ok: 'not-an-object', good: { label: 3 } },
        emittedItemUuids: {
          'nokind:x': ['u'],
          'component:c': 'u',
          'tool:t': [],
          'essence:e': ['u'],
        },
        systems: {
          'sys-a': { exportVersion: '1.0', contentHash: HASH },
          'sys-b': { exportVersion: '1.0.0', contentHash: 'short' },
          'sys-c': 'x',
        },
        publishedAt: 42,
      },
      'bad id': validPublication(),
      constructor: validPublication(),
      other: 'not-an-object',
    })
  );
  Object.defineProperty(raw, '__proto__', { value: validPublication(), enumerable: true });
  Object.defineProperty(raw['my-mod'].systems, '__proto__', {
    value: { exportVersion: '1.0.0', contentHash: HASH },
    enumerable: true,
  });
  const records = normalizePublicationRecords(raw);
  assert.deepEqual(Object.keys(records), ['my-mod']);
  assert.equal(Object.getPrototypeOf(records), Object.prototype, 'no prototype is assigned');
  const entry = records['my-mod'];
  assert.equal(Object.getPrototypeOf(entry.systems), Object.prototype);
  assert.equal('contentHash' in entry.systems, false);
  assert.deepEqual(entry.module, {
    id: 'my-mod',
    title: '',
    description: '',
    authors: [],
    version: '',
    url: '',
  });
  assert.deepEqual(entry.systemIds, []);
  assert.deepEqual(entry.packs, { good: { label: '', systemIds: [] } });
  assert.deepEqual(entry.emittedItemUuids, { 'essence:e': ['u'] });
  assert.deepEqual(entry.systems, {});
  assert.equal(entry.publishedAt, 42);

  for (const value of [undefined, null, 'x', 7, [], [{}]]) {
    assert.deepEqual(normalizePublicationRecords(value), {});
    assert.deepEqual(normalizeInstallationRecords(value), {});
  }
});

test('a valid Installation Record normalizes to its documented shape', () => {
  assert.deepEqual(normalizeInstallationRecords({ 'my-mod': validInstallation() }), {
    'my-mod': {
      moduleVersion: '1.2.0',
      declined: '1.1.0',
      entities: { components: ['c1'], essences: ['e1'], tools: [] },
      systems: {
        'sys-a': { status: 'installed', exportVersion: '1.0.3', installedAt: 1_700_000_000_000 },
      },
    },
  });
});

test('Installation Record fallbacks: an untrusted status or version reads as failed', () => {
  const records = normalizeInstallationRecords({
    'my-mod': {
      moduleVersion: 'v2',
      declined: 'later',
      entities: { components: 'c1', essences: [3, 'e1'] },
      systems: {
        'sys-a': { status: 'done', exportVersion: '1.0.0', installedAt: 'x' },
        'sys-b': { status: 'installed', exportVersion: '01.0.0' },
        'sys-c': { status: 'pending', exportVersion: '2.0.0', installedAt: NaN },
        'sys-d': null,
        ...JSON.parse('{"__proto__": {"status": "installed", "exportVersion": "1.0.0"}}'),
      },
    },
  });
  const entry = records['my-mod'];
  assert.equal(Object.getPrototypeOf(entry.systems), Object.prototype, 'no prototype is assigned');
  assert.equal('status' in entry.systems, false);
  const topLevel = normalizeInstallationRecords(
    JSON.parse(`{"__proto__": ${JSON.stringify(validInstallation())}}`)
  );
  assert.equal(Object.getPrototypeOf(topLevel), Object.prototype);
  assert.equal('moduleVersion' in topLevel, false);
  assert.equal(entry.moduleVersion, '');
  assert.equal(Object.hasOwn(entry, 'declined'), false);
  assert.deepEqual(entry.entities, { components: [], essences: ['e1'], tools: [] });
  assert.deepEqual(entry.systems, {
    'sys-a': { status: 'failed', exportVersion: '1.0.0', installedAt: 'x' },
    'sys-b': { status: 'failed', exportVersion: '', installedAt: null },
    'sys-c': { status: 'pending', exportVersion: '2.0.0', installedAt: null },
  });
  assert.deepEqual(normalizeInstallationRecords({ m: {} }), {
    m: { moduleVersion: '', entities: { components: [], essences: [], tools: [] }, systems: {} },
  });
});

test('field fallbacks: hash case, blank timestamps, module version and url trimming', () => {
  const published = normalizePublicationRecords({
    'my-mod': {
      ...validPublication(),
      module: { ...validPublication().module, version: 'v1.0.0', url: ' https://x.test ' },
      systems: {
        upper: { exportVersion: '1.0.0', contentHash: HASH.toUpperCase() },
        lower: { exportVersion: '1.0.0', contentHash: HASH },
      },
      publishedAt: '  ',
    },
  })['my-mod'];
  assert.equal(published.module.version, '');
  assert.equal(published.module.url, 'https://x.test');
  assert.deepEqual(Object.keys(published.systems), ['lower']);
  assert.equal(published.publishedAt, null);

  const installed = normalizeInstallationRecords({
    'my-mod': {
      ...validInstallation(),
      systems: { 'sys-a': { status: 'installed', exportVersion: '1.0.0', installedAt: ' ' } },
    },
  })['my-mod'];
  assert.equal(installed.systems['sys-a'].installedAt, null);
});

function settingsSeam(initial = {}) {
  const store = new Map(Object.entries(initial));
  const writes = [];
  return {
    store,
    writes,
    getSetting: (key) => store.get(key),
    setSetting: async (key, value) => {
      writes.push(key);
      store.set(key, value);
    },
  };
}

test('reads normalize the stored value under each setting key', () => {
  const seam = settingsSeam({
    [PUBLICATIONS_SETTING_KEY]: { 'my-mod': validPublication(), 'bad id': {} },
    [INSTALLED_PUBLICATIONS_SETTING_KEY]: { 'my-mod': validInstallation(), x: 'y' },
  });
  assert.deepEqual(Object.keys(readPublicationRecords(seam.getSetting)), ['my-mod']);
  assert.deepEqual(Object.keys(readInstallationRecords(seam.getSetting)), ['my-mod']);
  const throwing = () => {
    throw new Error('not registered');
  };
  assert.deepEqual(readPublicationRecords(throwing), {});
  assert.deepEqual(readInstallationRecords(throwing), {});
});

test('writes persist only the normalized value under each setting key', async () => {
  const seam = settingsSeam();
  const published = await writePublicationRecords(seam.setSetting, {
    'my-mod': validPublication(),
    constructor: validPublication(),
  });
  const installed = await writeInstallationRecords(seam.setSetting, {
    'my-mod': validInstallation(),
    'bad id': validInstallation(),
  });
  assert.deepEqual(seam.writes, [PUBLICATIONS_SETTING_KEY, INSTALLED_PUBLICATIONS_SETTING_KEY]);
  assert.deepEqual(seam.store.get(PUBLICATIONS_SETTING_KEY), published);
  assert.deepEqual(Object.keys(published), ['my-mod']);
  assert.deepEqual(seam.store.get(INSTALLED_PUBLICATIONS_SETTING_KEY), installed);
  assert.deepEqual(Object.keys(installed), ['my-mod']);
});
