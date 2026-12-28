/**
 * Progressive result ordering — pure reconciliation of a player's stored stage order
 * against the GM's authored result list.
 */

const ORDER_SCOPES = new Set(['recipe', 'salvage', 'gathering']);

/** Build the settings key a player's stored order lives under. A gathering id is
 * {@link gatheringOrderId}'s, one order per system and task whatever the environment. */
export function progressiveOrderKey({ scope, id } = {}) {
  if (!ORDER_SCOPES.has(scope)) return null;
  if (typeof id !== 'string' || id.trim() === '') return null;
  return `${scope}:${id}`;
}

/** A gathering task's order id, `<systemId>:<taskId>`; either may itself contain `:`. */
export function gatheringOrderId(systemId, taskId) {
  return `${systemId}:${taskId}`;
}

/** Reconcile an authored result list against a player's preferred order of result ids. */
export function applyPlayerResultOrder(results, orderedIds) {
  if (!Array.isArray(results)) return results;
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) return results;

  const remaining = [...results];
  const out = [];

  for (const id of orderedIds) {
    // A non-string entry can never be a result id.
    if (typeof id !== 'string') continue;
    const index = remaining.findIndex((result) => result?.id === id);
    if (index === -1) continue;
    out.push(remaining[index]);
    remaining.splice(index, 1);
  }

  // Whatever the order did not name keeps its authored sequence, behind everything it did.
  out.push(...remaining);
  return out;
}

/**
 * Whether a rendered stage order actually differs from the GM's authored one.
 *
 * Neither `allowPlayerResultReorder` nor "a stored order exists": the permission says a player
 * may arrange the list, and a stored order can name the authored sequence exactly (dragged away
 * and back, or re-authored into it). `applyPlayerResultOrder` returns its input by identity only
 * for a null/empty order, so the comparison is positional and by id.
 */
export function orderDiffersFromAuthored(ordered, authored) {
  return (
    ordered.length === authored.length &&
    ordered.some((stage, index) => stage?.id !== authored[index]?.id)
  );
}

/** One subject's stored order within an order map, or null when it has none. */
export function storedOrderFor({ scope, id, orders } = {}) {
  const key = progressiveOrderKey({ scope, id });
  return key ? (orders?.[key] ?? null) : null;
}

/**
 * One subject's stage list as the run will spend it, plus whether that order is the player's.
 *
 * A pinned list (`allowPlayerResultReorder: false`) is the GM's by construction, so it
 * short-circuits: reconciling it would be the same list back, and reporting it as the player's
 * would be a lie the permission itself refutes.
 *
 * @returns {{stages: Array<object>, orderIsPlayers: boolean}}
 */
export function playerStageOrder(subject, storedOrder) {
  const stages = Array.isArray(subject?.stages) ? subject.stages : [];
  if (stages.length === 0 || subject?.allowPlayerResultReorder === false) {
    return { stages, orderIsPlayers: false };
  }
  const ordered = applyPlayerResultOrder(stages, storedOrder);
  return { stages: ordered, orderIsPlayers: orderDiffersFromAuthored(ordered, stages) };
}

/**
 * The order a run resolves in, kept on the recipe it resolves against: an own enumerable symbol,
 * so every step view spread from that recipe carries it. `null` is the authored order. A recipe
 * without it is resolved in the stored order of whichever user's client resolves it.
 */
export const RUN_RESULT_ORDER = Symbol('fabricate.runResultOrder');

/** Every string result id a recipe and its steps author: the ids a run's order may name. */
function recipeResultIds(recipe) {
  const holders = [recipe, ...(Array.isArray(recipe?.steps) ? recipe.steps : [])];
  const ids = new Set();
  for (const holder of holders) {
    for (const group of Array.isArray(holder?.resultGroups) ? holder.resultGroups : []) {
      for (const result of Array.isArray(group?.results) ? group.results : []) {
        if (typeof result?.id === 'string' && result.id !== '') ids.add(result.id);
      }
    }
  }
  return ids;
}

/**
 * What a run does with an order a client sent for `recipe`. `undefined` keeps the order the run
 * holds: no list was sent, or a non-empty one named no id the recipe has. `[]` resets it to the
 * authored order. Otherwise the recipe's ids the list names, each once, in the order sent, so the
 * kept list is never longer than the recipe's own.
 */
export function checkedRunOrder(recipe, order) {
  if (!Array.isArray(order)) return;
  if (order.length === 0) return [];
  const known = recipeResultIds(recipe);
  const kept = new Set();
  for (const id of order) {
    if (kept.size === known.size) break;
    if (known.has(id)) kept.add(id);
  }
  return kept.size > 0 ? [...kept] : undefined;
}
