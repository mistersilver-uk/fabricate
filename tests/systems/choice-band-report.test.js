/** The engine's Choose one band report: routing, and each option part's have, need and claims. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import {
  STAGE_GROUPS,
  STAGE_ITEMS,
  coins,
  component,
  deps,
  matchesItem,
  stack,
  tagged,
} from '../helpers/choiceBandFixtures.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';

Object.assign(globalThis, {
  foundry: { utils: { randomID: () => crypto.randomUUID(), getProperty: () => undefined } },
  game: { user: { isGM: true }, fabricate: null },
});

const { IngredientSet } = await import('../../src/models/IngredientSet.js');
const { buildIngredientChoices } = await import('../../src/systems/recipeDisplayStates.js');
const { routesToBand } = await import('../../src/systems/choiceBandReport.js');

let restoreI18n;
before(() => {
  restoreI18n = installKeyedI18n();
});
after(() => restoreI18n?.());

/** The option choices for `groups` over `items`, resolved the way the manager resolves a set. */
function choicesFor(groups, items, { overrides = {}, affordCurrency, balance = null } = {}) {
  const ingredientSet = IngredientSet.fromJSON({ ingredientGroups: groups });
  const selection = ingredientSet.resolveIngredientSelection(
    items,
    (option, item) => matchesItem(null, option, item),
    { optionOverrides: overrides, affordCurrency }
  );
  const choices = buildIngredientChoices(
    null,
    deps,
    ingredientSet,
    selection,
    items,
    overrides,
    affordCurrency,
    [{ id: 'sp', abbreviation: 'sp', label: 'Silver' }],
    balance
  );
  return new Map(choices.map((choice) => [choice.groupId, choice]));
}

const reportOf = (option) =>
  option.parts.map(({ have, need, claimedAbove }) => ({ have, need, claimedAbove }));

describe('routing a choice group to a band', () => {
  it('routes two or more component, currency or All-of options, and nothing else', () => {
    assert.equal(routesToBand({ options: [component('a'), coins('sp', 4)] }), true);
    assert.equal(routesToBand({ options: [component('a'), { allOf: [component('b')] }] }), true);
    assert.equal(routesToBand({ options: [{ allOf: [component('b')] }] }), false);
    assert.equal(routesToBand({ options: [component('a'), tagged('t')] }), false);
    const essence = { quantity: 1, match: { type: 'essence', essenceId: 'fire', amount: 1 } };
    assert.equal(routesToBand({ options: [component('a'), essence] }), false);
  });

  it('flags a band choice and leaves a mixed group unflagged', () => {
    const choices = choicesFor(
      [
        { id: 'band', options: [component('steel'), component('oak')] },
        { id: 'mixed', options: [component('steel'), tagged('bone')] },
      ],
      STAGE_ITEMS
    );
    assert.equal(choices.get('band').band, true);
    assert.equal(choices.get('mixed').band, false);
    assert.equal(choices.get('mixed').options[0].parts, undefined);
  });
});

describe('the band report over one stage', () => {
  const choices = choicesFor(STAGE_GROUPS, STAGE_ITEMS);
  const first = choices.get('g-band-1');
  const second = choices.get('g-band-2');

  it('counts a fixed requirement overlapping an option as claimed above it', () => {
    assert.deepEqual(reportOf(first.options[0]), [{ have: 6, need: 4, claimedAbove: 2 }]);
    assert.equal(first.selectedOptionIndex, 0);
    assert.equal(first.options[0].satisfied, true);
  });

  it('counts an earlier band choice against a later band sharing its item', () => {
    assert.deepEqual(reportOf(second.options[0]), [{ have: 6, need: 1, claimedAbove: 6 }]);
    assert.equal(second.options[0].satisfied, false);
  });

  it('counts a tag slot and the option own earlier part against a shared stack', () => {
    assert.deepEqual(reportOf(second.options[1]), [
      { have: 3, need: 2, claimedAbove: 1 },
      { have: 3, need: 2, claimedAbove: 3 },
    ]);
    assert.equal(second.options[1].satisfied, false);
    assert.deepEqual(
      second.options[1].parts.map((part) => part.satisfied),
      [true, false]
    );
  });

  it('never lets a later band claim against an earlier one', () => {
    assert.deepEqual(reportOf(first.options[1]), [
      { have: 1, need: 1, claimedAbove: 0 },
      { have: 1, need: 3, claimedAbove: 0 },
    ]);
  });

  it('keeps a chosen short option chosen and reports it short', () => {
    const overridden = choicesFor(STAGE_GROUPS, STAGE_ITEMS, {
      overrides: { 'g-band-1': { optionIndex: 1 } },
    }).get('g-band-1');
    assert.equal(overridden.selectedOptionIndex, 1);
    assert.equal(overridden.options[1].satisfied, false);
  });
});

describe('a currency part in the band report', () => {
  const groups = [{ id: 'g', options: [component('oak'), coins('sp', 40)] }];

  it('reads the balance in the part own unit and names the unit', () => {
    const balance = { balanceIn: () => 30, worth: () => 1 };
    const [, silver] = choicesFor(groups, [stack('oak', 0)], {
      balance,
      affordCurrency: () => false,
    }).get('g').options;
    assert.deepEqual(reportOf(silver), [{ have: 30, need: 40, claimedAbove: 0 }]);
    assert.equal(silver.parts[0].unitLabel, 'sp');
    assert.equal(silver.parts[0].isCurrency, true);
  });

  it('reads an unreadable balance as the affordance verdict', () => {
    const balance = { balanceIn: () => null, worth: () => 1 };
    const [, affordable] = choicesFor(groups, [], { balance, affordCurrency: () => true }).get(
      'g'
    ).options;
    assert.deepEqual(reportOf(affordable), [{ have: 40, need: 40, claimedAbove: 0 }]);
  });
});
