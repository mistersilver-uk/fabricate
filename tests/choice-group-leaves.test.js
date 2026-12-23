/**
 * The leaf helpers every "each referenced row" walker reads a choice group through: an ingredient
 * option with its legacy nested `alternatives`, and a result choice group's alternatives.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { alternativeLeaves, resultLeaves } from '../src/utils/choiceGroupShape.js';
import { groupLeaves, optionLeaves } from '../src/utils/ingredientOptionLeaves.js';

const component = (componentId, extra = {}) => ({
  match: { type: 'component', componentId },
  ...extra,
});

describe('optionLeaves', () => {
  it('is the option alone when it has no legacy alternatives', () => {
    const option = component('iron');
    assert.deepEqual(optionLeaves(option), [option]);
  });

  it('keeps the option and then each of its legacy nested alternatives', () => {
    const tin = component('tin');
    const copper = component('copper');
    const option = component('iron', { alternatives: [tin, copper] });
    const leaves = optionLeaves(option);
    assert.equal(leaves.length, 3);
    assert.ok(leaves[0] === option && leaves[1] === tin && leaves[2] === copper);
  });

  it('walks alternatives nested at any depth, depth first', () => {
    const deep = component('silver');
    const tin = component('tin', { alternatives: [deep] });
    const copper = component('copper');
    const option = component('iron', { alternatives: [tin, copper] });
    const ids = optionLeaves(option).map((leaf) => leaf.match.componentId);
    assert.deepEqual(ids, ['iron', 'tin', 'silver', 'copper']);
  });

  it('returns a malformed option as its only leaf so the caller keeps its own guard', () => {
    assert.deepEqual(optionLeaves(null), [null]);
    assert.deepEqual(optionLeaves({ alternatives: 'not-a-list' }).length, 1);
  });
});

describe('groupLeaves', () => {
  it('flattens every option of a group, in option order, alternatives after their option', () => {
    const group = {
      options: [component('iron', { alternatives: [component('tin')] }), component('copper')],
    };
    const ids = groupLeaves(group).map((leaf) => leaf.match.componentId);
    assert.deepEqual(ids, ['iron', 'tin', 'copper']);
  });

  it('reads a group with no options list as no leaves', () => {
    assert.deepEqual(groupLeaves({}), []);
    assert.deepEqual(groupLeaves(null), []);
    assert.deepEqual(groupLeaves({ options: 'bad' }), []);
  });
});

describe('alternativeLeaves', () => {
  it('is the alternative itself', () => {
    const member = { id: 'a', componentId: 'iron' };
    const leaves = alternativeLeaves(member);
    assert.equal(leaves.length, 1);
    assert.ok(leaves[0] === member);
  });

  it("is an All-of Alternative's rows, never the All-of itself", () => {
    const rows = [
      { id: 'r1', componentId: 'iron' },
      { id: 'r2', kind: 'currency', unit: 'gp' },
    ];
    const leaves = alternativeLeaves({ id: 'bundle', allOf: rows });
    assert.equal(leaves.length, 2);
    assert.ok(leaves[0] === rows[0] && leaves[1] === rows[1]);
  });
});

describe('resultLeaves', () => {
  it('is a plain result itself', () => {
    const result = { id: 'r', componentId: 'iron' };
    const leaves = resultLeaves(result);
    assert.equal(leaves.length, 1);
    assert.ok(leaves[0] === result);
  });

  it('is each alternative of a choice group, never the group carrier', () => {
    const first = { id: 'a', componentId: 'iron' };
    const second = { id: 'b', componentId: 'tin' };
    const group = { id: 'g', alternatives: [first, second], chooser: 'playerChooses' };
    const leaves = resultLeaves(group);
    assert.equal(leaves.length, 2);
    assert.ok(leaves[0] === first && leaves[1] === second);
  });

  it('descends through an All-of member to its rows, in member order', () => {
    const group = {
      id: 'g',
      alternatives: [
        { id: 'a', componentId: 'iron' },
        {
          id: 'bundle',
          allOf: [
            { id: 'r1', componentId: 'tin' },
            { id: 'r2', componentId: 'oak' },
          ],
        },
      ],
    };
    assert.deepEqual(
      resultLeaves(group).map((leaf) => leaf.id),
      ['a', 'r1', 'r2']
    );
  });

  it('reads an empty choice group as no leaves', () => {
    assert.deepEqual(resultLeaves({ id: 'g', alternatives: [] }), []);
  });
});
