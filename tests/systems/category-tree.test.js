/**
 * The category tree domain: its view and reads, the normalizer's rules for malformed input, and
 * every write with its refusals.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  addCategory,
  categoryParentName,
  categoryRank,
  categoryScope,
  categoryTreeView,
  deleteCategory,
  deleteDestinations,
  emptyCategoryTree,
  isCategoryAssignable,
  normalizeCategoryTree,
  placeCategory,
  renameCategory,
  setCategoryEnabled,
  setCategoryIcon,
} from '../../src/systems/categoryTree.js';
import { planMove } from '../../src/ui/svelte/util/treeTableMoves.js';
import { treeNodesOf } from '../../src/ui/svelte/util/treeTableRows.js';

/** Forging (on, two children), Sundries (off, one child), Alchemy unplaced. */
const STATE = Object.freeze({
  vocabulary: ['Forging', 'Weaponsmithing', 'Armoursmithing', 'Sundries', 'Rope', 'Alchemy'],
  tree: {
    parents: { weaponsmithing: 'forging', armoursmithing: 'forging', rope: 'sundries' },
    disabled: ['sundries'],
    order: { forging: 0, sundries: 1, weaponsmithing: 0, armoursmithing: 1 },
  },
  icons: { forging: 'fas fa-hammer', general: 'fas fa-box' },
});
const state = (overrides = {}) => ({ ...structuredClone(STATE), ...overrides });

/** Every node in reading order, a child prefixed with `>`. */
const outline = (view) =>
  view.roots.flatMap((node) => [node.key, ...node.children.map(({ key }) => `>${key}`)]);
const outlineOf = (result) => outline(categoryTreeView(result.next.vocabulary, result.next.tree));
const codeOf = (result) => (result.ok ? 'ok' : result.code);
const VIEW = categoryTreeView(STATE.vocabulary, STATE.tree);

describe('categoryTreeView', () => {
  it('lists general first, then placed rows by order, then the rest alphabetically', () => {
    assert.deepEqual(outline(VIEW), [
      'general',
      'forging',
      '>weaponsmithing',
      '>armoursmithing',
      'sundries',
      '>rope',
      'alchemy',
    ]);
    const unplaced = categoryTreeView(['Zinc', 'brass', 'Copper'], emptyCategoryTree());
    assert.deepEqual(outline(unplaced), ['general', 'brass', 'copper', 'zinc']);
  });

  it('marks general locked and assignable, and a child of an off parent not assignable', () => {
    const flags = (key) => {
      const { enabled, assignable, locked, parentKey } = VIEW.byKey.get(key);
      return [enabled, assignable, locked, parentKey];
    };
    assert.deepEqual(flags('general'), [true, true, true, '']);
    assert.deepEqual(flags('sundries'), [false, false, false, '']);
    assert.deepEqual(flags('rope'), [true, false, false, 'sundries']);
    assert.deepEqual(flags('weaponsmithing'), [true, true, false, 'forging']);
  });

  it('folds spellings into one node named by the first, and reads a missing parent as absent', () => {
    const view = categoryTreeView(['Reagent', 'reagent', 'Ore'], { parents: { ore: 'ghost' } });
    assert.deepEqual(view.byKey.get('reagent').spellings, ['Reagent', 'reagent']);
    assert.equal(view.byKey.get('reagent').name, 'Reagent');
    assert.equal(view.byKey.get('ore').parentKey, '');
  });
});

