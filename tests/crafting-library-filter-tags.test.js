import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  NO_LIBRARY_FILTERS,
  activeFilterTags,
  filterLibrary,
  filterSuggestions,
  libraryFilterCount,
  withoutFilter,
} from '../src/ui/model/craftingLibraryFilters.js';

const row = (id, fields = {}) => ({
  id,
  name: id,
  systemId: 'alchemy',
  systemName: 'Alchemy',
  category: 'potions',
  browseStatus: 'missingMaterials',
  requirementGap: null,
  redaction: { redacted: false, hiddenFields: [] },
  durationMinutes: 0,
  ...fields,
});

const ROWS = [
  row('antitoxin', { browseStatus: 'available', durationMinutes: 20 }),
  row('barkskin', { requirementGap: { almost: true }, durationMinutes: 45 }),
  row('cordial', { systemId: 'cooking', browseStatus: 'available' }),
  row('ward', { redaction: { redacted: true, hiddenFields: [] }, browseStatus: 'available' }),
];
const filters = (patch) => ({ ...NO_LIBRARY_FILTERS, ...patch });

describe('activeFilterTags', () => {
  it('is empty with nothing ticked', () => {
    assert.deepEqual(activeFilterTags(NO_LIBRARY_FILTERS), []);
  });

  it('gives one tag per value, with neighbouring time bands as one tag', () => {
    const tags = activeFilterTags(
      filters({ show: ['favourites', 'craftable'], systemId: 'alchemy', times: ['0', '30', '240'] })
    );
    assert.deepEqual(
      tags.map((tag) => tag.kind),
      ['show', 'show', 'system', 'time', 'time']
    );
    assert.deepEqual(tags.at(-2).ids, ['0', '30']);
    assert.deepEqual(tags[0].id, 'craftable');
  });

  it('tags the system and the category beside the rest, in the order the filters read', () => {
    const tags = activeFilterTags(
      filters({
        show: ['craftable'],
        systemId: 'alchemy',
        categories: ['alchemy/potions', 'alchemy/oils'],
        times: ['0', '120'],
      })
    );
    assert.deepEqual(
      tags.map((tag) => tag.kind),
      ['show', 'system', 'category', 'category', 'time', 'time'],
      'two separate time runs are two tags'
    );
    assert.equal(libraryFilterCount(filters({ systemId: 'alchemy', times: ['0', '120'] })), 3);
  });
});

describe('withoutFilter', () => {
  it('takes off exactly the named value', () => {
    const all = filters({
      search: 'a',
      show: ['craftable', 'favourites'],
      systemId: 'alchemy',
      categories: ['alchemy/potions', 'alchemy/oils'],
      times: ['0', '30', '240'],
    });
    assert.deepEqual(withoutFilter(all, { kind: 'search' }).search, '');
    assert.deepEqual(withoutFilter(all, { kind: 'show', id: 'craftable' }).show, ['favourites']);
    assert.deepEqual(withoutFilter(all, { kind: 'ready' }).show, ['favourites']);
    assert.equal(withoutFilter(all, { kind: 'system' }).systemId, null);
    assert.deepEqual(withoutFilter(all, { kind: 'system' }).categories, [], 'its ticks go with it');
    assert.deepEqual(withoutFilter(all, { kind: 'category', ids: ['alchemy/oils'] }).categories, [
      'alchemy/potions',
    ]);
    assert.deepEqual(withoutFilter(all, { kind: 'time', ids: ['0', '30'] }).times, ['240']);
    assert.deepEqual(all.show, ['craftable', 'favourites']);
  });
});

describe('filterSuggestions', () => {
  it('counts what the list would hold without each narrowing, and drops those that help nothing', () => {
    const all = filters({ search: 'cordial', show: ['craftable'], systemId: 'alchemy' });
    const suggestions = filterSuggestions(ROWS, all, []);
    assert.deepEqual(
      suggestions.map((entry) => entry.tag.kind),
      ['search', 'system']
    );
    for (const { tag, count } of suggestions) {
      assert.equal(count, filterLibrary(ROWS, withoutFilter(all, tag), []).length);
    }
  });

  it('has none when nothing listed is left to bring back', () => {
    assert.deepEqual(filterSuggestions([], filters({ search: 'x' }), []), []);
  });

  it('never counts a redacted recipe as craftable or almost', () => {
    const found = filterSuggestions(ROWS, filters({ search: 'ward', show: ['craftable'] }), []);
    assert.deepEqual(
      found.map(({ tag, count }) => [tag.kind, count]),
      [
        ['search', 2],
        ['ready', 1],
      ]
    );
  });

  it('offers one suggestion that takes every time band off, however many runs are ticked', () => {
    const rows = [row('slow', { durationMinutes: 600 }), row('quick', { durationMinutes: 0 })];
    const found = filterSuggestions(rows, filters({ times: ['0', '240'] }), []);
    assert.deepEqual(
      found.map(({ tag, count }) => [tag.kind, count]),
      [['time', 2]]
    );
    assert.deepEqual(withoutFilter(filters({ times: ['0', '240'] }), found[0].tag).times, []);
  });

  it('offers at most four, though more narrowings would each bring a recipe back', () => {
    const base = {
      id: 'x',
      name: 'abc',
      systemId: 'alchemy',
      category: 'potions',
      categoryParent: '',
      browseStatus: 'available',
      durationMinutes: 0,
    };
    // Each recipe fails exactly one narrowing, so removing that one alone lists it.
    const rows = [
      row('no-search', { ...base, name: 'zzz' }),
      row('no-ready', { ...base, browseStatus: 'missingMaterials' }),
      row('no-system', { ...base, systemId: 'cooking' }),
      row('no-category', { ...base, category: 'oils' }),
      row('no-time', { ...base, durationMinutes: 600 }),
      row('no-favourite', base),
    ].map((entry) => ({ ...entry, name: entry.name === 'abc' ? `abc ${entry.id}` : entry.name }));
    const all = filters({
      search: 'abc',
      show: ['craftable', 'favourites'],
      systemId: 'alchemy',
      categories: ['alchemy/potions'],
      times: ['0'],
    });
    const favourites = rows.filter((entry) => entry.id !== 'no-favourite').map((entry) => entry.id);
    const kinds = ['search', 'ready', 'show', 'system', 'category', 'time'].filter((kind) => {
      const ids = kind === 'category' ? ['alchemy/potions'] : ['0'];
      const tag = kind === 'show' ? { kind, id: 'favourites' } : { kind, ids };
      return filterLibrary(rows, withoutFilter(all, tag), favourites).length > 0;
    });
    assert.equal(kinds.length, 6, 'the fixture really holds six separate narrowings');
    assert.equal(filterSuggestions(rows, all, favourites).length, 4);
  });
});
