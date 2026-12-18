/** craftingStore — requirement rail + shared essence pool. */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { flushSync } from '../../node_modules/svelte/src/index-client.js';

import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';
import { ESSENCE_POOL_SLOT_ID } from '../../src/ui/svelte/util/requirementSlots.js';
import { essenceChoiceCraftability } from '../helpers/crafting-fixtures.js';

let compiler;
let createCraftingStore;

const CARRIER = 'Item.dusk-1';
const RADIANT_NEED = 4;
const RADIANT_PER_UNIT = 2;
const OWNED_UNITS = 3;
const SUGGESTED_UNITS = 2;
// The engine's own wording for a craft blocked by a short player allocation
// (`CraftingEngine._allocationShortfallMessage`).
const MISSING_MATERIALS = 'Missing required items';

function essenceCraftability(overrides = {}) {
  return {
    canCraft: false,
    marker: 'baked',
    ingredientStates: [
      {
        groupId: 'g-radiant',
        name: 'Radiant',
        isEssence: true,
        icon: 'fas fa-sun',
        need: RADIANT_NEED,
        delivered: 0,
        owned: 6,
        satisfied: false,
      },
      {
        groupId: 'g-herb',
        name: 'Red Herb',
        need: 1,
        have: 0,
        satisfied: false,
        hasChoice: true,
        choiceCount: 2,
      },
    ],
    ingredientChoices: [
      {
        kind: 'option',
        groupId: 'g-herb',
        options: [
          { optionIndex: 0, have: 0, satisfied: false },
          { optionIndex: 1, have: 4, satisfied: true },
        ],
      },
    ],
    essencePool: {
      scopeKey: 'set-a',
      requirements: [
        { groupId: 'g-radiant', essenceId: 'radiant', need: RADIANT_NEED, delivered: 0 },
      ],
      carriers: [
        {
          itemKey: CARRIER,
          name: 'Duskcrystal',
          ownedUnits: OWNED_UNITS,
          allocatedUnits: 0,
          perUnit: { radiant: RADIANT_PER_UNIT },
        },
      ],
      allocation: {},
      totals: {},
      suggested: { [CARRIER]: SUGGESTED_UNITS },
    },
    ...overrides,
  };
}

function deliveredRadiant(allocation) {
  return Object.values(allocation ?? {}).reduce(
    (total, units) => total + Number(units) * RADIANT_PER_UNIT,
    0
  );
}

/**
 * The resolver's answer FOR A GIVEN ALLOCATION, so the rail's numbers are driven by the payload the
 * store actually sent rather than by a constant a dead store could never contradict.
 */
function evaluateForAllocation({ essenceAllocation }) {
  const allocation = essenceAllocation ?? {};
  const delivered = Math.min(RADIANT_NEED, deliveredRadiant(allocation));
  const satisfied = delivered >= RADIANT_NEED;
  return essenceCraftability({
    canCraft: satisfied,
    marker: 'recomputed',
    ingredientStates: [
      {
        groupId: 'g-radiant',
        name: 'Radiant',
        isEssence: true,
        need: RADIANT_NEED,
        delivered,
        owned: OWNED_UNITS,
        satisfied,
      },
    ],
    ingredientChoices: [],
    essencePool: {
      scopeKey: 'set-a',
      requirements: [
        { groupId: 'g-radiant', essenceId: 'radiant', need: RADIANT_NEED, delivered },
      ],
      carriers: [
        {
          itemKey: CARRIER,
          name: 'Duskcrystal',
          ownedUnits: OWNED_UNITS,
          allocatedUnits: Number(allocation[CARRIER] ?? 0),
          perUnit: { radiant: RADIANT_PER_UNIT },
        },
      ],
      allocation: { ...allocation },
      totals: { radiant: delivered },
      suggested: { [CARRIER]: SUGGESTED_UNITS },
    },
  });
}

/**
 * The engine's outcome for a craft carrying a player allocation: it is honoured and never topped
 * up, so a short one comes back blocked with the missing-materials reason rather than quietly
 * drawing a full greedy allocation.
 */
function craftOutcome(options) {
  const payload = options?.ingredientEssenceAllocation ?? null;
  if (payload && deliveredRadiant(payload.allocation) < RADIANT_NEED) {
    return { success: false, results: null, message: MISSING_MATERIALS };
  }
  return { success: true, results: [] };
}