describe('the read helpers', () => {
  it('answer assignability, scope, parent name and rank by any spelling', () => {
    const rows = [
      ['General', true, ['general'], '', 7],
      ['FORGING', true, ['forging', 'weaponsmithing', 'armoursmithing'], '', 0],
      ['armoursmithing', true, ['armoursmithing'], 'Forging', 2],
      ['Sundries', false, ['sundries', 'rope'], '', 3],
      ['Rope', false, ['rope'], 'Sundries', 4],
      ['Alchemy', true, ['alchemy'], '', 5],
      ['Ghost', false, ['ghost'], '', 6],
    ];
    for (const [name, assignable, scope, parent, rank] of rows) {
      const actual = [
        isCategoryAssignable(VIEW, name),
        [...categoryScope(VIEW, name)],
        categoryParentName(VIEW, name),
        categoryRank(VIEW, name),
      ];
      assert.deepEqual(actual, [assignable, scope, parent, rank], name);
    }
  });

  it('offers as delete destinations only what is assignable once the delete is done', () => {
    const keys = (key) => deleteDestinations(state(), key).map((node) => node.key);
    assert.deepEqual(keys('sundries'), [
      'general',
      'forging',
      'weaponsmithing',
      'armoursmithing',
      'alchemy',
    ]);
    assert.deepEqual(keys('forging'), ['general', 'weaponsmithing', 'armoursmithing', 'alchemy']);
    assert.deepEqual(keys('general'), []);
  });
});

/** Each case is `[label, raw, expected]`, judged against VOCABULARY. */
const VOCABULARY = ['A', 'B', 'C', 'P', 'Q'];
const EMPTY = emptyCategoryTree();
const MALFORMED = [
  ['null', null, EMPTY],
  ['a string', 'tree', EMPTY],
  ['an array', [], EMPTY],
  ['array parents', { parents: ['a'] }, EMPTY],
  ['a non-string parent', { parents: { a: 5, b: '  ' } }, EMPTY],
  ['a string disabled', { disabled: 'a' }, EMPTY],
  [
    'bad order',
    { order: { a: 'x', b: NaN, c: Infinity, p: 2, general: 0 } },
    { ...EMPTY, order: { p: 2 } },
  ],
  ['a two-node cycle', { parents: { a: 'b', b: 'a' } }, EMPTY],
  ['general and self parents', { parents: { general: 'p', a: 'general', b: 'b' } }, EMPTY],
  ['a third level', { parents: { a: 'b', b: 'c' } }, { ...EMPTY, parents: { b: 'c' } }],
  [
    'spellings disagreeing on a parent',
    { parents: { A: 'p', a: 'q', B: 'p', b: 'P' } },
    { ...EMPTY, parents: { b: 'p' } },
  ],
  [
    'spellings disagreeing on order',
    { order: { A: 1, a: 2, B: 3, b: 3 } },
    { ...EMPTY, order: { b: 3 } },
  ],
  [
    'unfolded keys',
    { parents: { ' C ': ' Q ' }, disabled: ['B', 'b', 'general', 7] },
    { ...EMPTY, parents: { c: 'q' }, disabled: ['b'] },
  ],
  [
    'names no category lists',
    { parents: { a: 'ghost', ghost: 'p' }, disabled: ['ghost'], order: { ghost: 1 } },
    EMPTY,
  ],
];

/** `raw` with every keyed record's entries reversed. */
function reversed(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const flip = (record) =>
    record && typeof record === 'object' && !Array.isArray(record)
      ? Object.fromEntries(Object.entries(record).toReversed())
      : record;
  return { parents: flip(raw.parents), disabled: raw.disabled, order: flip(raw.order) };
}

describe('normalizeCategoryTree', () => {
  for (const [label, raw, expected] of MALFORMED) {
    it(`normalizes ${label} deterministically and idempotently`, () => {
      const once = normalizeCategoryTree(raw, VOCABULARY);
      assert.deepStrictEqual(once, expected);
      assert.equal(
        JSON.stringify(normalizeCategoryTree(reversed(raw), VOCABULARY)),
        JSON.stringify(once)
      );
      assert.deepStrictEqual(normalizeCategoryTree(once, VOCABULARY), once);
    });
  }

  it('prunes keys naming no category only against a known basis', () => {
    const raw = { parents: { a: 'ghost' }, disabled: ['ghost'], order: { ghost: 1 } };
    assert.deepStrictEqual(normalizeCategoryTree(raw, null), raw);
    assert.deepStrictEqual(normalizeCategoryTree(raw, ['A']), EMPTY);
  });
});

