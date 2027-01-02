/**
 * The library's component filter: it matches as the By component page does, a redacted recipe
 * meets no term, it shows as one tag per term, clears with the other filters, and a search offers
 * the components it names without counting a recipe the listing never names.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  componentTreeShape,
  suggestComponents,
  termKey,
  termMatcher,
} from '../src/ui/model/componentTerms.js';
import {
  activeFilterTags,
  countFilterOptions,
  filterLibrary,
  filterSuggestions,
  filtersActive,
  libraryFilterCount,
  withoutFilter,
} from '../src/ui/model/craftingLibraryFilters.js';

import { recipe } from './helpers/crafting-fixtures.js';

const entry = (id, name, category, label, parent = '') => ({
  id,
  name,
  held: 1,
  category,
  categoryLabel: label,
  categoryParent: parent,
  categoryRank: 0,
});
const INDEX = [
  entry('wax', 'Beeswax', 'parts', 'Creature parts'),
  entry('feather', 'Raven Feather', 'parts', 'Creature parts'),
  entry('spirit', 'Clear Spirit', 'liquids', 'Liquids'),
  entry('wick', 'Waxed Wick', 'liquids', 'Liquids'),
];
const shape = componentTreeShape(INDEX);
const make = (id, uses, makes = []) =>
  recipe({ id, name: id, usesComponentIds: uses, makesComponentIds: makes });
const SUMMARIES = [
  make('candle', ['wax', 'spirit']),
  make('arrows', ['feather']),
  make('tonic', ['spirit'], ['wax']),
  make('plain', []),
  recipe({ id: 'secret', name: 'secret', redaction: { redacted: true, hiddenFields: [] } }),
];
const WAX = { kind: 'component', id: 'wax' };
const SPIRIT = { kind: 'component', id: 'spirit' };
const CREATURE = { kind: 'category', id: [...shape.tops][0], own: false, except: [] };
const filters = (terms, mode = 'any') => ({ components: { shape, terms, mode } });
const ids = (list) => list.map((item) => item.id);

describe('the library component filter', () => {
  it('lists what the By component page lists for the same terms and mode', () => {
    for (const [terms, mode] of [
      [[WAX], 'any'],
      [[WAX, SPIRIT], 'any'],
      [[WAX, SPIRIT], 'all'],
      [[CREATURE], 'any'],
    ]) {
      const page = SUMMARIES.filter(termMatcher(shape, terms, mode));
      assert.deepEqual(
        ids(filterLibrary(SUMMARIES, filters(terms, mode))).sort((a, b) => a.localeCompare(b)),
        ids(page).sort((a, b) => a.localeCompare(b))
      );
    }
  });

  it('lists a recipe that makes the component as well as one that uses it', () => {
    assert.deepEqual(ids(filterLibrary(SUMMARIES, filters([WAX]))), ['candle', 'tonic']);
  });

  it('never lists an undiscovered recipe, whatever is chosen', () => {
    for (const terms of [[WAX], [WAX, SPIRIT], [CREATURE]]) {
      assert.ok(!ids(filterLibrary(SUMMARIES, filters(terms))).includes('secret'));
    }
  });

  it('counts as active, one tag per term, and is cleared as one filter', () => {
    const on = filters([WAX, SPIRIT]);
    assert.equal(filtersActive(on), true);
    assert.equal(filtersActive(filters([])), false);
    const tags = activeFilterTags(on).filter((tag) => tag.kind === 'term');
    assert.deepEqual(
      tags.map((tag) => tag.id),
      [termKey(WAX), termKey(SPIRIT)]
    );
    assert.equal(libraryFilterCount(on), 2);
    const without = withoutFilter(on, tags[0]);
    assert.deepEqual(without.components.terms, [SPIRIT]);
    assert.deepEqual(withoutFilter(on, { kind: 'term', id: 'all' }).components.terms, []);
  });

  it('combines with the other filters', () => {
    const narrowed = { ...filters([WAX]), search: 'tonic' };
    assert.deepEqual(ids(filterLibrary(SUMMARIES, narrowed)), ['tonic']);
  });

  it('offers to drop the component filter when nothing matches, counting what it would list', () => {
    const none = { ...filters([WAX]), search: 'arrows' };
    const drop = filterSuggestions(SUMMARIES, none).find((item) => item.tag.kind === 'term');
    assert.equal(drop.count, 1);
  });

  it('leaves the option counts of the other filters reading under the component filter', () => {
    const counts = countFilterOptions(SUMMARIES, filters([WAX]));
    assert.equal(counts.systems.all, 2);
  });
});

describe('suggested components', () => {
  it('names components by what was typed, with how many recipes use or make each', () => {
    const found = suggestComponents(shape, [], 'any', 'wax', SUMMARIES);
    assert.deepEqual(
      found.map((item) => [item.id, item.count]),
      [['wax', 2]]
    );
  });

  it('offers nothing for text under two letters, or for a component already chosen', () => {
    assert.deepEqual(suggestComponents(shape, [], 'any', 'w', SUMMARIES), []);
    assert.deepEqual(suggestComponents(shape, [WAX], 'any', 'wax', SUMMARIES), []);
  });

  it('never offers a component no listed recipe names, and offers at most three', () => {
    assert.deepEqual(suggestComponents(shape, [], 'any', 'wick', SUMMARIES), []);
    const many = componentTreeShape(
      ['a', 'b', 'c', 'd'].map((id) => entry(id, `Iron ${id}`, 'parts', 'Parts'))
    );
    const recipes = ['a', 'b', 'c', 'd'].map((id) => make(`r${id}`, [id]));
    assert.equal(suggestComponents(many, [], 'any', 'iron', recipes).length, 3);
  });
});

describe('suggested component counts under the other filters', () => {
  const SYSTEM = (id, uses, systemId) => recipe({ id, name: id, systemId, usesComponentIds: uses });
  const POOL = [
    SYSTEM('a1', ['wax', 'spirit'], 'alchemy'),
    SYSTEM('a2', ['wax'], 'alchemy'),
    SYSTEM('s1', ['wax'], 'smithing'),
    SYSTEM('s2', ['wax'], 'smithing'),
  ];

  it('counts the pool it is given, so a narrowed pool counts fewer', () => {
    const pool = filterLibrary(POOL, { systemId: 'alchemy' });
    const [offered] = suggestComponents(shape, [], 'any', 'wax', pool);
    assert.equal(offered.count, 2);
    assert.equal(offered.count, filterLibrary(pool, filters([WAX])).length);
  });

  it('counts under All with a component already chosen, and leaves out one that lists nothing', () => {
    const [offered] = suggestComponents(shape, [SPIRIT], 'all', 'wax', POOL);
    assert.equal(offered.count, 1);
    assert.equal(offered.count, filterLibrary(POOL, filters([SPIRIT, WAX], 'all')).length);
    assert.deepEqual(suggestComponents(shape, [SPIRIT], 'all', 'feather', POOL), []);
  });

  it('passes over the pool once per offered chip, however many names match', () => {
    const index = Array.from({ length: 600 }, (_, n) =>
      entry(`c${n}`, `Iron part ${n}`, 'parts', 'Parts')
    );
    const big = componentTreeShape(index);
    const pool = Array.from({ length: 2000 }, (_, n) => make(`r${n}`, [`c${n % 600}`]));
    let passes = 0;
    const filter = pool.filter.bind(pool);
    pool.filter = (...args) => {
      passes += 1;
      return filter(...args);
    };
    assert.equal(suggestComponents(big, [], 'any', 'iron', pool).length, 3);
    assert.equal(passes, 3);
  });
});
