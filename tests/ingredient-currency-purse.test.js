/**
 * The resolver's joint purse: with `affordSpendsTogether` supplied, every currency spend of one
 * selection is judged together, the search skips a choice that does not fit beside those already
 * committed, and the greedy fallback charges fixed requirements first and reports the short spend
 * with the currency already claimed.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

Object.assign(globalThis, { foundry: { utils: { randomID: () => crypto.randomUUID() } } });

const { IngredientSet } = await import('../src/models/IngredientSet.js');

const component = (componentId, quantity = 1) => ({
  quantity,
  match: { type: 'component', componentId },
});
const coin = (amount, unit = 'gp') => ({ quantity: 1, match: { type: 'currency', unit, amount } });
const allOf = (...parts) => ({ allOf: parts });
const stack = (uuid, componentId, quantity = 1) => ({ uuid, componentId, system: { quantity } });
const MATCHER = (option, item) => item.componentId === option.match?.componentId;

/** Silver is the base of gold; gems are a branch of their own. */
const BASE = { gp: ['coin', 10], sp: ['coin', 1], gem: ['gem', 1] };
const totals = (spends) => {
  const sums = {};
  for (const { unit, amount } of spends) {
    const [branch, worth] = BASE[unit];
    sums[branch] = (sums[branch] ?? 0) + amount * worth;
  }
  return sums;
};

/** A purse of `coin` silver-worth and `gem` gems, judging spends together. */
function purseOf({ coin: coins = 0, gem = 0 }) {
  const held = { coin: coins, gem };
  const affordSpendsTogether = (spends) =>
    Object.entries(totals(spends)).every(([branch, sum]) => sum <= held[branch]);
  return {
    affordCurrency: (match) => affordSpendsTogether([match]),
    affordSpendsTogether,
  };
}

const setOf = (...groups) =>
  IngredientSet.fromJSON({
    ingredientGroups: groups.map((options, index) => ({ id: `g${index + 1}`, options })),
  });

const solve = (set, items, options) => set.resolveIngredientSelection(items, MATCHER, options);
const spendsOf = (selection) => selection.currencySpends.map(({ unit, amount }) => [amount, unit]);
const TEN_GOLD = { coin: 100 };

describe('the joint purse', () => {
  it('reads a band frame short beside the fixed coin it would overrun', () => {
    const set = setOf([coin(6)], [component('oak'), coin(6)]);
    const [fixed] = set.ingredientGroups[0].options;
    const band = set.ingredientGroups[1].options[1];
    const selection = solve(set, [], {
      ...purseOf(TEN_GOLD),
      optionOverrides: { g2: { optionIndex: 1 } },
    });

    assert.equal(selection.success, false);
    assert.deepEqual(
      selection.missingGroups.map((entry) => entry.group.id),
      ['g2']
    );
    const [missing] = selection.missingGroups;
    assert.ok(missing.ingredient === band);
    assert.equal(missing.have, 0);
    assert.equal(missing.claimedSpends.length, 1);
    assert.ok(missing.claimedSpends[0].ingredient === fixed);
    assert.equal(missing.claimedSpends[0].amount, fixed.match.amount);
    assert.ok(selection.selectedIngredients.includes(fixed));
  });

  it('picks a cheaper coin option that fits beside the fixed coin', () => {
    const set = setOf([coin(6)], [coin(6), coin(3)]);
    const selection = solve(set, [], purseOf(TEN_GOLD));
    assert.equal(selection.success, true);
    assert.ok(selection.selectedIngredients[1] === set.ingredientGroups[1].options[1]);
    assert.deepEqual(spendsOf(selection), [
      [6, 'gp'],
      [3, 'gp'],
    ]);
  });

  it('admits spends that fit the purse exactly', () => {
    const exact = solve(setOf([coin(4)], [coin(6), coin(7)]), [], purseOf(TEN_GOLD));
    assert.equal(exact.success, true);
    assert.deepEqual(spendsOf(exact), [
      [4, 'gp'],
      [6, 'gp'],
    ]);
  });

  it('sums units of one ladder: 5 gp and 50 sp fit 10 gp, 60 sp does not', () => {
    const fits = solve(setOf([coin(5)], [coin(50, 'sp')]), [], purseOf(TEN_GOLD));
    assert.equal(fits.success, true);
    const short = solve(setOf([coin(5)], [coin(60, 'sp')]), [], purseOf(TEN_GOLD));
    assert.equal(short.success, false);
    assert.deepEqual(
      short.missingGroups.map((entry) => entry.group.id),
      ['g2']
    );
  });

  it('judges separate branches independently', () => {
    const set = setOf([coin(6)], [coin(6), coin(2, 'gem')]);
    const selection = solve(set, [], purseOf({ coin: 100, gem: 2 }));
    assert.equal(selection.success, true);
    assert.ok(selection.selectedIngredients[1] === set.ingredientGroups[1].options[1]);
  });

  it('charges a fixed All-of authored after the band before the band', () => {
    const set = setOf([coin(6), coin(5)], [allOf(component('oak'), coin(6))]);
    const fixedPart = set.ingredientGroups[1].options[0].allOf[1];
    const selection = solve(set, [stack('oak-1', 'oak')], purseOf(TEN_GOLD));

    assert.equal(selection.success, false);
    assert.deepEqual(
      selection.missingGroups.map((entry) => entry.group.id),
      ['g1']
    );
    const [missing] = selection.missingGroups;
    assert.ok(missing.claimedSpends.some((spend) => spend.ingredient === fixedPart));
    assert.ok(selection.selectedIngredients.includes(set.ingredientGroups[1].options[0]));
  });

  it('keeps an override on a short coin option chosen rather than falling through', () => {
    const set = setOf([coin(6)], [coin(6), coin(3)]);
    const selection = solve(set, [], {
      ...purseOf(TEN_GOLD),
      optionOverrides: { g2: { optionIndex: 0 } },
    });
    assert.equal(selection.success, false);
    assert.ok(selection.missingGroups[0].ingredient === set.ingredientGroups[1].options[0]);
  });

  it('judges each spend alone when no predicate is supplied', () => {
    const set = setOf([coin(6)], [component('oak'), coin(6)]);
    const { affordCurrency } = purseOf(TEN_GOLD);
    const selection = solve(set, [], {
      affordCurrency,
      optionOverrides: { g2: { optionIndex: 1 } },
    });
    assert.equal(selection.success, true);
    assert.deepEqual(spendsOf(selection), [
      [6, 'gp'],
      [6, 'gp'],
    ]);
  });
});

