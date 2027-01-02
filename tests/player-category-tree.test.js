import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { countCategories, filterLibrary } from '../src/ui/model/craftingLibraryFilters.js';
import {
  categoryMembership,
  categoryTickState,
  categoryTreeSections,
  categoryTreeShape,
  inSystem,
  matchesCategories,
  offeredCategories,
  ticksForSystem,
  toggleCategory,
} from '../src/ui/model/playerCategoryTree.js';

const TEASER = { redacted: true, hiddenFields: ['ingredients'] };

/** A listing summary with the fields the tree and the filters read. */
const row = (id, fields = {}) => ({
  id,
  name: id,
  systemId: 'alch',
  systemName: 'Alchemy',
  category: 'healing',
  categoryLabel: 'Healing',
  categoryParent: 'Potions',
  categoryRank: 2,
  browseStatus: 'missingMaterials',
  redaction: { redacted: false, hiddenFields: [] },
  ...fields,
});
const own = { category: 'potions', categoryLabel: 'Potions', categoryParent: '', categoryRank: 1 };
const ROWS = [
  row('heal', { browseStatus: 'available' }),
  row('swim', { category: 'underwater', categoryLabel: 'Underwater', categoryRank: 3 }),
  row('basic', own),
  row('misc', {
    category: 'general',
    categoryLabel: 'General',
    categoryParent: '',
    categoryRank: 9,
  }),
  row('stew', {
    systemId: 'cook',
    systemName: 'Cooking',
    ...own,
    browseStatus: 'available',
  }),
];
const POTIONS = 'alch/potions';
const HEALING = 'alch/potions/healing';
const UNDERWATER = 'alch/potions/underwater';
const DIRECT = 'alch/potions/';
const COOK_POTIONS = 'cook/potions';
const listed = (summaries, categories) =>
  filterLibrary(summaries, { categories }).map((summary) => summary.id);

describe('categoryTreeShape', () => {
  it('draws one section per system, subcategories under their category and General last', () => {
    const shape = categoryTreeShape(ROWS);
    assert.deepEqual(
      shape.sections.map((section) => section.systemId),
      ['alch', 'cook']
    );
    assert.deepEqual(
      shape.sections[0].rows.map((entry) => [entry.id, entry.kind]),
      [
        [POTIONS, 'top'],
        [HEALING, 'child'],
        [UNDERWATER, 'child'],
        [DIRECT, 'direct'],
        ['alch/general', 'top'],
      ]
    );
    assert.deepEqual(
      shape.sections[1].rows.map((entry) => entry.id),
      [COOK_POTIONS],
      'a category with no subcategories has no Directly in row'
    );
  });

  it('is built once per listing array', () => {
    assert.ok(categoryTreeShape(ROWS) === categoryTreeShape(ROWS));
  });

  it('keys two systems’ same-named categories apart', () => {
    const shape = categoryTreeShape(ROWS);
    assert.ok(inSystem(COOK_POTIONS, 'cook'));
    assert.deepEqual(listed(ROWS, [COOK_POTIONS]), ['stew']);
    assert.deepEqual(listed(ROWS, [POTIONS]), ['basic', 'heal', 'swim']);
    assert.deepEqual(listed(ROWS, [DIRECT, COOK_POTIONS]), ['basic', 'stew']);
    assert.deepEqual(ticksForSystem([POTIONS, COOK_POTIONS], 'cook'), [COOK_POTIONS]);
    assert.deepEqual(offeredCategories(shape, [COOK_POTIONS, 'gone/x']), [COOK_POTIONS]);
  });

  it('encodes a key so a slash in a name never reads as a level', () => {
    const slashed = [row('a', { category: 'b/c', categoryLabel: 'b/c', categoryParent: '' })];
    assert.deepEqual(categoryMembership(slashed[0]), ['alch/b%2Fc', 'alch/b%2Fc/']);
  });

  it('keys a system id holding a slash by its encoded form, and reads a malformed id as in none', () => {
    const slashed = row('a', { systemId: 'lab/smith' });
    assert.deepEqual(categoryMembership(slashed), [
      'lab%2Fsmith/potions',
      'lab%2Fsmith/potions/healing',
    ]);
    const ticks = ['lab%2Fsmith/potions', 'lab/potions', '%E0/x'];
    assert.deepEqual(ticksForSystem(ticks, 'lab/smith'), ['lab%2Fsmith/potions']);
    assert.deepEqual(ticksForSystem(ticks, 'lab'), ['lab/potions']);
    assert.equal(inSystem('%E0/x', 'lab'), false);
  });

  it('files General at the top level whatever parent it names', () => {
    const general = row('g', { category: 'general', categoryLabel: 'General' });
    assert.deepEqual(categoryMembership(general), ['alch/general', 'alch/general/']);
  });

  it('covers a subcategory that appears later with a category ticked whole', () => {
    const later = row('late', { category: 'frost', categoryLabel: 'Frost', categoryRank: 4 });
    const grown = categoryTreeShape([...ROWS, later]);
    assert.deepEqual(offeredCategories(grown, [POTIONS]), [POTIONS]);
    assert.ok(matchesCategories(later, [POTIONS]));
    assert.equal(categoryTickState(grown, [POTIONS], 'alch/potions/frost'), true);
  });
});

