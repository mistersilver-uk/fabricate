/**
 * `TreeTable`'s move rules as data: where a key or a drop may land a row, the index it reports
 * under `pinLocked`, the moves it refuses, the filtered flat list and the move's sentence.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  dropOn,
  isMovable,
  keyMove,
  moveSentence,
  moveShortcuts,
  planMove,
  topEndMove,
} from '../../src/ui/svelte/util/treeTableMoves.js';
import { filteredNodesOf, treeNodesOf } from '../../src/ui/svelte/util/treeTableRows.js';

const ROWS = Object.freeze([
  { id: 'work', label: 'Work for others', locked: true },
  { id: 'bounty', parentId: 'work', label: 'Bounty', locked: true },
  { id: 'patrol', parentId: 'work', label: 'Patrol' },
  { id: 'haul', parentId: 'work', label: 'Haul', sub: 'Off' },
  { id: 'learn', label: 'Learning', locked: true },
  { id: 'guild', parentId: 'learn', label: 'Guild examination' },
  { id: 'travel', label: 'Travel' },
  { id: 'crafts', label: 'Crafts' },
  { id: 'smith', parentId: 'crafts', label: 'Smithing' },
  { id: 'misc', label: 'Odd jobs' },
]);
const NODES = treeNodesOf(ROWS);
const nodeOf = (id) => NODES.find((node) => node.id === id);
const PINNED = Object.freeze({ reparent: true, pinLocked: true });
const REPARENT = Object.freeze({ reparent: true });

/** The reported triple of a move, or `null`, so a failure prints the call `onReorder` would get. */
const reported = (move) => move && [move.id, move.parentId, move.index];

