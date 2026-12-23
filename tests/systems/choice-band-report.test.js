/** The engine's Choose one band report: routing, and each option part's have, need and claims. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import {
  STAGE_GROUPS,
  STAGE_ITEMS,
  VERDICT_CASES,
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
function choicesFor(
  groups,
  items,
  { overrides = {}, affordCurrency, affordSpendsTogether, balance = null } = {}
) {
  const ingredientSet = IngredientSet.fromJSON({ ingredientGroups: groups });
  const resolve = (optionOverrides) =>
    ingredientSet.resolveIngredientSelection(
      items,
      (option, item) => matchesItem(null, option, item),
      { optionOverrides, affordCurrency, affordSpendsTogether }
    );
  const choices = buildIngredientChoices(
    null,
    deps,
    ingredientSet,
    resolve(overrides),
    items,
    overrides,
    {
      affordCurrency,
      affordsTogether: affordSpendsTogether,
      currencyUnits: [{ id: 'sp', abbreviation: 'sp', label: 'Silver' }],
      currencyBalance: balance,
      probe: (groupId, override) => resolve({ ...overrides, [groupId]: override }),
    }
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

/** A purse of `balance` silver judging spends together. */
const together = (balance) => (spends) =>
  spends.reduce((sum, spend) => sum + Number(spend.amount), 0) <= balance;

describe('a currency part in the band report', () => {
  const groups = [{ id: 'g', options: [component('oak'), coins('sp', 40)] }];

  it('reads the balance in the part own unit and names the unit', () => {
    const balance = { balanceIn: () => 30, worth: () => 1 };
    const [, silver] = choicesFor(groups, [stack('oak', 0)], {
      balance,
      affordCurrency: () => false,
      affordSpendsTogether: together(30),
    }).get('g').options;
    assert.deepEqual(reportOf(silver), [{ have: 30, need: 40, claimedAbove: 0 }]);
    assert.equal(silver.parts[0].unitLabel, 'sp');
    assert.equal(silver.parts[0].isCurrency, true);
  });

  it('counts a fixed cost and the option own earlier coin part against one purse', () => {
    const worth = { sp: 10, gp: 100 };
    const balance = {
      balanceIn: (unit) => Math.floor(1000 / worth[unit]),
      worth: (unit) => worth[unit],
    };
    const purseGroups = [
      { id: 'fixed', options: [coins('sp', 20)] },
      { id: 'g', options: [component('oak'), { allOf: [coins('sp', 5), coins('gp', 1)] }] },
    ];
    const [, allOf] = choicesFor(purseGroups, [], {
      balance,
      affordCurrency: () => true,
      affordSpendsTogether: together(1000),
    }).get('g').options;
    assert.deepEqual(reportOf(allOf), [
      { have: 100, need: 5, claimedAbove: 20 },
      { have: 10, need: 1, claimedAbove: 3 },
    ]);
  });

  it('reads an unreadable balance as the affordance verdict', () => {
    const balance = { balanceIn: () => null, worth: () => 1 };
    const [, affordable] = choicesFor(groups, [], {
      balance,
      affordCurrency: () => true,
      affordSpendsTogether: () => true,
    }).get('g').options;
    assert.deepEqual(reportOf(affordable), [{ have: 40, need: 40, claimedAbove: 0 }]);
  });

  it('reads an unreadable balance used above when the purse cannot pay it beside the cost above', () => {
    const balance = { balanceIn: () => null, worth: () => 1 };
    const above = [{ id: 'fixed', options: [coins('sp', 30)] }, ...groups];
    const [, coin] = choicesFor(above, [], {
      balance,
      affordCurrency: (match) => Number(match.amount) <= 50,
      affordSpendsTogether: together(50),
    }).get('g').options;
    assert.deepEqual(reportOf(coin), [{ have: 40, need: 40, claimedAbove: 40 }]);
    assert.equal(coin.satisfied, false);
  });

  it('currency above exhausts the purse: frame short, have 10 / used above 6 / need 6', () => {
    const { groups: exhausted, ...rest } = VERDICT_CASES.coinsExhausted;
    const choice = choicesFor(exhausted, [], rest).get('g');
    assert.equal(choice.selectedOptionIndex, 1);
    assert.deepEqual(reportOf(choice.options[1]), [{ have: 10, need: 6, claimedAbove: 6 }]);
    assert.equal(choice.options[1].satisfied, false);
    assert.equal(choice.options[1].parts[0].satisfied, false);
  });
});

describe('a band that agrees with the solver part by part', () => {
  /** Group `g` of the named case, under the case's own overrides unless `overrides` is given. */
  const caseChoice = (name, overrides = VERDICT_CASES[name].overrides) => {
    const { groups, items, ...rest } = VERDICT_CASES[name];
    return choicesFor(groups, items, { ...rest, overrides }).get('g');
  };
  const verdicts = (option) => [option.satisfied, option.parts.map((part) => part.satisfied)];

  it('reads an unchosen All-of met when the solver funds it through a shared tag stack', () => {
    const choice = caseChoice('tagSharesStack');
    assert.equal(choice.selectedOptionIndex, 0);
    assert.deepEqual(verdicts(choice.options[1]), [true, [true, true]]);
  });

  it('reads the same All-of met part by part once chosen', () => {
    const choice = caseChoice('tagSharesStack', { g: { optionIndex: 1 } });
    assert.equal(choice.selectedOptionIndex, 1);
    assert.deepEqual(verdicts(choice.options[1]), [true, [true, true]]);
    assert.ok(
      choice.options[1].parts.every((part) => part.have - part.claimedAbove >= part.need),
      'every pip covers its need'
    );
  });

  it('claims the exact part before a tag part listed first on the same stack', () => {
    const choice = caseChoice('tagListedFirst');
    assert.equal(choice.selectedOptionIndex, 1);
    assert.deepEqual(reportOf(choice.options[1]), [
      { have: 2, need: 1, claimedAbove: 1 },
      { have: 1, need: 1, claimedAbove: 0 },
    ]);
    assert.deepEqual(verdicts(choice.options[1]), [true, [true, true]]);
    assert.deepEqual(verdicts(choice.options[0]), [false, [false]]);
  });

  it('reads a coin option met when the purse pays it exactly beside the cost above', () => {
    const choice = caseChoice('coinsAbove');
    assert.equal(choice.selectedOptionIndex, 1);
    assert.deepEqual(verdicts(choice.options[1]), [true, [true]]);
    assert.deepEqual(reportOf(choice.options[1]), [{ have: 35, need: 15, claimedAbove: 20 }]);
  });

  it('reads a coin option short when the spender refuses it, whatever the purse holds', () => {
    const choice = caseChoice('coinsRefused');
    assert.equal(choice.selectedOptionIndex, 1);
    assert.deepEqual(verdicts(choice.options[1]), [false, [false]]);
    assert.deepEqual(reportOf(choice.options[1]), [{ have: 30, need: 15, claimedAbove: 0 }]);
  });

  it('takes a short part and its spare from the resolver missing entry', () => {
    const choice = choicesFor(STAGE_GROUPS, STAGE_ITEMS, {
      overrides: { 'g-band-2': { optionIndex: 1 } },
    }).get('g-band-2');
    assert.deepEqual(verdicts(choice.options[1]), [false, [true, false]]);
    assert.equal(choice.options[1].parts[1].have - choice.options[1].parts[1].claimedAbove, 0);
  });
});
