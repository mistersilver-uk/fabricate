/** `TreeTable`'s row model: the two-level tree, the rows a collapse leaves, and the keys' moves. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  countTemplateFor,
  idSetOf,
  idText,
  openIdsOf,
  shownNodesOf,
  toggledIds,
  treeKeyMove,
  treeNodesOf,
} from '../../src/ui/svelte/util/treeTableRows.js';

const ROWS = Object.freeze([
  { id: 'work', label: 'Work' },
  { id: 'bounty', parentId: 'work', label: 'Bounty' },
  { id: 'escort', parentId: 'work', label: 'Escort' },
  { id: 'learn', label: 'Learning' },
  { id: 'train', parentId: 'learn', label: 'Training' },
  { id: 'travel', label: 'Travel' },
]);

const ids = (nodes) => nodes.map((node) => node.id);

describe('treeNodesOf', () => {
  it('draws each parent followed by its children, with level, position and set size', () => {
    const nodes = treeNodesOf(ROWS);
    assert.deepEqual(ids(nodes), ['work', 'bounty', 'escort', 'learn', 'train', 'travel']);
    assert.deepEqual(
      nodes.map((node) => [node.level, node.parentId, node.posinset, node.setsize, node.last]),
      [
        [1, '', 1, 3, false],
        [2, 'work', 1, 2, false],
        [2, 'work', 2, 2, true],
        [1, '', 2, 3, false],
        [2, 'learn', 1, 1, true],
        [1, '', 3, 3, false],
      ]
    );
    assert.deepEqual(nodes[0].childIds, ['bounty', 'escort']);
    assert.equal(nodes[0].row, ROWS[0], 'the caller row travels as given');
  });

  it('gathers a child listed before its parent under that parent', () => {
    const nodes = treeNodesOf([ROWS[1], ROWS[0]]);
    assert.deepEqual(ids(nodes), ['work', 'bounty']);
  });

  it('draws at level 1 a row whose parent is absent, itself, or a child', () => {
    const nodes = treeNodesOf([
      { id: 'a', label: 'A' },
      { id: 'b', parentId: 'a', label: 'B' },
      { id: 'c', parentId: 'b', label: 'C' },
      { id: 'd', parentId: 'gone', label: 'D' },
      { id: 'e', parentId: 'e', label: 'E' },
    ]);
    assert.deepEqual(
      nodes.map((node) => [node.id, node.level]),
      [
        ['a', 1],
        ['b', 2],
        ['c', 1],
        ['d', 1],
        ['e', 1],
      ]
    );
  });

  it('draws two rows that name each other as parents both at level 1', () => {
    const nodes = treeNodesOf([
      { id: 'a', parentId: 'b' },
      { id: 'b', parentId: 'a' },
    ]);
    assert.deepEqual(
      nodes.map((node) => node.level),
      [1, 1]
    );
  });

  it('drops a non-object, a blank id and a repeated id, and reads a number id as text', () => {
    const nodes = treeNodesOf([null, 'x', { label: 'none' }, { id: ' ' }, { id: 7 }, { id: '7' }]);
    assert.deepEqual(ids(nodes), ['7']);
    assert.deepEqual(treeNodesOf('rows'), []);
  });
});

describe('treeNodesOf at depth 3', () => {
  const DEEP = Object.freeze([
    { id: 'parts', label: 'Creature parts' },
    { id: 'wax', parentId: 'parts', label: 'Beeswax' },
    { id: 'hides', parentId: 'parts', label: 'Hides' },
    { id: 'leather', parentId: 'hides', label: 'Leather' },
    { id: 'strap', parentId: 'leather', label: 'Strap' },
    { id: 'water', label: 'Water' },
  ]);

  it('files a grandchild under its parent at level 3, each parent followed by its own rows', () => {
    const nodes = treeNodesOf(DEEP, 3);
    assert.deepEqual(ids(nodes), ['parts', 'wax', 'hides', 'leather', 'strap', 'water']);
    assert.deepEqual(
      nodes.map((node) => [node.level, node.parentId, node.posinset, node.setsize, node.last]),
      [
        [1, '', 1, 3, false],
        [2, 'parts', 1, 2, false],
        [2, 'parts', 2, 2, true],
        [3, 'hides', 1, 1, true],
        [1, '', 2, 3, false],
        [1, '', 3, 3, false],
      ],
      'a row a fourth level down draws at level 1'
    );
    assert.deepEqual(nodes[2].childIds, ['leather']);
  });

  it('keeps two levels at any other depth', () => {
    const levels = (depth) => treeNodesOf(DEEP, depth).map((node) => node.level);
    assert.deepEqual(levels(2), levels(undefined));
    assert.deepEqual(levels('3'), levels(2));
    assert.equal(levels(2).includes(3), false);
  });

  it('shows a grandchild only while its parent and that parent are open', () => {
    const nodes = treeNodesOf(DEEP, 3);
    assert.equal(ids(shownNodesOf(nodes, idSetOf(['hides']))).includes('leather'), false);
    assert.equal(ids(shownNodesOf(nodes, idSetOf(['parts', 'hides']))).includes('leather'), true);
  });

  it('steps Left from a grandchild to its parent and Right into an open child', () => {
    const nodes = treeNodesOf(DEEP, 3);
    const open = idSetOf(['parts', 'hides']);
    const shown = shownNodesOf(nodes, open);
    const at = (id) => shown.findIndex((node) => node.id === id);
    assert.deepEqual(treeKeyMove(shown, at('leather'), 'ArrowLeft', open), { focus: 'hides' });
    assert.deepEqual(treeKeyMove(shown, at('hides'), 'ArrowRight', open), { focus: 'leather' });
    assert.deepEqual(treeKeyMove(shown, at('hides'), 'ArrowLeft', open), {
      toggle: 'hides',
      expanded: false,
    });
  });
});

describe('openIdsOf and shownNodesOf', () => {
  const nodes = treeNodesOf(ROWS);

  it('opens every parent that is not closed', () => {
    assert.deepEqual([...openIdsOf(nodes, idSetOf([]))], ['work', 'learn']);
    assert.deepEqual([...openIdsOf(nodes, idSetOf(['work']))], ['learn']);
  });

  it('opens a parent the rows newly carry, since the viewer never closed it', () => {
    const closed = idSetOf(['work']);
    const more = treeNodesOf([
      ...ROWS,
      { id: 'trade', label: 'Trade' },
      { id: 'ship', parentId: 'trade' },
    ]);
    assert.deepEqual([...openIdsOf(more, closed)], ['learn', 'trade']);
  });

  it('shows a child only while its parent is open', () => {
    const open = idSetOf(['learn']);
    assert.deepEqual(ids(shownNodesOf(nodes, open)), ['work', 'learn', 'train', 'travel']);
    assert.deepEqual(ids(shownNodesOf(nodes, idSetOf([]))), ['work', 'learn', 'travel']);
  });
});

describe('idText, idSetOf and toggledIds', () => {
  it('reads a string or number id as trimmed text, and anything else as blank', () => {
    assert.deepEqual([' a ', 7, null, {}, true].map(idText), ['a', '7', '', '', '']);
    assert.deepEqual([...idSetOf([' a', 7, '', null, 'a'])], ['a', '7']);
    assert.deepEqual([...idSetOf('a')], []);
  });

  it('adds or removes one id in a new set, leaving the given set as it was', () => {
    const given = idSetOf(['a']);
    const added = toggledIds(given, 'b', true);
    assert.deepEqual([...added], ['a', 'b']);
    assert.deepEqual([...toggledIds(added, 'a', false)], ['b']);
    assert.deepEqual([...given], ['a'], 'the given set is not mutated');
    assert.notEqual(added, given);
  });
});

describe('treeKeyMove', () => {
  const nodes = treeNodesOf(ROWS);
  const open = idSetOf(['work']);
  const shown = shownNodesOf(nodes, open);
  const at = (id) => shown.findIndex((node) => node.id === id);
  const move = (id, key) => treeKeyMove(shown, at(id), key, open);

  it('moves one row up and down and stops at the ends', () => {
    assert.deepEqual(move('work', 'ArrowDown'), { focus: 'bounty' });
    assert.deepEqual(move('bounty', 'ArrowUp'), { focus: 'work' });
    assert.equal(move('work', 'ArrowUp'), null);
    assert.equal(move('travel', 'ArrowDown'), null);
  });

  it('reaches the first and last shown rows with Home and End', () => {
    assert.deepEqual(move('escort', 'Home'), { focus: 'work' });
    assert.deepEqual(move('work', 'End'), { focus: 'travel' });
  });

  it('opens a closed parent with Right, and moves into an open one', () => {
    assert.deepEqual(move('learn', 'ArrowRight'), { toggle: 'learn', expanded: true });
    assert.deepEqual(move('work', 'ArrowRight'), { focus: 'bounty' });
    assert.equal(move('travel', 'ArrowRight'), null, 'a row with no children');
  });

  it('closes an open parent with Left, and moves from a child to its parent', () => {
    assert.deepEqual(move('work', 'ArrowLeft'), { toggle: 'work', expanded: false });
    assert.deepEqual(move('escort', 'ArrowLeft'), { focus: 'work' });
    assert.equal(move('learn', 'ArrowLeft'), null, 'a closed level-1 row');
  });

  it('does nothing for another key or an index off the list', () => {
    assert.equal(move('work', 'a'), null);
    assert.equal(treeKeyMove(shown, 99, 'ArrowDown', open), null);
  });
});

describe('countTemplateFor', () => {
  it('takes a string as it is, and a pair by the count', () => {
    const pair = { one: 'one {count}', other: 'many {count}' };
    assert.equal(countTemplateFor('{count}', 1), '{count}');
    assert.equal(countTemplateFor(pair, 1), pair.one);
    assert.equal(countTemplateFor(pair, 2), pair.other);
    assert.equal(countTemplateFor({ one: 'x' }, 3), '');
    assert.equal(countTemplateFor(null, 3), '');
  });
});
