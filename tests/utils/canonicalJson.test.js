/** `canonicalJson` is independent of object key order and nothing else. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { canonicalJson, compareCodePoints } from '../../src/utils/canonicalJson.js';

test('nested object key order does not change the serialization', () => {
  const left = { b: 1, a: { d: [1, { y: 2, x: 1 }], c: 'v' } };
  const right = { a: { c: 'v', d: [1, { x: 1, y: 2 }] }, b: 1 };
  assert.equal(canonicalJson(left), canonicalJson(right));
  assert.equal(canonicalJson(left), '{"a":{"c":"v","d":[1,{"x":1,"y":2}]},"b":1}');
});

test('array order is significant', () => {
  assert.notEqual(canonicalJson([1, 2]), canonicalJson([2, 1]));
  assert.notEqual(canonicalJson({ a: ['x', 'y'] }), canonicalJson({ a: ['y', 'x'] }));
});

test('undefined and null serialize alike', () => {
  assert.equal(canonicalJson(undefined), 'null');
  assert.equal(canonicalJson({ a: undefined }), canonicalJson({ a: null }));
  assert.equal(canonicalJson([undefined]), canonicalJson([null]));
});

test('keys sort by code point, not by locale', () => {
  assert.equal(canonicalJson({ a: 1, é: 2, Z: 3, z: 4 }), '{"Z":3,"a":1,"z":4,"é":2}');
  assert.deepEqual(['é', 'a', 'z', 'Z'].sort(compareCodePoints), ['Z', 'a', 'z', 'é']);
  assert.equal(compareCodePoints('a', 'a'), 0);
});
