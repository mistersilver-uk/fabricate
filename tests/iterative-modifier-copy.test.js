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
  fromSelectedId,
  actionAdjustmentFromLabel,
  actionAdjustmentFromOptions,
  actionAdjustmentSentence,
} from '../src/ui/svelte/apps/manager/iterative/sessions/actionAdjustmentCopy.js';

const text = (_key, fallback) => fallback;
const LIBRARY = Object.freeze({
  categories: ['Fire', 'Water'],
  actions: [{ id: 'strike', label: 'Strike' }],
});
const optionsFor = (from) => actionAdjustmentFromOptions({ ...LIBRARY, from }, text);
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
  assert.equal(actionAdjustmentFromLabel(options, 'all', text), 'all actions');
  assert.equal(actionAdjustmentFromLabel(options, 'category:Water', text), 'Water');
  assert.equal(actionAdjustmentFromLabel(options, 'action:strike', text), 'Strike');
  assert.equal(actionAdjustmentFromLabel(options, 'category:Nope', text), '');
});

test('a stored category that folds to a listed one is offered once, selected, and named as listed', () => {
  for (const category of ['fire', ' fire ', 'FIRE']) {
    const from = { kind: 'category', category };
    const options = optionsFor(from);
    const fire = options.filter(
      ({ group, label }) => group === 'categories' && /fire/i.test(label)
    );
    assert.deepEqual(
      fire.map(({ id }) => id),
      ['category:Fire'],
      JSON.stringify(category)
    );
    assert.equal(fromSelectedId(options, from), 'category:Fire');
    assert.equal(actionAdjustmentFromLabel(options, fromSelectedId(options, from), text), 'Fire');
  }
});

test('fromSelectedId keeps the stored id for an action, all, and an unlisted category', () => {
  for (const from of [
    { kind: 'all' },
    { kind: 'action', actionId: 'strike' },
    { kind: 'action', actionId: 'ghost' },
    { kind: 'category', category: 'Earth' },
  ]) {
    assert.equal(fromSelectedId(optionsFor(from), from), fromOptionId(from));
  }
});

test('the summary names a stored category that folds to a listed one as listed, else as stored', () => {
  const entry = (category) => ({
    op: 'add',
    target: 'cost',
    amount: 1,
    counterId: null,
    from: { kind: 'category', category },
  });
  const named = (category, categories) => {
    const sentence = actionAdjustmentSentence(entry(category), {
      counters: [],
      actions: [],
      categories,
    });
    return Object.values(sentence.params)[0].from.params.category;
  };
  for (const category of ['fire', ' fire ', 'Fire']) {
    assert.equal(named(category, LIBRARY.categories), 'Fire', JSON.stringify(category));
  }
  assert.equal(
    named('Earth', LIBRARY.categories),
    'Earth',
    'an unmatched category keeps its spelling'
  );
  assert.equal(
    named(' fire ', undefined),
    ' fire ',
    'with no categories the stored spelling stays'
  );
});
