import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  NO_LIBRARY_FILTERS,
  TIME_BANDS,
  countFilterOptions,
  filterLibrary,
  filtersActive,
  listedSystems,
  normalizeShow,
  normalizeTimeBands,
  timeBandOf,
  timeBandRuns,
} from '../src/ui/model/craftingLibraryFilters.js';
import { timeRunLabels, timeSpanLabel } from '../src/ui/svelte/apps/crafting/timeBandLabels.js';

import { createKeyedI18n, localized } from './helpers/localizedCopy.js';

const ALMOST = { kind: 'component', almost: true };
const TEASER = { redacted: true, hiddenFields: ['ingredients'] };

/** A listing summary with only the fields the filters read. */
const row = (id, fields = {}) => ({
  id,
  name: id,
  systemId: 'alchemy',
  systemName: 'Alchemy',
  category: 'potions',
  categoryParent: '',
  browseStatus: 'missingMaterials',
  requirementGap: null,
  redaction: { redacted: false, hiddenFields: [] },
  durationMinutes: 0,
  ...fields,
});

const ROWS = [
  row('antitoxin', { browseStatus: 'available', durationMinutes: 20 }),
  row('barkskin', { requirementGap: ALMOST, durationMinutes: 45 }),
  row('cordial', { systemId: 'cooking', systemName: 'Cooking', browseStatus: 'available' }),
  row('dagger', { systemId: 'smithing', systemName: 'Smithing', durationMinutes: 600 }),
  row('elixir', { category: 'oils', requirementGap: ALMOST, durationMinutes: null }),
  row('ward', { redaction: TEASER, browseStatus: 'available', durationMinutes: 45 }),
];
const FAVOURITES = ['barkskin', 'dagger'];
const ids = (list) => list.map((summary) => summary.id);
const listed = (filters) => ids(filterLibrary(ROWS, filters, FAVOURITES));

describe('craftingLibraryFilters matching', () => {
  const cases = [
    [
      'no filter lists everything, A to Z',
      {},
      ['antitoxin', 'barkskin', 'cordial', 'dagger', 'elixir', 'ward'],
    ],
    ['the search matches the name', { search: ' DAG ' }, ['dagger']],
    ['Craftable now', { show: ['craftable'] }, ['antitoxin', 'cordial']],
    ['Almost craftable', { show: ['almost'] }, ['barkskin', 'elixir']],
    [
      'both readiness ticks show either',
      { show: ['craftable', 'almost'] },
      ['antitoxin', 'barkskin', 'cordial', 'elixir'],
    ],
    ['Favourites alone', { show: ['favourites'] }, ['barkskin', 'dagger']],
    ['Favourites narrows a readiness tick', { show: ['almost', 'favourites'] }, ['barkskin']],
    ['a system', { systemId: 'smithing' }, ['dagger']],
    ['a ticked category', { categories: ['alchemy/oils'] }, ['elixir']],
    [
      'ticked categories across systems combine',
      { categories: ['alchemy/oils', 'cooking/potions'] },
      ['cordial', 'elixir'],
    ],
    ['one band', { times: ['30'] }, ['antitoxin']],
    [
      'neighbouring bands combine',
      { times: ['0', '30', '60'] },
      ['antitoxin', 'barkskin', 'cordial'],
    ],
    ['groups combine', { show: ['craftable'], times: ['0'] }, ['cordial']],
  ];
  for (const [title, filters, expected] of cases) {
    it(title, () => assert.deepEqual(listed(filters), expected));
  }

  it('never lets a redacted row through a readiness tick or a band, whatever it hides', () => {
    for (const filters of [{ show: ['craftable'] }, { show: ['almost'] }, { times: ['60'] }]) {
      assert.ok(!listed(filters).includes('ward'), JSON.stringify(filters));
    }
    assert.ok(listed({ search: 'ward' }).includes('ward'), 'it is still found by name');
  });

  it('keeps the input list unsorted', () => {
    const input = [row('b'), row('a')];
    filterLibrary(input, {});
    assert.deepEqual(ids(input), ['b', 'a']);
  });
});

