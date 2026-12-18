/**
 * The ingredient solver over an All-of Alternative: every part spent from one ledger, contention
 * joined through every part, currency ranking, overrides and the short-part report.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

Object.assign(globalThis, { foundry: { utils: { randomID: () => crypto.randomUUID() } } });

const { IngredientSet } = await import('../src/models/IngredientSet.js');
const { IngredientAllOf } = await import('../src/models/IngredientAllOf.js');
const { chosenOptionByGroup } = await import('../src/systems/recipeDisplayStates.js');

const component = (componentId, quantity = 1) => ({
  quantity,
  match: { type: 'component', componentId },
});
const woodTag = (quantity = 1) => ({ quantity, match: { type: 'tags', tags: ['wood'] } });
const silver = (amount) => ({ quantity: 1, match: { type: 'currency', unit: 'sp', amount } });
const allOf = (...parts) => ({ allOf: parts });

const stack = (uuid, componentId, quantity = 1, tags = []) => ({
  uuid,
  componentId,
  tags,
  system: { quantity },
});

const MATCHER = (option, item) => {
  const { match } = option;
  if (match?.type === 'component') return item.componentId === match.componentId;
  if (match?.type === 'tags') return match.tags.some((tag) => item.tags.includes(tag));
  return false;
};

/** A set of groups, each `{ id, options }`. */
const setOf = (...groups) =>
  IngredientSet.fromJSON({
    ingredientGroups: groups.map((options, index) => ({ id: `g${index + 1}`, options })),
  });

const solve = (set, items, options = {}) =>
  set.resolveIngredientSelection(items, MATCHER, { affordCurrency: () => true, ...options });

/** `[componentId or tag, quantity]` per plan entry, in plan order. */
const planShape = (selection) =>
  selection.plan.map((entry) => [entry.item.uuid, entry.quantity, entry.ingredient]);

const haftOrGripOrCoin = () =>
  setOf([allOf(component('oak'), component('leather')), component('bone'), silver(40)]);

describe('an All-of Alternative crafts when every part is held', () => {
  it('spends each part, every plan entry naming its own part', () => {
    const set = haftOrGripOrCoin();
    const [bundle] = set.ingredientGroups[0].options;
    const selection = solve(set, [stack('oak-1', 'oak'), stack('lea-1', 'leather')]);

    assert.equal(selection.success, true);
    assert.ok(bundle instanceof IngredientAllOf);
    assert.ok(selection.selectedIngredients[0] === bundle);
    assert.deepEqual(planShape(selection), [
      ['oak-1', 1, bundle.parts[0]],
      ['lea-1', 1, bundle.parts[1]],
    ]);
    assert.deepEqual(selection.currencySpends, []);
  });

  it('falls back to the next option when a part is missing', () => {
    const set = haftOrGripOrCoin();
    const selection = solve(set, [stack('oak-1', 'oak'), stack('bone-1', 'bone')]);
    assert.equal(selection.success, true);
    assert.ok(selection.selectedIngredients[0] === set.ingredientGroups[0].options[1]);
    assert.deepEqual(
      selection.plan.map((entry) => entry.item.uuid),
      ['bone-1']
    );
  });

  it('frees a part another group needs, so contention joins through the second part', () => {
    const set = setOf(
      [allOf(component('oak'), component('leather')), component('bone')],
      [component('leather')]
    );
    const selection = solve(set, [
      stack('oak-1', 'oak'),
      stack('lea-1', 'leather'),
      stack('bone-1', 'bone'),
    ]);
    assert.equal(selection.success, true);
    assert.ok(selection.selectedIngredients[0] === set.ingredientGroups[0].options[1]);
    assert.ok(selection.selectedIngredients[1] === set.ingredientGroups[1].options[0]);
  });

  it('re-plans an earlier part so a later part of the same All-of can be met', () => {
    const set = setOf([allOf(woodTag(), component('oak'))]);
    const bundle = set.ingredientGroups[0].options[0];
    const selection = solve(set, [
      stack('oak-1', 'oak', 1, ['wood']),
      stack('pine-1', 'pine', 1, ['wood']),
    ]);
    assert.equal(selection.success, true);
    assert.deepEqual(planShape(selection), [
      ['pine-1', 1, bundle.parts[0]],
      ['oak-1', 1, bundle.parts[1]],
    ]);
  });
});

