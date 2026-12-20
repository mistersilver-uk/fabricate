/**
 * The result side's All-of Alternative edits: the id and range rules on convert, on an added or
 * edited row, on removal down to one row and on ungroup, and that each edited group still saves.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

Object.assign(globalThis, {
  foundry: { utils: { randomID: () => 'minted', getProperty: () => undefined } },
  game: { user: { isGM: true }, actors: [], fabricate: null },
});

const { Result } = await import('../src/models/Result.js');
const { convertToAllOf, ungroup, withAllOfRow, withAllOfRowAt, withChooser, withoutAllOfRow } =
  await import('../src/ui/svelte/components/resultGroupEdits.js');

const { resultAllOfActions } = await import('../src/ui/svelte/components/resultAllOfActions.js');

const ore = Object.freeze({ id: 'r-ore', componentId: 'ore', quantity: 2 });
const coal = Object.freeze({ id: 'r-coal', componentId: 'coal', quantity: 1 });
const range = Object.freeze({ from: 1, to: 3 });

/** A player-chooses group whose first member carries a hidden draft range. */
const group = () => ({
  id: 'loot',
  alternatives: [{ ...ore, selectionRange: range }, coal],
});
const bundled = () => convertToAllOf(group(), 0, 'currency', 'all-1', 'r-new');

describe('convertToAllOf', () => {
  it('replaces the member in place with an All-of of it and an empty row of the kind', () => {
    const next = bundled();
    assert.equal(next.alternatives.length, 2);
    assert.ok(next.alternatives[1] === coal, 'the sibling is untouched');
    const [allOf] = next.alternatives;
    assert.equal(allOf.id, 'all-1', 'the All-of takes the fresh id');
    assert.deepEqual(allOf.allOf[0], ore, 'the row keeps its id and loses its range');
    assert.equal(allOf.allOf[1].id, 'r-new', 'the new row takes the other fresh id');
    assert.equal(allOf.allOf[1].kind, 'currency');
  });

  it('moves the row’s hidden range onto the All-of', () => {
    const [allOf] = bundled().alternatives;
    assert.deepEqual(allOf.selectionRange, range);
    assert.ok(allOf.allOf.every((row) => !('selectionRange' in row)));
  });

  it('writes no range where the row held none', () => {
    const next = convertToAllOf(group(), 1, 'component', 'all-2', 'r-new');
    assert.ok(!('selectionRange' in next.alternatives[1]));
  });

  it('keeps the bundle and its range through a switch to rolled and back', () => {
    const rolled = withChooser(bundled(), 'rolled');
    assert.deepEqual(rolled.alternatives[0].selectionRange, range);
    assert.deepEqual(withChooser(rolled, 'playerChooses'), bundled());
  });
});

describe('an All-of’s rows', () => {
  it('appends an empty row of the kind with its own id', () => {
    const next = withAllOfRow(bundled(), 0, 'knowledge', 'r-3');
    const rows = next.alternatives[0].allOf;
    assert.equal(rows.length, 3);
    assert.equal(rows[2].id, 'r-3');
    assert.equal(rows[2].kind, 'knowledge');
    assert.deepEqual(next.alternatives[0].selectionRange, range, 'the range stays on the All-of');
  });

  it('replaces one row and keeps the rest and the All-of’s id', () => {
    const edited = { ...coal, id: 'r-new' };
    const next = withAllOfRowAt(bundled(), 0, 1, edited);
    assert.equal(next.alternatives[0].id, 'all-1');
    assert.deepEqual(next.alternatives[0].allOf, [ore, edited]);
  });

  it('drops a row from three, staying an All-of', () => {
    const three = withAllOfRow(bundled(), 0, 'component', 'r-3');
    const next = withoutAllOfRow(three, 0, 1);
    assert.deepEqual(
      next.alternatives[0].allOf.map((row) => row.id),
      ['r-ore', 'r-3']
    );
  });

  it('hands the survivor of two the All-of’s range, in its place', () => {
    const next = withoutAllOfRow(bundled(), 0, 1);
    assert.deepEqual(next.alternatives[0], { ...ore, selectionRange: range });
    assert.ok(next.alternatives[1] === coal);
  });

  it('leaves the survivor rangeless where the All-of had none', () => {
    const plain = convertToAllOf({ id: 'g', alternatives: [ore, coal] }, 0, 'component', 'a', 'n');
    assert.deepEqual(withoutAllOfRow(plain, 0, 1).alternatives[0], ore);
  });

  it('keeps a one-row All-of, empty, with its id and range, when its row goes', () => {
    const lone = {
      id: 'g',
      alternatives: [{ id: 'kit', allOf: [ore], selectionRange: range }, coal],
    };
    const next = withoutAllOfRow(lone, 0, 0);
    assert.deepEqual(next.alternatives[0], { id: 'kit', allOf: [], selectionRange: range });
    assert.ok(next.alternatives[1] === coal);
  });
});

describe('ungroup', () => {
  it('splits the All-of into its rows where it stood, giving its range to none', () => {
    const three = withAllOfRow(bundled(), 0, 'component', 'r-3');
    const next = ungroup(three, 0);
    assert.deepEqual(
      next.alternatives.map((alternative) => alternative.id),
      ['r-ore', 'r-new', 'r-3', 'r-coal']
    );
    assert.ok(next.alternatives.slice(0, 3).every((row) => !('selectionRange' in row)));
  });

  it('turns a group holding only an All-of into a group of its rows', () => {
    const lone = {
      id: 'g',
      alternatives: [{ id: 'a', allOf: [ore, coal], selectionRange: range }],
    };
    assert.deepEqual(ungroup(lone, 0), { id: 'g', alternatives: [ore, coal] });
  });
});

describe('the edited group saves', () => {
  const named = (next) => withAllOfRowAt(next, 0, 1, { id: 'r-new', componentId: 'coal' });

  it('validates an All-of member made by convert once its new row is named', () => {
    const issues = new Result(named(bundled())).validate().issues;
    assert.deepEqual(issues, []);
  });

  it('round-trips the All-of’s id and its rows’ ids, and its range once rolled', () => {
    const [held] = new Result(named(bundled())).toJSON().alternatives;
    assert.equal(held.id, 'all-1');
    assert.deepEqual(
      held.allOf.map((row) => row.id),
      ['r-ore', 'r-new']
    );
    const rolled = { ...withChooser(named(bundled()), 'rolled'), selectionFormula: '1d6' };
    const [drawn] = new Result(rolled).toJSON().alternatives;
    assert.deepEqual(drawn.selectionRange, range);
  });
});

describe('resultAllOfActions.removeRow', () => {
  it('leaves a one-row All-of empty and moves focus to its adder, saying nothing', () => {
    const lone = { id: 'g', alternatives: [{ id: 'kit', allOf: [ore] }, coal] };
    const actions = resultAllOfActions({
      group: () => lone,
      mintId: () => 'n',
      translate: (_key, fallback) => fallback,
      nameOf: () => 'Iron ore',
      first: 'button',
    });
    const { next, focus } = actions.removeRow(0, 0);
    assert.deepEqual(next.alternatives[0], { id: 'kit', allOf: [] });
    assert.deepEqual(focus, {
      at: 0,
      entry: next.alternatives[0],
      selector: '[data-recipe-add="all-of-part"]',
    });
  });
});