describe('TreeTable move rules', () => {
  it('never moves a locked row, by key, by drop or to the top level', () => {
    for (const id of ['work', 'bounty', 'learn']) {
      for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
        assert.equal(keyMove(NODES, id, key, REPARENT), null, `${id} ${key}`);
      }
      assert.equal(topEndMove(NODES, id, REPARENT), null, id);
      assert.equal(dropOn(NODES, id, nodeOf('travel'), 0.1, false, REPARENT), null, id);
    }
    assert.equal(isMovable(nodeOf('bounty'), true), false);
    assert.equal(isMovable(nodeOf('patrol'), false), false, 'a table that is not reorderable');
    assert.equal(isMovable(nodeOf('patrol'), true), true);
  });

  it('steps a row among its siblings with Alt and Up or Down, refusing past either end', () => {
    assert.deepEqual(reported(keyMove(NODES, 'haul', 'ArrowUp')), ['haul', 'work', 1]);
    assert.deepEqual(reported(keyMove(NODES, 'travel', 'ArrowDown')), ['travel', '', 3]);
    assert.equal(keyMove(NODES, 'haul', 'ArrowDown'), null, 'the last child');
    assert.equal(keyMove(NODES, 'misc', 'ArrowDown'), null, 'the last top-level row');
    assert.equal(keyMove(NODES, 'guild', 'ArrowUp'), null, 'the only child');
  });

  it('never lands a move before a locked sibling under pinLocked, and counts only unlocked rows', () => {
    assert.deepEqual(reported(keyMove(NODES, 'patrol', 'ArrowUp')), ['patrol', 'work', 0]);
    assert.equal(keyMove(NODES, 'patrol', 'ArrowUp', PINNED), null, 'Bounty is locked');
    assert.equal(keyMove(NODES, 'travel', 'ArrowUp', PINNED), null, 'Learning is locked');
    assert.deepEqual(reported(keyMove(NODES, 'haul', 'ArrowUp', PINNED)), ['haul', 'work', 0]);
    assert.deepEqual(reported(keyMove(NODES, 'misc', 'ArrowUp', PINNED)), ['misc', '', 1]);
    assert.deepEqual(reported(keyMove(NODES, 'misc', 'ArrowUp')), ['misc', '', 3]);
    assert.equal(planMove(NODES, 'travel', '', 0, PINNED), null, 'the head of the level');
  });

  it('changes level only with reparent', () => {
    assert.equal(keyMove(NODES, 'guild', 'ArrowLeft'), null);
    assert.equal(keyMove(NODES, 'travel', 'ArrowRight'), null);
    assert.notEqual(dropOn(NODES, 'travel', nodeOf('crafts'), 0.5, true).mark, 'into');
    assert.equal(planMove(NODES, 'patrol', 'crafts', 0), null);
  });

  it('takes a child out after its parent with Alt and Left, past any locked row under pinLocked', () => {
    const out = keyMove(NODES, 'guild', 'ArrowLeft', REPARENT);
    assert.deepEqual(reported(out), ['guild', '', 2]);
    assert.deepEqual([out.position, out.total], [3, 6]);
    assert.deepEqual(reported(keyMove(NODES, 'guild', 'ArrowLeft', PINNED)), ['guild', '', 0]);
    assert.deepEqual(reported(keyMove(NODES, 'patrol', 'ArrowLeft', PINNED)), ['patrol', '', 0]);
  });

  it('files a top-level row last under the one above with Alt and Right', () => {
    assert.deepEqual(reported(keyMove(NODES, 'travel', 'ArrowRight', REPARENT)), [
      'travel',
      'learn',
      1,
    ]);
    assert.deepEqual(reported(keyMove(NODES, 'misc', 'ArrowRight', PINNED)), ['misc', 'crafts', 1]);
    assert.equal(keyMove(NODES, 'work', 'ArrowRight', REPARENT), null, 'nothing above');
  });

  it('files no row under a leaf, by plan or drop, and moves the leaf itself as before', () => {
    for (const leaf of [false, true]) {
      const nodes = treeNodesOf(ROWS.map((row) => (row.id === 'travel' ? { ...row, leaf } : row)));
      const travel = nodes.find((node) => node.id === 'travel');
      const filed = reported(planMove(nodes, 'smith', 'travel', 0, REPARENT));
      assert.deepEqual(filed, leaf ? null : ['smith', 'travel', 0], `leaf ${leaf}`);
      const drop = dropOn(nodes, 'misc', travel, 0.5, false, REPARENT);
      assert.deepEqual(
        [reported(drop.move), drop.mark],
        leaf ? [['misc', '', 3], 'after'] : [['misc', 'travel', 0], 'into'],
        `a leaf's middle lands beside it, leaf ${leaf}`
      );
      assert.deepEqual(reported(keyMove(nodes, 'travel', 'ArrowDown')), ['travel', '', 3]);
      assert.deepEqual(reported(keyMove(nodes, 'misc', 'ArrowRight', REPARENT)), [
        'misc',
        'crafts',
        1,
      ]);
    }
  });

  it('keeps a row with children at the top level', () => {
    assert.equal(keyMove(NODES, 'crafts', 'ArrowRight', REPARENT), null);
    assert.equal(planMove(NODES, 'crafts', 'learn', 1, REPARENT), null);
    assert.equal(dropOn(NODES, 'crafts', nodeOf('guild'), 0.25, false, REPARENT), null);
    assert.deepEqual(reported(keyMove(NODES, 'crafts', 'ArrowUp', REPARENT)), ['crafts', '', 2]);
  });

  it('refuses a parent that is the row, a child, or unknown', () => {
    assert.equal(planMove(NODES, 'travel', 'travel', 0, REPARENT), null);
    assert.equal(planMove(NODES, 'travel', 'guild', 0, REPARENT), null);
    assert.equal(planMove(NODES, 'travel', 'nowhere', 0, REPARENT), null);
    assert.equal(planMove(NODES, 'nowhere', '', 0, REPARENT), null);
    assert.equal(planMove(NODES, 'travel', '', 9, REPARENT), null);
  });

  it('drops beside a child by its half and into a top-level row by its middle', () => {
    const before = dropOn(NODES, 'haul', nodeOf('patrol'), 0.2, false);
    assert.deepEqual(
      [reported(before.move), before.mark, before.at],
      [['haul', 'work', 1], 'before', 'patrol']
    );
    const into = dropOn(NODES, 'travel', nodeOf('crafts'), 0.5, true, REPARENT);
    assert.deepEqual([reported(into.move), into.mark], [['travel', 'crafts', 1], 'into']);
    const edge = dropOn(NODES, 'misc', nodeOf('travel'), 0.1, false, REPARENT);
    assert.deepEqual([reported(edge.move), edge.mark], [['misc', '', 2], 'before']);
    const under = dropOn(NODES, 'travel', nodeOf('crafts'), 0.9, false, REPARENT);
    assert.deepEqual([reported(under.move), under.mark], [['travel', '', 3], 'after']);
    const openParent = dropOn(NODES, 'travel', nodeOf('crafts'), 0.9, true, REPARENT);
    assert.equal(openParent.mark, 'into', 'an open parent’s bottom edge files under it');
  });

  it('falls back beside a top-level row when filing under it is refused', () => {
    const beside = dropOn(NODES, 'misc', nodeOf('travel'), 0.6, false);
    assert.deepEqual([reported(beside.move), beside.mark], [['misc', '', 3], 'after']);
    assert.equal(dropOn(NODES, 'misc', nodeOf('misc'), 0.5, false), null, 'a row on itself');
  });

  it('takes a child out after its parent from the left band of a child row, with reparent', () => {
    const out = dropOn(NODES, 'patrol', nodeOf('bounty'), 0.5, false, REPARENT, true);
    assert.deepEqual(
      [reported(out.move), out.mark, out.at],
      [['patrol', '', 1], 'after', 'haul'],
      'after Work for others, marked under its last child'
    );
    const pinned = dropOn(NODES, 'patrol', nodeOf('bounty'), 0.5, false, PINNED, true);
    assert.deepEqual(reported(pinned.move), ['patrol', '', 0], 'past the locked Learning');
    const plain = dropOn(NODES, 'haul', nodeOf('patrol'), 0.2, false, {}, true);
    assert.equal(plain.mark, 'before', 'without reparent the band is the row');
  });

  it('marks the last child of an open parent a row lands after, where the row lands', () => {
    const open = dropOn(NODES, 'crafts', nodeOf('work'), 0.6, true, REPARENT);
    assert.deepEqual(
      [reported(open.move), open.mark, open.at],
      [['crafts', '', 1], 'after', 'haul'],
      'after the open parent’s children'
    );
    const closed = dropOn(NODES, 'crafts', nodeOf('work'), 0.6, false, REPARENT);
    assert.deepEqual([closed.mark, closed.at], ['after', 'work']);
  });

  it('ends the top level from the zones, unless the row already does', () => {
    assert.deepEqual(reported(topEndMove(NODES, 'travel')), ['travel', '', 4]);
    assert.equal(topEndMove(NODES, 'misc'), null);
    assert.equal(topEndMove(NODES, 'guild'), null, 'a child without reparent');
    assert.deepEqual(reported(topEndMove(NODES, 'guild', PINNED)), ['guild', '', 3]);
  });

  it('names only the move keys a row takes where it stands', () => {
    assert.equal(moveShortcuts(NODES, 'patrol'), 'Alt+ArrowUp Alt+ArrowDown');
    assert.equal(
      moveShortcuts(NODES, 'patrol', PINNED),
      'Alt+ArrowDown Alt+ArrowLeft',
      'not up past a locked sibling, and out to the top level'
    );
    assert.equal(
      moveShortcuts(NODES, 'travel', REPARENT),
      'Alt+ArrowUp Alt+ArrowDown Alt+ArrowRight'
    );
    assert.equal(
      moveShortcuts(NODES, 'crafts', REPARENT),
      'Alt+ArrowUp Alt+ArrowDown',
      'a row with children never goes under another'
    );
    assert.equal(moveShortcuts(NODES, 'misc'), 'Alt+ArrowUp', 'the last row');
    assert.equal(moveShortcuts(NODES, 'work', REPARENT), '', 'a locked row');
  });

  it('speaks a move within a level as the list does, and across levels by its parent', () => {
    const asked = [];
    const localize = (key, data) => {
      asked.push([key, data ?? null]);
      return data ? `${key}|${JSON.stringify(data)}` : key;
    };
    moveSentence(localize, NODES, keyMove(NODES, 'haul', 'ArrowUp'));
    moveSentence(localize, NODES, keyMove(NODES, 'travel', 'ArrowRight', REPARENT));
    moveSentence(localize, NODES, keyMove(NODES, 'guild', 'ArrowLeft', REPARENT));
    const keyed = asked
      .filter(([, data]) => data)
      .map(([key, data]) => [key.split('.').at(-1), data]);
    assert.deepEqual(keyed, [
      ['ReorderedAnnouncement', { name: 'Haul', position: '2', total: '3' }],
      ['MovedInto', { name: 'Travel', parent: 'Learning', position: '2', total: '2' }],
      ['MovedToTop', { name: 'Guild examination', parent: '', position: '3', total: '6' }],
    ]);
    const own = moveSentence(
      localize,
      NODES,
      keyMove(NODES, 'travel', 'ArrowRight', REPARENT),
      '{parent}'
    );
    assert.equal(own, 'Learning', 'a caller template is filled with the new parent');
  });
});

