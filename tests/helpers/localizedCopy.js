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

/** A `game.i18n` stand-in; missing keys come back unchanged so fallbacks stay observable. */
export function createKeyedI18n() {
  return {
    lang: 'en',
    has: isPresent,
    localize: (key) => (isPresent(key) ? token(key, undefined) : key),
    format: (key, data) => (isPresent(key) ? token(key, data) : key),
    getListFormatter: ({ style, type } = {}) => ({
      format: (items) => token(LIST_KEY, { items: [...items], style, type }),
    }),
  };
}

/** Merge the stand-in into `globalThis.game.i18n`, creating `game` when absent; returns a restore thunk. */
export function installKeyedI18n() {
  const created = !globalThis.game;
  if (created) Reflect.set(globalThis, 'game', {});
  const previous = globalThis.game.i18n;
  Reflect.set(globalThis.game, 'i18n', { ...previous, ...createKeyedI18n() });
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
