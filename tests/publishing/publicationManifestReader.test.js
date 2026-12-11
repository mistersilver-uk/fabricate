/**
 * The Publication Manifest reader: each `validatePublicationManifest` outcome, and the fetch's
 * `unreadable` answers, the timeout included.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  fetchPublicationManifest,
  validatePublicationManifest,
} from '../../src/publishing/publicationManifestReader.js';

import { manifestOf, packDocument, shippedSystem } from './publicationInstallerHarness.js';

const valid = () => manifestOf('moda', [shippedSystem('sys-a'), shippedSystem('sys-b')]);
const DOC_ID = 'modaDocxxxxxxxxx';

/** Each case edits a valid manifest of `moda` into one `validatePublicationManifest` outcome. */
const cases = [
  ['a non-object', () => 'publication', 'invalidManifest'],
  ['an array', () => [], 'invalidManifest'],
  ['format version 2', (m) => ({ ...m, formatVersion: 2 }), 'unsupportedFormat'],
  ['a string format version', (m) => ({ ...m, formatVersion: '1' }), 'unsupportedFormat'],
  ['another module id', (m) => ({ ...m, moduleId: 'modb' }), 'invalidManifest'],
  ['systems not an array', (m) => ({ ...m, systems: {} }), 'invalidManifest'],
  [
    'an empty system id',
    (m) => ({ ...m, systems: [{ ...shippedSystem('x'), systemId: '' }] }),
    'invalidManifest',
  ],
  [
    'an Export Version that is not MAJOR.MINOR.PATCH',
    (m) => ({ ...m, systems: [shippedSystem('sys-a', '1.0')] }),
    'invalidManifest',
  ],
  [
    'a payload that is not an object',
    (m) => ({ ...m, systems: [{ ...shippedSystem('sys-a'), payload: [] }] }),
    'invalidManifest',
  ],
  [
    'a payload system id that differs from systemId',
    (m) => ({ ...m, systems: [{ ...shippedSystem('sys-b'), systemId: 'sys-a' }] }),
    'invalidManifest',
  ],
  [
    'a duplicate system id',
    (m) => ({ ...m, systems: [shippedSystem('sys-a'), shippedSystem('sys-a')] }),
    'invalidManifest',
  ],
  ['items not an object', (m) => ({ ...m, items: [] }), 'invalidManifest'],
  [
    'a pack name outside the pattern',
    (m) => ({ ...m, items: { 'bad pack': [packDocument(DOC_ID)] } }),
    'invalidManifest',
  ],
  ['a pack that is not a list', (m) => ({ ...m, items: { pack: {} } }), 'invalidManifest'],
  [
    'a document id outside the NeDB shape',
    (m) => ({ ...m, items: { pack: [packDocument('short')] } }),
    'invalidManifest',
  ],
  [
    'a duplicate document id within a pack',
    (m) => ({ ...m, items: { pack: [packDocument(DOC_ID), packDocument(DOC_ID)] } }),
    'invalidManifest',
  ],
];

for (const [label, edit, outcome] of cases) {
  test(`a manifest with ${label} is ${outcome}`, () => {
    assert.deepEqual(validatePublicationManifest(edit(valid()), 'moda'), { outcome });
  });
}

test('a valid manifest answers itself, the same id in two packs included', () => {
  const manifest = {
    ...valid(),
    items: { one: [packDocument(DOC_ID)], two: [packDocument(DOC_ID)] },
  };
  assert.deepEqual(validatePublicationManifest(manifest, 'moda'), { manifest });
});

const route = (path) => `/${path}`;

test('a not-ok response, a throw or an unparsable body is unreadable', async () => {
  const fetches = [
    async () => ({ ok: false }),
    async () => {
      throw new TypeError('offline');
    },
    async () => ({
      ok: true,
      json: async () => {
        throw new SyntaxError('bad json');
      },
    }),
  ];
  for (const fetch of fetches) {
    assert.deepEqual(
      await fetchPublicationManifest(
        { fetch, route },
        { moduleId: 'moda', publication: 'publication.json' }
      ),
      { outcome: 'unreadable' }
    );
  }
});

test('a read that never answers is aborted and unreadable after the timeout', async () => {
  let signal = null;
  const fetch = (_url, init) => {
    signal = init.signal;
    return new Promise(() => {});
  };
  const answer = await fetchPublicationManifest(
    { fetch, route, timeoutMs: 5 },
    { moduleId: 'moda', publication: 'publication.json' }
  );
  assert.deepEqual(answer, { outcome: 'unreadable' });
  assert.equal(signal.aborted, true);
});
