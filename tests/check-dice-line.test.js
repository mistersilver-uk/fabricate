/** The result card's dice line, read from the display projection. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { checkDiceLine } from '../src/ui/presenters/checkDiceLine.js';
import { executedCheckDisplay } from '../src/ui/presenters/checkDisplay.js';

import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';

const SLOTTED = createKeyedI18n({ fillSlots: true });
const slotted = (key) => SLOTTED.localize(key);
const line = (data) => checkDiceLine(executedCheckDisplay({ data }), slotted);
const EVIDENCE = 'FABRICATE.Check.Evidence';
const modifiers = rendered(`${EVIDENCE}.DiceModifiers`);
/** The dice line the product words around `formula` and `total`. */
const rolled = (formula, total) => rendered(`${EVIDENCE}.DiceLine`, { formula, total });
const summed = (direction, formula, diceGroups, total) => ({
  product: 'sum',
  direction,
  comparison: 'meet',
  total,
  target: 12,
  margin: 0,
  resolvedFormula: formula,
  diceGroups,
});

test('a roll-under line names each die and that the dice were compared as rolled', () => {
  assert.equal(
    line(summed('under', '3d6', [{ group: '3d6', results: [2, 4, 3] }], 9)),
    rendered(`${EVIDENCE}.DiceLineUnder`, { formula: '3d6 (2 + 4 + 3)', total: '9' })
  );
});

test('a roll-high line names each die in formula order, then the total', () => {
  assert.equal(
    line(summed('over', '1d20 + 3 + 7', [{ group: '1d20', results: [14] }], 24)),
    rolled('1d20 (14) + 3 + 7', '24')
  );
  assert.equal(
    line(
      summed(
        'over',
        '2d20kh1 + d4',
        [
          { group: '2d20', results: [17] },
          { group: '1d4', results: [2] },
        ],
        19
      )
    ),
    rolled('2d20kh1 (17) + d4 (2)', '19')
  );
});

test('a die the record cannot match, and a record without a formula, invent nothing', () => {
  assert.equal(
    line(summed('over', '1d20 + 2', [{ group: '1d12', results: [3] }], 5)),
    rolled('1d20 + 2', '5')
  );
  assert.equal(line(summed('over', '1d20', [], 9)), rolled('1d20', '9'));
  assert.equal(line({ ...summed('over', '', [], 9), resolvedFormula: undefined }), '');
});

test('a flavor tag never splits a term, and a compound bracketed or clamped term is never annotated', () => {
  assert.equal(
    line(
      summed(
        'over',
        '1d20[attack] + (1d4[fire])',
        [
          { group: '1d20', results: [14] },
          { group: '1d4', results: [3] },
        ],
        17
      )
    ),
    rolled('1d20 (14) attack + (1d4 fire)', '17'),
    'flavour carried inside the brackets makes the group compound, so it stays unannotated'
  );
  assert.equal(
    line(
      summed(
        'over',
        'max(1d4, 2) + 1d6',
        [
          { group: '1d4', results: [1] },
          { group: '1d6', results: [5] },
        ],
        7
      )
    ),
    rolled('max(1d4, 2) + 1d6 (5)', '7'),
    'the clamped die keeps its place in dice order, so the later die still matches'
  );
  assert.equal(
    line(summed('over', '1d20 + 2[Ring of 2d6]', [{ group: '1d20', results: [9] }], 11)),
    rolled('1d20 (9) + 2 Ring of 2d6', '11'),
    'a die named in a flavour is never read as a term'
  );
});

test('a bracketed term that is the lone content of its brackets is annotated like a bare term, the advantage bonus die shape', () => {
  assert.equal(
    line(
      summed(
        'over',
        '1d4 + 20 + (1d6)',
        [
          { group: '1d4', results: [4] },
          { group: '1d6', results: [2] },
        ],
        26
      )
    ),
    rolled('1d4 (4) + 20 + (1d6) (2)', '26')
  );
  assert.equal(
    line(
      summed(
        'over',
        '1d4 + 20 - (1d6)',
        [
          { group: '1d4', results: [4] },
          { group: '1d6', results: [5] },
        ],
        19
      )
    ),
    rolled('1d4 (4) + 20 - (1d6) (5)', '19'),
    'a disadvantaged bonus die, subtracted, is annotated the same way'
  );
  assert.equal(
    line(
      summed(
        'over',
        '1d4 + 20 + (1d8 + 1)',
        [
          { group: '1d4', results: [4] },
          { group: '1d8', results: [6] },
        ],
        31
      )
    ),
    rolled('1d4 (4) + 20 + (1d8 + 1)', '31'),
    'a multi-term bonus expression stays a compound group and is never annotated'
  );
});

