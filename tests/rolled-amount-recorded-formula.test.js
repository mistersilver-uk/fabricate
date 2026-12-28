/**
 * A rolled amount records its formula with its `@` references read for the character at roll time
 * and its dice as written (#3883 P3b), so a crafting card and a gathering card read the roll as it
 * was made after the character changes. A formula that does not then read as valid, or a dice
 * engine with no `replaceFormulaData`, records the formula as written.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveRolledAmount } from '../src/systems/rolledAmountResolver.js';
import { rolledAmountText } from '../src/ui/presenters/CraftingChatCard.js';
import { buildGatheringChatContent } from '../src/ui/presenters/GatheringChatCard.js';

const lookup = (data, path) => path.split('.').reduce((value, key) => value?.[key], data);

/** A dice engine whose dice always total 2, with Foundry's data substitution and validation. */
class Roll {
  formula;

  data;

  total;

  constructor(formula, data = {}) {
    this.formula = formula;
    this.data = data;
  }

  static replaceFormulaData(formula, data, { missing } = {}) {
    return formula.replaceAll(/@([\w.-]+)/g, (_, path) => String(lookup(data, path) ?? missing));
  }

  static validate(formula) {
    return /^[\d\sd+()-]+$/.test(formula);
  }

  async evaluate() {
    const resolved = Roll.replaceFormulaData(this.formula, this.data, { missing: '0' });
    this.total = resolved
      .split('+')
      .map((term) => (term.includes('d') ? 2 : Number(term)))
      .reduce((sum, term) => sum + term, 0);
    return this;
  }
}

const character = (str) => {
  const data = { abilities: { str: { mod: str } } };
  return { data, getRollData: () => data };
};
const localize = (key) => [key, '{formula}', '{total}'].join('|');

test('a rolled amount records its @ references resolved and its dice as written', async () => {
  const actor = character(3);
  const { amount, rolled } = await resolveRolledAmount(
    { quantity: 1, quantityFormula: '1d4 + @abilities.str.mod' },
    actor,
    { Roll }
  );
  assert.equal(amount, 5);
  assert.deepEqual(rolled, { formula: '1d4 + 3', total: 5 });
});

test('the crafting card and the gathering card read the roll as made after the actor changes', async () => {
  const actor = character(3);
  const { amount, rolled } = await resolveRolledAmount(
    { quantity: 1, quantityFormula: '1d4 + @abilities.str.mod' },
    actor,
    { Roll }
  );
  actor.data.abilities.str.mod = 5;
  assert.equal(rolledAmountText(rolled, amount, localize), 'FABRICATE.Chat.RolledAmount|1d4 + 3|5');
  const gathering = buildGatheringChatContent(
    { status: 'succeeded', currency: [{ amount, unit: 'gp', rolled }] },
    localize
  );
  assert.ok(gathering.includes('FABRICATE.Chat.RolledAmount|1d4 + 3|5'), gathering);
});

test('a formula that does not read as valid once resolved records it as written', async () => {
  const actor = { getRollData: () => ({ abilities: { str: { mod: 'strong' } } }) };
  const { rolled } = await resolveRolledAmount(
    { quantity: 1, quantityFormula: '1d4 + @abilities.str.mod' },
    actor,
    {
      Roll: class extends Roll {
        async evaluate() {
          this.total = 2;
          return this;
        }
      },
    }
  );
  assert.equal(rolled.formula, '1d4 + @abilities.str.mod');
});

test('a missing path records the formula as written', async () => {
  const { rolled } = await resolveRolledAmount(
    { quantity: 1, quantityFormula: '1d4 + @abilities.dex.mod' },
    character(3),
    { Roll }
  );
  assert.equal(rolled.formula, '1d4 + @abilities.dex.mod');
});

test('a dice engine with no replaceFormulaData records the formula as written', async () => {
  class Plain {
    total;

    async evaluate() {
      this.total = 4;
      return this;
    }
  }
  const { rolled } = await resolveRolledAmount(
    { quantity: 1, quantityFormula: '1d4 + @abilities.str.mod' },
    character(3),
    { Roll: Plain }
  );
  assert.equal(rolled.formula, '1d4 + @abilities.str.mod');
});

// The unread-path guard stands alone: with no `Roll.validate` to judge the text, a path the
// character lacks still records the formula as written, and one it has records resolved.
test('with no Roll.validate a missing path still records the formula as written', async () => {
  class Unvalidated extends Roll {
    static validate = undefined;
  }
  const missing = await resolveRolledAmount(
    { quantity: 1, quantityFormula: '1d4 + @abilities.dex.mod' },
    character(3),
    { Roll: Unvalidated }
  );
  const present = await resolveRolledAmount(
    { quantity: 1, quantityFormula: '1d4 + @abilities.str.mod' },
    character(3),
    { Roll: Unvalidated }
  );
  assert.equal(missing.rolled.formula, '1d4 + @abilities.dex.mod');
  assert.equal(present.rolled.formula, '1d4 + 3');
});
