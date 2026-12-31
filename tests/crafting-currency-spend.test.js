/** Recipe currency-alternative SPEND tests. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import {
  ActorInventoryCoinSpender,
  ActorPropertyCoinSpender,
} from '../src/systems/CoinSpenders.js';
import { Pf2eInventoryCoinAdapter } from '../src/systems/Pf2eInventoryCoinAdapter.js';
import {
  CURRENCY_SETUP_INCOMPLETE_MESSAGE,
  aggregateCurrencySpends,
  buildCurrencyAffordProbe,
  spendCurrencySpends,
} from '../src/systems/currencyAffordance.js';
import { missingCurrencyLine } from '../src/systems/missingCurrencyLine.js';

import {
  CURRENCY_UNIT_ID,
  currencyOption,
  installCurrencySpendGlobals,
  itemOption,
  makeCurrencySystem,
  makeDnd5eActor,
  makeEngine,
  makeItem,
  makePf2eActor,
  makeRecipe,
  makeSet,
  setupGame,
  worldCurrency,
} from './helpers/currencySpendHarness.js';

installCurrencySpendGlobals();
const { IngredientSet } = await import('../src/models/IngredientSet.js');
const { RecipeManager } = await import('../src/systems/RecipeManager.js');

// 1. Selection-level tests

test('selection: items-first even when a currency option is authored first', () => {
  setupGame(makeCurrencySystem());
  const set = makeSet([[currencyOption('gp', 5), itemOption('comp-a')]]);
  const items = [makeItem({ id: 'a', componentId: 'comp-a' })];
  const matcher = (ing, it) => ing.match?.componentId === it.componentId;
  // Even with an always-affordable probe, the item option wins.
  const selection = set.resolveIngredientSelection(items, matcher, { affordCurrency: () => true });
  assert.equal(selection.success, true);
  assert.equal(selection.plan.length, 1);
  assert.equal(selection.currencySpends.length, 0, 'items strictly beat currency');
});

test('selection: currency-fallback when no item satisfies and it is affordable', () => {
  setupGame(makeCurrencySystem());
  const set = makeSet([[itemOption('comp-missing'), currencyOption('gp', 5)]]);
  const matcher = (ing, it) => ing.match?.componentId === it.componentId;
  const selection = set.resolveIngredientSelection([], matcher, { affordCurrency: () => true });
  assert.equal(selection.success, true);
  assert.equal(selection.plan.length, 0);
  assert.deepEqual(
    selection.currencySpends.map((s) => `${s.amount} ${s.unit}`),
    ['5 gp']
  );
});

test('selection: currency-only group unaffordable surfaces a missing entry with need/have', () => {
  setupGame(makeCurrencySystem());
  const set = makeSet([[currencyOption('gp', 5)]]);
  const matcher = () => false;
  const selection = set.resolveIngredientSelection([], matcher, { affordCurrency: () => false });
  assert.equal(selection.success, false);
  assert.equal(selection.currencySpends.length, 0);
  assert.equal(selection.missingGroups.length, 1);
  const missing = selection.missingGroups[0];
  assert.equal(missing.ingredient.match.type, 'currency');
  assert.ok(missing.ingredient.getDescription().includes('5 gp'), 'the entry states the cost');
});

test('selection: no-probe back-compat — authored currency is never chosen (item-only plan)', () => {
  setupGame(makeCurrencySystem());
  const set = makeSet([[currencyOption('gp', 5), itemOption('comp-a')]]);
  const items = [makeItem({ id: 'a', componentId: 'comp-a' })];
  const matcher = (ing, it) => ing.match?.componentId === it.componentId;
  // Default call (no opts) — identical to legacy behavior.
  const legacy = set.resolveIngredientSelection(items, matcher);
  assert.equal(legacy.success, true);
  assert.equal(legacy.plan.length, 1);
  assert.deepEqual(legacy.currencySpends, []);

  // A currency-only group with no probe is missing, not satisfied.
  const currencyOnly = makeSet([[currencyOption('gp', 5)]]);
  const blind = currencyOnly.resolveIngredientSelection([], () => false);
  assert.equal(blind.success, false);
  assert.equal(blind.currencySpends.length, 0);
});

test('selection: an essence option still beats currency, and a block that cannot fund backtracks INTO it', () => {
  // The essence option is a last-placed block node rather than one of its group's in-place
  // branches, which puts "items strictly beat currency" squarely in play: the group must still
  // try the block first, and a block that cannot fund must be able to re-branch onto the currency
  // option rather than reporting the group missing.
  setupGame(makeCurrencySystem());
  const essenceOption = { quantity: 1, match: { type: 'essence', essenceId: 'fire', amount: 4 } };
  const set = makeSet([[essenceOption, currencyOption('gp', 5)]]);
  const matcher = () => false;

  // Enough essence held: the block funds the group and currency is never spent.
  const funded = set.resolveIngredientSelection([makeItem({ id: 'ember', quantity: 4 })], matcher, {
    affordCurrency: () => true,
    resolveItemEssences: () => ({ fire: 1 }),
  });
  assert.equal(funded.success, true);
  assert.equal(
    funded.currencySpends.length,
    0,
    'the essence block beats an affordable currency option'
  );
  assert.equal(funded.plan.length, 1);

  // Not enough essence held: the failed block backtracks into the currency option.
  const backtracked = set.resolveIngredientSelection(
    [makeItem({ id: 'ember', quantity: 1 })],
    matcher,
    { affordCurrency: () => true, resolveItemEssences: () => ({ fire: 1 }) }
  );
  assert.equal(backtracked.success, true, 'the currency option rescues the group');
  assert.deepEqual(
    backtracked.currencySpends.map((s) => `${s.amount} ${s.unit}`),
    ['5 gp']
  );
  assert.equal(backtracked.plan.length, 0, 'no essence is consumed on the currency branch');
});

test('selection: first AFFORDABLE currency option wins among multiple currency options', () => {
  setupGame(makeCurrencySystem());
  const set = makeSet([[currencyOption('pp', 1), currencyOption('gp', 5)]]);
  // pp unaffordable, gp affordable → gp chosen.
  const affordCurrency = (m) => m.unit === 'gp';
  const selection = set.resolveIngredientSelection([], () => false, { affordCurrency });
  assert.equal(selection.success, true);
  assert.deepEqual(
    selection.currencySpends.map((s) => `${s.amount} ${s.unit}`),
    ['5 gp']
  );
});

// 2. Engine-craft tests

test('engine: currency-only recipe succeeds and decrements dnd5e currency (no item consumed)', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  const set = makeSet([[currencyOption('gp', 3)]]);
  const recipe = makeRecipe({ ingredientSet: set });
  const sourceActor = makeDnd5eActor({ id: 'src' });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 10 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  const result = await engine.craft(craftingActor, [sourceActor], recipe, null, {});
  assert.equal(result.success, true, result.message);
  assert.equal(craftingActor.system.currency.gp, 7, 'gp 10 - 3 = 7');
  assert.equal(craftingActor.createdItems.length, 1, 'result created');
});

test('engine: mixed item + currency set consumes the item AND decrements currency', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  const set = makeSet([[itemOption('comp-a')], [currencyOption('gp', 2)]]);
  const recipe = makeRecipe({ ingredientSet: set });
  const herb = makeItem({ id: 'herb', componentId: 'comp-a', quantity: 1 });
  const sourceActor = makeDnd5eActor({ id: 'src', items: [herb] });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 5 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  const result = await engine.craft(craftingActor, [sourceActor], recipe, null, {});
  assert.equal(result.success, true, result.message);
  assert.equal(herb.deleteCalled, true, 'item consumed');
  assert.equal(craftingActor.system.currency.gp, 3, 'gp 5 - 2 = 3');
});

test('engine: insufficient currency aborts with an Insufficient-currency message and zero mutation', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  const set = makeSet([[currencyOption('gp', 50)]]);
  const recipe = makeRecipe({ ingredientSet: set });
  const sourceActor = makeDnd5eActor({ id: 'src' });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 1 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  const result = await engine.craft(craftingActor, [sourceActor], recipe, null, {});
  assert.equal(result.success, false);
  assert.equal(result.code, 'CRAFT_MISSING_ITEMS', 'refused at craftability');
  assert.ok(result.message.includes('50 gp'), 'the refusal names the unmet cost');
  assert.ok(
    !result.message.includes(CURRENCY_SETUP_INCOMPLETE_MESSAGE),
    'a shortfall, not a setup fault'
  );
  assert.equal(craftingActor.system.currency.gp, 1, 'no currency spent');
  assert.equal(craftingActor.createdItems.length, 0, 'no result created');
  assert.equal(craftingActor.updateCalls.length, 0, 'no actor.update ran');
});

test('engine: the insufficient-currency message names the unit, never its generated id', async () => {
  // The likeliest surface for a raw id: `_formatMissingItems` renders precisely when the player
  // cannot afford the cost — which is when they go looking for what it is — and it calls
  // `Ingredient.getDescription()` directly, bypassing RecipeManager's resolvers entirely.
  const system = makeCurrencySystem({
    units: [
      {
        id: CURRENCY_UNIT_ID,
        label: 'Coins of Crowns',
        abbreviation: 'Coins',
        actorPath: 'system.currency.gp',
        contains: [],
      },
    ],
  });
  setupGame(system);
  const recipe = makeRecipe({ ingredientSet: makeSet([[currencyOption(CURRENCY_UNIT_ID, 50)]]) });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 1 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  const result = await engine.craft(
    craftingActor,
    [makeDnd5eActor({ id: 'src' })],
    recipe,
    null,
    {}
  );

  assert.equal(result.success, false);
  assert.ok(
    !result.message.includes(CURRENCY_SETUP_INCOMPLETE_MESSAGE),
    'a shortfall, not a setup fault'
  );
  assert.match(result.message, /50 Coins/, 'the unit resolves to its abbreviation');
  assert.ok(
    !result.message.includes(CURRENCY_UNIT_ID),
    'the raw generated unit id must never reach the player'
  );
});

test('engine: an INCOMPLETE currency requirement does not render as a zero-amount cost', async () => {
  // The engine twin of the resolver's incomplete-match test.
  const system = makeCurrencySystem({
    units: [
      {
        id: CURRENCY_UNIT_ID,
        label: 'Coins of Crowns',
        abbreviation: 'Coins',
        actorPath: 'system.currency.gp',
        contains: [],
      },
    ],
  });
  setupGame(system);
  const set = makeSet([
    [{ quantity: 1, match: { type: 'currency', unit: CURRENCY_UNIT_ID, amount: 0 } }],
    [itemOption('comp-missing')],
  ]);
  const recipe = makeRecipe({ ingredientSet: set });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 1 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  const result = await engine.craft(
    craftingActor,
    [makeDnd5eActor({ id: 'src' })],
    recipe,
    null,
    {}
  );

  assert.equal(result.success, false, 'the craft still fails on the unsatisfiable item group');
  assert.doesNotMatch(
    result.message,
    /Requires 0 /,
    'an incomplete currency requirement must not be rendered as a zero-amount cost'
  );
});

test('engine: half-consume — currency short aborts BEFORE the item is deleted', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  const set = makeSet([[itemOption('comp-a')], [currencyOption('gp', 999)]]);
  const recipe = makeRecipe({ ingredientSet: set });
  const herb = makeItem({ id: 'herb', componentId: 'comp-a', quantity: 1 });
  const sourceActor = makeDnd5eActor({ id: 'src', items: [herb] });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 1 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  const result = await engine.craft(craftingActor, [sourceActor], recipe, null, {});
  assert.equal(result.success, false);
  assert.equal(result.code, 'CRAFT_MISSING_ITEMS', 'refused at craftability');
  assert.equal(herb.deleteCalled, false, 'item must NOT be consumed when the gate fails');
  assert.equal(herb.updateCalled, false);
});

test('engine: cross-unit aggregation — two units same ladder, each affordable alone but sum is not', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  // gp 1 (=100 cp) + sp 5 (=50 cp) = 150 cp required; actor has gp 1 (=100 cp) only.
  const set = makeSet([[currencyOption('gp', 1)], [currencyOption('sp', 5)]]);
  const recipe = makeRecipe({ ingredientSet: set });
  const sourceActor = makeDnd5eActor({ id: 'src' });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 1 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  const result = await engine.craft(craftingActor, [sourceActor], recipe, null, {});
  assert.equal(result.success, false, 'combined requirement exceeds the held ladder value');
  assert.equal(result.code, 'CRAFT_MISSING_ITEMS', 'the joint shortfall refuses at craftability');
  const [gold, silver] = set.ingredientGroups.map((group) => group.options[0]);
  const claimedSpends = [{ unit: 'gp', amount: 1, ingredient: gold }];
  const line = missingCurrencyLine(silver.match, {
    units: worldCurrency.units,
    claimedSpends,
    groupName: 'G1',
  });
  assert.ok(result.message.includes(line), 'names the short part beside the claimed currency');
  assert.ok(result.message.includes('Insufficient currency for G1:'), 'names the short group');
  assert.ok(
    !result.message.includes(CURRENCY_SETUP_INCOMPLETE_MESSAGE),
    'a shortfall, not a setup fault'
  );
  assert.equal(craftingActor.system.currency.gp, 1, 'zero mutation on aggregate shortfall');
});

test('engine: same-unit aggregation collapses two currency groups into one summed spend', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  const set = makeSet([[currencyOption('gp', 2)], [currencyOption('gp', 3)]]);
  const recipe = makeRecipe({ ingredientSet: set });
  const sourceActor = makeDnd5eActor({ id: 'src' });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 10 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  const result = await engine.craft(craftingActor, [sourceActor], recipe, null, {});
  assert.equal(result.success, true, result.message);
  assert.equal(craftingActor.system.currency.gp, 5, 'gp 10 - (2 + 3) = 5');
});

test('engine: pf2e currency spends through the inventory adapter (no actor.update)', async () => {
  const system = makeCurrencySystem({ spendStrategy: 'actorInventory' });
  setupGame(system);
  globalThis.game.system = { id: 'pf2e' };
  const set = makeSet([[currencyOption('gp', 3)]]);
  const recipe = makeRecipe({ ingredientSet: set });
  const sourceActor = makePf2eActor({ id: 'src' });
  const craftingActor = makePf2eActor({ id: 'craft', coins: { gp: 5 } });
  const inventorySpender = new ActorInventoryCoinSpender({
    adapters: new Map([['pf2e', new Pf2eInventoryCoinAdapter()]]),
  });
  const engine = makeEngine(system, { actorInventoryCoinSpender: inventorySpender });

  const result = await engine.craft(craftingActor, [sourceActor], recipe, null, {});
  assert.equal(result.success, true, result.message);
  assert.deepEqual(
    craftingActor.removeCalls,
    [{ gp: 3 }],
    'spent via removeCoins, not actor.update'
  );
  assert.equal(craftingActor.inventory.coins.gp, 2, 'gp 5 - 3 = 2');
});

test('engine: gating requirements.currency.enabled:false — currency never satisfies (missing)', async () => {
  // The joint predicate answers true while currency is off: this guards that it never relaxes a
  // per-spend refusal.
  const system = makeCurrencySystem({ enabled: false });
  setupGame(system);
  const set = makeSet([[currencyOption('gp', 1)]]);
  const recipe = makeRecipe({ ingredientSet: set });
  const sourceActor = makeDnd5eActor({ id: 'src' });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 1000 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  const result = await engine.craft(craftingActor, [sourceActor], recipe, null, {});
  assert.equal(result.success, false, 'currency disabled → group can never be satisfied');
  assert.equal(craftingActor.system.currency.gp, 1000, 'no spend when currency disabled');
});

test('engine: single-selection-source — the spend equals what the gate checked (no recompute divergence)', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  const set = makeSet([[itemOption('comp-a')], [currencyOption('gp', 4)]]);
  const recipe = makeRecipe({ ingredientSet: set });
  const herb = makeItem({ id: 'herb', componentId: 'comp-a', quantity: 1 });
  const sourceActor = makeDnd5eActor({ id: 'src', items: [herb] });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 4 } });

  // A spy spender records every check/spend requirement; they must be identical.
  const checked = [];
  const spent = [];
  const baseSpender = new ActorPropertyCoinSpender();
  const spy = {
    readCoins: (actor, ctx) => baseSpender.readCoins(actor, ctx),
    check: (actor, req, ctx) => {
      checked.push(req.amount);
      return baseSpender.check(actor, req, ctx);
    },
    spend: (actor, req, ctx) => {
      spent.push(req.amount);
      return baseSpender.spend(actor, req, ctx);
    },
  };
  const engine = makeEngine(system, { actorPropertyCoinSpender: spy });

  const result = await engine.craft(craftingActor, [sourceActor], recipe, null, {});
  assert.equal(result.success, true, result.message);
  assert.deepEqual(checked, [4]);
  assert.deepEqual(spent, [4], 'the engine spends exactly what the gate checked');
});

test('engine: probe-actor identity — display probe and craft spend hit the SAME actor', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  const set = makeSet([[currencyOption('gp', 2)]]);
  const recipe = makeRecipe({ ingredientSet: set });
  const sourceActor = makeDnd5eActor({ id: 'src' });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 2 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  // The recipeManager probe (canCraft) reads craftingActor's currency; the engine
  // spends from the same actor. A craft that succeeds proves they agree.
  const result = await engine.craft(craftingActor, [sourceActor], recipe, null, {});
  assert.equal(result.success, true, result.message);
  assert.equal(craftingActor.system.currency.gp, 0, 'spent from the probed actor');
});

test('engine: craftingActor=null does not crash and shows currency missing', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  const probe = buildCurrencyAffordProbe(null, { craftingSystemId: system.id });
  assert.equal(probe({ unit: 'gp', amount: 1 }), false, 'null actor → never affordable, no throw');
});

test('engine: multi-step time gate — a waiting step does NOT spend currency', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  const set = makeSet([[currencyOption('gp', 1)]]);
  const steps = [
    {
      id: 'step-1',
      name: 'Brew',
      ingredientSets: [set],
      resultGroups: recipeResultGroups(),
      toolIds: [],
      timeRequirement: { duration: 3600 },
      outcomeRouting: null,
    },
  ];
  const recipe = makeRecipe({ ingredientSet: set, steps });
  const sourceActor = makeDnd5eActor({ id: 'src' });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 5 } });

  // A run manager whose run is ALREADY armed (a pre-seeded timeGate) and whose gate is NOT yet
  // proceedable: this call is a poll of a maturing gate, not the START that arms it.
  const runManager = {
    findActiveRunForRecipe: () => null,
    getActiveRun: () => null,
    durationToSeconds: () => 3600,
    async createRun() {
      return { id: 'run-1', currentStepIndex: 0, steps: [{ timeGate: { availableAt: 99999 } }] };
    },
    async markStepWaitingForTime(_a, run) {
      return run;
    },
    canProceedTimeGate: () => false,
    async markStepInProgress(_a, run) {
      return run;
    },
  };
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });
  engine.craftingRunManager = runManager;

  const result = await engine.craft(craftingActor, [sourceActor], recipe, null, {});
  assert.equal(result.success, false, 'still waiting for the time gate');
  assert.ok(/"Brew".*\b99999s\b/.test(result.message), 'the poll names the step and its wait');
  assert.equal(
    craftingActor.system.currency.gp,
    5,
    'no currency spent while polling an already-armed, not-yet-matured gate'
  );
});

function recipeResultGroups() {
  return [{ id: 'rg', results: [{ id: 'r', componentId: 'comp-out', quantity: 1 }] }];
}

// 3. Real RecipeManager craftability display (plan-review item 6)

test('RecipeManager.evaluateCraftability: unaffordable currency shows the Insufficient-currency description', () => {
  const system = makeCurrencySystem();
  setupGame(system);
  globalThis.game.fabricate.getActorPropertyCoinSpender = () => new ActorPropertyCoinSpender();
  const manager = new RecipeManager();
  const recipe = {
    craftingSystemId: 'sys-cur',
    ingredientSets: [makeSet([[currencyOption('gp', 5)]])],
  };
  const actor = makeDnd5eActor({ id: 'broke', currency: { gp: 1 } });

  const result = manager.evaluateCraftability([actor], recipe, { craftingActor: actor });
  assert.equal(result.canCraft, false);
  assert.equal(result.missing.ingredients.length, 1);
  assert.ok(result.missing.ingredients[0].ingredient.getDescription().includes('5 gp'));
});

test('RecipeManager.evaluateCraftability: an affordable actor flips a currency-only recipe craftable', () => {
  const system = makeCurrencySystem();
  setupGame(system);
  globalThis.game.fabricate.getActorPropertyCoinSpender = () => new ActorPropertyCoinSpender();
  const manager = new RecipeManager();
  const recipe = {
    craftingSystemId: 'sys-cur',
    ingredientSets: [makeSet([[currencyOption('gp', 5)]])],
  };
  const rich = makeDnd5eActor({ id: 'rich', currency: { gp: 100 } });

  assert.equal(
    manager.evaluateCraftability([rich], recipe, { craftingActor: rich }).canCraft,
    true
  );
  // A null crafting actor → currency shows missing (no crash).
  assert.equal(
    manager.evaluateCraftability([rich], recipe, { craftingActor: null }).canCraft,
    false
  );
});

test('RecipeManager.evaluateCraftability: currency option costLabel resolves the unit to a human label, never the id', () => {
  // A currency unit whose stored abbreviation was baked to its
  // own generated id must render its LABEL in the player crafting-app cost row, not the id.
  const generatedUnitId = 'K9grZcOMgO9Xbm41';
  const system = makeCurrencySystem({
    units: [
      {
        id: generatedUnitId,
        label: 'Platinum',
        // baked id-as-abbreviation, exactly as persisted before the fix
        abbreviation: generatedUnitId,
        actorPath: 'system.currency.pp',
        contains: [],
      },
    ],
  });
  setupGame(system);
  globalThis.game.fabricate.getActorPropertyCoinSpender = () => new ActorPropertyCoinSpender();
  const manager = new RecipeManager();
  const recipe = {
    craftingSystemId: 'sys-cur',
    ingredientSets: [makeSet([[currencyOption(generatedUnitId, 100), itemOption('comp-a')]])],
  };
  const actor = makeDnd5eActor({ id: 'a', items: [makeItem({ id: 'a', componentId: 'comp-a' })] });

  const result = manager.evaluateCraftability([actor], recipe, { craftingActor: actor });
  const optionChoice = result.ingredientChoices.find((choice) => choice.kind === 'option');
  assert.ok(optionChoice, 'a multi-option group emits an option choice');
  const currencyOption_ = optionChoice.options.find((option) => option.isCurrency);
  assert.equal(currencyOption_.costLabel, '100 Platinum');
  assert.ok(
    !currencyOption_.costLabel.includes(generatedUnitId),
    'the raw generated unit id must never leak into the cost row'
  );
});

test('RecipeManager.evaluateCraftability: currency option NAME and group name resolve the unit, never the id', () => {
  // The sibling of the cost-row case above: every surface fed by the description path must
  // resolve the unit too, so one unit never renders two different ways in the same view.
  const generatedUnitId = CURRENCY_UNIT_ID;
  const system = makeCurrencySystem({
    units: [
      {
        id: generatedUnitId,
        label: 'Coins of Crowns',
        abbreviation: 'Coins',
        actorPath: 'system.gold.coins',
        contains: [],
      },
    ],
  });
  setupGame(system);
  globalThis.game.fabricate.getActorPropertyCoinSpender = () => new ActorPropertyCoinSpender();
  const manager = new RecipeManager();
  const recipe = {
    craftingSystemId: 'sys-cur',
    ingredientSets: [makeSet([[currencyOption(generatedUnitId, 1), itemOption('comp-a')]])],
  };
  const actor = makeDnd5eActor({ id: 'a', items: [makeItem({ id: 'a', componentId: 'comp-a' })] });

  const result = manager.evaluateCraftability([actor], recipe, { craftingActor: actor });
  const optionChoice = result.ingredientChoices.find((choice) => choice.kind === 'option');
  assert.ok(optionChoice, 'a multi-option group emits an option choice');
  const currencyOption_ = optionChoice.options.find((option) => option.isCurrency);

  // The player-facing option NAME.
  assert.equal(currencyOption_.name, '1 Coins');
  assert.ok(
    !currencyOption_.name.includes(generatedUnitId),
    'the raw generated unit id must never leak into the option name'
  );
  // And the sibling cost row still agrees with it, which is the whole complaint.
  assert.equal(currencyOption_.costLabel, '1 Coins');
});

// A group with NO authored name, so `_defaultGroupName` actually runs. `makeSet` always authors
// one, which is why an assertion against its groupName proves nothing about the fallback.
function makeUnnamedSet(groups) {
  return new IngredientSet({
    id: 'set-1',
    ingredientGroups: groups.map((options, idx) => ({ id: `g${idx}`, options })),
  });
}

function coinsSystem() {
  return makeCurrencySystem({
    units: [
      {
        id: CURRENCY_UNIT_ID,
        label: 'Coins of Crowns',
        abbreviation: 'Coins',
        actorPath: 'system.gold.coins',
        contains: [],
      },
    ],
  });
}

function evaluateCoins(ingredientSets) {
  setupGame(coinsSystem());
  globalThis.game.fabricate.getActorPropertyCoinSpender = () => new ActorPropertyCoinSpender();
  const manager = new RecipeManager();
  const recipe = { craftingSystemId: 'sys-cur', ingredientSets };
  const actor = makeDnd5eActor({ id: 'a', items: [makeItem({ id: 'a', componentId: 'comp-a' })] });
  return manager.evaluateCraftability([actor], recipe, { craftingActor: actor });
}

test('RecipeManager: an UNNAMED currency group falls back to a resolved default name', () => {
  const optionChoice = (other) =>
    evaluateCoins([
      makeUnnamedSet([[currencyOption(CURRENCY_UNIT_ID, 1), other]]),
    ]).ingredientChoices.find((choice) => choice.kind === 'option');
  // A tag option keeps the group a slot, which needs a name.
  const slot = optionChoice({ quantity: 1, match: { type: 'tags', tags: ['metal'] } });
  assert.equal(slot.groupName, '1 Coins');
  // A band shows both options, so naming it after the first would misread it.
  const band = optionChoice(itemOption('comp-a'));
  assert.equal(band.band, true);
  assert.equal(band.groupName, '');
});

test('RecipeManager: a single-option currency group resolves BOTH its tile name and description', () => {
  // One group, one currency option, so the currency IS the chosen option and no option choice is
  // emitted at all.
  const result = evaluateCoins([makeSet([[currencyOption(CURRENCY_UNIT_ID, 3)]])]);
  const state = (result.ingredientStates || [])[0];
  assert.ok(state, 'a single-option currency group still emits an ingredient state');
  assert.equal(state.description, '3 Coins', 'the GM summary caption resolves the unit');
  assert.equal(state.name, '3 Coins', 'the tile name resolves the unit');
  assert.ok(
    !`${state.name}${state.description}`.includes(CURRENCY_UNIT_ID),
    'the raw generated unit id must never leak into either'
  );
});

test('RecipeManager: an INCOMPLETE currency match keeps its pre-fix description', () => {
  // The guard reads the handler's own `isComplete`, so a match with a unit but no positive amount
  // is NOT rendered as "0 Coins" — it falls through exactly as it did before the branch existed.
  const result = evaluateCoins([
    makeSet([[{ quantity: 1, match: { type: 'currency', unit: CURRENCY_UNIT_ID, amount: 0 } }]]),
  ]);
  const state = result.ingredientStates[0];
  assert.ok(state, 'an incomplete currency group still emits a state');
  assert.notEqual(state.description, '0 Coins', 'an incomplete match must not render as a cost');
});

test('RecipeManager: an orphaned currency unit id still renders, rather than blanking the cost', () => {
  // The documented last resort: a cost referencing a unit the ladder no longer carries keeps
  // printing the raw id, because a stale id reads better than an empty cost.
  const system = makeCurrencySystem({
    units: [
      {
        id: 'kept',
        label: 'Kept',
        abbreviation: 'K',
        actorPath: 'system.gold.kept',
        contains: [],
      },
    ],
  });
  setupGame(system);
  globalThis.game.fabricate.getActorPropertyCoinSpender = () => new ActorPropertyCoinSpender();
  const manager = new RecipeManager();
  const recipe = {
    craftingSystemId: 'sys-cur',
    ingredientSets: [makeSet([[currencyOption('vanished-unit', 2), itemOption('comp-a')]])],
  };
  const actor = makeDnd5eActor({ id: 'a', items: [makeItem({ id: 'a', componentId: 'comp-a' })] });

  const result = manager.evaluateCraftability([actor], recipe, { craftingActor: actor });
  const optionChoice = result.ingredientChoices.find((choice) => choice.kind === 'option');
  const currencyOption_ = optionChoice.options.find((option) => option.isCurrency);
  assert.equal(currencyOption_.name, '2 vanished-unit');
});

test('RecipeManager.evaluateCraftability: currency option costLabel prefers an authored abbreviation', () => {
  const generatedUnitId = 'K9grZcOMgO9Xbm41';
  const system = makeCurrencySystem({
    units: [
      {
        id: generatedUnitId,
        label: 'Platinum',
        abbreviation: 'PP',
        actorPath: 'system.currency.pp',
        contains: [],
      },
    ],
  });
  setupGame(system);
  globalThis.game.fabricate.getActorPropertyCoinSpender = () => new ActorPropertyCoinSpender();
  const manager = new RecipeManager();
  const recipe = {
    craftingSystemId: 'sys-cur',
    ingredientSets: [makeSet([[currencyOption(generatedUnitId, 100), itemOption('comp-a')]])],
  };
  const actor = makeDnd5eActor({ id: 'a', items: [makeItem({ id: 'a', componentId: 'comp-a' })] });

  const result = manager.evaluateCraftability([actor], recipe, { craftingActor: actor });
  const optionChoice = result.ingredientChoices.find((choice) => choice.kind === 'option');
  const currencyOption_ = optionChoice.options.find((option) => option.isCurrency);
  assert.equal(currencyOption_.costLabel, '100 PP');
});

// 4. Per-group spend settlement. `spendCurrencySpends` must report which aggregated
// groups actually settled, so a timed craft can record the settlement rather than the plan.

const { validateCurrencyProfile } = await import('../src/systems/currencyProfile.js');
const {
  CurrencyCraftingActorFake,
  SINGLE_TERMINAL_CURRENCY_UNITS,
  TWO_TERMINAL_CURRENCY_UNITS,
  makeDelegatingCoinSpender,
} = await import('./helpers/currency-spend-fixtures.js');

// Wire `game` for a currency profile and return the recipe view + validated profile the
// aggregation precondition is asserted against.
function currencyContextFor(units) {
  const system = makeCurrencySystem({ units });
  setupGame(system);
  return {
    recipe: { craftingSystemId: system.id },
    profile: validateCurrencyProfile(units, { spendStrategy: 'actorProperty' }),
  };
}

test('spend: aborts on the FIRST failing group and settles nothing', async () => {
  const { recipe, profile } = currencyContextFor(TWO_TERMINAL_CURRENCY_UNITS);
  const spends = [
    { unit: 'gp', amount: 2 },
    { unit: 'gem', amount: 3 },
  ];
  assert.equal(
    aggregateCurrencySpends(spends, profile).length,
    2,
    'the fixture must aggregate to TWO terminal base units, not collapse to one'
  );
  const actor = new CurrencyCraftingActorFake('Spender', { currency: { gp: 47, gem: 9 } });
  const spy = makeDelegatingCoinSpender(new ActorPropertyCoinSpender(), { failSpendFor: ['gp'] });

  const result = await spendCurrencySpends(actor, recipe, spends, {
    actorPropertyCoinSpender: spy,
  });

  assert.equal(result.valid, false);
  assert.equal(spy.spendCalls.length, 1, 'the second group is never attempted (abort-on-first)');
  assert.deepEqual(result.settledSpends, [], 'nothing settled, so nothing may be recorded');
  assert.equal(result.groups.length, 2, 'every aggregated group is reported');
  assert.equal(result.groups[0].settled, false);
  assert.equal(result.groups[0].attempted, true);
  assert.equal(result.groups[1].settled, false);
  assert.equal(result.groups[1].attempted, false);
  assert.equal(actor.updates.length, 0, 'no currency left the actor');
});

test('spend: a failing SECOND group leaves the first settled and recorded alone', async () => {
  const { recipe, profile } = currencyContextFor(TWO_TERMINAL_CURRENCY_UNITS);
  const spends = [
    { unit: 'gp', amount: 2 },
    { unit: 'gem', amount: 3 },
  ];
  assert.equal(aggregateCurrencySpends(spends, profile).length, 2, 'two terminal base units');
  const actor = new CurrencyCraftingActorFake('Spender', { currency: { gp: 47, gem: 9 } });
  const spy = makeDelegatingCoinSpender(new ActorPropertyCoinSpender(), { failSpendFor: ['gem'] });

  const result = await spendCurrencySpends(actor, recipe, spends, {
    actorPropertyCoinSpender: spy,
  });

  assert.equal(result.valid, false);
  assert.equal(spy.spendCalls.length, 2, 'the first group settled, so the second is attempted');
  assert.deepEqual(
    result.settledSpends,
    [{ unit: 'gp', amount: 2 }],
    'only the settled group is recorded — a non-empty PROPER subset'
  );
  assert.equal(actor.system.currency.gp, 45, 'gp 47 - 2 = 45');
  assert.equal(actor.system.currency.gem, 9, 'the failed group deducted nothing');
});

test('spend: the only group failing (single terminal base unit) settles nothing at all', async () => {
  const { recipe, profile } = currencyContextFor(SINGLE_TERMINAL_CURRENCY_UNITS);
  const spends = [{ unit: 'gp', amount: 5 }];
  assert.equal(
    aggregateCurrencySpends(spends, profile).length,
    1,
    'a single-terminal profile can only ever produce ONE group'
  );
  const actor = new CurrencyCraftingActorFake('Spender', { currency: { gp: 47 } });
  const spy = makeDelegatingCoinSpender(new ActorPropertyCoinSpender(), { failSpendFor: ['gp'] });

  const result = await spendCurrencySpends(actor, recipe, spends, {
    actorPropertyCoinSpender: spy,
  });

  assert.equal(result.valid, false);
  assert.equal(spy.spendCalls.length, 1, 'the spy is demonstrably live');
  assert.deepEqual(result.settledSpends, []);
  assert.equal(actor.system.currency.gp, 47, 'the balance is untouched');
  assert.equal(actor.updates.length, 0, 'no currency write in either direction');
});

test('spend: a fully successful spend settles every group and records the whole plan', async () => {
  const { recipe, profile } = currencyContextFor(TWO_TERMINAL_CURRENCY_UNITS);
  const spends = [
    { unit: 'gp', amount: 2 },
    { unit: 'gem', amount: 3 },
  ];
  assert.equal(aggregateCurrencySpends(spends, profile).length, 2, 'two terminal base units');
  const actor = new CurrencyCraftingActorFake('Spender', { currency: { gp: 47, gem: 9 } });
  const spy = makeDelegatingCoinSpender(new ActorPropertyCoinSpender());

  const result = await spendCurrencySpends(actor, recipe, spends, {
    actorPropertyCoinSpender: spy,
  });

  assert.equal(result.valid, true);
  assert.equal(spy.spendCalls.length, 2);
  assert.deepEqual(result.settledSpends, spends, 'the settlement equals the plan on success');
  assert.ok(
    result.groups.every((group) => group.settled === true),
    'every group is reported settled'
  );
  assert.equal(actor.system.currency.gp, 45);
  assert.equal(actor.system.currency.gem, 6);
});

test('engine: a THROWN currency lookup fails closed in both directions', async () => {
  // The engine's own try/catch around the deduction and the refund is the last line of defence, and
  // both branches are reachable: a corrupt or mid-migration crafting-system read throws out of
  // `getCurrencyRequirementConfig` -> `resolveCurrencyContext`, so neither `spendCurrencySpends`
  // nor `refundCurrencySpends` returns at all.
  const system = makeCurrencySystem({ units: SINGLE_TERMINAL_CURRENCY_UNITS });
  setupGame(system);
  globalThis.game.fabricate.getCraftingSystemManager = () => ({
    getSystem() {
      throw new Error('crafting system read failed');
    },
  });

  const engine = new CraftingEngine(null, null, null, null, null, new ActorPropertyCoinSpender());
  const recipe = { craftingSystemId: system.id };
  const spends = [{ unit: 'gp', amount: 5 }];
  const actor = new CurrencyCraftingActorFake('Spender', { currency: { gp: 47 } });

  const spend = await engine._spendCraftCurrency(actor, recipe, spends);
  assert.equal(spend.valid, false, 'a thrown deduction is never reported as valid');
  assert.deepEqual(
    spend.settledSpends,
    [],
    'a thrown deduction settles NOTHING, so it records nothing'
  );
  assert.deepEqual(spend.groups, []);

  const refund = await engine._refundCraftCurrency(actor, recipe, spends);
  assert.equal(refund.valid, false, 'a thrown refund is a total failure, never a success');
  assert.deepEqual(refund.groups, [], 'missing group detail must read as unknown-and-failed');

  assert.equal(actor.updates.length, 0, 'nothing was written to the actor in either direction');
});

test('engine: async-gate failure (macro) does not fall back to an unselected item plan', async () => {
  // A macro strategy whose canAfford macro reports failure must abort with zero mutation — never
  // silently item-craft.
  const system = makeCurrencySystem({
    spendStrategy: 'macro',
    units: [{ id: 'gp', label: 'Gold', abbreviation: 'gp', contains: [] }],
  });
  // Macro config needs canAfford + decrement to validate.
  worldCurrency.macros = { canAfford: 'Macro.afford', increment: '', decrement: 'Macro.dec' };
  setupGame(system);
  const set = makeSet([[currencyOption('gp', 1)]]);
  const recipe = makeRecipe({ ingredientSet: set });
  const sourceActor = makeDnd5eActor({ id: 'src' });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 100 } });
  const engine = makeEngine(system);

  // The macro probe is optimistic (sync), so canCraft passes selection.
  globalThis.fromUuid = async () => null;
  const result = await engine.craft(craftingActor, [sourceActor], recipe, null, {});
  assert.equal(result.success, false, 'unconfirmable async gate must not item/currency-craft');
  assert.equal(craftingActor.createdItems.length, 0, 'no result created on async-gate failure');
});

// 4. The craft-failure message names the misconfiguration

/** The reported defect, end to end from `CraftingEngine.craft`. */