describe('addCategory', () => {
  it('adds at the top level or under a top-level parent, with its icon', () => {
    const top = addCategory(state(), { name: ' Tinkering ', icon: 'fas fa-gear' });
    assert.equal(top.key, 'tinkering');
    assert.ok(top.next.vocabulary.includes('Tinkering'));
    assert.equal(top.next.icons.tinkering, 'fas fa-gear');
    assert.deepEqual(outlineOf(top).slice(-2), ['alchemy', 'tinkering']);
    const child = addCategory(state(), { name: 'Locks', parentKey: 'FORGING' });
    assert.deepEqual(outlineOf(child).slice(1, 5), [
      'forging',
      '>weaponsmithing',
      '>armoursmithing',
      '>locks',
    ]);
  });

  it('refuses an empty, reserved or taken name and a bad parent', () => {
    const rows = [
      [{ name: '  ' }, 'category-name-empty'],
      [{ name: 'General' }, 'category-name-reserved'],
      [{ name: ' forging ' }, 'category-name-taken'],
      [{ name: 'New', parentKey: 'ghost' }, 'category-unknown'],
      [{ name: 'New', parentKey: 'general' }, 'category-bad-parent'],
      [{ name: 'New', parentKey: 'rope' }, 'category-third-level'],
    ];
    for (const [input, code] of rows)
      assert.equal(codeOf(addCategory(state(), input)), code, input.name);
  });

  it('gives a clean top-level node after the last category is deleted, though the basis is unknown', () => {
    const solo = {
      vocabulary: ['Solo'],
      tree: { disabled: ['solo'], order: { solo: 0 } },
      icons: { solo: 'fas fa-x' },
    };
    const removed = deleteCategory(solo, 'solo');
    assert.deepStrictEqual(
      [removed.next.vocabulary, removed.next.tree, removed.next.icons],
      [[], EMPTY, {}]
    );
    const stale = { parents: { solo: 'gone' }, disabled: ['solo'], order: { solo: 4 } };
    assert.deepStrictEqual(
      normalizeCategoryTree(stale, null),
      stale,
      'an unknown basis prunes nothing'
    );
    const added = addCategory({ vocabulary: [], tree: stale, icons: solo.icons }, { name: 'Solo' });
    assert.deepStrictEqual([added.next.tree, added.next.icons], [EMPTY, {}]);
    const node = categoryTreeView(added.next.vocabulary, added.next.tree).byKey.get('solo');
    assert.deepEqual([node.parentKey, node.enabled, node.placed], ['', true, false]);
  });
});

describe('renameCategory', () => {
  it('keeps a renamed parent’s children, icon, order and disabled state', () => {
    const forging = renameCategory(state(), 'forging', 'Smithing');
    assert.deepEqual([forging.key, forging.fromSpellings], ['smithing', ['Forging']]);
    assert.deepEqual(outlineOf(forging).slice(1, 4), [
      'smithing',
      '>weaponsmithing',
      '>armoursmithing',
    ]);
    assert.deepEqual(forging.next.icons, { general: 'fas fa-box', smithing: 'fas fa-hammer' });
    assert.equal(forging.next.tree.order.smithing, 0);
    const sundries = renameCategory(state(), 'sundries', 'Odds');
    assert.deepEqual(sundries.next.tree.disabled, ['odds']);
    assert.equal(sundries.next.tree.parents.rope, 'odds');
    const child = renameCategory(state(), 'rope', 'Twine');
    assert.equal(child.next.tree.parents.twine, 'sundries');
  });

  it('accepts a change of case alone and merges every spelling of the key', () => {
    const cased = renameCategory(state(), 'forging', 'FORGING');
    assert.equal(cased.key, 'forging');
    assert.equal(cased.next.vocabulary[0], 'FORGING');
    assert.deepStrictEqual(cased.next.tree, normalizeCategoryTree(STATE.tree, STATE.vocabulary));
    const merged = renameCategory(
      { vocabulary: ['Ore', 'Reagent', 'reagent'] },
      'reagent',
      'Salts'
    );
    assert.deepEqual(
      [merged.next.vocabulary, merged.fromSpellings],
      [
        ['Ore', 'Salts'],
        ['Reagent', 'reagent'],
      ]
    );
  });

  it('refuses general, an unknown key and a bad name', () => {
    const rows = [
      ['general', 'Misc', 'category-locked'],
      ['ghost', 'Misc', 'category-unknown'],
      ['forging', '', 'category-name-empty'],
      ['forging', 'general', 'category-name-reserved'],
      ['forging', 'alchemy', 'category-name-taken'],
    ];
    for (const [key, name, code] of rows)
      assert.equal(codeOf(renameCategory(state(), key, name)), code, key);
  });
});

