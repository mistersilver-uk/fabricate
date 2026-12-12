import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  editToolRequirement,
  toolRequirementGroups,
  usedToolIds,
  withNewToolRow,
} from '../src/ui/svelte/apps/manager/recipe/toolRequirementRows.js';

import { byCodePoint } from './helpers/codePointOrder.js';

const option = (toolId) => ({ match: { type: 'tool', toolId }, quantity: 1 });
const group = (id, ...ids) => ({ id, options: ids.map(option) });
const mint = () => 'minted';
const scope = {
  toolIds: ['hammer', 'bellows'],
  toolAlternatives: [{ id: 'g1', toolIds: ['a', 'b'] }],
};

describe('toolRequirementGroups', () => {
  it('lists the groups, then each single, then each row still being named', () => {
    const groups = toolRequirementGroups(scope, { 'new:1': 1, 'single:hammer': 1 });
    assert.deepEqual(
      groups.map((g) => [g.id, g.options.map((o) => o.match.toolId)]),
      [
        ['g1', ['a', 'b']],
        ['single:hammer', ['hammer', null]],
        ['single:bellows', ['bellows']],
        ['new:1', [null]],
      ]
    );
  });

  it('names every Tool the scope holds', () => {
    assert.deepEqual([...usedToolIds(scope)].toSorted(byCodePoint), [
      'a',
      'b',
      'bellows',
      'hammer',
    ]);
  });
});

describe('editToolRequirement', () => {
  it('turns a new row into a single Tool once it is named', () => {
    const pending = withNewToolRow({}, '1');
    const { patch, pending: next } = editToolRequirement(
      scope,
      pending,
      'new:1',
      group('new:1', 'tongs'),
      mint
    );
    assert.deepEqual(patch.toolIds, ['hammer', 'bellows', 'tongs']);
    assert.deepEqual(next, {});
  });

  it('keeps a single in place when it is renamed, and holds the row being named beside it', () => {
    const { patch, pending } = editToolRequirement(
      scope,
      {},
      'single:hammer',
      { options: [option('hammer'), option(null)] },
      mint
    );
    assert.deepEqual(patch.toolIds, ['hammer', 'bellows']);
    assert.deepEqual(pending, { 'single:hammer': 1 });
  });

  it('makes a group once the second Tool is named, and keeps its row to name beside it', () => {
    const { patch, pending } = editToolRequirement(
      scope,
      { 'single:hammer': 1 },
      'single:hammer',
      group('single:hammer', 'hammer', 'tongs'),
      mint
    );
    assert.deepEqual(patch.toolIds, ['bellows']);
    assert.deepEqual(patch.toolAlternatives.at(-1), { id: 'minted', toolIds: ['hammer', 'tongs'] });
    assert.deepEqual(pending, {});
  });

  it('turns a group left with one Tool back into a single, and drops it when none is left', () => {
    const one = editToolRequirement(scope, {}, 'g1', group('g1', 'a'), mint);
    assert.deepEqual(one.patch.toolIds, ['hammer', 'bellows', 'a']);
    assert.deepEqual(one.patch.toolAlternatives, []);
    const none = editToolRequirement(scope, {}, 'g1', { options: [] }, mint);
    assert.deepEqual(none.patch, { toolIds: ['hammer', 'bellows'], toolAlternatives: [] });
  });

  it('keeps a group of one while a row is still being named in it', () => {
    const { patch, pending } = editToolRequirement(
      scope,
      {},
      'g1',
      { options: [option('a'), option(null)] },
      mint
    );
    assert.deepEqual(patch.toolAlternatives, [{ id: 'g1', toolIds: ['a'] }]);
    assert.deepEqual(pending, { g1: 1 });
  });

  it('removes a single Tool, and a row never named leaves nothing behind', () => {
    const removed = editToolRequirement(scope, {}, 'single:hammer', { options: [] }, mint);
    assert.deepEqual(removed.patch.toolIds, ['bellows']);
    const unnamed = editToolRequirement(scope, { 'new:1': 1 }, 'new:1', { options: [] }, mint);
    assert.deepEqual(unnamed.pending, {});
  });
});