// (a) `actorProperty` with the actor data path cleared — trips `collectUnitStrategyErrors`, so the
// profile itself is invalid and `resolveCurrencyContext` sets `error`.
function brokenPathSystem() {
  return makeCurrencySystem({
    units: [{ id: 'gp', label: 'Gold', abbreviation: 'gp', actorPath: '', contains: [] }],
  });
}

/** A `: have N, need N` line, read by its two counts after the colon rather than its words. */
const HAVE_NEED_RATIO = /: [^\d\n]*\d+[^\d\n]+\d+$/m;

/**
 * Stub `console.warn`, run the (possibly async) `run()`, and return its result alongside the
 * captured calls, restoring the original afterward.
 */
async function captureConsoleWarn(run) {
  const original = console.warn;
  const calls = [];
  console.warn = (...args) => calls.push(args.map(String).join(' '));
  try {
    const result = await run();
    return { result, calls };
  } finally {
    console.warn = original;
  }
}

/** The one-line setup refusal: the cost, then the constant sentence, and no other count. */
function assertSetupLine(message) {
  const [, line, ...rest] = message.split('\n');
  assert.deepEqual(rest, [], 'one missing-requirement line');
  assert.ok(
    line.includes('100 gp') && line.endsWith(` ${CURRENCY_SETUP_INCOMPLETE_MESSAGE}`),
    line
  );
  assert.ok(!/\d/.test(line.replace('100 gp', '')), 'no have/need count beside the cost');
}

