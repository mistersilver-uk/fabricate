/** The band's currency balance read, alone and through the manager's own evaluation. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DND5E_CURRENCY_PRESETS } from '../../src/config/currencyPresets.js';
import { ActorPropertyCoinSpender } from '../../src/systems/CoinSpenders.js';

Object.assign(globalThis, {
  foundry: {
    utils: {
      randomID: () => crypto.randomUUID(),
      getProperty: (object, path) =>
        String(path)
          .split('.')
          .reduce((value, key) => value?.[key], object),
      setProperty: () => {},
    },
  },
  game: { user: { isGM: true }, fabricate: null },
});

const { buildCurrencyBalanceProbe } = await import('../../src/systems/currencyBalanceProbe.js');
const { resolveCurrencyContext } = await import('../../src/systems/currencyAffordance.js');
const { IngredientSet } = await import('../../src/models/IngredientSet.js');
const { RecipeManager } = await import('../../src/systems/RecipeManager.js');

const RECIPE = { craftingSystemId: 'sys-cur' };
const actor = (currency) => ({ id: 'a', name: 'A', items: [], system: { currency } });

/** The seams for a currency-enabled system spending through `spendStrategy`. */
function seamsFor({
  spendStrategy = 'actorProperty',
  spender = new ActorPropertyCoinSpender(),
} = {}) {
  const macros = { canAfford: 'Macro.afford', decrement: 'Macro.spend' };
  return {
    getCraftingSystemManager: () => ({
      getSystem: () => ({ requirements: { currency: { enabled: true } } }),
    }),
    getCurrencyConfig: () => ({ spendStrategy, units: DND5E_CURRENCY_PRESETS, macros }),
    actorPropertyCoinSpender: spender,
  };
}

describe('the currency balance probe', () => {
  it('reads the purse in the asked unit, rounding down', () => {
    const probe = buildCurrencyBalanceProbe(actor({ gp: 2, sp: 5, cp: 9 }), RECIPE, seamsFor());
    assert.equal(probe.balanceIn('sp'), 25);
    assert.equal(probe.balanceIn('gp'), 2);
    assert.equal(probe.worth('gp') / probe.worth('sp'), 10);
  });

  it('answers null with no actor, an unknown unit or an invalid read', () => {
    assert.equal(buildCurrencyBalanceProbe(null, RECIPE, seamsFor()).balanceIn('sp'), null);
    const purse = actor({ sp: 5 });
    assert.equal(buildCurrencyBalanceProbe(purse, RECIPE, seamsFor()).balanceIn('zz'), null);
    const refusing = { readCoins: () => ({ valid: false }), describeUnavailable: () => null };
    const seams = seamsFor({ spender: refusing });
    assert.equal(buildCurrencyBalanceProbe(purse, RECIPE, seams).balanceIn('sp'), null);
  });

  it('answers null for a macro spender, whose balance reads asynchronously', () => {
    const seams = { ...seamsFor({ spendStrategy: 'macro' }), resolveMacro: () => null };
    const context = resolveCurrencyContext(RECIPE, seams);
    assert.ok(!context.error && !context.spenderUnavailableReason, 'the macro spender is ready');
    assert.equal(buildCurrencyBalanceProbe(actor({ sp: 5 }), RECIPE, seams).balanceIn('sp'), null);
  });
});

describe('a band coin tile through the manager evaluation', () => {
  it('reads the crafting actor balance in the part unit and agrees with the spender', () => {
    const previous = globalThis.game;
    const seams = seamsFor();
    const game = {
      user: { isGM: true },
      fabricate: {
        getCraftingSystemManager: seams.getCraftingSystemManager,
        getCurrencyConfigStore: () => ({ get: seams.getCurrencyConfig }),
        getActorPropertyCoinSpender: () => seams.actorPropertyCoinSpender,
      },
    };
    Object.assign(globalThis, { game });
    try {
      const coins = (unit, amount) => ({ quantity: 1, match: { type: 'currency', unit, amount } });
      const ingredientSet = new IngredientSet({
        id: 'set',
        ingredientGroups: [
          { id: 'fixed', name: 'Fee', options: [coins('sp', 20)] },
          {
            id: 'band',
            name: 'Payment',
            options: [
              { quantity: 1, match: { type: 'component', componentId: 'oak' } },
              coins('sp', 15),
            ],
          },
        ],
      });
      const purse = actor({ gp: 3 });
      const result = new RecipeManager().evaluateCraftability(
        [purse],
        {
          ...RECIPE,
          ingredientSets: [ingredientSet],
        },
        { craftingActor: purse }
      );
      const band = result.ingredientChoices.find((choice) => choice.groupId === 'band');
      assert.equal(band.band, true);
      const [part] = band.options[1].parts;
      // The fee's 20 sp is claimed above, so the 15 sp frame cannot be paid beside it.
      assert.deepEqual(
        [part.have, part.claimedAbove, part.need, part.satisfied],
        [30, 20, 15, false]
      );
      assert.equal(band.options[1].satisfied, false);
      assert.equal(result.canCraft, false);
    } finally {
      Object.assign(globalThis, { game: previous });
    }
  });
});

describe('the shopping list through the manager', () => {
  it('lists a coin row the purse cannot pay beside the fixed coin cost', () => {
    const previous = globalThis.game;
    const seams = seamsFor();
    Object.assign(globalThis, {
      game: {
        user: { isGM: true },
        fabricate: {
          getCraftingSystemManager: seams.getCraftingSystemManager,
          getCurrencyConfigStore: () => ({ get: seams.getCurrencyConfig }),
          getActorPropertyCoinSpender: () => seams.actorPropertyCoinSpender,
        },
      },
    });
    try {
      const coins = (amount) => ({ quantity: 1, match: { type: 'currency', unit: 'gp', amount } });
      const ingredientSet = new IngredientSet({
        id: 'set',
        ingredientGroups: [
          { id: 'fee', name: 'Fee', options: [coins(6)] },
          { id: 'band', name: 'Payment', options: [coins(7), coins(8)] },
        ],
      });
      const purse = actor({ gp: 10 });
      const shopping = new RecipeManager().evaluateShoppingRequirement(
        [purse],
        { ...RECIPE, ingredientSets: [ingredientSet] },
        { craftingActor: purse }
      );
      const short = shopping.ingredientStates.filter(
        (state) => state.isCurrency && !state.satisfied
      );
      assert.equal(short.length, 1, 'each coin row fits alone; only the band overruns the purse');
    } finally {
      Object.assign(globalThis, { game: previous });
    }
  });
});
