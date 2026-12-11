import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { test } from 'node:test';

import { sha256Bytes, sha256Hex } from '../../src/publishing/sha256.js';

/** FIPS 180-4 and NIST CAVS known answers. */
const KNOWN_ANSWERS = [
  ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
  ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
  [
    'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
    '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
  ],
  [
    'abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu',
    'cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1',
  ],
  ['a'.repeat(1_000_000), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0'],
];

test('known answers hold with globalThis.crypto removed', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
  try {
    assert.equal(globalThis.crypto, undefined);
    for (const [message, hex] of KNOWN_ANSWERS) assert.equal(sha256Hex(message), hex);
  } finally {
    if (original) Object.defineProperty(globalThis, 'crypto', original);
    else delete globalThis.crypto;
  }
});

test('padding boundaries agree with the platform digest', () => {
  for (const length of [0, 1, 54, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000]) {
    const bytes = randomBytes(length);
    const expected = createHash('sha256').update(bytes).digest('hex');
    assert.equal(sha256Hex(bytes), expected, `length ${length}`);
  }
});

test('a string is hashed as UTF-8 and the byte form is 32 bytes', () => {
  const text = 'crafting \u{E9}\u{4E2D}\u{1F9EA}';
  assert.equal(sha256Hex(text), createHash('sha256').update(text, 'utf8').digest('hex'));
  const digest = sha256Bytes(text);
  assert.equal(digest.length, 32);
  assert.ok(digest instanceof Uint8Array);
});
