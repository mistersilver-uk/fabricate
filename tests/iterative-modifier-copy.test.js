/**
 * The Modifier row's "From" picker reads (issue 3169): the popover id of a stored `from`, the
 * `from` an id writes, the grouped options with a stored one the library lacks kept, and the
 * trigger's label.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  fromOfOption,
  fromOptionId,
  modifierFromLabel,
  modifierFromOptions,
} from '../src/ui/svelte/apps/manager/iterative/sessions/modifierCopy.js';

const text = (_key, fallback) => fallback;
const LIBRARY = Object.freeze({
  categories: ['Fire', 'Water'],
  actions: [{ id: 'strike', label: 'Strike' }],
});
const optionsFor = (from) => modifierFromOptions({ ...LIBRARY, from }, text);
const idsOf = (options) => options.map(({ id, group }) => `${group}:${id}`);

test('a stored from reads as its popover id, and an id writes that from back', () => {
  const froms = [
    { kind: 'all' },
    { kind: 'category', category: 'Fire' },
    { kind: 'action', actionId: 'strike' },
  ];
  assert.deepEqual(froms.map(fromOptionId), ['all', 'category:Fire', 'action:strike']);
  assert.deepEqual(froms.map(fromOptionId).map(fromOfOption), froms);
  assert.equal(fromOptionId(null), 'all');
  assert.deepEqual(fromOfOption('anything'), { kind: 'all' });
});

test('All actions leads, then categories, then actions, and an exact stored match is not appended', () => {
  const options = optionsFor({ kind: 'category', category: 'Fire' });
  assert.deepEqual(idsOf(options), [
    'all:all',
    'categories:category:Fire',
    'categories:category:Water',
    'actions:action:strike',
  ]);
  assert.deepEqual(options[1], {
    id: 'category:Fire',
    label: 'Fire',
    group: 'categories',
    dataId: 'category:Fire',
  });
  assert.equal(optionsFor({ kind: 'action', actionId: 'strike' }).length, 4);
});

test('a stored action or category the library lacks is appended under its group, as stored', () => {
  const lostAction = optionsFor({ kind: 'action', actionId: 'ghost' }).at(-1);
  assert.deepEqual(lostAction, {
    id: 'action:ghost',
    label: 'ghost',
    group: 'actions',
    dataId: 'action:ghost',
  });
  const lostCategory = optionsFor({ kind: 'category', category: 'Earth' }).at(-1);
  assert.deepEqual(lostCategory, {
    id: 'category:Earth',
    label: 'Earth',
    group: 'categories',
    dataId: 'category:Earth',
  });
});

test('the trigger reads "all actions" for all, else the chosen row label, else empty', () => {
  const options = optionsFor({ kind: 'all' });
  assert.equal(modifierFromLabel(options, 'all', text), 'all actions');
  assert.equal(modifierFromLabel(options, 'category:Water', text), 'Water');
  assert.equal(modifierFromLabel(options, 'action:strike', text), 'Strike');
  assert.equal(modifierFromLabel(options, 'category:Nope', text), '');
});
