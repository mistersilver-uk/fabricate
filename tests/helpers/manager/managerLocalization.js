/**
 * The shipped `lang/en.json` strings, for the manager cases that assert on copy rather than on
 * behaviour.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { fill } from '../../../src/utils/fillPlaceholders.js';
import { createKeyedI18n, rendered } from '../localizedCopy.js';
import { repoRoot } from '../sourceScan.js';

// The mounted harness stubs `game.i18n.localize` as `(key) => key`, which makes the root's
// `text(key, fallback)` return the FALLBACK for everything.
const SHIPPED_LANG = JSON.parse(readFileSync(resolve(repoRoot, 'lang/en.json'), 'utf8'));

const identityLocalize = (key) => key;

function shippedString(key) {
  let node = SHIPPED_LANG;
  for (const part of key.split('.')) {
    if (node == null || typeof node !== 'object') return key;
    node = node[part];
  }
  return typeof node === 'string' ? node : key;
}

/** Fabricate's English for `key`, filled from `data`: what a tree mounted with no localizer draws. */
const englishOf = (key, data = {}) => fill(shippedString(key), data);

const MEMBERS = ['localize', 'format', 'has'];

/**
 * Set the given localizer members on `game.i18n`; returns a thunk that puts `localize`, `format`
 * and `has` back together, deleting a member that was absent.
 */
function swapI18n(members) {
  const { i18n } = globalThis.game;
  const previous = MEMBERS.map((name) => [name, Object.hasOwn(i18n, name), i18n[name]]);
  Object.assign(i18n, members);
  return () => {
    for (const [name, present, value] of previous) {
      if (present) i18n[name] = value;
      else delete i18n[name];
    }
  };
}

// Paired with the suite's `afterEach`, which restores the identity localizer whether the
// test passed or threw.
function useShippedLocalization() {
  return swapI18n({ localize: shippedString });
}

/** The keyed stand-in's `localize`, `format` and `has` swapped in together; returns the restore. */
function useKeyedLocalization(i18n = createKeyedI18n()) {
  return swapI18n({ localize: i18n.localize, format: i18n.format, has: i18n.has });
}

const PAGER = 'FABRICATE.Admin.Manager.Pagination';
const slots = (data) =>
  Object.fromEntries(Object.entries(data).map(([name, value]) => [name, String(value)]));
/** The shared pager's page line under slots-mode keyed copy. */
const pagerPage = (page, total) => rendered(`${PAGER}.PageOf`, slots({ page, total }));
/** The shared pager's range line under slots-mode keyed copy. */
const pagerRange = (first, last, total) =>
  rendered(`${PAGER}.Range`, slots({ first, last, total }));

export {
  englishOf,
  pagerPage,
  pagerRange,
  SHIPPED_LANG,
  identityLocalize,
  shippedString,
  swapI18n,
  useKeyedLocalization,
  useShippedLocalization,
};
