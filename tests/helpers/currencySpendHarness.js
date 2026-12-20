/**
 * The stubs the currency-spend suites share: dnd5e and pf2e actors, a currency-enabled system whose
 * ladder is world scope, and a RecipeManager stub whose craftability runs the real ingredient
 * selection with the probes the real manager binds, so the engine's satisfiable set is authentic.
 */
import { DND5E_CURRENCY_PRESETS, PF2E_CURRENCY_PRESETS } from '../../src/config/currencyPresets.js';
import { IngredientSet } from '../../src/models/IngredientSet.js';
import { CraftingEngine } from '../../src/systems/CraftingEngine.js';
import {
  buildCurrencyAffordProbe,
  buildCurrencySpendsAffordProbe,
} from '../../src/systems/currencyAffordance.js';
import { missingIngredientEntry } from '../../src/systems/recipeAllOfDisplay.js';

function getProperty(object, path) {
  if (!object || !path) return undefined;
  return String(path)
    .split('.')
    .reduce((value, key) => value?.[key], object);
}

/** The `foundry` and `ui` globals the engine reads; a suite installs them once, at load. */
export function installCurrencySpendGlobals() {
  Object.assign(globalThis, {
    foundry: {
      utils: {
        getProperty,
        setProperty: () => {},
        randomID: (() => {
          let n = 0;
          return () => `id-${++n}`;
        })(),
      },
    },
    ui: { notifications: { info() {}, warn() {}, error() {} } },
  });
}

// Shared item / actor stubs

export function makeItem({ id, name = `Item ${id}`, quantity = 1, componentId = null } = {}) {
  return {
    id,
    uuid: `Item.${id}`,
    name,
    componentId,
    parent: null,
    system: { quantity },
    effects: [],
    deleteCalled: false,
    updateCalled: false,
    updatePayloads: [],
    // Foundry resolves the DOCUMENT from both writes, and the acknowledged-receipt
    // contract reads that return before recording an actual consumption.
    async delete() {
      this.deleteCalled = true;
      this.system.quantity = 0;
      return this;
    },
    async update(payload) {
      this.updateCalled = true;
      this.updatePayloads.push(payload);
      if (payload['system.quantity'] !== undefined)
        this.system.quantity = payload['system.quantity'];
      return this;
    },
  };
}

export function makeDnd5eActor({ id = 'dnd', currency = {}, items = [] } = {}) {
  const created = [];
  return {
    id,
    uuid: `Actor.${id}`,
    name: `Actor ${id}`,
    items,
    createdItems: created,
    system: { currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0, ...currency } },
    updateCalls: [],
    async update(payload) {
      this.updateCalls.push(payload);
      for (const [path, value] of Object.entries(payload)) {
        const key = path.split('.').pop();
        this.system.currency[key] = value;
      }
    },
    async createEmbeddedDocuments(_type, datas) {
      const stubs = (datas || []).map((d, i) => ({
        id: `created-${created.length + i}`,
        uuid: `Item.created-${created.length + i}`,
        name: d.name || 'Created',
        system: { quantity: d.system?.quantity || 1 },
      }));
      created.push(...stubs);
      return stubs;
    },
  };
}

export function makePf2eActor({ id = 'pf2e', coins = {}, items = [] } = {}) {
  const created = [];
  const balance = { pp: 0, gp: 0, sp: 0, cp: 0, ...coins };
  const removeCalls = [];
  return {
    id,
    uuid: `Actor.${id}`,
    name: `Actor ${id}`,
    items,
    createdItems: created,
    removeCalls,
    // No actor.update for currency — pf2e coins live in inventory.
    inventory: {
      get coins() {
        return {
          ...balance,
          copperValue: balance.cp + balance.sp * 10 + balance.gp * 100 + balance.pp * 1000,
        };
      },
      async removeCoins(coinsToRemove) {
        removeCalls.push(coinsToRemove);
        // Aggregate to copper, check sufficiency, then settle from the highest coin down.
        let copper = 0;
        for (const [denom, count] of Object.entries(coinsToRemove)) {
          const mult = { cp: 1, sp: 10, gp: 100, pp: 1000 }[denom] || 0;
          copper += count * mult;
        }
        const have = balance.cp + balance.sp * 10 + balance.gp * 100 + balance.pp * 1000;
        if (copper > have) return false;
        // Simplest settle: convert everything to copper, subtract, re-distribute.
        let remaining = have - copper;
        balance.pp = Math.floor(remaining / 1000);
        remaining -= balance.pp * 1000;
        balance.gp = Math.floor(remaining / 100);
        remaining -= balance.gp * 100;
        balance.sp = Math.floor(remaining / 10);
        remaining -= balance.sp * 10;
        balance.cp = remaining;
        return true;
      },
    },
    async createEmbeddedDocuments(_type, datas) {
      const stubs = (datas || []).map((d, i) => ({
        id: `created-${created.length + i}`,
        uuid: `Item.created-${created.length + i}`,
        name: d.name || 'Created',
        system: { quantity: d.system?.quantity || 1 },
      }));
      created.push(...stubs);
      return stubs;
    },
  };
}

// Crafting-system manager stub (requirements.currency)

// Currency is split across two scopes: the crafting system carries only whether it
// participates (`requirements.currency.enabled`), while the ladder, spend strategy and macro set
// are world scope.
export let worldCurrency = null;

export function setupGame(systemConfig, fabricateExtra = {}) {
  Object.assign(globalThis, {
    game: {
      user: { id: 'u1', isGM: true },
      time: { worldTime: 0 },
      fabricate: {
        getCraftingSystemManager: () => ({ getSystem: () => systemConfig }),
        getCurrencyConfigStore: () => ({ get: () => worldCurrency }),
        ...fabricateExtra,
      },
    },
    fromUuid: async () => null,
  });
}

