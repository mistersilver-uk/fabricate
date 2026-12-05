import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  createKeyedI18n,
  installKeyedI18n,
  localized,
  localizedIn,
} from './helpers/localizedCopy.js';

const en = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));

function flatten(node, prefix = '') {
  return Object.entries(node).flatMap(([name, value]) =>
    typeof value === 'string' ? [[`${prefix}${name}`, value]] : flatten(value, `${prefix}${name}.`)
  );
}

const entries = flatten(en);
const plainKey = entries.find(([, value]) => !/\{\w+\}/.test(value))[0];
const placeholderKey = entries.find(([, value]) => /\{\w+\}/.test(value))[0];
const namespaceKey = Object.keys(en).find((name) => typeof en[name] === 'object');
const absentKey = 'no.such.key';

test('a present key renders with and without data', () => {
  const i18n = createKeyedI18n();
  assert.equal(i18n.localize(plainKey), localized(plainKey));
  assert.equal(i18n.format(placeholderKey, { n: 2 }), localized(placeholderKey, { n: 2 }));
  assert.notEqual(localized(placeholderKey, { n: 2 }), localized(placeholderKey, { n: 3 }));
  assert.ok(i18n.has(plainKey));
});

test('empty and undefined data equal no data', () => {
  const i18n = createKeyedI18n();
  assert.equal(i18n.format(plainKey, {}), localized(plainKey));
  assert.equal(i18n.format(plainKey), localized(plainKey));
});

test('localize ignores a data argument', () => {
  assert.equal(createKeyedI18n().localize(placeholderKey, { n: 2 }), localized(placeholderKey));
});

test('missing and namespace keys come back unchanged and make localized throw', () => {
  const i18n = createKeyedI18n();
  for (const key of [absentKey, namespaceKey]) {
    assert.equal(i18n.localize(key), key);
    assert.equal(i18n.format(key, { n: 1 }), key);
    assert.ok(!i18n.has(key));
    assert.throws(() => localized(key), { code: 'ERR_MISSING_LOCALIZATION_KEY' });
  }
});

test('deep argument order does not change the token', () => {
  assert.equal(
    localized(placeholderKey, { a: 1, b: { x: 1, y: [{ q: 1, p: 2 }] } }),
    localized(placeholderKey, { b: { y: [{ p: 2, q: 1 }], x: 1 }, a: 1 })
  );
});

test('nested tokens round-trip through localizedIn', () => {
  const inner = localized(plainKey);
  const outer = localized(placeholderKey, { label: inner });
  assert.deepEqual(localizedIn(`${outer} ${inner}`), [
    { key: placeholderKey, data: { label: inner } },
    { key: plainKey, data: undefined },
  ]);
});

test('list formatting renders the items and options', () => {
  const items = [localized(plainKey), localized(placeholderKey)];
  const rendered = createKeyedI18n()
    .getListFormatter({ style: 'long', type: 'conjunction' })
    .format(items);
  assert.deepEqual(localizedIn(rendered), [
    { key: '#list', data: { items, style: 'long', type: 'conjunction' } },
  ]);
});

test('install merges into an existing game and restores it', () => {
  const previous = globalThis.game;
  const original = { marker: true };
  Reflect.set(globalThis, 'game', { i18n: original });
  try {
    const restore = installKeyedI18n();
    assert.equal(globalThis.game.i18n.localize(plainKey), localized(plainKey));
    assert.equal(globalThis.game.i18n.marker, true);
    restore();
    assert.equal(globalThis.game.i18n, original);
  } finally {
    Reflect.set(globalThis, 'game', previous);
  }
});

test('install creates game when absent and removes it on restore', () => {
  const previous = globalThis.game;
  Reflect.deleteProperty(globalThis, 'game');
  try {
    const restore = installKeyedI18n();
    assert.equal(globalThis.game.i18n.format(plainKey), localized(plainKey));
    restore();
    assert.ok(!('game' in globalThis));
  } finally {
    if (previous !== undefined) Reflect.set(globalThis, 'game', previous);
  }
});