function poolRecipe(overrides = {}) {
  return {
    id: 'r1',
    name: 'Sunblade',
    ingredientSets: [
      { id: 'set-a', craftability: essenceCraftability() },
      { id: 'set-b', craftability: essenceCraftability({ marker: 'baked-b' }) },
    ],
    defaultSetId: 'set-a',
    activeStepId: 'step-1',
    displayedStepId: 'step-1',
    activeStepTimeGateArmed: false,
    ...overrides,
  };
}

function makeServices({ recipes = [poolRecipe()], recomputed = null, evaluate = true } = {}) {
  const calls = { evaluateSelectedSet: [], craftRecipe: [] };
  const services = {
    // The listing carries cheap SUMMARY rows and the rich model is hydrated per selected recipe.
    listCraftingForActor: async () => ({ summaries: recipes, total: recipes.length }),
    hydrateCraftingRecipe: ({ recipeId } = {}) =>
      recipes.find((entry) => entry?.id === recipeId) ?? null,
    evaluateSelectedSet: (options) => {
      calls.evaluateSelectedSet.push(options);
      return typeof recomputed === 'function' ? recomputed(options) : recomputed;
    },
    craftRecipe: async (options) => {
      calls.craftRecipe.push(options);
      return craftOutcome(options);
    },
    notify: () => {},
    craftErrorMessage: () => 'failed',
    getSelectedCraftingActorId: () => 'hero',
    getCraftingComponentSourceIds: () => ['hero'],
    getFavouriteRecipeIds: () => [],
  };
  if (!evaluate) delete services.evaluateSelectedSet;
  return { services, calls };
}

/**
 * The g-primal group with its unheld component alternative chosen, so no essence block
 * resolves; the resolver fake answers with the essence-chosen state once g-primal's
 * override names the essence alternative.
 */
function componentChosenCraftability(overrides = {}) {
  const [choice] = essenceChoiceCraftability().ingredientChoices;
  const [component, essence] = choice.options;
  return essenceChoiceCraftability({
    ingredientStates: [
      { groupId: 'g-primal', name: 'Acidic Essence', need: 1, have: 0, satisfied: false, hasChoice: true, choiceCount: 2 },
    ],
    ingredientChoices: [
      { ...choice, selectedOptionIndex: 0, options: [{ ...component, have: 0, satisfied: false }, essence] },
    ],
    essencePool: null,
    ...overrides,
  });
}

function primalChoiceStore(baked = componentChosenCraftability()) {
  return {
    recipes: [poolRecipe({ ingredientSets: [{ id: 'set-a', craftability: baked }] })],
    recomputed: ({ optionOverrides }) =>
      optionOverrides?.['g-primal']?.optionIndex === 1
        ? essenceChoiceCraftability()
        : componentChosenCraftability(),
  };
}

async function loadedStore(overrides = {}) {
  const { services, calls } = makeServices(overrides);
  const store = createCraftingStore({ services });
  await store.load();
  store.select('r1');
  flushSync();
  return { store, calls };
}

/**
 * A store whose pool the player has EXPLICITLY emptied: "pick for me" adopts the resolver's
 * suggestion (an edit — they asked for it), then the one allocated carrier is stepped back to zero.
 */
async function emptiedStore(overrides = {}) {
  const { store, calls } = await loadedStore({ recomputed: evaluateForAllocation, ...overrides });
  store.pickForMe('Picked for you.');
  flushSync();
  store.setEssenceAllocation(CARRIER, 0);
  flushSync();
  assert.equal(store.selectedCraftability.canCraft, false);
  return { store, calls };
}

