/**
 * Only linked macros run off a run record (S-1). A run's accepted terms and a pending award
 * choice's snapshot live on actor flags the owning player can write, and their awards run on the
 * elected GM's client, so a macro uuid read from either runs only when live world data links it.
 * The marker is set where a run record is read, so every award built from one inherits the bound.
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

/** Every non-empty string under a key `matches` accepts, anywhere in `value`. */
function macroUuidsUnder(value, matches, found = new Set(), seen = new WeakSet()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return found;
  seen.add(value);
  for (const [key, entry] of Object.entries(value)) {
    if (matches(key) && typeof entry === 'string' && entry) found.add(entry);
    else macroUuidsUnder(entry, matches, found, seen);
  }
  return found;
}

/** Every result macro a live recipe links: its own groups, its steps' groups and choice members. */
export function linkedResultMacros(recipe) {
  if (!recipe) return new Set();
  const sources = [recipe.toJSON?.() ?? recipe, recipe.getExecutionSteps?.()];
  return macroUuidsUnder(sources, isResultMacroKey);
}

/** Logs a skipped macro, and notifies a GM client; it names the macro's uuid, never its body. */
export function reportSkippedMacro(recipe, subject, macroUuid) {
  const name = recipe?.name || recipe?.id || 'unknown recipe';
  const message = `Fabricate | Recipe "${name}": the macro on ${subject} is not linked by the live world data, so it was skipped`;
  console.warn(`${message} (${macroUuid})`);
  if (globalThis.game?.user?.isGM === true) globalThis.ui?.notifications?.warn?.(`${message}.`);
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
  report(live ?? recipe, resultSubject(result), macroUuid);
  return false;
}

/** Whether a result's own macro runs: the system's `propertyMacros` gate is on, and it is linked. */
export function resultMacroRuns(macroUuid, { system, recipe, result, recipes }) {
  if (!macroUuid || system?.features?.propertyMacros !== true) return false;
  return resultMacroLinked(macroUuid, recipe, result, recipes);
}

/**
 * Null every macro uuid in a run's accepted crafting check (`accepted`, edited in place, so one
 * terms recipe reports a drop once) that the live system's check (`liveCheck`) does not link.
 */
export function dropUnlinkedCheckMacros(accepted, liveCheck, recipe, report = reportSkippedMacro) {
  const linked = macroUuidsUnder(liveCheck, isCheckMacroKey);
  const visit = (node, path) => {
    if (!node || typeof node !== 'object') return;
    for (const [key, entry] of Object.entries(node)) {
      const at = path ? `${path}.${key}` : key;
      if (!isCheckMacroKey(key)) visit(entry, at);
      else if (typeof entry === 'string' && entry && !linked.has(entry)) {
        node[key] = null;
        report(recipe, `crafting check "${at}"`, entry);
      }
    }
  };
  visit(accepted, '');
}
