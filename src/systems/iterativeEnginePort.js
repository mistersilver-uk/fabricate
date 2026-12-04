/**
 * The one place iterative crafting reaches `CraftingEngine` privates: `iterativeEnginePort(engine)`
 * answers a frozen port of named facets, composed per call so a station view's `recipeManager`
 * holds. Composing reads no engine member; each method calls its engine member on the engine
 * given, at call time, with the engine's own argument order.
 */
import { describeIterativeAttemptCheck as describeAttemptCheck } from './iterative/iterativeAttemptCheck.js';
import { describeVersionedCheck } from './versionedCheckDescriptor.js';

const facet = (methods) => Object.freeze(methods);

/**
 * @param {object} engine A `CraftingEngine`, or its station view.
 * @returns {object} The port the iterative runtime takes in place of the engine.
 */
export function iterativeEnginePort(engine) {
  return Object.freeze({
    /** The versioned execution grant (not an access grant) an operation consumes once. */
    executionGrants: facet({
      consume: (grant, binding) => engine._consumeVersionedGrant(grant, binding),
    }),
    /** World time and durations, read through the run manager the engine resolves. */
    clock: facet({
      now: () => engine._craftingRunManager()._nowWorldTime(),
      toSeconds: (time) => engine._craftingRunManager().durationToSeconds(time),
    }),
    /** The crafting run and its stage; `manager()` is a deliberate escape hatch, to be narrowed. */
    runs: facet({
      manager: () => engine._craftingRunManager(),
      fresh: (actor, runId) => engine._freshVersionedRun(actor, runId),
      gateReady: (run) => engine._versionedGateReady(run),
      reconstructStage: (stage) => engine._reconstructStartedVersionedStage(stage),
    }),
    /** Recipes and steps; `manager()` is a deliberate escape hatch, to be narrowed. */
    recipes: facet({
      manager: () => engine.recipeManager,
      system: (recipe) => engine._getRecipeSystem(recipe),
      steps: (recipe) => engine._executionSteps(recipe),
      stepView: (recipe, step) => engine._buildStepRecipeView(recipe, step),
      selectedSet: (step, selectedId) => engine._selectedIngredientSet(step, selectedId),
    }),
    /** Ingredient and currency use for an Action Material. */
    materials: facet({
      select: (componentSourceActors, ingredientSet, recipe, actor, resolveComponent, overrides) =>
        engine._resolveCraftSelection(
          componentSourceActors,
          ingredientSet,
          recipe,
          actor,
          resolveComponent,
          overrides
        ),
      currencySeams: () => engine._currencySeams(),
      consume: (plan) => engine._consumeIngredients(plan),
      spendCurrency: (actor, recipe, spends) =>
        engine._spendCraftCurrencyVersioned(actor, recipe, spends),
    }),
    /** Tool breakage: the decision a check latches, and the use and breakage a step end applies. */
    tools: facet({
      breakageDecision: (system, recipe, checkResult) =>
        engine._resolveCraftingBreakageDecision(system, recipe, checkResult),
      applyBreakage: (recipe, pairs, options) => engine._applyToolBreakage(recipe, pairs, options),
    }),
    /** Result-item creation and award finalization; `effectSeams()` is what the journal's effects run. */
    awards: facet({
      createResultItems: ({
        actor,
        recipe,
        step,
        ingredientSet,
        consumedItems,
        toolItems,
        checkResult,
        resultGroupId,
        precomputedEssences,
        essenceEnabled,
        resolveComponent,
        deferRewards,
        macro,
      }) =>
        engine._createResultItems(
          actor,
          recipe,
          step,
          ingredientSet,
          consumedItems,
          toolItems,
          checkResult,
          resultGroupId,
          { precomputedEssences, essenceEnabled, resolveComponent, deferRewards, macro }
        ),
      effectSeams: () => engine._rewardSeams(),
    }),
    /** The craft card posted to chat. */
    chat: facet({ postCraftCard: (args) => engine._postCraftChatMessage(args) }),
    /** The Run Journal and execution journal: effect receipts retained, and state rehydrated. */
    journal: facet({
      captureEffects: (effects, actor, runId) =>
        engine._captureVersionedEffectPrefixes(effects, actor, runId),
      hydrate: (state, receipts) => engine._hydrateVersionedStageState(state, receipts),
    }),
    /** The check: its descriptor, and the engine's die roller. */
    check: facet({
      /** The engine's roll function as-is (unbound, possibly `null`), never a rolled value. */
      dieRoller: () => engine.rollDie,
      describe: (args) => describeVersionedCheck(engine, args),
    }),
  });
}

/** `describeIterativeAttemptCheck` of the iterative runtime, over the port composed on `engine`. */
export function describeIterativeAttemptCheck(engine, args) {
  return describeAttemptCheck(iterativeEnginePort(engine), args);
}
