/**
 * A Rolled amount with no roll. An editor's draft keeps the blank, and `holdsBlankRoll` finds it
 * wherever an editor's Save looks. Stored data is not touched: a blank roll an import or an old
 * world holds loads, as it always has, as the fixed amount stored beside it, on every record that
 * offers Rolled. Each test names the break that must fail it.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Result } from '../src/models/Result.js';
import { normalizeSalvageResult } from '../src/systems/normalize/salvage.js';
import { holdsBlankRoll, rollMissing } from '../src/utils/blankRoll.js';
import { storeDropAmount } from '../src/utils/dropRowAmount.js';

const ALTERNATIVES = [
  { id: 'a', componentId: 'ore', quantity: 1 },
  { id: 'b', componentId: 'ore', quantity: 1 },
];

describe('a Rolled amount left without a roll', () => {
  it('is a string with nothing but spaces in it, and nothing else', () => {
    // Break: read a Fixed amount's absent roll as missing, and every fixed amount blocks Save.
    const cases = ['', ' '.repeat(3), '1d4', undefined, null, 0];
    assert.deepEqual(cases.map(rollMissing), [true, true, false, false, false, false]);
  });

  it('is found in a result, a drop row, a choice group count and a nested alternative', () => {
    // Break: look only at the top level, and a blank roll inside a choice group saves.
    assert.equal(holdsBlankRoll({ results: [{ quantityFormula: '' }] }), true);
    assert.equal(holdsBlankRoll([[{ quantityFormula: ' ' }], []]), true);
    assert.equal(holdsBlankRoll({ results: [{ awardCountFormula: '' }] }), true);
    const nested = { resultGroups: [{ results: [{ alternatives: [{ quantityFormula: '' }] }] }] };
    assert.equal(holdsBlankRoll(nested), true);
  });

  it('is not found in a draft whose rolls are all typed or Fixed', () => {
    // Break: treat any roll key as blank, and a typed roll blocks Save.
    const draft = {
      name: '',
      resultGroups: [{ results: [{ quantityFormula: '1d4' }, { quantity: 2 }] }],
      selectionFormula: '',
    };
    assert.equal(holdsBlankRoll(draft), false);
    assert.equal(holdsBlankRoll(null), false);
  });
});

describe('a blank roll in stored data loads as it always has', () => {
  it('a recipe or gathering result loads as its fixed amount', () => {
    // Break: keep a stored blank, and a world saved before the rule opens with Save blocked.
    const result = new Result({ id: 'r', componentId: 'ore', quantity: 3, quantityFormula: '' });
    assert.equal(Object.hasOwn(result.toJSON(), 'quantityFormula'), false);
    assert.equal(result.toJSON().quantity, 3);
  });

  it("a choice group's blank count loads as its fixed count", () => {
    // Break: keep the blank count, and the group loads with no count it can award.
    const group = new Result({
      id: 'g',
      kind: 'choiceGroup',
      chooser: 'playerChooses',
      awardStrategy: 'upTo',
      awardCount: 2,
      awardCountFormula: '  ',
      alternatives: ALTERNATIVES,
    }).toJSON();
    assert.equal(Object.hasOwn(group, 'awardCountFormula'), false);
    assert.equal(group.awardCount, 2);
  });

  it('a d100 drop row and a salvage result load as their fixed amounts', () => {
    // Break: keep the blank on either, and a stored blank reads as Rolled in the editor.
    assert.deepEqual(storeDropAmount({ quantity: 4, quantityFormula: '' }), { quantity: 4 });
    const salvage = normalizeSalvageResult({
      id: 's',
      componentId: 'ore',
      quantity: 2,
      quantityFormula: ' ',
    });
    assert.equal(Object.hasOwn(salvage, 'quantityFormula'), false);
    assert.equal(salvage.quantity, 2);
  });
});
