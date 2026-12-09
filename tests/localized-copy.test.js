import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  createKeyedI18n,
  installKeyedI18n,
  localized,
  localizedIn,
  mentions,
  rendered,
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
  const listed = createKeyedI18n()
    .getListFormatter({ style: 'long', type: 'conjunction' })
    .format(items);
  assert.deepEqual(localizedIn(listed), [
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

const slotKey = entries.find(([, value]) => /^[^{}]*\{(\w+)\}[^{}]*$/.test(value))[0];
const [, slotName] = /\{(\w+)\}/.exec(entries.find(([key]) => key === slotKey)[1]);

test('slots mode keeps a key’s slots in localize and fills them in format', () => {
  const i18n = createKeyedI18n({ fillSlots: true });
  assert.equal(i18n.localize(plainKey), `⟦${plainKey}⟧`);
  assert.equal(i18n.localize(slotKey), `⟦${slotKey} {"${slotName}":"{${slotName}}"}⟧`);
  assert.equal(i18n.format(slotKey, { [slotName]: 'A' }), rendered(slotKey, { [slotName]: 'A' }));
  assert.notEqual(
    i18n.format(slotKey, { [slotName]: 'A' }),
    i18n.format(slotKey, { [slotName]: 'B' })
  );
  assert.equal(i18n.format(absentKey, { n: 1 }), absentKey);
});

test('rendered fills slots with strings, leaves an unfilled slot visible and throws on a missing key', () => {
  assert.equal(rendered(plainKey), `⟦${plainKey}⟧`);
  assert.equal(rendered(slotKey, { [slotName]: 3 }), `⟦${slotKey} {"${slotName}":"3"}⟧`);
  assert.equal(rendered(slotKey, {}), `⟦${slotKey} {"${slotName}":"{${slotName}}"}⟧`);
  assert.throws(() => rendered(absentKey), { code: 'ERR_MISSING_LOCALIZATION_KEY' });
});

test('mentions finds a key’s token with or without data and throws on a missing key', () => {
  assert.ok(mentions(rendered(plainKey), plainKey));
  assert.ok(mentions(`x ${rendered(slotKey, { [slotName]: 'A' })} y`, slotKey));
  assert.ok(mentions(localized(slotKey, { [slotName]: 'A' }), slotKey));
  assert.ok(!mentions(rendered(plainKey), slotKey));
  assert.throws(() => mentions('anything', absentKey), { code: 'ERR_MISSING_LOCALIZATION_KEY' });
});

test('install in slots mode restores localize, format and has together', () => {
  const previous = globalThis.game;
  const original = { localize: () => 'old', format: () => 'old', has: () => false };
  Reflect.set(globalThis, 'game', { i18n: original });
  try {
    const restore = installKeyedI18n({ fillSlots: true });
    const { i18n } = globalThis.game;
    assert.equal(i18n.localize(slotKey), `⟦${slotKey} {"${slotName}":"{${slotName}}"}⟧`);
    assert.ok(i18n.has(plainKey));
    restore();
    assert.equal(globalThis.game.i18n, original);
    assert.equal(globalThis.game.i18n.localize(plainKey), 'old');
    assert.equal(globalThis.game.i18n.has(plainKey), false);
  } finally {
    Reflect.set(globalThis, 'game', previous);
  }
});
