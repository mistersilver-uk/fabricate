/**
 * Only linked macros run off a run record. A run's accepted terms and a pending award choice's
 * snapshot live on actor flags the owning player can write, and their awards run on the elected
 * GM's client, so a macro uuid read from either runs only when live world data links it
 * (`recipes-and-steps § A begun run keeps its accepted terms, req 6`). The marker is set where a
 * run record is read, so every award built from one inherits the bound.
 */

const RUN_RECORD = Symbol('fabricate.runRecord');

/** Mark `target` as read from a run record: an own enumerable key, so a spread view keeps it. */
export function markRunRecord(target) {
  if (target && typeof target === 'object') target[RUN_RECORD] = true;
  return target;
}

export const isRunRecord = (value) => value?.[RUN_RECORD] === true;

const isResultMacroKey = (key) => key === 'propertyMacroUuid';
const isCheckMacroKey = (key) => key === 'macroUuid' || key.endsWith('MacroUuid');

/** Every non-empty string under a key `matches` accepts, anywhere in `value`, by its key. */
function macroUuidsByKey(value, matches, found = new Map(), seen = new WeakSet()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return found;
  seen.add(value);
  for (const [key, entry] of Object.entries(value)) {
    if (!matches(key) || typeof entry !== 'string' || !entry) {
      macroUuidsByKey(entry, matches, found, seen);
    } else if (found.has(key)) found.get(key).add(entry);
    else found.set(key, new Set([entry]));
  }
  return found;
}

/** Every result macro a live recipe links: its own groups, its steps' groups and choice members. */
export function linkedResultMacros(recipe) {
  if (!recipe) return new Set();
  const sources = [recipe.toJSON?.() ?? recipe, recipe.getExecutionSteps?.()];
  return macroUuidsByKey(sources, isResultMacroKey).get('propertyMacroUuid') ?? new Set();
}

/**
 * The id of the system whose gates a recipe's macros answer to. A run record's own
 * `craftingSystemId` is player-writable, so a marked recipe or result row takes the live recipe's
 * (`recipes.getRecipe(recipe.id)`), and a deleted recipe has none.
 */
export function trustedSystemId(recipe, result, recipes) {
  if (!isRunRecord(recipe) && !isRunRecord(result)) return recipe?.craftingSystemId ?? null;
  return recipes?.getRecipe?.(recipe?.id)?.craftingSystemId ?? null;
}

/**
 * The system ({@link trustedSystemId}) whose result and essence macros an award runs, read from
 * `systems`, or `null`, so a run record cannot choose which live system's macros run.
 */
export function trustedSystem(recipe, result, recipes, systems) {
  const id = trustedSystemId(recipe, result, recipes);
  return id ? (systems?.getSystem?.(id) ?? null) : null;
}

/**
 * Logs a skipped macro and notifies a GM client. The console line may name what the run record
 * claims; the notification names only live data (`live`'s name, else the recipe id, and the
 * result's id), so a player cannot write a GM's toast. It never quotes a macro's body.
 */
export function reportSkippedMacro({ live, recipe, subject, resultId = null }, macroUuid) {
  const claimed = live?.name ?? (recipe?.name || recipe?.id || 'unknown recipe');
  console.warn(
    `Fabricate | Recipe "${claimed}": the macro on ${subject} is not linked by the live world data, so it was skipped (${macroUuid})`
  );
  if (globalThis.game?.user?.isGM !== true) return;
  const name = live?.name ?? recipe?.id ?? 'unknown recipe';
  const where = resultId === null ? 'the crafting check' : `result "${resultId}"`;
  globalThis.ui?.notifications?.warn?.(
    `Fabricate | Recipe "${name}": the macro on ${where} is not linked by the live world data, so it was skipped.`
  );
}

const resultSubject = (result) =>
  `result "${result?.label || result?.componentId || result?.itemUuid || result?.id || '?'}"`;

/**
 * Whether a result macro may run. One read from a run record (a marked recipe or result row) runs
 * only when the live recipe `recipes.getRecipe(recipe.id)` links that uuid on one of its results,
 * so a deleted recipe links none and an empty set allows nothing. Anything else is world data.
 */
export function resultMacroLinked(macroUuid, recipe, result, recipes, report = reportSkippedMacro) {
  if (!isRunRecord(recipe) && !isRunRecord(result)) return true;
  const live = recipes?.getRecipe?.(recipe?.id) ?? null;
  if (linkedResultMacros(live).has(macroUuid)) return true;
  report({ live, recipe, subject: resultSubject(result), resultId: result?.id ?? '?' }, macroUuid);
  return false;
}

/** Whether a result's own macro runs: the system's `propertyMacros` gate is on, and it is linked. */
export function resultMacroRuns(macroUuid, { system, recipe, result, recipes }) {
  if (!macroUuid || system?.features?.propertyMacros !== true) return false;
  return resultMacroLinked(macroUuid, recipe, result, recipes);
}

/**
 * Null every macro uuid in a run's accepted crafting check (`accepted`, edited in place, so one
 * terms recipe reports a drop once) that the live system's check (`liveCheck`) does not link under
 * the same key, so a forged read macro cannot name the live dynamic-DC macro. `live` is the live
 * recipe, if any, that a notification names.
 */
export function dropUnlinkedCheckMacros(
  accepted,
  liveCheck,
  recipe,
  report = reportSkippedMacro,
  live = null
) {
  const linked = macroUuidsByKey(liveCheck, isCheckMacroKey);
  const visit = (node, path) => {
    if (!node || typeof node !== 'object') return;
    for (const [key, entry] of Object.entries(node)) {
      const at = path ? `${path}.${key}` : key;
      if (!isCheckMacroKey(key)) visit(entry, at);
      else if (typeof entry === 'string' && entry && !linked.get(key)?.has(entry)) {
        node[key] = null;
        report({ live, recipe, subject: `crafting check "${at}"` }, entry);
      }
    }
  };
  visit(accepted, '');
}
