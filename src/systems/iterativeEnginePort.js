/**
 * The one place iterative crafting reaches `CraftingEngine` privates: `iterativeEnginePort(engine)`
 * answers a frozen port of named facets, composed per call so a station view's `recipeManager`
 * holds. Composing reads no engine member; each method calls its engine member on the engine
 * given, at call time, with the engine's own argument order.
 */
import { CraftingLifecycleExecutor } from './CraftingLifecycleExecutor.js';
import { describeIterativeAttemptCheck as describeAttemptCheck } from './iterative/iterativeAttemptCheck.js';
import { resolveRunRecipe } from './runTerms.js';
import { describeVersionedCheck } from './versionedCheckDescriptor.js';

const facet = (methods) => Object.freeze(methods);

/** The versioned execution grant (not an access grant) an operation consumes once. */
const executionGrantsFacet = (engine) =>
  facet({ consume: (grant, binding) => engine._consumeVersionedGrant(grant, binding) });

/** World time and durations, read through the run manager the engine resolves. */
const clockFacet = (engine) =>
  facet({
    now: () => engine._craftingRunManager().nowWorldTime(),
    toSeconds: (time) => engine._craftingRunManager().durationToSeconds(time),
  });

/**
 * The crafting run and its stage. Each run-manager method resolves the manager when it is called
 * and calls one member on it; `execute` runs a lifecycle executor over that manager.
 */
function runsFacet(engine) {
  const manager = () => engine._craftingRunManager();
  return facet({
    invalidate: (actorId) => manager()?.invalidateCache?.(actorId),
    active: (actor, runId) => manager()?.getActiveRun?.(actor, runId),
    update: (actor, run, options) => manager().updateRun(actor, run, options),
    completeStepSuccess: (actor, run, stepIndex, payload, options) =>
      manager().completeStepSuccess(actor, run, stepIndex, payload, options),
    completeStepFailure: (actor, run, stepIndex, reason, payload, options) =>
      manager().completeStepFailure(actor, run, stepIndex, reason, payload, options),
    execute: (consumeExecutionGrant, request) =>
      new CraftingLifecycleExecutor({ runManager: manager(), consumeExecutionGrant }).execute(
        request
      ),
    fresh: (actor, runId) => engine._freshVersionedRun(actor, runId),
    gateReady: (run) => engine._versionedGateReady(run),
    reconstructStage: (stage) => engine._reconstructStartedVersionedStage(stage),
  });
}

/** Recipes and steps; `forRun` resolves a run's recipe on the engine's `recipeManager`. */
const recipesFacet = (engine) =>
  facet({
    forRun: (run) => resolveRunRecipe(run, engine.recipeManager),
    system: (recipe) => engine._getRecipeSystem(recipe),
    steps: (recipe) => engine._executionSteps(recipe),
    stepView: (recipe, step) => engine._buildStepRecipeView(recipe, step),
    selectedSet: (step, selectedId) => engine._selectedIngredientSet(step, selectedId),
  });

/** Ingredient and currency use for an Action Material. */
const materialsFacet = (engine) =>
  facet({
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
  });

/** Tool breakage: the decision a check latches, and the use and breakage a step end applies. */
const breakageFacet = (engine) =>
  facet({
    decision: (system, recipe, checkResult) =>
      engine._resolveCraftingBreakageDecision(system, recipe, checkResult),
    apply: (recipe, pairs, options) => engine._applyToolBreakage(recipe, pairs, options),
  });

/** Result-item creation and award finalization; `effectSeams()` is what the journal's effects run. */
const awardsFacet = (engine) =>
  facet({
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
  });

/** The Run Journal and execution journal: effect receipts retained, and state rehydrated. */
const journalFacet = (engine) =>
  facet({
    captureEffects: (effects, actor, runId) =>
      engine._captureVersionedEffectPrefixes(effects, actor, runId),
    hydrate: (state, receipts) => engine._hydrateVersionedStageState(state, receipts),
  });

/** The check: its descriptor, and the engine's die roller. */
const checkFacet = (engine) =>
  facet({
    /** The engine's roll function as-is (unbound, possibly `null`), never a rolled value. */
    dieRoller: () => engine.rollDie,
    describe: (args) => describeVersionedCheck(engine, args),
  });

/**
 * @param {object} engine A `CraftingEngine`, or its station view.
 * @returns {object} The port the iterative runtime takes in place of the engine.
 */
export function iterativeEnginePort(engine) {
  return Object.freeze({
    executionGrants: executionGrantsFacet(engine),
    clock: clockFacet(engine),
    runs: runsFacet(engine),
    recipes: recipesFacet(engine),
    materials: materialsFacet(engine),
    breakage: breakageFacet(engine),
    awards: awardsFacet(engine),
    /** The craft card posted to chat. */
    chat: facet({ postCraftCard: (args) => engine._postCraftChatMessage(args) }),
    journal: journalFacet(engine),
    check: checkFacet(engine),
  });
}

/** `describeIterativeAttemptCheck` of the iterative runtime, over the port composed on `engine`. */
export function describeIterativeAttemptCheck(engine, args) {
  return describeAttemptCheck(iterativeEnginePort(engine), args);
}
