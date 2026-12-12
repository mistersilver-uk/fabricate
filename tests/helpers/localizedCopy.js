/**
 * Keyed localization for copy assertions: a stand-in `game.i18n` renders each present key as a
 * token (`⟦key⟧` or `⟦key {sorted JSON data}⟧`), so tests compare keys and data, never wording.
 */
import { fileURLToPath } from 'node:url';

import { createLangBackedI18n } from './langBackedI18n.js';

const { lookup } = createLangBackedI18n(fileURLToPath(new URL('../..', import.meta.url)));
const LIST_KEY = '#list';
const TOKEN = /⟦([^\s⟦⟧]+)(?: ([^⟦⟧]*))?⟧/g;

const isPresent = (key) => typeof lookup(key) === 'string';

function sortDeep(value) {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value === null || typeof value !== 'object') return value;
  if (Object.getPrototypeOf(value) !== Object.prototype) return String(value);
  return Object.fromEntries(
    Object.keys(value)
      .sort((a, b) => a.localeCompare(b))
      .map((name) => [name, sortDeep(value[name])])
  );
}

function token(key, data) {
  if (data == null || Object.keys(data).length === 0) return `⟦${key}⟧`;
  const json = JSON.stringify(sortDeep(data))
    .replaceAll('⟦', String.raw`\u27e6`)
    .replaceAll('⟧', String.raw`\u27e7`);
  return `⟦${key} ${json}⟧`;
}

/** The token a keyed localizer renders for a present key; a missing key throws. */
export function localized(key, data) {
  if (!isPresent(key)) {
    throw Object.assign(new Error(`Missing localization key: ${key}`), {
      code: 'ERR_MISSING_LOCALIZATION_KEY',
    });
  }
  return token(key, data);
}

const SLOT = /\{(\w+)\}/g;

function fillSlots(template, data) {
  return template.replaceAll(SLOT, (whole, name) =>
    data != null && Object.hasOwn(data, name) ? String(data[name]) : whole
  );
}

/** `⟦key {"slot":"{slot}"}⟧` for a key with slots, else `⟦key⟧`; slots sorted by name. */
function slotTemplate(key) {
  const names = [...new Set([...lookup(key).matchAll(SLOT)].map(([, name]) => name))];
  if (names.length === 0) return `⟦${key}⟧`;
  const body = names
    .toSorted((a, b) => a.localeCompare(b))
    .map((name) => `"${name}":"{${name}}"`)
    .join(',');
  return `⟦${key} {${body}}⟧`;
}

function assertPresent(key) {
  if (isPresent(key)) return;
  throw Object.assign(new Error(`Missing localization key: ${key}`), {
    code: 'ERR_MISSING_LOCALIZATION_KEY',
  });
}

/**
 * The text slots mode renders for `key` once `data` fills its slots; a missing key throws. Slot
 * values are strings, inserted as written (the way the product fills its own `{slot}`s), so a
 * nested token stays raw and is compared whole, never parsed with `localizedIn`.
 */
export function rendered(key, data) {
  assertPresent(key);
  return fillSlots(slotTemplate(key), data);
}

/** Whether `output` carries `key`'s token, whatever data filled it; a missing key throws. */
export function mentions(output, key) {
  assertPresent(key);
  const shown = String(output);
  return shown.includes(`⟦${key}⟧`) || shown.includes(`⟦${key} {`);
}

/**
 * A `game.i18n` stand-in; missing keys come back unchanged so fallbacks stay observable. With
 * `fillSlots`, `localize` keeps the key's `{slot}`s in its token and `format` fills them, for code
 * that localizes first and fills the slots itself; `rendered(key, data)` is the expected text.
 */
export function createKeyedI18n({ fillSlots: keepSlots = false } = {}) {
  const plain = {
    localize: (key) => (isPresent(key) ? token(key, undefined) : key),
    format: (key, data) => (isPresent(key) ? token(key, data) : key),
  };
  const slotted = {
    localize: (key) => (isPresent(key) ? slotTemplate(key) : key),
    format: (key, data) => (isPresent(key) ? fillSlots(slotTemplate(key), data) : key),
  };
  return {
    lang: 'en',
    has: isPresent,
    ...(keepSlots ? slotted : plain),
    getListFormatter: ({ style, type } = {}) => ({
      format: (items) => token(LIST_KEY, { items: [...items], style, type }),
    }),
  };
}

/** Merge the stand-in into `globalThis.game.i18n`, creating `game` when absent; returns a restore thunk. */
export function installKeyedI18n(options) {
  const created = !globalThis.game;
  if (created) Reflect.set(globalThis, 'game', {});
  const previous = globalThis.game.i18n;
  Reflect.set(globalThis.game, 'i18n', { ...previous, ...createKeyedI18n(options) });
  return () => {
    if (created) Reflect.deleteProperty(globalThis, 'game');
    else Reflect.set(globalThis.game, 'i18n', previous);
  };
}

/** Every top-level token in rendered text as `{ key, data }`, in order. */
export function localizedIn(text) {
  return [...String(text).matchAll(TOKEN)].map(([, key, json]) => ({
    key,
    data: json === undefined ? undefined : JSON.parse(json),
  }));
}

const compactUnit = (unit, count) =>
  rendered(`FABRICATE.App.Journal.Duration.Compact${unit}`, { count: String(count) });

function composeHms(unitCopy, hours, minutes, seconds) {
  return [
    hours > 0 && unitCopy('Hour', hours),
    (minutes > 0 || hours > 0) && unitCopy('Minute', minutes),
    unitCopy('Second', seconds),
  ]
    .filter(Boolean)
    .join(' ');
}

/** The compact `1h 27m 42s` countdown as the product composes it, in slots mode (`rendered`). */
export const hms = (hours, minutes, seconds) => composeHms(compactUnit, hours, minutes, seconds);

/** The same countdown in plain keyed mode (`localized`), where counts stay numbers. */
export const hmsLocalized = (hours, minutes, seconds) =>
  composeHms(
    (unit, count) => localized(`FABRICATE.App.Journal.Duration.Compact${unit}`, { count }),
    hours,
    minutes,
    seconds
  );