describe('ranking among currency options', () => {
  it('prefers a currency-free option over an All-of carrying a currency part', () => {
    const set = setOf([allOf(component('oak'), silver(10)), component('bone')]);
    const selection = solve(set, [stack('oak-1', 'oak'), stack('bone-1', 'bone')]);
    assert.ok(selection.selectedIngredients[0] === set.ingredientGroups[0].options[1]);
    assert.deepEqual(selection.currencySpends, []);
  });

  it('keeps author order among the currency-ranked options', () => {
    const coinFirst = setOf([silver(40), allOf(component('oak'), silver(10))]);
    const first = solve(coinFirst, [stack('oak-1', 'oak')]);
    assert.ok(first.selectedIngredients[0] === coinFirst.ingredientGroups[0].options[0]);

    const bundleFirst = setOf([allOf(component('oak'), silver(10)), silver(40)]);
    const bundle = bundleFirst.ingredientGroups[0].options[0];
    const second = solve(bundleFirst, [stack('oak-1', 'oak')]);
    assert.ok(second.selectedIngredients[0] === bundle);
    assert.deepEqual(
      second.currencySpends.map((spend) => [spend.unit, spend.amount, spend.ingredient]),
      [['sp', 10, bundle.parts[1]]]
    );
    assert.deepEqual(planShape(second), [['oak-1', 1, bundle.parts[0]]]);
  });

  it('commits the greedy All-of only when its currency part is affordable', () => {
    const set = setOf([allOf(component('oak'), silver(10))], [component('oak')]);
    const selection = solve(set, [stack('oak-1', 'oak')], { affordCurrency: () => false });
    assert.equal(selection.success, false);
    assert.deepEqual(
      selection.missingGroups.map((missing) => missing.group.id),
      ['g1'],
      'the oak the unaffordable All-of planned stays for the later group'
    );
  });
});

describe('an override selecting an All-of Alternative', () => {
  it('spends every part even when an earlier-ranked default exists', () => {
    const set = setOf([component('bone'), allOf(component('oak'), component('leather'))]);
    const items = [stack('bone-1', 'bone'), stack('oak-1', 'oak'), stack('lea-1', 'leather')];
    const selection = solve(set, items, { optionOverrides: { g1: { optionIndex: 1 } } });
    assert.equal(selection.success, true);
    assert.ok(selection.selectedIngredients[0] === set.ingredientGroups[0].options[1]);
  });

  it('ignores a held-item pick, including an old one naming a stack', () => {
    const set = setOf([component('bone'), allOf(component('oak'), component('leather'))]);
    const items = [stack('oak-1', 'oak'), stack('lea-1', 'leather')];
    const selection = solve(set, items, {
      optionOverrides: { g1: { optionIndex: 1, heldItemId: 'oak-1' } },
    });
    assert.equal(selection.success, true);
    assert.deepEqual(
      selection.plan.map((entry) => entry.item.uuid),
      ['oak-1', 'lea-1']
    );
  });

  it('blocks the craft when a part is short and reports every part', () => {
    const set = haftOrGripOrCoin();
    const bundle = set.ingredientGroups[0].options[0];
    const selection = solve(set, [stack('oak-1', 'oak'), stack('bone-1', 'bone')], {
      optionOverrides: { g1: { optionIndex: 0 } },
    });
    assert.equal(selection.success, false);
    const [missing] = selection.missingGroups;
    assert.ok(missing.ingredient === bundle);
    assert.deepEqual([missing.have, missing.need], [0, 1]);
    assert.deepEqual(
      missing.parts.map((part) => [part.ingredient, part.have, part.need]),
      [
        [bundle.parts[0], 1, 1],
        [bundle.parts[1], 0, 1],
      ]
    );
    assert.ok(chosenOptionByGroup(set, selection).get('g1') === bundle);
  });
});