describe('category ticks', () => {
  const shape = categoryTreeShape(ROWS);

  it('ticks everything under a category, and reads a part-ticked one as some', () => {
    assert.equal(categoryTickState(shape, [POTIONS], HEALING), true);
    assert.equal(categoryTickState(shape, [HEALING], POTIONS), 'some');
    assert.equal(categoryTickState(shape, [HEALING], UNDERWATER), false);
  });

  it('unticking one row of a ticked category leaves its other rows ticked', () => {
    assert.deepEqual(toggleCategory(shape, [POTIONS], HEALING), [UNDERWATER, DIRECT]);
  });

  it('ticking the last row of a category ticks the category, as one tick', () => {
    assert.deepEqual(toggleCategory(shape, [HEALING, UNDERWATER], DIRECT), [POTIONS]);
    assert.deepEqual(toggleCategory(shape, [HEALING], POTIONS), [POTIONS]);
    assert.deepEqual(toggleCategory(shape, [POTIONS], POTIONS), []);
  });

  it('draws checked and part-ticked rows per section', () => {
    const [alchemy] = categoryTreeSections(shape, new Map(), [HEALING], 'alch');
    assert.deepEqual(alchemy.checkedIds, [HEALING]);
    assert.deepEqual(alchemy.mixedIds, [POTIONS]);
    assert.equal(categoryTreeSections(shape, new Map(), [], 'cook').length, 1);
  });

  it('dims a row counting nothing unless it is ticked', () => {
    const [alchemy] = categoryTreeSections(shape, new Map(), [POTIONS], 'alch');
    const muted = (id) => alchemy.rows.find((entry) => entry.id === id).muted;
    assert.deepEqual([POTIONS, HEALING, 'alch/general'].map(muted), [false, false, true]);
  });
});

describe('category counts', () => {
  it('count craftable and all over every other filter, ticks set aside', () => {
    const counts = countCategories(ROWS, { categories: [HEALING], search: 'h' });
    assert.deepEqual(
      counts.get(POTIONS),
      { craftable: 1, total: 1 },
      'only heal matches the search'
    );
    assert.equal(counts.get(UNDERWATER), undefined);
    const all = countCategories(ROWS, { categories: [HEALING] });
    assert.deepEqual(all.get(POTIONS), { craftable: 1, total: 3 });
    assert.deepEqual(all.get(COOK_POTIONS), { craftable: 1, total: 1 });
  });

  it('count a teaser only where its row names it, and never as craftable', () => {
    const teaser = row('secret', { redaction: TEASER, browseStatus: 'available' });
    const withTeaser = [...ROWS, teaser];
    const counts = countCategories(withTeaser, {});
    assert.deepEqual(counts.get(HEALING), { craftable: 1, total: 2 });
    assert.deepEqual(listed(withTeaser, [HEALING]), ['heal', 'secret']);

    const unnamed = row('hidden', {
      redaction: TEASER,
      category: 'secrets',
      categoryLabel: '',
      categoryParent: '',
    });
    const hiddenCategory = row('veiled', {
      redaction: { redacted: true, hiddenFields: ['category'] },
      category: 'veils',
      categoryLabel: 'Veils',
      categoryParent: '',
    });
    const shape = categoryTreeShape([...ROWS, unnamed, hiddenCategory]);
    assert.ok(!shape.nodes.has('alch/secrets'), 'a category no row names never draws');
    assert.ok(!shape.nodes.has('alch/veils'), 'a hidden category never draws');
    assert.deepEqual(categoryMembership(unnamed), []);
    assert.deepEqual(categoryMembership(hiddenCategory), []);
  });
});