/** A seeded generator, so a failing case names its seed. */
function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const COMPONENTS = ['a', 'b', 'c'];

function randomOption(random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const roll = random();
  const item = () => component(pick(COMPONENTS), 1 + Math.floor(random() * 2));
  const money = () =>
    random() < 0.7
      ? coin(1 + Math.floor(random() * 6))
      : coin(5 * (1 + Math.floor(random() * 8)), 'sp');
  if (roll < 0.4) return item();
  if (roll < 0.8) return money();
  return allOf(item(), money());
}

function randomCase(seed) {
  const random = mulberry32(seed);
  const groupCount = 1 + Math.floor(random() * 4);
  const groups = Array.from({ length: groupCount }, () =>
    Array.from({ length: 1 + Math.floor(random() * 3) }, () => randomOption(random))
  );
  const items = COMPONENTS.map((id) => stack(`${id}-1`, id, Math.floor(random() * 4))).filter(
    (item) => item.system.quantity > 0
  );
  return {
    set: setOf(...groups),
    items,
    purse: purseOf({ coin: 10 * (5 + Math.floor(random() * 11)) }),
  };
}

const rowsOf = (option) => (Array.isArray(option.allOf) ? option.allOf : [option]);

/** Whether any one-option-per-group assignment fits the stock and the purse together. */
function bruteForceFits({ set, items, purse }) {
  const held = new Map(items.map((item) => [item.componentId, item.system.quantity]));
  const groups = set.ingredientGroups.map((group) => group.options);
  const fits = (chosen) => {
    const need = new Map();
    const spends = [];
    for (const row of chosen.flatMap(rowsOf)) {
      if (row.match.type === 'currency') spends.push(row.match);
      else need.set(row.match.componentId, (need.get(row.match.componentId) ?? 0) + row.quantity);
    }
    const stocked = [...need].every(([id, count]) => count <= (held.get(id) ?? 0));
    return stocked && purse.affordSpendsTogether(spends);
  };
  const walk = (index, chosen) =>
    index === groups.length
      ? fits(chosen)
      : groups[index].some((option) => walk(index + 1, [...chosen, option]));
  return walk(0, []);
}

const shapeOf = (selection) => ({
  selected: selection.selectedIngredients,
  plan: selection.plan.map((entry) => [entry.item.uuid, entry.quantity, entry.ingredient]),
  spends: selection.currencySpends.map((spend) => [spend.unit, spend.amount, spend.ingredient]),
});

describe('a seeded corpus against the joint purse', () => {
  const SEEDS = Array.from({ length: 400 }, (_unused, index) => 1000 + index);

  it('succeeds exactly when a brute-force assignment fits, and every success fits the purse', () => {
    for (const seed of SEEDS) {
      const scenario = randomCase(seed);
      const selection = solve(scenario.set, scenario.items, scenario.purse);
      assert.equal(selection.success, bruteForceFits(scenario), `seed ${seed}`);
      if (selection.success) {
        assert.ok(scenario.purse.affordSpendsTogether(selection.currencySpends), `seed ${seed}`);
      }
    }
  });

  it('resolves as with no predicate when the predicate always admits', () => {
    for (const seed of SEEDS) {
      const { set, items, purse } = randomCase(seed);
      const alone = solve(set, items, { affordCurrency: purse.affordCurrency });
      const together = solve(set, items, {
        affordCurrency: purse.affordCurrency,
        affordSpendsTogether: () => true,
      });
      assert.deepEqual(shapeOf(together), shapeOf(alone), `seed ${seed}`);
    }
  });
});
