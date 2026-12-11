import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DOCUMENT_KINDS,
  isValidPackageId,
  packNameForSystem,
  planPackNames,
  slugifySystemId,
  stableDocumentId,
  typedKey,
} from '../../src/publishing/stableIds.js';

/** Computed by an independent reference of the delta's reduction (Python `hashlib` and `int`). */
const GOLDEN = [
  ['my-module', 'component', 'c1', 'd0UQiKINVFXhmFqX'],
  ['my-module', 'tool', 't1', 'bN7QeIvh2b2vD2zQ'],
  ['my-module', 'essence', 'e1', '3Ayj9QOhsCjx1ADC'],
  ['my-module', 'recipeItem', 'r1', 'FLNP5cqLawhWrpko'],
  ['my-module', 'item', 'Item.abc', 'vuqDFaSmmSCTwrRJ'],
  ['my-module', 'item', 'Compendium.world.pack.Item.xyz', 'wgsrnaWrXDg3yttz'],
  ['other', 'component', 'c1', '7BtyGkQVV0su5BeW'],
  ['my-module', 'item', 'Item.caf\u{E9}\u{4E2D}\u{1F9EA}', 'hy9VgwEsrBMiT3Rr'],
];

test('golden stable ids are pinned', () => {
  for (const [moduleId, kind, id, expected] of GOLDEN) {
    assert.equal(stableDocumentId(moduleId, kind, id), expected, `${moduleId} ${kind} ${id}`);
  }
});

test('an id is 16 base62 characters and varies with each input', () => {
  const ids = new Set();
  for (const kind of DOCUMENT_KINDS) ids.add(stableDocumentId('m', kind, 'same'));
  ids.add(stableDocumentId('n', 'item', 'same'));
  ids.add(stableDocumentId('m', 'item', 'other'));
  assert.equal(ids.size, DOCUMENT_KINDS.length + 2);
  for (const id of ids) assert.match(id, /^[A-Za-z0-9]{16}$/);
});

test('an invalid kind, module id or key throws, so no part can shift across the separator', () => {
  assert.throws(() => stableDocumentId('m', 'folder', 'x'));
  assert.throws(() => stableDocumentId('m', 'item:x', 'y'));
  assert.throws(() => stableDocumentId('m', 'item', ''));
  assert.throws(() => stableDocumentId('', 'item', 'x'));
  assert.throws(() => stableDocumentId('a\u{0}item:x', 'item', 'y'));
  assert.throws(() => stableDocumentId('con', 'item', 'x'));
});

test('typedKey joins kind and id', () => {
  assert.equal(typedKey('component', 'c1'), 'component:c1');
});

test('slugs lowercase, collapse runs and trim', () => {
  assert.equal(slugifySystemId('My_System  v2!'), 'my-system-v2');
  assert.equal(slugifySystemId('--A--'), 'a');
  assert.equal(slugifySystemId('%%%'), '');
  assert.equal(packNameForSystem('Alpha One'), 'alpha-one-items');
});

test('package ids follow the validateId pattern and exclude reserved names', () => {
  for (const ok of ['abc', 'A-b_9', 'alpha-items']) assert.ok(isValidPackageId(ok), ok);
  for (const bad of [
    '',
    'a b',
    'a.b',
    'a/b',
    'caf\u{E9}',
    'con',
    'NUL',
    'com1',
    'com0',
    'LPT0',
    'LPT9',
    42,
  ]) {
    assert.ok(!isValidPackageId(bad), String(bad));
  }
});

test('distinct systems get distinct pack names with no blockers', () => {
  const plan = planPackNames(['beta', 'alpha']);
  assert.deepEqual(plan.packNames, { alpha: 'alpha-items', beta: 'beta-items' });
  assert.deepEqual(plan.blockers, []);
});

test('case-only and punctuation collisions block', () => {
  const caseOnly = planPackNames(['Alpha', 'alpha', 'beta']);
  assert.deepEqual(caseOnly.blockers, [
    { code: 'packNameCollision', systemIds: ['Alpha', 'alpha'], packName: 'alpha-items' },
  ]);
  const punct = planPackNames(['a b', 'a-b']);
  assert.equal(punct.blockers[0].code, 'packNameCollision');
});

test('a shared slug and an empty slug block', () => {
  assert.deepEqual(planPackNames(['Shared']).blockers, [
    { code: 'sharedSlug', systemIds: ['Shared'] },
  ]);
  assert.deepEqual(planPackNames(['@@']).blockers, [{ code: 'emptySlug', systemIds: ['@@'] }]);
});

test('the plan does not depend on input order', () => {
  const ids = ['b', 'A', 'a', 'Shared', '%', 'c d', 'c-d'];
  const forward = planPackNames(ids);
  const reversed = planPackNames(ids.toReversed());
  assert.deepEqual(reversed, forward);
  assert.deepEqual(
    Object.keys(forward.packNames),
    Object.keys(forward.packNames).sort((a, b) => (a < b ? -1 : 1))
  );
});
