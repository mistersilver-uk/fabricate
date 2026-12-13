/** The Recipes library's copy module: sort and chip labels, the setup notice. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import {
  filterChipLabel,
  iterativeSetupNotice,
  sortLabelOf,
} from '../src/ui/svelte/apps/manager/recipes/recipeBrowserLabels.js';

import { localized } from './helpers/localizedCopy.js';

const text = (key, fallback) => fallback;
const format = (key, fallback, values) =>
  fallback.replaceAll(/\{(\w+)\}/g, (_, name) => String(values[name]));
const keyedText = (key) => localized(key);
const keyedFormat = (key, _fallback, values) => localized(key, values);
const R = 'FABRICATE.Admin.Manager.Recipe';

describe('recipeBrowserLabels', () => {
  it('names a sort key, and an unknown one as Name', () => {
    assert.equal(sortLabelOf('attention', keyedText), localized(`${R}.SortAttention`));
    assert.equal(sortLabelOf('results', keyedText), localized(`${R}.SortResults`));
    assert.equal(sortLabelOf('nonsense', keyedText), localized(`${R}.SortName`));
  });

  it('labels a chip, and names a category chip through the caller', () => {
    const category = (value) => `<${value}>`;
    const chip = (id, value) => filterChipLabel({ id, value }, keyedFormat, category);
    assert.equal(chip('status', 'off'), localized(`${R}.ChipStatus`, { value: 'off' }));
    assert.equal(chip('lock', 'locked'), localized(`${R}.ChipLock`, { value: 'locked' }));
    assert.equal(chip('search', 'ore'), localized(`${R}.ChipSearch`, { value: 'ore' }));
    assert.equal(chip('category', 'smith'), localized(`${R}.ChipCategory`, { value: '<smith>' }));
  });

  it('draws no setup notice for a count that is not a positive number', () => {
    for (const count of [0, -1, NaN, undefined, null]) {
      assert.equal(iterativeSetupNotice(count, text, format), null, `count ${String(count)}`);
    }
  });

  it('words one recipe in the singular, and every other count in the plural', () => {
    const notice = (count) => iterativeSetupNotice(count, keyedText, keyedFormat);
    assert.equal(notice(1).title, localized(`${R}.SetupNoticeOne`));
    assert.equal(notice(2).title, localized(`${R}.SetupNoticeMany`, { count: 2 }));
    assert.equal(notice(1).detail, localized(`${R}.SetupNoticeDetail`));
    assert.equal(notice(7).detail, notice(1).detail);
  });

  // Foundry shows lang/en.json, the tests above show the in-code fallbacks: they must read alike.
  it('reads the same copy from lang/en.json as from its in-code fallbacks', () => {
    const lang = JSON.parse(readFileSync(resolve(import.meta.dirname, '../lang/en.json'), 'utf8'));
    const lookup = (key) => key.split('.').reduce((node, part) => node?.[part], lang);
    const fromLang = (key) => {
      assert.equal(typeof lookup(key), 'string', `${key} is in lang/en.json`);
      return lookup(key);
    };
    const formatLang = (key, _fallback, values) =>
      fromLang(key).replaceAll(/\{(\w+)\}/g, (_, name) => String(values[name]));
    const category = (value) => value;

    for (const key of ['name', 'attention', 'ingredients', 'results']) {
      assert.equal(sortLabelOf(key, fromLang), sortLabelOf(key, text), `sort ${key}`);
    }
    for (const id of ['status', 'lock', 'category', 'search']) {
      const chip = { id, value: 'v' };
      assert.equal(
        filterChipLabel(chip, formatLang, category),
        filterChipLabel(chip, format, category),
        `chip ${id}`
      );
    }
    for (const count of [1, 4]) {
      assert.deepEqual(
        iterativeSetupNotice(count, fromLang, formatLang),
        iterativeSetupNotice(count, text, format),
        `notice for ${count}`
      );
    }
  });
});