/** The index `TreeTable` reports, under `pinLocked`, for a move of `id` to `slot` of `parentId`. */
function reportedIndex(view, id, parentId, slot) {
  const rows = view.roots.flatMap((node) => [
    { id: node.key, label: node.name, locked: node.locked },
    ...node.children.map((child) => ({ id: child.key, parentId: node.key, label: child.name })),
  ]);
  return planMove(treeNodesOf(rows), id, parentId, slot, { reparent: true, pinLocked: true });
}

describe('placeCategory', () => {
  it('writes the whole level of unplaced rows and lands at the index TreeTable reports', () => {
    const flat = { vocabulary: ['A', 'B', 'C', 'D'] };
    const view = categoryTreeView(flat.vocabulary, null);
    const move = reportedIndex(view, 'd', '', 2);
    const placed = placeCategory(flat, 'd', '', move.index);
    assert.deepEqual(placed.next.tree.order, { a: 0, b: 2, c: 3, d: 1 });
    assert.equal(outlineOf(placed).indexOf('d'), move.position - 1);
  });

  it('reparents into a level and out to the top level', () => {
    const into = placeCategory(state(), 'alchemy', 'forging', 0);
    assert.deepEqual(outlineOf(into).slice(1, 5), [
      'forging',
      '>alchemy',
      '>weaponsmithing',
      '>armoursmithing',
    ]);
    const out = placeCategory(state(), 'rope', '', 0);
    assert.deepEqual(outlineOf(out).slice(0, 3), ['general', 'rope', 'forging']);
    assert.equal(Object.hasOwn(out.next.tree.parents, 'rope'), false);
  });

  it('refuses a locked, unknown or misplaced move', () => {
    const rows = [
      ['general', '', 0, 'category-locked'],
      ['ghost', '', 0, 'category-unknown'],
      ['alchemy', 'general', 0, 'category-bad-parent'],
      ['alchemy', 'alchemy', 0, 'category-bad-parent'],
      ['alchemy', 'rope', 0, 'category-third-level'],
      ['forging', 'sundries', 0, 'category-third-level'],
      ['alchemy', 'ghost', 0, 'category-unknown'],
      ['alchemy', '', -1, 'category-move-range'],
      ['alchemy', '', 3, 'category-move-range'],
      ['alchemy', '', 1.5, 'category-move-range'],
    ];
    for (const [key, parent, index, code] of rows) {
      assert.equal(
        codeOf(placeCategory(state(), key, parent, index)),
        code,
        `${key} ${parent} ${index}`
      );
    }
  });
});

describe('setCategoryEnabled and setCategoryIcon', () => {
  it('switches a category and sets or clears an icon, general’s included', () => {
    assert.deepEqual(setCategoryEnabled(state(), 'Sundries', true).next.tree.disabled, []);
    assert.deepEqual(setCategoryEnabled(state(), 'alchemy', false).next.tree.disabled, [
      'alchemy',
      'sundries',
    ]);
    assert.equal(codeOf(setCategoryEnabled(state(), 'general', false)), 'category-locked');
    assert.equal(
      setCategoryIcon(state(), 'general', 'fas fa-star').next.icons.general,
      'fas fa-star'
    );
    assert.equal(
      Object.hasOwn(setCategoryIcon(state(), 'forging', '').next.icons, 'forging'),
      false
    );
    assert.equal(codeOf(setCategoryIcon(state(), 'ghost', 'fas fa-x')), 'category-unknown');
  });
});

