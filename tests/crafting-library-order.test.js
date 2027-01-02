import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  LIBRARY_SORTS,
  groupRecipes,
  listEntries,
  normalizeArrangement,
  readinessGroupOf,
  resolveGroup,
  sortRecipes,
} from '../src/ui/model/craftingLibraryOrder.js';

const TEASER = { redacted: true, hiddenFields: ['ingredients'] };

/** A listing summary with only the fields the sort and groups read. */
const row = (id, fields = {}) => ({
  id,
  name: id,
  systemId: 'alchemy',
  systemName: 'Alchemy',
  category: 'potions',
  categoryParent: '',
  browseStatus: 'missingMaterials',
  requirementGap: { kind: 'components', almost: false },
  redaction: { redacted: false, hiddenFields: [] },
  durationMinutes: 30,
  ...fields,
});

const ids = (list) => list.map((item) => item.id);
const SYSTEMS = [
  { id: 'alchemy', name: 'Alchemy' },
  { id: 'smithing', name: 'Smithing' },
];
const CATEGORIES = [
  { id: 'potions', name: 'Potions', level: 0 },
  { id: 'healing', name: 'Healing', level: 1 },
  { id: 'weapons', name: 'Weapons', level: 0 },
  { id: 'general', name: 'General', level: 0 },
];

describe('sortRecipes', () => {
  const rows = [
    row('d', { browseStatus: 'available', durationMinutes: 90 }),
    row('b', { requirementGap: { kind: 'tool', almost: true }, durationMinutes: 5 }),
    row('c', { requirementGap: { kind: 'component', almost: true }, durationMinutes: null }),
    row('a', { durationMinutes: 60 }),
    row('e', { browseStatus: 'discovery', durationMinutes: 1 }),
  ];

  it('sorts A to Z, and reads an unknown sort as A to Z', () => {
    assert.deepEqual(ids(sortRecipes(rows, 'name')), ['a', 'b', 'c', 'd', 'e']);
    assert.deepEqual(ids(sortRecipes(rows, 'nonsense')), ['a', 'b', 'c', 'd', 'e']);
  });

  it('puts craftable first, then almost, a missing tool, the GM’s, and several short', () => {
    assert.deepEqual(ids(sortRecipes(rows, 'craftable')), ['d', 'c', 'b', 'e', 'a']);
  });

  it('puts favourites first, A to Z within each', () => {
    assert.deepEqual(ids(sortRecipes(rows, 'favourites', ['e', 'b'])), ['b', 'e', 'a', 'c', 'd']);
  });

  it('puts the shortest first and an unknown time last', () => {
    assert.deepEqual(ids(sortRecipes(rows, 'shortest')), ['e', 'b', 'a', 'd', 'c']);
  });

  it('leaves its input as it was', () => {
    const before = ids(rows);
    sortRecipes(rows, 'shortest');
    assert.deepEqual(ids(rows), before);
  });
});

describe('a redacted recipe', () => {
  const teaser = (fields) => row('m-teaser', { redaction: TEASER, ...fields });
  const others = [
    row('a-craftable', { browseStatus: 'available', durationMinutes: 5 }),
    row('z-check', { browseStatus: 'discovery', durationMinutes: 5 }),
  ];
  const variants = [
    teaser({ browseStatus: 'available', durationMinutes: 0 }),
    teaser({ browseStatus: 'missingMaterials', durationMinutes: 10_000 }),
    teaser({ browseStatus: 'discovery', durationMinutes: null }),
  ];

  it('takes the same place whatever it hides, under every sort', () => {
    for (const sort of LIBRARY_SORTS) {
      const places = variants.map((variant) => ids(sortRecipes([...others, variant], sort)));
      assert.deepEqual(places[1], places[0], sort);
      assert.deepEqual(places[2], places[0], sort);
    }
  });

  it('heads under Check with your GM and is never counted as craftable', () => {
    for (const variant of variants) {
      assert.equal(readinessGroupOf(variant), 'check');
      const groups = groupRecipes([variant], 'readiness');
      assert.deepEqual(
        groups.map((group) => [group.readiness, group.craftable]),
        [['check', 0]]
      );
      assert.equal(groupRecipes([variant], 'none')[0].craftable, 0);
    }
  });
});

