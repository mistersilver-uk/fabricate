import assert from 'node:assert/strict';
import { test } from 'node:test';

import { compareStrings } from '../../src/publishing/codePointOrder.js';
import {
  parseNedbPack,
  serializeNedbPack,
  validatePackDocuments,
} from '../../src/publishing/nedbPack.js';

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