test('engine: a broken ladder reports the constant action-first message, not poverty, to an actor who can pay', async () => {
  const system = brokenPathSystem();
  setupGame(system);
  globalThis.game.system = { id: 'dnd5e' };
  const recipe = makeRecipe({ ingredientSet: makeSet([[currencyOption('gp', 100)]]) });
  // Deliberately RICH. On the broken tree this actor is told they cannot afford 100 gp while
  // holding 500, which is the whole reported defect.
  const craftingActor = makeDnd5eActor({ id: 'rich', currency: { gp: 500 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  const { result, calls } = await captureConsoleWarn(() =>
    engine.craft(craftingActor, [makeDnd5eActor({ id: 'src' })], recipe, null, {})
  );

  assert.equal(result.success, false);
  assertSetupLine(result.message);
  assert.ok(!result.message.includes('"Gold"'), 'the raw validator detail stays off the toast');
  // The detail is not lost — it is console.warned for diagnosis, and still rendered in full
  // by the GM editor's validation note and the requirement rail (both outside this test's reach).
  assert.ok(
    calls.some((call) => call.includes('"Gold"')),
    'the raw validator reason is still logged for diagnosis'
  );
});

test('engine: a valid ladder with no registered inventory adapter also gets the constant message, with the cause logged', async () => {
  // (b) `actorInventory` that VALIDATES (pf2e denominations), with no adapter registered.
  const system = makeCurrencySystem({ spendStrategy: 'actorInventory' });
  setupGame(system);
  globalThis.game.system = { id: 'dnd5e' };
  const recipe = makeRecipe({ ingredientSet: makeSet([[currencyOption('gp', 100)]]) });
  const craftingActor = makePf2eActor({ id: 'rich', coins: { gp: 500 } });
  const engine = makeEngine(system, {
    actorInventoryCoinSpender: new ActorInventoryCoinSpender({
      adapters: new Map(),
      getSystemId: () => 'dnd5e',
    }),
  });

  const { result, calls } = await captureConsoleWarn(() =>
    engine.craft(craftingActor, [makePf2eActor({ id: 'src' })], recipe, null, {})
  );

  assert.equal(result.success, false);
  assertSetupLine(result.message);
  const cause = new ActorInventoryCoinSpender({ adapters: new Map(), getSystemId: () => 'dnd5e' });
  assert.ok(
    calls.some((call) => call.includes(cause.describeUnavailable())),
    'the system-naming cause is logged for diagnosis'
  );
});

test('engine: a valid ladder with NO coin spender at all also gets the constant message, with the cause logged', async () => {
  // (c) The null-spender path — `resolveCoinSpender` returns `null`, so there is no object to ask
  // and the reason has to be composed by `resolveCurrencyContext` itself.
  const system = makeCurrencySystem({ spendStrategy: 'actorInventory' });
  setupGame(system);
  globalThis.game.system = { id: 'dnd5e' };
  const recipe = makeRecipe({ ingredientSet: makeSet([[currencyOption('gp', 100)]]) });
  const craftingActor = makePf2eActor({ id: 'rich', coins: { gp: 500 } });
  const engine = makeEngine(system, { actorInventoryCoinSpender: null });

  const { result, calls } = await captureConsoleWarn(() =>
    engine.craft(craftingActor, [makePf2eActor({ id: 'src' })], recipe, null, {})
  );

  assert.equal(result.success, false);
  assertSetupLine(result.message);
  assert.ok(
    calls.some((call) => /"actorInventory"/.test(call) && /"dnd5e"/.test(call)),
    'the strategy- and system-naming cause is logged for diagnosis'
  );
});

test('engine: a GENUINELY poor actor on a sound ladder still reads Insufficient currency, with no ratio', async () => {
  // The control the reason must NOT swallow, plus the unconditional half of the have/need drop:
  // there is no configuration reason here, and the ratio is gone anyway.
  const system = makeCurrencySystem();
  setupGame(system);
  globalThis.game.system = { id: 'dnd5e' };
  const recipe = makeRecipe({ ingredientSet: makeSet([[currencyOption('gp', 100)]]) });
  const craftingActor = makeDnd5eActor({ id: 'poor', currency: { gp: 1 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  const result = await engine.craft(
    craftingActor,
    [makeDnd5eActor({ id: 'src' })],
    recipe,
    null,
    {}
  );

  assert.equal(result.success, false);
  assert.ok(result.message.includes('100 gp'), 'the line states the cost');
  assert.ok(
    !result.message.includes(CURRENCY_SETUP_INCOMPLETE_MESSAGE),
    'a shortfall, not a setup fault'
  );
  assert.ok(!HAVE_NEED_RATIO.test(result.message), 'the ratio is dropped for currency ALWAYS');
});

test('engine: a missing ITEM still reports its have/need ratio, which the currency drop must not touch', async () => {
  // The scope guard for the unconditional drop. `have`/`need` are meaningful for a component — they
  // count the same thing on both sides — so the currency branch must be the only one to lose them.
  const system = makeCurrencySystem();
  setupGame(system);
  globalThis.game.system = { id: 'dnd5e' };
  const recipe = makeRecipe({ ingredientSet: makeSet([[itemOption('comp-absent', 2)]]) });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 100 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  const result = await engine.craft(
    craftingActor,
    [makeDnd5eActor({ id: 'src' })],
    recipe,
    null,
    {}
  );

  assert.equal(result.success, false);
  assert.deepEqual(result.message.match(HAVE_NEED_RATIO)?.[0].match(/\d+/g), ['0', '2']);
});

test('engine: an unbroken ladder still crafts, so the reason lookup cannot refuse a sound world', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  globalThis.game.system = { id: 'dnd5e' };
  const recipe = makeRecipe({ ingredientSet: makeSet([[currencyOption('gp', 2)]]) });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 5 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  const result = await engine.craft(
    craftingActor,
    [makeDnd5eActor({ id: 'src' })],
    recipe,
    null,
    {}
  );
  assert.equal(result.success, true, result.message);
  assert.equal(craftingActor.system.currency.gp, 3);
});

// 5. Every coin spend of a craft judged together against the purse

/** A fixed 6 gp requirement beside a band whose 6 gp frame is held by an override. */
function sixAndSixRecipe(id = 'set-1') {
  return makeSet([[currencyOption('gp', 6)], [itemOption('comp-x'), currencyOption('gp', 6)]], id);
}
const BAND_ON_COIN = { g1: { optionIndex: 1 } };

/** Nothing written: the purse, the actor and the created items are as they started. */
function assertUnchanged(craftingActor, gp) {
  assert.equal(craftingActor.system.currency.gp, gp, 'no currency spent');
  assert.equal(craftingActor.updateCalls.length, 0, 'no actor.update ran');
  assert.equal(craftingActor.createdItems.length, 0, 'no result created');
}

test('engine: a fixed coin cost and a band coin frame that overrun the purse together refuse at craftability', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  const set = sixAndSixRecipe();
  const recipe = makeRecipe({ ingredientSet: set });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 10 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });
  const sources = [makeDnd5eActor({ id: 'src' })];

  const check = engine.recipeManager.canCraft(sources, recipe, {
    craftingActor,
    optionOverrides: BAND_ON_COIN,
  });
  assert.equal(check.canCraft, false);

  const result = await engine.craft(craftingActor, sources, recipe, null, {
    ingredientOptionOverrides: BAND_ON_COIN,
  });
  assert.equal(result.code, 'CRAFT_MISSING_ITEMS');
  const [fixed] = set.ingredientGroups[0].options;
  const band = set.ingredientGroups[1].options[1];
  const claimedSpends = [{ unit: 'gp', amount: 6, ingredient: fixed }];
  const line = missingCurrencyLine(band.match, {
    units: worldCurrency.units,
    claimedSpends,
    groupName: 'G1',
  });
  assert.ok(result.message.includes(line), 'names 6 gp beside the 6 gp already claimed');
  assert.ok(result.message.includes('on top of the 6 gp the craft already spends'));
  assertUnchanged(craftingActor, 10);
});

test('engine: spends that fit the purse exactly craft and deduct the total', async () => {
  for (const [first, second] of [
    [currencyOption('gp', 4), currencyOption('gp', 6)],
    [currencyOption('gp', 5), currencyOption('sp', 50)],
  ]) {
    const system = makeCurrencySystem();
    setupGame(system);
    const recipe = makeRecipe({ ingredientSet: makeSet([[first], [second]]) });
    const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 10 } });
    const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

    const result = await engine.craft(
      craftingActor,
      [makeDnd5eActor({ id: 'src' })],
      recipe,
      null,
      {}
    );
    assert.equal(result.success, true, result.message);
    const left = craftingActor.system.currency;
    assert.equal(left.gp * 100 + left.sp * 10 + left.cp, 0, 'the whole 10 gp is deducted');
  }
});