test('a flavoured term is named in words, never as its raw roll flavour', () => {
  assert.equal(
    line(summed('over', '1d20 + 3 + 7[Modifiers]', [{ group: '1d20', results: [14] }], 24)),
    rolled(`1d20 (14) + 3 + 7 ${modifiers}`, '24')
  );
  assert.equal(
    line(
      summed(
        'over',
        '1d20 + 2[Smith’s Hammer] + 1[Modifiers] + (1d4)[Modifiers]',
        [
          { group: '1d20', results: [11] },
          { group: '1d4', results: [3] },
        ],
        17
      )
    ),
    rolled(`1d20 (11) + 2 Smith’s Hammer + 1 ${modifiers} + (1d4) (3) ${modifiers}`, '17'),
    'a bracketed term that is the lone content of its brackets is annotated like a bare term'
  );
});

test('a character value is labelled with its typed path, matched by position', () => {
  const typed = (formula, rollFormula) => ({
    ...summed('over', formula, [{ group: '1d20', results: [14] }], 24),
    rollFormula,
  });
  assert.equal(
    line(typed('1d20 + 3 + 7[Modifiers]', '1d20 + @abilities.int.mod')),
    rolled(`1d20 (14) + 3 @abilities.int.mod + 7 ${modifiers}`, '24'),
    'the typed formula in place of "prof"'
  );
  assert.equal(
    line(typed('1d20 + 3 - 2 + 1', '1d20 + @abilities.int.mod - @skills.smith.penalty + 1')),
    rolled('1d20 (14) + 3 @abilities.int.mod - 2 @skills.smith.penalty + 1', '24'),
    'two paths, each at its own place, and an authored number left bare'
  );
  assert.equal(
    line(typed('1d20 + -2', '1d20 + @abilities.str.mod')),
    rolled('1d20 (14) + -2 @abilities.str.mod', '24'),
    'a negative value is one operand'
  );
  assert.equal(
    line(typed('1d20 + 2[Hammer 🔨] + 3', '1d20 + 2 + @abilities.int.mod')),
    rolled('1d20 (14) + 2 Hammer 🔨 + 3 @abilities.int.mod', '24'),
    'a flavour spelling an astral character does not shift the later operands'
  );
  const { rollFormula: _typed, formula: _authored, ...legacy } = typed('1d20 + 3', '1d20 + @x');
  assert.equal(
    line(legacy),
    rolled('1d20 (14) + 3', '24'),
    'a record without its typed formula stays bare'
  );
});

test('a path whose operand resolved to a flavoured total gets no path label', () => {
  assert.equal(
    line({
      ...summed('over', '1d20 + 7[Modifiers]', [{ group: '1d20', results: [14] }], 20),
      rollFormula: '1d20 + @prof',
    }),
    rolled(`1d20 (14) + 7 ${modifiers}`, '20')
  );
});

test('a die named inside a flavour does not take the next term`s faces', () => {
  assert.equal(
    line(
      summed(
        'over',
        '1d20[Smithing 1d4 bonus] + 1d6',
        [
          { group: '1d20', results: [14] },
          { group: '1d6', results: [5] },
        ],
        20
      )
    ),
    rolled('1d20 (14) Smithing 1d4 bonus + 1d6 (5)', '20')
  );
});

test('an operand-count drift between the typed and resolved formulas labels nothing', () => {
  const typed = (formula, rollFormula) => ({
    ...summed('over', formula, [{ group: '1d20', results: [14] }], 24),
    rollFormula,
  });
  assert.equal(
    line(typed('1d20 + 2', '1d20 + @retired + 2')),
    rolled('1d20 (14) + 2', '24'),
    'a stripped mid-formula placeholder leaves the typed formula with one operand too many'
  );
  assert.equal(
    line(typed('1d20 + 3 + 4', '1d20 + @multi')),
    rolled('1d20 (14) + 3 + 4', '24'),
    'a path that resolves to more than one operand leaves the resolved formula with one too many'
  );
});