describe('deleteCategory', () => {
  it('flattens children into the parent’s place and drops its icon', () => {
    const result = deleteCategory(state(), 'forging');
    assert.deepEqual(
      [result.reassignTo, result.flattened],
      ['general', ['weaponsmithing', 'armoursmithing']]
    );
    assert.deepEqual(outlineOf(result), [
      'general',
      'weaponsmithing',
      'armoursmithing',
      'sundries',
      '>rope',
      'alchemy',
    ]);
    assert.deepEqual(result.next.icons, { general: 'fas fa-box' });
    assert.equal(result.next.vocabulary.includes('Forging'), false);
  });

  it('keeps an off parent’s flattened children off, so they are no destination', () => {
    assert.equal(
      codeOf(deleteCategory(state(), 'sundries', 'Rope')),
      'category-destination-not-assignable'
    );
    const result = deleteCategory(state(), 'sundries', 'alchemy');
    assert.deepEqual([result.reassignTo, result.next.tree.disabled], ['Alchemy', ['rope']]);
    assert.equal(deleteCategory(state(), 'forging', 'WEAPONSMITHING').reassignTo, 'Weaponsmithing');
  });

  it('refuses general, an unknown key and an unassignable destination', () => {
    const rows = [
      ['general', '', 'category-locked'],
      ['ghost', '', 'category-unknown'],
      ['alchemy', 'alchemy', 'category-destination-not-assignable'],
      ['alchemy', 'ghost', 'category-destination-not-assignable'],
    ];
    for (const [key, to, code] of rows)
      assert.equal(codeOf(deleteCategory(state(), key, to)), code, key);
  });
});

describe('names that are object members', () => {
  it('treats constructor and __proto__ as ordinary categories through every write', () => {
    let current = { vocabulary: [], tree: emptyCategoryTree(), icons: {} };
    const step = (result) => {
      assert.ok(result.ok, result.code);
      current = result.next;
      return result;
    };
    step(addCategory(current, { name: 'constructor', icon: 'fas fa-a' }));
    step(addCategory(current, { name: '__proto__', parentKey: 'constructor', icon: 'fas fa-b' }));
    step(addCategory(current, { name: 'toString' }));
    step(placeCategory(current, 'tostring', 'constructor', 0));
    step(setCategoryEnabled(current, '__proto__', false));
    const roundTrip = JSON.parse(JSON.stringify(current));
    assert.deepStrictEqual(
      normalizeCategoryTree(roundTrip.tree, roundTrip.vocabulary),
      current.tree
    );
    assert.equal(Object.getPrototypeOf(current.tree.parents), Object.prototype);
    assert.deepEqual(Object.entries(current.tree.parents), [
      ['__proto__', 'constructor'],
      ['tostring', 'constructor'],
    ]);
    assert.deepEqual(current.tree.disabled, ['__proto__']);
    assert.equal(
      current.icons.__proto__ === 'fas fa-b' && Object.hasOwn(current.icons, '__proto__'),
      true
    );
    step(renameCategory(current, 'constructor', 'hasOwnProperty'));
    assert.deepEqual(Object.values(current.tree.parents), ['hasownproperty', 'hasownproperty']);
    const refused = deleteCategory(current, 'hasownproperty', '__proto__');
    assert.equal(codeOf(refused), 'category-destination-not-assignable', 'an off child stays off');
    const removed = step(deleteCategory(current, 'hasownproperty', 'tostring'));
    assert.deepEqual([removed.reassignTo, removed.fromSpellings], ['toString', ['hasOwnProperty']]);
    assert.deepEqual([current.tree.parents, current.tree.disabled], [{}, ['__proto__']]);
    assert.deepEqual(Object.keys(current.icons), ['__proto__']);
  });
});