test('engine: a set whose coin overruns the purse yields to the next set', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  const fallback = makeSet([[currencyOption('gp', 3)]], 'set-2');
  const recipe = makeRecipe({ ingredientSets: [sixAndSixRecipe(), fallback] });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 10 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  const result = await engine.craft(craftingActor, [makeDnd5eActor({ id: 'src' })], recipe, null, {
    ingredientOptionOverrides: BAND_ON_COIN,
  });
  assert.equal(result.success, true, result.message);
  assert.equal(craftingActor.system.currency.gp, 7, 'only the second set spends');
});

test('engine: an explicit set that overruns the purse refuses with nothing spent', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  const fallback = makeSet([[currencyOption('gp', 3)]], 'set-2');
  const recipe = makeRecipe({ ingredientSets: [sixAndSixRecipe(), fallback] });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 10 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });

  const result = await engine.craft(
    craftingActor,
    [makeDnd5eActor({ id: 'src' })],
    recipe,
    'set-1',
    {
      ingredientOptionOverrides: BAND_ON_COIN,
    }
  );
  assert.equal(result.code, 'CRAFT_MISSING_ITEMS');
  assertUnchanged(craftingActor, 10);
});

test('engine: a coin shortfall beside a player allocation refuses as missing items, not as the allocation', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  const recipe = makeRecipe({
    ingredientSets: [sixAndSixRecipe(), makeSet([[currencyOption('gp', 3)]], 'set-2')],
  });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 10 } });
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });
  // The player allocated essences for this set; the shortfall is coin all the same.
  engine._scopedEssenceAllocation = () => ({ allocation: {} });

  const result = await engine.craft(
    craftingActor,
    [makeDnd5eActor({ id: 'src' })],
    recipe,
    'set-1',
    {
      ingredientOptionOverrides: BAND_ON_COIN,
    }
  );
  assert.equal(result.code, 'CRAFT_MISSING_ITEMS');
  assertUnchanged(craftingActor, 10);
});