describe('craftingStore requirement rail and essence pool', () => {
  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-crafting-slots-');
    // The store's real import graph, walked rather than restated.
    ({ createCraftingStore } = await compiler.loadWithClosure(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
  });

  after(() => compiler.cleanup());

  it('composes the pool scope key from the set id and the ACTIVE step id', async () => {
    const { store } = await loadedStore();
    assert.equal(store.essenceScopeKey, 'set-a::step-1');
  });

  it('keeps the bare set id as the scope key for a recipe with no step position', async () => {
    const { store } = await loadedStore({ recipes: [poolRecipe({ activeStepId: null })] });
    assert.equal(store.essenceScopeKey, 'set-a');
  });

  // THE GUARD. Gating the re-evaluate on option overrides alone means a stepper-only
  // change never re-runs the resolver: every pool bar would freeze at the baked
  // suggestion while the craft consumed something else — green, and completely dead.
  it('re-evaluates the set after a stepper change with NO option override', async () => {
    const { store, calls } = await loadedStore({
      recomputed: { marker: 'recomputed', ingredientStates: [], essencePool: null },
    });
    assert.equal(calls.evaluateSelectedSet.length, 0, 'nothing re-evaluated yet');

    store.setEssenceAllocation(CARRIER, 2);
    flushSync();
    // Reading the derive is what runs it; assert on the value AND the spy.
    assert.equal(store.selectedCraftability.marker, 'recomputed');
    assert.equal(calls.evaluateSelectedSet.length, 1, 'the allocation alone re-evaluated the set');
    assert.deepEqual(calls.evaluateSelectedSet.at(-1), {
      recipeId: 'r1',
      setId: 'set-a',
      optionOverrides: {},
      essenceAllocation: { [CARRIER]: 2 },
      stepId: 'step-1',
      actorId: 'hero',
      componentSourceActorIds: ['hero'],
    });
  });

  // "I cleared every carrier" and "I never touched this" are DIFFERENT intents.
  it('clears an allocation entry at zero and keeps the emptied pool EMPTY', async () => {
    const { store, calls } = await loadedStore({ recomputed: evaluateForAllocation });
    store.setEssenceAllocation(CARRIER, SUGGESTED_UNITS);
    flushSync();
    assert.deepEqual(store.selectedEssenceAllocation['set-a::step-1'], {
      [CARRIER]: SUGGESTED_UNITS,
    });

    store.setEssenceAllocation(CARRIER, 0);
    flushSync();
    assert.deepEqual(store.selectedEssenceAllocation['set-a::step-1'], {}, 'the entry is deleted');
    assert.equal(store.selectedCraftability.marker, 'recomputed', 'the emptied pool re-evaluates');
    assert.deepEqual(
      calls.evaluateSelectedSet.at(-1).essenceAllocation,
      {},
      'and it re-evaluates against an EMPTY allocation, not the suggestion'
    );
    const [radiant] = store.railSlots;
    assert.equal(radiant.have, 0, 'the bar shows the emptied selection');
    assert.equal(radiant.state, 'short');
    assert.equal(store.selectedCraftability.canCraft, false, 'so the Craft button blocks');
  });

  it('sends an emptied pool as an empty allocation and the craft is blocked', async () => {
    const { store, calls } = await emptiedStore();

    const result = await store.craft(store.selectedRecipe);
    assert.deepEqual(calls.craftRecipe.at(-1).ingredientEssenceAllocation, {
      stepId: 'step-1',
      ingredientSetId: 'set-a',
      allocation: {},
    });
    assert.equal(result.success, false, 'a short allocation is honoured, never topped up');
    assert.equal(result.message, MISSING_MATERIALS);
  });

  it('returns to a normal allocation when a zeroed carrier is raised again', async () => {
    const { store, calls } = await emptiedStore();

    store.setEssenceAllocation(CARRIER, SUGGESTED_UNITS);
    flushSync();
    assert.equal(store.selectedCraftability.canCraft, true, 'the requirement is funded again');

    const result = await store.craft(store.selectedRecipe);
    assert.deepEqual(calls.craftRecipe.at(-1).ingredientEssenceAllocation.allocation, {
      [CARRIER]: SUGGESTED_UNITS,
    });
    assert.equal(result.success, true);
  });

  // Round-tripping BACK to set-a is what makes this a reset probe rather than a
  // restatement of the scope key: set-b has a key of its own, so only the reset can
  // stop the emptied set-a pool re-appearing when the player returns to it.
  it('drops the emptied pool when the ingredient set changes', async () => {
    const { store, calls } = await emptiedStore();

    store.chooseIngredientSet('set-b');
    flushSync();
    assert.equal(store.selectedCraftability.marker, 'baked-b', 'set-b defers to its suggestion');

    store.chooseIngredientSet('set-a');
    flushSync();
    assert.deepEqual(store.selectedEssenceAllocation, {}, 'set-a is funded from scratch again');

    await store.craft(store.selectedRecipe);
    assert.equal(
      calls.craftRecipe.at(-1).ingredientEssenceAllocation,
      null,
      'and the craft carries no allocation'
    );
  });

  it('drops the emptied pool when the recipe changes', async () => {
    const { store, calls } = await emptiedStore();

    store.select('r1');
    flushSync();
    assert.equal(store.selectedCraftability.marker, 'baked', 'back to the baked suggestion');

    await store.craft(store.selectedRecipe);
    assert.equal(calls.craftRecipe.at(-1).ingredientEssenceAllocation, null);
  });

  // The step id is half the scope key, so an advancing run leaves the emptied pool behind with the
  // step it belonged to.
  it('does not carry the emptied pool into the next STEP', async () => {
    const recipes = [poolRecipe()];
    const { store, calls } = await emptiedStore({ recipes });

    recipes[0] = poolRecipe({ activeStepId: 'step-2' });
    await store.load(true);
    flushSync();

    assert.equal(store.essenceScopeKey, 'set-a::step-2');
    // The choice override survives the step (it is group-keyed), so the set still
    // re-evaluates — but with NO allocation, which is what "step 2 is untouched" means.
    void store.selectedCraftability;
    assert.equal(
      calls.evaluateSelectedSet.at(-1).essenceAllocation,
      null,
      'step 2 defers to the resolver rather than inheriting the emptied pool'
    );
    await store.craft(store.selectedRecipe);
    assert.equal(calls.craftRecipe.at(-1).ingredientEssenceAllocation, null);
    assert.deepEqual(
      store.selectedEssenceAllocation['set-a::step-1'],
      {},
      "and step 1 keeps its own emptied pool for the player's return"
    );
  });

  it('keeps a stale allocation key verbatim instead of resolving or dropping it', async () => {
    // A carrier the player spent or deleted between renders.
    const { store, calls } = await loadedStore();
    store.setEssenceAllocation('Item.deleted', 5);
    flushSync();
    void store.selectedCraftability;
    assert.deepEqual(calls.evaluateSelectedSet.at(-1).essenceAllocation, { 'Item.deleted': 5 });
  });

  it('drops the allocation and the open chooser when the ingredient set changes', async () => {
    const { store } = await loadedStore();
    store.setEssenceAllocation(CARRIER, 2);
    store.openSlot('g-herb');
    flushSync();

    store.chooseIngredientSet('set-b');
    flushSync();
    assert.deepEqual(store.selectedEssenceAllocation, {});
    assert.equal(store.selectedCraftability.marker, 'baked-b');

    // The chooser is reset, not merely out of scope: back on set-a it does not reopen g-herb.
    store.chooseIngredientSet('set-a');
    flushSync();
    assert.equal(store.openSlotId, ESSENCE_POOL_SLOT_ID, 'the first unsatisfied slot is open');
  });

  // The route radios choose each route an arrow key lands on, so a switch must not
  // discard a pick. set-b repeats set-a's group ids, which is why the picks are held per set.
  it("keeps each set's option picks across a set switch, and sends only the chosen set's", async () => {
    const { store, calls } = await loadedStore({ recomputed: evaluateForAllocation });
    const pick = { 'g-herb': { optionIndex: 1, heldItemId: null } };
    store.chooseIngredientOption('g-herb', { optionIndex: 1 });
    flushSync();

    store.chooseIngredientSet('set-b');
    flushSync();
    assert.deepEqual(store.selectedIngredientOptions, {}, "set-b's own g-herb is untouched");
    assert.equal(store.selectedCraftability.marker, 'baked-b', 'so set-b is not re-evaluated');

    store.chooseIngredientSet('set-a');
    flushSync();
    assert.deepEqual(store.selectedIngredientOptions, pick, 'the set-a pick survives the round trip');
    assert.equal(store.selectedCraftability.marker, 'recomputed', 'and still drives set-a');
    await store.craft(store.selectedRecipe);
    assert.deepEqual(calls.craftRecipe.at(-1).ingredientOptionOverrides, pick);
    store.chooseIngredientSet('set-b');
    flushSync();
    store.chooseIngredientSet('set-a');
    flushSync();
    assert.deepEqual(store.selectedIngredientOptions, pick, 'the crafted set keeps its own picks');
  });

  // A craft spends stacks, so a pick held for another route may name a stack that is gone.
  it("drops every other set's picks when a craft lands, and crafts with none of them", async () => {
    const { store, calls } = await loadedStore({ recomputed: evaluateForAllocation });
    store.chooseIngredientOption('g-herb', { optionIndex: 1, heldItemId: 'Item.stack' });
    flushSync();

    store.chooseIngredientSet('set-b');
    flushSync();
    await store.craft(store.selectedRecipe);
    assert.deepEqual(calls.craftRecipe.at(-1).ingredientOptionOverrides, {}, 'nor crafted with it');

    store.chooseIngredientSet('set-a');
    flushSync();
    assert.deepEqual(store.selectedIngredientOptions, {}, "set-a's stale stack pick is gone");
  });

  it('keeps every choice when the set in force is chosen again', async () => {
    const { store } = await loadedStore();
    store.chooseIngredientOption('g-herb', { optionIndex: 1 });
    store.setEssenceAllocation(CARRIER, 2);
    store.openSlot('g-herb');
    flushSync();

    store.chooseIngredientSet('set-a');
    flushSync();
    assert.deepEqual(store.selectedIngredientOptions, {
      'g-herb': { optionIndex: 1, heldItemId: null },
    });
    assert.deepEqual(store.selectedEssenceAllocation, { 'set-a::step-1': { [CARRIER]: 2 } });
    assert.equal(store.openSlotId, 'g-herb', 'the open chooser stays open');
  });

  it('drops the allocation and the open chooser when the recipe changes', async () => {
    const { store } = await loadedStore();
    store.setEssenceAllocation(CARRIER, 2);
    flushSync();

    store.select('r1');
    flushSync();
    assert.deepEqual(store.selectedEssenceAllocation, {});
    assert.equal(store.slotAnnouncement, '');
  });

  it('auto-advances to the first unsatisfied slot until the player opens one', async () => {
    const { store } = await loadedStore();
    assert.equal(store.openSlotId, ESSENCE_POOL_SLOT_ID, 'the first unsatisfied slot is open');

    store.openSlot('g-herb');
    flushSync();
    assert.equal(store.openSlotId, 'g-herb', "the player's choice sticks");
  });

  // Re-validated on READ: after a set change the remembered key names a slot in a
  // scope that no longer exists, so it must not win.
  it('re-validates the remembered chooser against the live scope', async () => {
    const { store } = await loadedStore();
    store.openSlot('g-herb');
    flushSync();
    assert.equal(store.openSlotId, 'g-herb');

    store.chooseIngredientSet('set-b');
    flushSync();
    assert.equal(store.openSlotId, ESSENCE_POOL_SLOT_ID, 'back to the first unsatisfied slot');
  });

  // Choosing a group's essence alternative must not move the open chooser
  // onto the shared pool, or the other alternatives become unreachable.
  it('keeps the group open after the player chooses its essence alternative', async () => {
    const { store } = await loadedStore(primalChoiceStore());
    assert.equal(store.openSlotId, 'g-primal');

    store.chooseIngredientOption('g-primal', { optionIndex: 1 });
    flushSync();
    assert.equal(store.railSlots[0].kind, 'essence', 'the essence option is now chosen');
    assert.equal(store.openSlotId, 'g-primal', 'and its group keeps the chooser');
  });

  it('closes the chooser on a nullish slot id', async () => {
    const { store } = await loadedStore();
    store.openSlot(null);
    flushSync();
    assert.equal(store.openSlotId, ESSENCE_POOL_SLOT_ID, 'and the rail re-derives its default');
  });

  // The collapse behaviour a nullish slot id must NOT have (above): clicking the OPEN tile again is
  // a distinct COLLAPSE, storing the closed sentinel rather than forgetting the choice, so a rail
  // with an openable slot can genuinely show none open — the gap the previous lane's review found
  // and this suite now pins at the store, not only in the pure resolver.
  it('collapses the chooser when the already-open tile is clicked again', async () => {
    const { store } = await loadedStore();
    assert.equal(
      store.openSlotId,
      ESSENCE_POOL_SLOT_ID,
      'the first unsatisfied slot is open by default'
    );

    store.openSlot(ESSENCE_POOL_SLOT_ID);
    flushSync();
    assert.equal(store.openSlotId, null, 'clicking the open tile collapses it');
  });

  it('reopens a collapsed tile when it is clicked again', async () => {
    const { store } = await loadedStore();
    store.openSlot(ESSENCE_POOL_SLOT_ID);
    flushSync();
    assert.equal(store.openSlotId, null, 'collapsed first');

    store.openSlot(ESSENCE_POOL_SLOT_ID);
    flushSync();
    assert.equal(store.openSlotId, ESSENCE_POOL_SLOT_ID, 're-clicking the collapsed tile re-opens it');
  });

  // The closed sentinel is composed through the SAME `${scopeKey}:${slotId}` path as
  // a real remembered slot (see `resolveOpenSlotId`), so it must be re-validated the
  // same way: a step this closure was never recorded against opens normally, and
  // only the step the player actually closed stays closed on return.
  it('scopes the collapse: a different step is untouched, the closed step remembers it', async () => {
    const recipes = [poolRecipe()];
    const { store } = await loadedStore({ recipes });

    store.openSlot(ESSENCE_POOL_SLOT_ID);
    flushSync();
    assert.equal(store.openSlotId, null, 'step 1 is now closed');

    recipes[0] = poolRecipe({ activeStepId: 'step-2' });
    await store.load(true);
    flushSync();
    assert.equal(store.essenceScopeKey, 'set-a::step-2');
    assert.equal(
      store.openSlotId,
      ESSENCE_POOL_SLOT_ID,
      "a scope the player never closed auto-derives its default, untouched by step 1's collapse"
    );

    recipes[0] = poolRecipe({ activeStepId: 'step-1' });
    await store.load(true);
    flushSync();
    assert.equal(store.essenceScopeKey, 'set-a::step-1');
    assert.equal(store.openSlotId, null, 'returning to the closed scope keeps it closed');
  });

  it('pickForMe adopts the resolver suggestion and the most-held choice option', async () => {
    const { store, calls } = await loadedStore();
    store.pickForMe('Picked for you.');
    flushSync();

    assert.deepEqual(store.selectedEssenceAllocation['set-a::step-1'], { [CARRIER]: 2 });
    assert.deepEqual(store.selectedIngredientOptions, {
      'g-herb': { optionIndex: 1, heldItemId: null },
    });
    assert.equal(store.slotAnnouncement, 'Picked for you.');
    assert.equal(calls.evaluateSelectedSet.length, 0, 'a component switch needs no second pass');
  });

  it('pickForMe fills a slot choice and leaves a band on the frame the player chose', async () => {
    const band = {
      kind: 'option',
      band: true,
      groupId: 'g-band',
      selectedOptionIndex: 1,
      options: [
        { optionIndex: 0, have: 9, satisfied: true, parts: [] },
        { optionIndex: 1, have: 0, satisfied: false, parts: [] },
      ],
    };
    const baked = essenceCraftability();
    baked.ingredientStates.push({ groupId: 'g-band', name: 'Grip', need: 1, have: 0 });
    baked.ingredientChoices.push(band);
    const { store } = await loadedStore({
      recipes: [poolRecipe({ ingredientSets: [{ id: 'set-a', craftability: baked }] })],
    });
    store.chooseIngredientOption('g-band', { optionIndex: 1 });
    store.pickForMe('Picked for you.');
    flushSync();

    const picked = { optionIndex: 1, heldItemId: null };
    assert.deepEqual(store.selectedIngredientOptions['g-band'], picked, 'the band keeps its pick');
    assert.deepEqual(store.selectedIngredientOptions['g-herb'], picked, 'the slot is filled');
  });

  // The pool a switch onto an essence alternative needs is not the one the
  // previous selection suggested, so the store asks the resolver for the new one.
  it('pickForMe re-suggests the pool when it switches a group onto an essence alternative', async () => {
    const { store, calls } = await loadedStore(primalChoiceStore());
    store.chooseIngredientOption('g-other', { optionIndex: 2 });
    // An emptied pool, so passing the current allocation would send {} rather than null.
    store.setEssenceAllocation('Item.moss-1', 0);
    flushSync();
    void store.selectedCraftability;
    const before = calls.evaluateSelectedSet.length;

    store.pickForMe('Picked for you.');
    flushSync();
    const expected = {
      'g-other': { optionIndex: 2, heldItemId: null },
      'g-primal': { optionIndex: 1, heldItemId: null },
    };
    assert.deepEqual(store.selectedIngredientOptions, expected);
    const pass = calls.evaluateSelectedSet[before];
    assert.deepEqual(pass?.optionOverrides, expected, 'the new selection, earlier choices kept');
    assert.equal(pass?.essenceAllocation, null, 'with no allocation, so the resolver suggests');
    assert.deepEqual(store.selectedEssenceAllocation['set-a::step-1'], { 'Item.moss-1': 1 });
  });

  it('pickForMe falls back to the current craftability when nothing can re-evaluate', async () => {
    const current = { ...essenceChoiceCraftability().essencePool, suggested: { 'Item.current': 1 } };
    const { store } = await loadedStore({
      ...primalChoiceStore(componentChosenCraftability({ essencePool: current })),
      evaluate: false,
    });
    store.pickForMe('Picked for you.');
    flushSync();
    assert.deepEqual(store.selectedEssenceAllocation['set-a::step-1'], { 'Item.current': 1 });
  });

  it('pickForMe keeps one pass when the group already sits on its essence alternative', async () => {
    const { store, calls } = await loadedStore({
      recipes: [
        poolRecipe({ ingredientSets: [{ id: 'set-a', craftability: essenceChoiceCraftability() }] }),
      ],
    });
    store.pickForMe('Picked for you.');
    flushSync();
    assert.equal(calls.evaluateSelectedSet.length, 0);
    assert.deepEqual(store.selectedEssenceAllocation['set-a::step-1'], { 'Item.moss-1': 1 });
  });

  it('pickForMe on an infeasible inventory suggests what it can and reports the shortfall', async () => {
    const infeasible = essenceCraftability({
      ingredientStates: [
        {
          groupId: 'g-radiant',
          name: 'Radiant',
          isEssence: true,
          need: 4,
          delivered: 2,
          owned: 2,
          satisfied: false,
        },
      ],
      ingredientChoices: [],
      essencePool: {
        scopeKey: 'set-a',
        requirements: [{ groupId: 'g-radiant', essenceId: 'radiant', need: 4, delivered: 2 }],
        carriers: [{ itemKey: CARRIER, name: 'Duskcrystal', ownedUnits: 1, allocatedUnits: 1, perUnit: { radiant: 2 } }],
        allocation: { [CARRIER]: 1 },
        totals: { radiant: 2 },
        suggested: { [CARRIER]: 1 },
      },
    });
    const { store } = await loadedStore({
      recipes: [poolRecipe({ ingredientSets: [{ id: 'set-a', craftability: infeasible }] })],
    });

    store.pickForMe('Picked for you.');
    flushSync();
    assert.deepEqual(store.selectedEssenceAllocation['set-a::step-1'], { [CARRIER]: 1 });
    const [radiant] = store.railSlots;
    assert.equal(radiant.state, 'partial', 'the shortfall stays visible on the tile');
  });

  it('sends the allocation scoped to the active step and set on craft', async () => {
    const { store, calls } = await loadedStore();
    store.setEssenceAllocation(CARRIER, 2);
    flushSync();

    await store.craft(store.selectedRecipe);
    assert.deepEqual(calls.craftRecipe.at(-1).ingredientEssenceAllocation, {
      stepId: 'step-1',
      ingredientSetId: 'set-a',
      allocation: { [CARRIER]: 2 },
    });
  });

  // The counterpart to the emptied-pool claims above: an UNTOUCHED scope defers to the
  // resolver end to end — it never re-evaluates, and the craft carries no payload at
  // all, so the engine allocates its own suggestion exactly as it does today.
  it('sends no allocation payload at all when the player has not touched the pool', async () => {
    const { store, calls } = await loadedStore({ recomputed: evaluateForAllocation });

    assert.equal(store.selectedCraftability.marker, 'baked', 'the baked suggestion stands');
    assert.equal(calls.evaluateSelectedSet.length, 0, 'an untouched pool never re-evaluates');

    const result = await store.craft(store.selectedRecipe);
    assert.equal(calls.craftRecipe.at(-1).ingredientEssenceAllocation, null);
    assert.equal(result.success, true, 'and the engine funds the craft for itself');
  });
});