describe('TreeTable filtered rows', () => {
  const inParent = (parent) => `<${parent}>`;

  it('keeps the rows whose label holds the search, flat, each child naming its parent', () => {
    const flat = filteredNodesOf(NODES, '  A ', inParent);
    assert.deepEqual(
      flat.map((node) => [node.id, node.level, node.parentId, node.childIds.length]),
      NODES.filter((node) =>
        [node.row.label, nodeOf(node.parentId)?.row.label ?? ''].some((label) =>
          label.toLowerCase().includes('a')
        )
      ).map((node) => [node.id, 1, '', 0])
    );
    assert.ok(flat.length > 1 && flat.length < NODES.length, 'some rows match and some do not');
    const haul = flat.find((node) => node.id === 'haul');
    assert.deepEqual(haul.row.sub.split(' · '), [inParent('Work for others'), 'Off']);
    assert.equal(flat.find((node) => node.id === 'learn').row.sub, '', 'a top-level match');
    assert.deepEqual(
      flat.map((node) => [node.posinset, node.setsize]),
      flat.map((_, at) => [at + 1, flat.length])
    );
  });

  it('keeps every child of a matching parent, in tree order, each naming the parent', () => {
    const flat = filteredNodesOf(NODES, 'learn', inParent);
    assert.deepEqual(
      flat.map((node) => [node.id, node.row.sub]),
      [
        ['learn', ''],
        ['guild', inParent('Learning')],
      ],
      'Guild examination does not hold the search, but its parent does'
    );
    assert.deepEqual(
      filteredNodesOf(NODES, 'smith', inParent).map((node) => node.id),
      ['smith'],
      'a matching child keeps no parent that does not match'
    );
  });

  it('matches nothing for words no label holds', () => {
    assert.deepEqual(filteredNodesOf(NODES, 'zzz', inParent), []);
  });
});