test('engine: pf2e inventory coin judges a fixed cost and a band frame together', async () => {
  const system = makeCurrencySystem({ spendStrategy: 'actorInventory' });
  setupGame(system);
  globalThis.game.system = { id: 'pf2e' };
  const recipe = makeRecipe({ ingredientSet: sixAndSixRecipe() });
  const craftingActor = makePf2eActor({ id: 'craft', coins: { gp: 10 } });
  const inventorySpender = new ActorInventoryCoinSpender({
    adapters: new Map([['pf2e', new Pf2eInventoryCoinAdapter()]]),
  });
  const engine = makeEngine(system, { actorInventoryCoinSpender: inventorySpender });

  const result = await engine.craft(craftingActor, [makePf2eActor({ id: 'src' })], recipe, null, {
    ingredientOptionOverrides: BAND_ON_COIN,
  });
  assert.equal(
    result.code,
    'CRAFT_MISSING_ITEMS',
    'refused at craftability, as on an actor property'
  );
  assert.deepEqual(craftingActor.removeCalls, [], 'no coin removed');
  assert.equal(craftingActor.inventory.coins.gp, 10);
});

test('engine: a timed START on an explicit set that overruns the purse refuses with nothing spent', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  const overrun = sixAndSixRecipe();
  const fallback = makeSet([[currencyOption('gp', 3)]], 'set-2');
  const steps = [
    {
      id: 'step-1',
      name: 'Seal',
      ingredientSets: [overrun, fallback],
      resultGroups: recipeResultGroups(),
      toolIds: [],
      timeRequirement: { duration: 3600 },
      outcomeRouting: null,
    },
  ];
  const recipe = makeRecipe({ ingredientSets: [overrun, fallback], steps });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 10 } });
  const calls = [];
  const engine = makeEngine(system, { actorPropertyCoinSpender: new ActorPropertyCoinSpender() });
  engine.craftingRunManager = {
    findActiveRunForRecipe: () => null,
    getActiveRun: () => null,
    durationToSeconds: () => 3600,
    async createRun() {
      calls.push('create');
      return { id: 'run-1', currentStepIndex: 0, steps: [{}] };
    },
    async markStepWaitingForTime(_a, run) {
      calls.push('arm');
      return run;
    },
    async discardRun() {
      calls.push('discard');
    },
    canProceedTimeGate: () => false,
  };

  const result = await engine.craft(
    craftingActor,
    [makeDnd5eActor({ id: 'src' })],
    recipe,
    'set-1',
    {
      ingredientOptionOverrides: BAND_ON_COIN,
    }
  );
  assert.equal(result.success, false);
  // Refused as missing materials, naming the joint shortfall, not by the coin gate after it.
  const [fixed] = overrun.ingredientGroups[0].options;
  const band = overrun.ingredientGroups[1].options[1];
  const line = missingCurrencyLine(band.match, {
    units: worldCurrency.units,
    claimedSpends: [{ unit: 'gp', amount: 6, ingredient: fixed }],
    groupName: 'G1',
  });
  assert.ok(result.message.includes(line), result.message);
  assert.deepEqual(calls, ['create', 'discard'], 'the run is discarded before its gate arms');
  assertUnchanged(craftingActor, 10);
});

