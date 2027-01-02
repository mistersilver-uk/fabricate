import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  NO_LIBRARY_FILTERS,
  activeFilterTags,
  filterLibrary,
  filterSuggestions,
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

  it('leaves the system out on request', () => {
    const tags = activeFilterTags(filters({ systemId: 'alchemy' }), { withSystem: false });
    assert.equal(tags.length, 0);
  });
});

describe('withoutFilter', () => {
  it('takes off exactly the named value', () => {
    const all = filters({
      search: 'a',
      show: ['craftable', 'favourites'],
      systemId: 'alchemy',
      category: 'potions',
      times: ['0', '30', '240'],
    });
    assert.deepEqual(withoutFilter(all, { kind: 'search' }).search, '');
    assert.deepEqual(withoutFilter(all, { kind: 'show', id: 'craftable' }).show, ['favourites']);
    assert.deepEqual(withoutFilter(all, { kind: 'ready' }).show, ['favourites']);
    assert.equal(withoutFilter(all, { kind: 'system' }).systemId, null);
    assert.equal(withoutFilter(all, { kind: 'category' }).category, null);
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

  it('offers at most four', () => {
    const many = filters({
      search: 'zzz',
      show: ['craftable', 'favourites'],
      systemId: 'alchemy',
      category: 'potions',
      times: ['0'],
    });
    const rows = [row('x', { durationMinutes: 0 })];
    assert.ok(filterSuggestions(rows, many, ['x']).length <= 4);
  });
});
