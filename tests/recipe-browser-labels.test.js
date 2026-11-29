/** The Recipes library's copy module (issue 3046): sort and chip labels, the setup notice. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  filterChipLabel,
  iterativeSetupNotice,
  sortLabelOf,
} from '../src/ui/svelte/apps/manager/recipes/recipeBrowserLabels.js';

const text = (key, fallback) => fallback;
const format = (key, fallback, values) =>
  fallback.replace(/\{(\w+)\}/g, (_, name) => String(values[name]));

describe('recipeBrowserLabels', () => {
  it('names a sort key, and an unknown one as Name', () => {
    assert.equal(sortLabelOf('attention', text), 'Needs attention');
    assert.equal(sortLabelOf('results', text), 'Results');
    assert.equal(sortLabelOf('nonsense', text), 'Name');
  });

  it('labels a chip, and names a category chip through the caller', () => {
    const category = (value) => `<${value}>`;
    assert.equal(filterChipLabel({ id: 'status', value: 'off' }, format, category), 'Status: off');
    assert.equal(
      filterChipLabel({ id: 'lock', value: 'locked' }, format, category),
      'Lock: locked'
    );
    assert.equal(filterChipLabel({ id: 'search', value: 'ore' }, format, category), 'Search: ore');
    assert.equal(
      filterChipLabel({ id: 'category', value: 'smith' }, format, category),
      'Category: <smith>'
    );
  });

  it('draws no setup notice for a count that is not a positive number', () => {
    for (const count of [0, -1, Number.NaN, undefined, null]) {
      assert.equal(iterativeSetupNotice(count, text, format), null, `count ${String(count)}`);
    }
  });

  it('words one recipe in the singular, and every other count in the plural', () => {
    assert.equal(iterativeSetupNotice(1, text, format).title, '1 recipe needs iterative setup.');
    assert.equal(iterativeSetupNotice(2, text, format).title, '2 recipes need iterative setup.');
    assert.equal(
      iterativeSetupNotice(1, text, format).detail,
      iterativeSetupNotice(7, text, format).detail
    );
  });

  // Foundry shows lang/en.json, the tests above show the in-code fallbacks: they must read alike.
  it('reads the same copy from lang/en.json as from its in-code fallbacks', () => {
    const lang = JSON.parse(readFileSync(resolve(import.meta.dirname, '../lang/en.json'), 'utf8'));
    const lookup = (key) => key.split('.').reduce((node, part) => node?.[part], lang);
    const fromLang = (key, fallback) => {
      assert.equal(typeof lookup(key), 'string', `${key} is in lang/en.json`);
      return lookup(key);
    };
    const formatLang = (key, fallback, values) =>
      fromLang(key, fallback).replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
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
