/** Recipes by the components they use or make: the tree, the ticks and the matching. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  categoryTick,
  componentRecipeCounts,
  componentTicked,
  componentTreeRows,
  componentTreeShape,
  groupByTerms,
  liveTerms,
  termMatcher,
  termMembers,
  termRelation,
  toggleCategory,
  toggleComponent,
} from '../src/ui/model/componentTerms.js';
import { relationNote } from '../src/ui/svelte/apps/crafting/componentTermWords.js';

const entry = (id, category, categoryLabel, categoryParent, held, categoryRank = 0) => ({
  id,
  name: id[0].toUpperCase() + id.slice(1),
  img: `${id}.webp`,
  held,
  category,
  categoryLabel,
  categoryParent,
  categoryRank,
});

const INDEX = Object.freeze([
  entry('beeswax', 'creature-parts', 'Creature parts', '', 3, 1),
  entry('feather', 'creature-parts', 'Creature parts', '', 0, 1),
  entry('leather', 'hides', 'Hides and scales', 'Creature parts', 9, 2),
  entry('water', 'liquids', 'Liquids', '', 8, 3),
  entry('stone', 'general', 'General', '', 0, 0),
]);
const SHAPE = componentTreeShape(INDEX);
const TOP = 'cat:creature%20parts';
const HIDES = 'cat:creature%20parts/hides';

const recipe = (id, uses, makes = [], extra = {}) => ({
  id,
  name: id,
  redaction: { redacted: false },
  usesComponentIds: uses,
  makesComponentIds: makes,
  ...extra,
});
const RECIPES = Object.freeze([
  recipe('candle', ['beeswax']),
  recipe('boots', ['leather', 'water']),
  recipe('arrows', ['feather']),
  recipe('brew', ['water'], ['beeswax']),
  // A teaser carries no component ids.
  { id: 'secret', name: 'secret', redaction: { redacted: true } },
]);
const matched = (terms, mode) => RECIPES.filter(termMatcher(SHAPE, terms, mode)).map((r) => r.id);
const component = (id) => ({ kind: 'component', id });
const category = (id, own = false, except = []) => ({ kind: 'category', id, own, except });

describe('componentTreeShape', () => {
  it('files components under category and subcategory, General last, built once per index', () => {
    assert.deepEqual(SHAPE.tops, [TOP, 'cat:liquids', 'cat:general']);
    assert.deepEqual(SHAPE.nodes.get(TOP).childIds, [HIDES]);
    assert.deepEqual(SHAPE.nodes.get(TOP).memberIds, ['beeswax', 'feather', 'leather']);
    assert.equal(componentTreeShape(INDEX) === SHAPE, true);
  });
});

describe('ticking components and categories', () => {
  it('counts a ticked category as one term, met by any member', () => {
    const terms = toggleCategory(SHAPE, [], TOP, false);
    assert.equal(terms.length, 1);
    assert.deepEqual(matched(terms, 'any'), ['candle', 'boots', 'arrows', 'brew']);
    assert.equal(categoryTick(SHAPE, terms, HIDES, false), true, 'its subcategory reads ticked');
    assert.equal(componentTicked(SHAPE, terms, 'feather'), true);
  });

  it('leaves a category ticked minus the one component unticked inside it', () => {
    const terms = toggleComponent(SHAPE, toggleCategory(SHAPE, [], TOP, false), 'feather');
    assert.equal(terms.length, 1);
    assert.deepEqual(terms[0].except, ['feather']);
    assert.equal(componentTicked(SHAPE, terms, 'feather'), false);
    assert.equal(categoryTick(SHAPE, terms, TOP, false), 'mixed');
    assert.deepEqual(toggleComponent(SHAPE, terms, 'feather')[0].except, [], 'ticked back');
  });

  it('ticks only the owned members of a category while the tree shows what is held', () => {
    const terms = toggleCategory(SHAPE, [], TOP, true);
    assert.deepEqual(termMembers(SHAPE, terms[0]), ['beeswax', 'leather']);
    assert.equal(categoryTick(SHAPE, terms, TOP, true), true);
    assert.equal(categoryTick(SHAPE, terms, TOP, false), 'mixed');
    assert.equal(matched(terms, 'any').includes('arrows'), false);
  });

  it('draws a parent part-ticked while one component of it is ticked', () => {
    const terms = toggleComponent(SHAPE, [], 'leather');
    assert.equal(categoryTick(SHAPE, terms, TOP, false), 'mixed');
    assert.equal(
      categoryTick(SHAPE, terms, HIDES, false),
      'mixed',
      'only a category term ticks a category'
    );
  });

  it('replaces the terms inside a category when the category is ticked', () => {
    const terms = toggleCategory(SHAPE, [component('beeswax'), component('water')], TOP, false);
    assert.deepEqual(
      terms.map((term) => [term.kind, term.id]),
      [
        ['component', 'water'],
        ['category', TOP],
      ]
    );
  });

  it('unticks a subcategory out of a ticked parent, and ticks it back', () => {
    const parent = toggleCategory(SHAPE, [], TOP, false);
    const less = toggleCategory(SHAPE, parent, HIDES, false);
    assert.deepEqual(less[0].except, ['leather']);
    assert.deepEqual(toggleCategory(SHAPE, less, HIDES, false)[0].except, []);
  });
});

describe('matching recipes', () => {
  it('lists recipes that use or make any term in any mode', () => {
    assert.deepEqual(matched([component('beeswax'), component('water')], 'any'), [
      'candle',
      'boots',
      'brew',
    ]);
  });

  it('lists only recipes that use every term in all mode', () => {
    assert.deepEqual(matched([component('leather'), component('water')], 'all'), ['boots']);
    assert.deepEqual(
      matched([category(TOP), component('water')], 'all'),
      ['boots'],
      'any one member meets a category'
    );
    assert.deepEqual(
      matched([component('beeswax'), component('water')], 'all'),
      [],
      'making a term does not meet it'
    );
  });

  it('never matches an undiscovered recipe, whatever is ticked', () => {
    const everything = SHAPE.tops.map((id) => category(id));
    assert.equal(matched(everything, 'any').includes('secret'), false);
    assert.equal(termMatcher(SHAPE, [], 'any'), null, 'with nothing ticked nothing narrows');
  });

  it('tells what a recipe has of the terms and groups by it', () => {
    const terms = [component('beeswax'), component('water')];
    assert.deepEqual(termRelation(SHAPE, terms)(RECIPES[3]), {
      met: 1,
      used: ['water'],
      asked: [
        { id: 'water', quantity: null, alternativeTo: null, routeId: null, with: null, or: [] },
      ],
      instead: false,
      made: ['beeswax'],
      given: [{ id: 'beeswax', quantity: null, always: false }],
    });
    const groups = groupByTerms(RECIPES.slice(0, 4), SHAPE, terms);
    assert.deepEqual(
      groups.map((group) => [group.key, group.recipes.map((r) => r.id)]),
      [
        ['uses:1', ['candle', 'boots', 'brew']],
        ['gone', ['arrows']],
      ]
    );
    assert.deepEqual(groups[0].relation, { kind: 'count', met: 1, total: 2 });
  });

  it('groups apart what can use one component only in place of a first choice', () => {
    const salve = {
      ...recipe('salve', ['beeswax', 'water']),
      componentUses: {
        beeswax: { quantity: 2, alternativeTo: ['water'], routeId: null },
        water: { quantity: 1, alternativeTo: null, routeId: null },
      },
    };
    const relation = termRelation(SHAPE, [component('beeswax')])(salve);
    assert.deepEqual(relation.asked, [
      { id: 'beeswax', quantity: 2, alternativeTo: ['water'], routeId: null, with: null, or: [] },
    ]);
    assert.equal(relation.instead, true);
    const groups = groupByTerms([RECIPES[0], salve], SHAPE, [component('beeswax')]);
    assert.deepEqual(
      groups.map((group) => [group.relation.kind, group.recipes.map((r) => r.id)]),
      [
        ['uses', ['candle']],
        ['instead', ['salve']],
      ]
    );
    const both = groupByTerms([salve], SHAPE, [component('beeswax'), component('water')]);
    assert.equal(both[0].relation.kind, 'count', 'with two terms it is counted, not set apart');
    const waxOnly = {
      ...recipe('wax-only', ['beeswax']),
      componentUses: { beeswax: { quantity: 2, alternativeTo: ['stone'], routeId: null } },
    };
    const ofCategory = groupByTerms([waxOnly], SHAPE, [category(TOP)]);
    assert.deepEqual(ofCategory[0].relation, { kind: 'instead', one: false });
  });

  it('puts a recipe that neither uses nor makes a term, kept after it stopped matching, last', () => {
    const kept = recipe('kept', ['stone']);
    const groups = groupByTerms([kept, RECIPES[0], RECIPES[3]], SHAPE, [component('beeswax')]);
    assert.deepEqual(
      groups.map((group) => [group.relation.kind, group.recipes.map((r) => r.id)]),
      [
        ['uses', ['candle']],
        ['makes', ['brew']],
        ['gone', ['kept']],
      ]
    );
  });

  it('counts the recipes each component is in, once each', () => {
    const counts = componentRecipeCounts(RECIPES);
    assert.deepEqual(
      ['beeswax', 'water', 'stone'].map((id) => counts.get(id) ?? 0),
      [2, 2, 0]
    );
    assert.equal(componentRecipeCounts(RECIPES, true).get('beeswax'), 1);
  });
});

describe('componentTreeRows', () => {
  it('shows only what is held, or ticked, while owned', () => {
    const { rows } = componentTreeRows(SHAPE, [component('feather')], { owned: true });
    const items = rows.filter((row) => row.kind === 'component').map((row) => row.componentId);
    assert.deepEqual(items, ['beeswax', 'feather', 'leather', 'water']);
    assert.equal(
      rows.some((row) => row.id === 'cat:general'),
      false,
      'a category with nothing shown is not drawn'
    );
  });

  it('finds by component or category name, ignoring owned', () => {
    const byCategory = componentTreeRows(SHAPE, [], { query: 'hides', owned: true });
    assert.deepEqual(
      byCategory.rows.map((row) => row.id),
      [TOP, HIDES, 'item:leather']
    );
    assert.equal(componentTreeRows(SHAPE, [], { query: 'zzz' }).rows.length, 0);
  });

  it('marks checked and part-ticked rows', () => {
    const { checkedIds, mixedIds } = componentTreeRows(SHAPE, [component('leather')]);
    assert.deepEqual(checkedIds, ['item:leather']);
    assert.deepEqual(mixedIds, [TOP, HIDES]);
  });
});

describe('the terms the listing can still name', () => {
  it('leaves out a component or category the index no longer holds, and keeps the rest', () => {
    const terms = [
      { kind: 'component', id: 'beeswax' },
      { kind: 'component', id: 'gone' },
      { kind: 'category', id: TOP, own: true, except: [] },
      { kind: 'category', id: 'cat:vanished', own: false, except: [] },
    ];
    assert.deepEqual(liveTerms(SHAPE, terms), [terms[0], terms[2]]);
  });
});

describe('the words for one ticked component a row uses', () => {
  const localize = (key, data = {}) => `${key.split('.').at(-1)}(${Object.values(data).join('|')})`;
  const first = (or) => ({
    id: 'beeswax',
    quantity: 2,
    alternativeTo: null,
    routeId: null,
    with: [],
    or,
  });
  const note = (or) => relationNote(SHAPE, { asked: [first(or)], given: [] }, true, localize);

  it('counts every other option, those it cannot spell out included, as the details list them', () => {
    const or = [[{ id: 'feather', quantity: 3 }], null];
    assert.equal(note(or), 'OrMany(UsesCount(2)|2)');
  });

  it('spells out a lone other option, and leaves off one it cannot', () => {
    assert.equal(note([[{ id: 'feather', quantity: 3 }]]), 'OrOne(UsesCount(2)|Amount(3|Feather))');
    assert.equal(note([null]), 'UsesCount(2)');
  });
});
