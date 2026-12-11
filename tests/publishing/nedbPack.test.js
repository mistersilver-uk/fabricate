import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  nedbIllegalKeyPath,
  parseNedbPack,
  serializeNedbPack,
  validatePackDocuments,
} from '../../src/publishing/nedbPack.js';
import { compareCodePoints as compareStrings } from '../../src/utils/canonicalJson.js';

const doc = (id, extra = {}) => ({ _id: id, name: `n-${id}`, ...extra });

test('one valid JSON document per line, ordered by _id, with a single trailing newline', () => {
  const documents = [
    doc('bbbbbbbbbbbbbbbb', { system: { description: { value: 'two\nlines' } } }),
    doc('AAAAAAAAAAAAAAAA'),
    doc('aaaaaaaaaaaaaaaa'),
  ];
  const text = serializeNedbPack(documents);
  assert.ok(text.endsWith('}\n'));
  assert.ok(!text.endsWith('\n\n'));
  const lines = text.slice(0, -1).split('\n');
  assert.equal(lines.length, documents.length);
  const parsed = lines.map((line) => JSON.parse(line));
  assert.deepEqual(
    parsed.map(({ _id }) => _id),
    ['AAAAAAAAAAAAAAAA', 'aaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbb']
  );
  assert.deepEqual(parseNedbPack(text), parsed);
  assert.equal(parsed[2].system.description.value, documents[0].system.description.value);
});

test('an empty pack is an empty file', () => {
  assert.equal(serializeNedbPack([]), '');
  assert.deepEqual(parseNedbPack(''), []);
});

test('input order does not change the file', () => {
  const documents = [doc('CCCCCCCCCCCCCCCC'), doc('AAAAAAAAAAAAAAAA'), doc('BBBBBBBBBBBBBBBB')];
  assert.equal(serializeNedbPack(documents), serializeNedbPack(documents.toReversed()));
});

test('valid documents raise no issue', () => {
  const documents = [
    doc('AAAAAAAAAAAAAAAA', {
      effects: [{ _id: 'EEEEEEEEEEEEEEE1' }, { _id: 'EEEEEEEEEEEEEEE2' }],
    }),
    doc('BBBBBBBBBBBBBBBB', { effects: [{ _id: 'EEEEEEEEEEEEEEE1' }] }),
  ];
  assert.deepEqual(validatePackDocuments(documents), []);
});

test('invalid and duplicate ids are reported on documents and embedded documents', () => {
  const issues = validatePackDocuments([
    doc('AAAAAAAAAAAAAAAA', { effects: [{ _id: 'short' }, { _id: 'EEEEEEEEEEEEEEE1' }] }),
    doc('AAAAAAAAAAAAAAAA'),
    doc('not-valid-id-xx!'),
    doc('BBBBBBBBBBBBBBBB', {
      effects: [{ _id: 'EEEEEEEEEEEEEEE1' }, { _id: 'EEEEEEEEEEEEEEE1' }],
    }),
  ]);
  const summary = issues.map(({ code, documentId, path }) => `${code}:${documentId}:${path}`);
  assert.deepEqual(summary.toSorted(compareStrings), [
    'duplicateId:AAAAAAAAAAAAAAAA:_id',
    'duplicateId:BBBBBBBBBBBBBBBB:effects.1._id',
    'invalidId:AAAAAAAAAAAAAAAA:effects.0._id',
    'invalidId:not-valid-id-xx!:_id',
  ]);
});

test('separators the V14 reader splits on are escaped and still round-trip', () => {
  const name = 'a\u{2028}b\u{2029}c\u{85}d';
  const text = serializeNedbPack([doc('AAAAAAAAAAAAAAAA', { name })]);
  assert.ok(!/[\u{85}\u{2028}\u{2029}]/u.test(text));
  assert.equal(text.split('\n').length, 2);
  assert.equal(parseNedbPack(text)[0].name, name);
});

test('lines are canonical JSON, so key order does not change them', () => {
  const ordered = { _id: 'AAAAAAAAAAAAAAAA', a: 1, b: { c: 2, d: [{ e: 3, f: 4 }] } };
  const reordered = { b: { d: [{ f: 4, e: 3 }], c: 2 }, a: 1, _id: 'AAAAAAAAAAAAAAAA' };
  assert.equal(serializeNedbPack([reordered]), serializeNedbPack([ordered]));
});

test('keys NeDB refuses are found at any depth', () => {
  assert.equal(nedbIllegalKeyPath(doc('AAAAAAAAAAAAAAAA', { flags: { m: { ok: 1 } } })), null);
  assert.equal(nedbIllegalKeyPath({ flags: { m: { 'a.b': 1 } } }), 'flags.m.a.b');
  assert.equal(
    nedbIllegalKeyPath({ effects: [{ changes: { $set: 1 } }] }),
    'effects.0.changes.$set'
  );
});
