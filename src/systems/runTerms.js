/**
 * A crafting run's accepted terms: its recipe, its system's crafting check and, for an iterative
 * system, its library subset as they stood when the run began, persisted as
 * `run.termsSnapshot = { recipe, craftingCheck, iterative? }`. Resolution reads them in place of
 * the live corpus; roll data still comes from the live actor when the check rolls.
 */
import { Recipe } from '../models/Recipe.js';
import { checkedRunOrder, RUN_RESULT_ORDER } from '../utils/progressiveResultOrder.js';
import { arrayOrEmpty, cloneJson, isPlainObject } from '../utils/scalars.js';

import { iterativeTermsEntry } from './iterative/iterativeTerms.js';
import { dropUnlinkedCheckMacros, markRunRecord, trustedSystemId } from './resultMacroTrust.js';
import { getRunLifecycleContract } from './runLifecycleState.js';

/** An own enumerable key, so every step view spread from a terms recipe carries it too. */
const ACCEPTED_CRAFTING_CHECK = Symbol('fabricate.acceptedCraftingCheck');

/** The `termsSnapshot` a new run persists, or `null` for a recipe that cannot serialize itself. */
export function snapshotRunTerms(recipe, system) {
  if (typeof recipe?.toJSON !== 'function') return null;
  return {
    recipe: cloneJson(recipe.toJSON()),
    craftingCheck: cloneJson(system?.craftingCheck ?? null),
    ...iterativeTermsEntry(recipe, system),
  };
}

/**
 * The recipe a begun run resolves against: its accepted terms, marked as a run record so its result
 * macros run only when the live recipe links them (`resultMacroTrust.js`), else the live recipe.
 * A terms recipe's `craftingSystemId` is player-writable and selects every live system gate its
 * award reads, so it is pinned to the live recipe's system, and kept from the terms only when the
 * live recipe is gone.
 *
 * A versioned run's terms recipe also carries the stage order it resolves in
 * (`RUN_RESULT_ORDER`): the order a manual continue `sentOrder` brings, once checked, else the order
 * the run holds, else the authored order. The order is kept but not read while the live recipe
 * forbids re-ordering. A legacy run's recipe carries none, so it reads the resolving user's order.
 */
export function resolveRunRecipe(run, recipeManager, sentOrder) {
  const terms = run?.termsSnapshot;
  if (!terms?.recipe) return recipeManager?.getRecipe?.(run?.recipeId) ?? null;
  const recipe = Recipe.fromJSON(cloneJson(terms.recipe));
  recipe[ACCEPTED_CRAFTING_CHECK] = cloneJson(terms.craftingCheck ?? null);
  const live = recipeManager?.getRecipe?.(recipe.id);
  recipe.craftingSystemId = live?.craftingSystemId ?? recipe.craftingSystemId;
  if (getRunLifecycleContract(run) === 'current') {
    const order = checkedRunOrder(recipe, sentOrder) ?? run.resultOrder ?? null;
    recipe[RUN_RESULT_ORDER] = order?.length > 0 ? [...order] : null;
    if (live?.allowPlayerResultReorder === false) recipe.allowPlayerResultReorder = false;
  }
  return markRunRecord(recipe);
}

/** The order a recipe from {@link resolveRunRecipe} resolves in; `undefined` when it holds none. */
export const runOrderOf = (recipe) => recipe?.[RUN_RESULT_ORDER];

/**
 * The live system, with a terms recipe's accepted crafting check in place of its own, less any
 * macro uuid the live check does not link. The live check is the one of the system the live recipe
 * names (`recipes.getRecipe(recipe.id)`), never the terms' own `craftingSystemId`, and a deleted
 * recipe, or no `systems` and `recipes`, links nothing.
 */
export function withAcceptedCraftingCheck(system, recipe, systems = null, recipes = null) {
  if (!system || !recipe || !Object.hasOwn(recipe, ACCEPTED_CRAFTING_CHECK)) return system;
  const accepted = recipe[ACCEPTED_CRAFTING_CHECK];
  const liveId = trustedSystemId(recipe, null, recipes);
  const liveCheck = liveId ? (systems?.getSystem?.(liveId)?.craftingCheck ?? null) : null;
  dropUnlinkedCheckMacros(
    accepted,
    liveCheck,
    recipe,
    undefined,
    recipes?.getRecipe?.(recipe.id) ?? null
  );
  return { ...system, craftingCheck: cloneJson(accepted) };
}

/** The difficulty tier a custom Action Difficulty is described as; `randomID` never mints a hyphen. */
export const ACTION_DIFFICULTY_TIER_ID = 'iterative-action-difficulty';

/** `tiers` with the custom Action Difficulty `custom` joined as one record named `name`. */
export function tiersWithCustomPick(tiers, custom, name = '') {
  const tier = { id: ACTION_DIFFICULTY_TIER_ID, name, [custom.field]: custom.value };
  return [...arrayOrEmpty(tiers), tier];
}

/**
 * A view of a terms `recipe`, on its prototype, whose check is described at an iterative action's
 * resolved difficulty (`resolveActionDifficulty`): `checkTierId` names the resolved tier, and a
 * custom pick joins the view's own accepted `routed.tiers` as one record named `name`.
 */
export function recipeWithDifficulty(recipe, resolved, name = '') {
  const view = Object.create(
    Object.getPrototypeOf(recipe),
    Object.getOwnPropertyDescriptors(recipe)
  );
  view.checkTierId = resolved?.tierId ?? null;
  const custom = resolved?.custom;
  const routed = Object.hasOwn(recipe, ACCEPTED_CRAFTING_CHECK)
    ? recipe[ACCEPTED_CRAFTING_CHECK]?.routed
    : null;
  if (!custom || !isPlainObject(routed)) return view;
  const accepted = cloneJson(recipe[ACCEPTED_CRAFTING_CHECK]);
  accepted.routed.tiers = tiersWithCustomPick(routed.tiers, custom, name);
  view[ACCEPTED_CRAFTING_CHECK] = accepted;
  view.checkTierId = ACTION_DIFFICULTY_TIER_ID;
  return view;
}

/** Every recipe id an active run of these actors resolves against, so an import prune spares it. */
export function activeRunRecipeIds(runManager, actors) {
  const ids = new Set();
  for (const actor of actors ?? []) {
    for (const run of runManager?.getActiveRuns?.(actor) ?? []) {
      if (run?.recipeId) ids.add(String(run.recipeId));
    }
  }
  return ids;
}

/**
 * Every active run of these actors that carries an iterative `termsSnapshot`, as
 * `{ recipeId, craftingSystemId, actionIds }` with the action ids the snapshot holds. It walks world
 * actors only, because that is where crafting runs begin, and reads through `getActiveRuns` alone.
 */
export function activeIterativeRuns(runManager, actors) {
  const runs = [];
  for (const actor of actors ?? []) {
    for (const run of runManager?.getActiveRuns?.(actor) ?? []) {
      const snapshot = run?.termsSnapshot?.iterative;
      if (!isPlainObject(snapshot) || !run.recipeId) continue;
      runs.push({
        recipeId: String(run.recipeId),
        craftingSystemId: String(run.craftingSystemId ?? ''),
        actionIds: arrayOrEmpty(snapshot.actions)
          .map((action) => action?.id)
          .filter((id) => typeof id === 'string'),
      });
    }
  }
  return runs;
}