test('engine: a balance that falls between display and craft is refused by the gate', async () => {
  const system = makeCurrencySystem();
  setupGame(system);
  const recipe = makeRecipe({
    ingredientSet: makeSet([[currencyOption('gp', 6)], [currencyOption('gp', 4)]]),
  });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 10 } });
  // Reads enough while resolving; the gate's own check finds the purse emptied since.
  const spender = {
    readCoins: () => ({ valid: true, copperValue: 1000 }),
    check: async () => ({ valid: false, message: 'Insufficient currency.' }),
    spend: async () => ({ valid: false }),
  };
  const engine = makeEngine(system, { actorPropertyCoinSpender: spender });

  const result = await engine.craft(
    craftingActor,
    [makeDnd5eActor({ id: 'src' })],
    recipe,
    null,
    {}
  );
  assert.equal(result.code, 'CRAFT_CURRENCY_UNAFFORDABLE');
  assertUnchanged(craftingActor, 10);
});

test('engine: a macro world stays optimistic and refuses a joint overrun at its async gate', async () => {
  const system = makeCurrencySystem({
    spendStrategy: 'macro',
    units: [{ id: 'gp', label: 'Gold', abbreviation: 'gp', contains: [] }],
  });
  worldCurrency.macros = { canAfford: 'Macro.afford', increment: '', decrement: 'Macro.dec' };
  setupGame(system);
  const recipe = makeRecipe({ ingredientSet: sixAndSixRecipe() });
  const craftingActor = makeDnd5eActor({ id: 'craft', currency: { gp: 10 } });
  const engine = makeEngine(system);
  const sources = [makeDnd5eActor({ id: 'src' })];
  globalThis.fromUuid = async () => null;

  const check = engine.recipeManager.canCraft(sources, recipe, {
    craftingActor,
    optionOverrides: BAND_ON_COIN,
  });
  assert.equal(check.canCraft, true, 'only the async gate can answer a macro');
  const result = await engine.craft(craftingActor, sources, recipe, null, {
    ingredientOptionOverrides: BAND_ON_COIN,
  });
  assert.equal(result.code, 'CRAFT_CURRENCY_UNAFFORDABLE');
  assertUnchanged(craftingActor, 10);
});