export function makeCurrencySystem({
  spendStrategy = 'actorProperty',
  units,
  enabled = true,
} = {}) {
  const resolvedUnits =
    units || (spendStrategy === 'actorInventory' ? PF2E_CURRENCY_PRESETS : DND5E_CURRENCY_PRESETS);
  worldCurrency = {
    spendStrategy,
    providerId: '',
    macros: { canAfford: '', increment: '', decrement: '' },
    units: resolvedUnits,
  };
  return {
    id: 'sys-cur',
    resolutionMode: 'simple',
    features: { multiStepRecipes: false, craftingChecks: false, essences: false },
    craftingCheck: { enabled: false, consumption: { consumeIngredientsOnFail: false } },
    components: [],
    requirements: { currency: { enabled } },
  };
}

// IngredientSet / Recipe / RecipeManager builders for the engine

export function currencyOption(unit, amount) {
  return { quantity: 1, match: { type: 'currency', unit, amount } };
}

export function itemOption(componentId, quantity = 1) {
  return { quantity, match: { type: 'component', componentId } };
}

// The reporter's own generated unit id, shared by every test below that needs one.
export const CURRENCY_UNIT_ID = '9KJkn2dfmziq29Gq';

export function makeSet(groups, id = 'set-1') {
  return new IngredientSet({
    id,
    ingredientGroups: groups.map((options, idx) => ({ id: `g${idx}`, name: `G${idx}`, options })),
  });
}

export function makeRecipe({ ingredientSet, ingredientSets = null, steps = null } = {}) {
  return {
    id: 'recipe-1',
    name: 'Currency Recipe',
    craftingSystemId: 'sys-cur',
    ingredientSets: ingredientSets ?? (ingredientSet ? [ingredientSet] : []),
    resultGroups: [{ id: 'rg', results: [{ id: 'r', componentId: 'comp-out', quantity: 1 }] }],
    outcomeRouting: null,
    transferEffects: false,
    validate: () => ({ valid: true, errors: [] }),
    toJSON() {
      return { id: this.id, name: this.name, craftingSystemId: this.craftingSystemId };
    },
    getExecutionSteps: steps === null ? null : () => steps,
  };
}

// A RecipeManager stub: item matching is by componentId === item.componentId. canCraft
// delegates to the real IngredientSet selection, the first satisfiable set winning, with the
// probes the real manager binds, so the engine's satisfiableSet is authentic.
export function makeRecipeManager({ craftingActorRef } = {}) {
  const manager = {
    ingredientMatchesItem(_recipe, ingredient, item) {
      const cid = ingredient?.match?.componentId || ingredient?.componentId || null;
      return !!cid && item?.componentId === cid;
    },
    getToolsForSet: () => [],
    canCraft(actors, recipe, { craftingActor = null, optionOverrides = null } = {}) {
      const items = actors.flatMap((a) => [...a.items]);
      const actor = craftingActor || craftingActorRef;
      const selections = recipe.ingredientSets.map((set) => ({
        set,
        selection: set.resolveIngredientSelection(
          items,
          (ing, it) => manager.ingredientMatchesItem(recipe, ing, it),
          {
            affordCurrency: manager._probe?.(actor),
            affordSpendsTogether: manager._together?.(actor),
            optionOverrides,
          }
        ),
      }));
      const satisfiable = selections.find(({ selection }) => selection.success) ?? null;
      // The real evaluateCraftability's missing-ingredient mapping, from the first set.
      const missingIngredients = (selections[0]?.selection.missingGroups || [])
        .map(missingIngredientEntry)
        .filter(Boolean);
      return {
        canCraft: satisfiable !== null,
        satisfiableSet: satisfiable?.set ?? null,
        missing: { ingredients: missingIngredients, essences: [], tools: [] },
      };
    },
  };
  return manager;
}

export function makeEngine(
  system,
  { actorInventoryCoinSpender = null, actorPropertyCoinSpender = null } = {}
) {
  // Wire the spenders onto game.fabricate so the display probe (canCraft) resolves the
  // same spend strategy → spender chain the engine does.
  if (globalThis.game?.fabricate) {
    globalThis.game.fabricate.getActorInventoryCoinSpender = () => actorInventoryCoinSpender;
    globalThis.game.fabricate.getActorPropertyCoinSpender = () => actorPropertyCoinSpender;
  }
  const recipeManager = makeRecipeManager();
  // Wire a probe so the stub canCraft mirrors real affordability.
  recipeManager._probe = (actor) =>
    buildCurrencyAffordProbe(actor, { craftingSystemId: system.id });
  recipeManager._together = (actor) =>
    buildCurrencySpendsAffordProbe(actor, { craftingSystemId: system.id });
  const engine = new CraftingEngine(
    recipeManager,
    null,
    {
      getMode: () => 'simple',
      validateRecipe: () => ({ valid: true }),
      validateCheckResult: () => true,
    },
    null,
    actorInventoryCoinSpender,
    actorPropertyCoinSpender
  );
  engine._runCraftingCheck = async () => ({ success: true, outcome: null, value: null, data: {} });
  engine._createResultItems = async (craftingActor) => {
    const [created] = await craftingActor.createEmbeddedDocuments('Item', [
      { name: 'Result', system: { quantity: 1 } },
    ]);
    return { items: [created], rollTableMeta: null, resolutionMeta: { disposition: 'ok' } };
  };
  engine._postCraftChatMessage = async () => {};
  return engine;
}