describe('the greedy short-part report', () => {
  it('leaves a later group needing the first part satisfied when the second part is short', () => {
    const set = setOf([allOf(component('oak'), component('leather'))], [component('oak')]);
    const selection = solve(set, [stack('oak-1', 'oak')]);
    assert.equal(selection.success, false);
    assert.deepEqual(
      selection.missingGroups.map((missing) => missing.group.id),
      ['g1']
    );
    assert.ok(selection.selectedIngredients[0] === set.ingredientGroups[1].options[0]);
  });

  it('reports the All-of when its first short part holds more than any other option', () => {
    const set = setOf([allOf(component('oak'), component('leather', 3)), component('bone', 5)]);
    const bundle = set.ingredientGroups[0].options[0];
    const selection = solve(set, [
      stack('oak-1', 'oak'),
      stack('lea-1', 'leather', 2),
      stack('bone-1', 'bone'),
    ]);
    const [missing] = selection.missingGroups;
    assert.ok(missing.ingredient === bundle);
    assert.deepEqual([missing.have, missing.need], [2, 3]);
  });
});

describe('the joint search over a shared ledger', () => {
  it('does not spend the head part twice when a later group needs the same tag', () => {
    const set = setOf([allOf(woodTag(), component('oak'))], [component('pine')]);
    const selection = solve(set, [
      stack('oak-1', 'oak', 1, ['wood']),
      stack('pine-1', 'pine', 2, ['wood']),
    ]);
    assert.equal(selection.success, true);
  });

  it('does not craft an All-of whose currency part is unaffordable', () => {
    const set = setOf([allOf(component('oak'), silver(10))]);
    const selection = solve(set, [stack('oak-1', 'oak')], { affordCurrency: () => false });
    assert.equal(selection.success, false);
  });

  it('reports the first short part when several parts are short', () => {
    const set = setOf([allOf(component('oak', 2), component('leather', 3))]);
    const selection = solve(set, [stack('oak-1', 'oak'), stack('lea-1', 'leather', 2)], {
      optionOverrides: { g1: { optionIndex: 0 } },
    });
    const [missing] = selection.missingGroups;
    assert.deepEqual([missing.have, missing.need], [1, 2]);
  });
});

describe('the search budget', () => {
  it('stops a joint-plan explosion at the node cap and falls back to greedy', () => {
    const many = (componentId) =>
      Array.from({ length: 14 }, (_unused, index) => stack(`${componentId}-${index}`, componentId));
    const set = setOf(
      [allOf(component('oak', 5), component('leather', 5))],
      [component('oak', 20)]
    );
    const warn = console.warn;
    console.warn = () => {};
    let selection;
    try {
      selection = solve(set, [...many('oak'), ...many('leather')]);
    } finally {
      console.warn = warn;
    }
    assert.equal(selection.searchStats.capHit, true);
    assert.equal(selection.success, false);
    assert.deepEqual(
      selection.missingGroups.map((missing) => missing.group.id),
      ['g2']
    );
  });
});

describe('consuming an All-of Alternative with currency parts', () => {
  it('leaves two same-unit parts, affordable only one at a time, to the aggregated spend check', async () => {
    const { ActorPropertyCoinSpender } = await import('../src/systems/CoinSpenders.js');
    const { buildCurrencyAffordProbe, checkCurrencySpends } =
      await import('../src/systems/currencyAffordance.js');
    const { CurrencyCraftingActorFake, makeCurrencyCraftingSystem, makeWorldCurrencyConfig } =
      await import('./helpers/currency-spend-fixtures.js');
    const system = makeCurrencyCraftingSystem({ enabled: true });
    const recipe = { id: 'r1', craftingSystemId: system.id };
    const seams = {
      getCraftingSystemManager: () => ({ getSystem: () => system }),
      getCurrencyConfig: () => makeWorldCurrencyConfig(),
      actorPropertyCoinSpender: new ActorPropertyCoinSpender(),
    };
    const actor = new CurrencyCraftingActorFake('Idrin', { currency: { sp: 30 } });

    const set = setOf([allOf(silver(20), silver(20))]);
    const selection = solve(set, [], {
      affordCurrency: buildCurrencyAffordProbe(actor, recipe, seams),
    });
    assert.equal(selection.success, true, 'each part is affordable on its own');
    assert.equal(selection.currencySpends.length, 2);

    const check = await checkCurrencySpends(actor, recipe, selection.currencySpends, seams);
    assert.equal(check.valid, false, 'together they cost more than the purse holds');
  });
});