describe('groupRecipes', () => {
  it('draws one headingless group for No groups, and for Automatic with no component ticked', () => {
    const rows = [row('a'), row('b', { browseStatus: 'available' })];
    for (const group of ['none', 'auto', 'unknown']) {
      const groups = groupRecipes(rows, group);
      assert.equal(groups.length, 1);
      assert.equal(groups[0].kind, 'all');
      assert.equal(groups[0].craftable, 1);
      assert.deepEqual(ids(groups[0].recipes), ['a', 'b']);
    }
  });

  it('groups by top category per system, in system then tree order, General last', () => {
    const rows = [
      row('g', { category: 'general' }),
      row('s', { systemId: 'smithing', category: 'weapons' }),
      row('h', { category: 'healing', categoryParent: 'Potions' }),
      row('w', { category: 'weapons' }),
      row('p', { category: 'potions', browseStatus: 'available' }),
    ];
    const groups = groupRecipes(rows, 'category', { systems: SYSTEMS, categories: CATEGORIES });
    assert.deepEqual(
      groups.map((group) => [group.key, ids(group.recipes), group.craftable]),
      [
        ['category:alchemy/potions', ['h', 'p'], 1],
        ['category:alchemy/weapons', ['w'], 0],
        ['category:alchemy/general', ['g'], 0],
        ['category:smithing/weapons', ['s'], 0],
      ]
    );
    assert.equal(groups[0].categoryName, CATEGORIES[0].name);
    assert.equal(groups[0].systemName, SYSTEMS[0].name, 'several systems name theirs');
  });

  it('names no system on a category heading under a system filter', () => {
    const groups = groupRecipes([row('a')], 'category', {
      systems: SYSTEMS,
      categories: CATEGORIES,
      systemFilter: 'alchemy',
    });
    assert.equal(groups[0].systemName, '');
  });

  it('draws no groups by category when nothing is filed but General', () => {
    assert.equal(resolveGroup('category', [row('a', { category: 'general' })]), 'none');
  });

  it('groups by crafting system only where there are several', () => {
    const rows = [row('s', { systemId: 'smithing' }), row('a')];
    assert.equal(resolveGroup('system', rows, [SYSTEMS[0]]), 'none');
    const groups = groupRecipes(rows, 'system', { systems: SYSTEMS });
    assert.deepEqual(
      groups.map((group) => [group.key, group.systemName]),
      [
        ['system:alchemy', SYSTEMS[0].name],
        ['system:smithing', SYSTEMS[1].name],
      ]
    );
  });

  it('groups by how close, in readiness order, keeping the sort inside each', () => {
    const rows = sortRecipes(
      [
        row('z', { browseStatus: 'available' }),
        row('a', { browseStatus: 'available' }),
        row('n', { requirementGap: { kind: 'component', almost: true } }),
        row('t', { requirementGap: { kind: 'tools', almost: true } }),
      ],
      'name'
    );
    const groups = groupRecipes(rows, 'readiness');
    assert.deepEqual(
      groups.map((group) => [group.readiness, ids(group.recipes), group.craftable]),
      [
        ['craftable', ['a', 'z'], 2],
        ['almost', ['n'], 0],
        ['tool', ['t'], 0],
      ]
    );
  });
});

describe('listEntries', () => {
  const groups = groupRecipes(
    [row('a', { browseStatus: 'available' }), row('b'), row('c')],
    'readiness'
  );

  it('draws a heading before each group’s recipes, in reading order', () => {
    const entries = listEntries(groups);
    assert.deepEqual(
      entries.map((entry) => (entry.heading ? `#${entry.heading.key}` : entry.recipe.id)),
      ['#readiness:craftable', 'a', '#readiness:short', 'b', 'c']
    );
  });

  it('draws a folded group’s heading alone', () => {
    const entries = listEntries(groups, ['readiness:short']);
    assert.equal(entries.length, 3);
    assert.ok(entries.at(-1).heading, 'the folded heading is last');
  });

  it('draws no heading for an ungrouped list', () => {
    assert.ok(listEntries(groupRecipes([row('a')], 'none')).every((entry) => entry.recipe));
  });
});

describe('normalizeArrangement', () => {
  it('reads an unknown sort or group as the default, and folds as distinct keys', () => {
    assert.deepEqual(normalizeArrangement({ sort: 'x', group: 'y', folds: ['a', 'a', 'b'] }), {
      sort: 'name',
      group: 'auto',
      folds: ['a', 'b'],
    });
    assert.equal(normalizeArrangement({ sort: 'manual' }, ['manual', 'name']).sort, 'manual');
  });
});