describe('craftingLibraryFilters counts', () => {
  const counts = (filters) => countFilterOptions(ROWS, filters, FAVOURITES);

  it('counts each option over the whole listing with nothing ticked', () => {
    const answer = counts({});
    assert.deepEqual(answer.systems, {
      all: 6,
      byId: { alchemy: 4, cooking: 1, smithing: 1 },
    });
    assert.deepEqual(answer.show, { craftable: 2, almost: 2, favourites: 2 });
    assert.equal(answer.times.any, 6);
    assert.deepEqual(
      Object.entries(answer.times.byBand).filter(([, count]) => count > 0),
      [
        ['0', 1],
        ['30', 1],
        ['60', 1],
        ['1440', 1],
      ]
    );
  });

  it('counts what choosing an option would list, with the other groups kept', () => {
    const filters = { show: ['craftable'], times: ['30'] };
    const answer = counts(filters);
    assert.equal(answer.systems.byId.alchemy, listed({ ...filters, systemId: 'alchemy' }).length);
    assert.equal(answer.systems.all, listed(filters).length);
    assert.equal(answer.show.almost, listed({ ...filters, show: ['almost'] }).length);
    assert.equal(
      answer.show.favourites,
      listed({ ...filters, show: ['craftable', 'favourites'] }).length
    );
    assert.equal(answer.times.byBand['60'], listed({ ...filters, times: ['60'] }).length);
    assert.equal(answer.times.any, listed({ ...filters, times: [] }).length);
  });

  it('agrees with the list for every single option across a mixed listing', () => {
    const filters = {
      search: 'a',
      show: ['almost', 'favourites'],
      categories: ['alchemy/potions'],
    };
    const answer = counts(filters);
    for (const band of TIME_BANDS) {
      assert.equal(answer.times.byBand[band.id], listed({ ...filters, times: [band.id] }).length);
    }
    for (const system of listedSystems(ROWS)) {
      assert.equal(
        answer.systems.byId[system.id] ?? 0,
        listed({ ...filters, systemId: system.id }).length
      );
    }
  });

  it('never counts a redacted row under a readiness tick or a band', () => {
    const teasers = [
      row('ward', { redaction: TEASER, browseStatus: 'available', durationMinutes: 45 }),
    ];
    const answer = countFilterOptions(teasers, {}, []);
    assert.deepEqual(answer.show, { craftable: 0, almost: 0, favourites: 0 });
    assert.equal(
      Object.values(answer.times.byBand).reduce((a, b) => a + b, 0),
      0
    );
    assert.equal(answer.times.any, 1, 'it counts under Any time, as it lists there');
  });
});

describe('craftingLibraryFilters bands', () => {
  const cases = [
    [0, '0'],
    [1, '30'],
    [30, '30'],
    [30.5, '60'],
    [60, '60'],
    [1440, '1440'],
    [10_080, '10080'],
    [10_081, 'longer'],
    [null, null],
    [undefined, null],
    [-5, null],
    [NaN, null],
  ];
  for (const [minutes, band] of cases) {
    it(`bands ${minutes} minutes as ${band}`, () => assert.equal(timeBandOf(minutes), band));
  }

  it('joins neighbouring ticked bands into runs, in band order', () => {
    assert.deepEqual(
      timeBandRuns(['60', '0', '30', '480', 'longer']).map((run) => run.ids),
      [['0', '30', '60'], ['480'], ['longer']]
    );
  });

  it('words a run as one span', () => {
    const i18n = createKeyedI18n();
    const localize = (key, data) => i18n.format(key, data);
    const label = (from, to) => timeSpanLabel(from, to, localize);
    const last = TIME_BANDS.length - 1;
    assert.equal(label(0, 0), localized('FABRICATE.App.Crafting.Filters.Time.Instant'));
    assert.equal(label(0, last), localized('FABRICATE.App.Crafting.Filters.Time.Any'));
    assert.equal(label(1, 1), localized('FABRICATE.App.Crafting.Filters.Time.UpToThirty'));
    assert.equal(label(1, last), localized('FABRICATE.App.Crafting.Filters.Time.OneMinuteOrMore'));
    const hour = localized('FABRICATE.App.Crafting.Filters.Time.Limit.OneHour');
    const halfHour = localized('FABRICATE.App.Crafting.Filters.Time.Limit.ThirtyMinutes');
    assert.equal(
      label(0, 2),
      localized('FABRICATE.App.Crafting.Filters.Time.OrLess', { to: hour })
    );
    assert.equal(
      label(2, 2),
      localized('FABRICATE.App.Crafting.Filters.Time.Range', { from: halfHour, to: hour })
    );
    assert.equal(
      label(1, 2),
      localized('FABRICATE.App.Crafting.Filters.Time.OneMinuteTo', { to: hour })
    );
    const week = localized('FABRICATE.App.Crafting.Filters.Time.Limit.OneWeek');
    assert.equal(
      label(last, last),
      localized('FABRICATE.App.Crafting.Filters.Time.MoreThan', { from: week })
    );
    assert.deepEqual(timeRunLabels(['0', '30', '60'], localize), [label(0, 2)]);
  });
});

describe('craftingLibraryFilters normalizing', () => {
  it('keeps known ticks in their canonical order', () => {
    assert.deepEqual(normalizeShow(['favourites', 'x', 'craftable']), ['craftable', 'favourites']);
    assert.deepEqual(normalizeTimeBands(['longer', '0', 'nope']), ['0', 'longer']);
    assert.deepEqual(normalizeShow(null), []);
  });

  it('knows when anything narrows the list', () => {
    assert.equal(filtersActive(NO_LIBRARY_FILTERS), false);
    assert.equal(filtersActive({ ...NO_LIBRARY_FILTERS, search: '  ' }), false);
    for (const change of [
      { search: 'a' },
      { systemId: 's' },
      { categories: ['s/c'] },
      { show: ['almost'] },
      { times: ['0'] },
    ]) {
      assert.equal(filtersActive({ ...NO_LIBRARY_FILTERS, ...change }), true);
    }
  });

  it('lists each system once, A to Z by name', () => {
    assert.deepEqual(listedSystems(ROWS), [
      { id: 'alchemy', name: 'Alchemy' },
      { id: 'cooking', name: 'Cooking' },
      { id: 'smithing', name: 'Smithing' },
    ]);
  });
});
