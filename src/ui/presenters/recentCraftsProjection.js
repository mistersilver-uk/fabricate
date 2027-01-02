/**
 * A recipe's recent crafts, read from the Journal's finished run models so the Journal's own
 * rules decide what a viewer may see: a run redacted for the viewer carries no recipe id and no
 * results, and a crafting run is the only kind that names a recipe. Pure.
 */
import { isTerminalRunStatus } from '../../systems/runLifecycleState.js';

export const RECENT_CRAFTS_LIMIT = 3;

const finiteOrNull = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

function outcomeOf(run) {
  if (run?.recoveryEvidence?.status === 'planned' || run?.awardChoicePending === true) return null;
  const status = String(run?.derivedStatus ?? run?.status ?? '');
  return isTerminalRunStatus(status) ? status : null;
}

function isRecipeRun(run, recipeId) {
  return (
    run?.runType === 'crafting' &&
    run.redacted !== true &&
    Boolean(recipeId) &&
    run.recipeId === recipeId
  );
}

/** What a run made: equal results summed, an unrecorded amount left null, nothing recorded as 0. */
function madeOf(run) {
  const merged = new Map();
  for (const result of Array.isArray(run?.createdResults) ? run.createdResults : []) {
    const quantity = finiteOrNull(result?.quantity);
    if (quantity === 0) continue;
    const name = typeof result?.name === 'string' ? result.name : '';
    const key = result?.componentId || result?.itemUuid || name;
    const held = merged.get(key);
    if (!held) {
      merged.set(key, { name, quantity });
    } else if (quantity !== null) {
      held.quantity = (held.quantity ?? 0) + quantity;
    }
  }
  return [...merged.values()];
}

/**
 * The last crafts of `recipeId`, newest first, from the Journal's finished `history` models.
 * A finish time the run never recorded sorts last; a result whose name is gone has an empty name.
 *
 * @param {object[]} history
 * @param {string} recipeId
 * @param {{ limit?: number }} [options]
 * @returns {Array<{ runId: string, outcome: 'succeeded'|'failed'|'cancelled',
 *   made: Array<{ name: string, quantity: number|null }>, finishedAt: number|null }>}
 */
export function projectRecentCrafts(history, recipeId, { limit = RECENT_CRAFTS_LIMIT } = {}) {
  const entries = [];
  for (const run of Array.isArray(history) ? history : []) {
    const outcome = isRecipeRun(run, recipeId) ? outcomeOf(run) : null;
    if (!outcome) continue;
    entries.push({
      runId: String(run.id ?? ''),
      outcome,
      made: madeOf(run),
      finishedAt: finiteOrNull(run.finishedAt),
    });
  }
  const time = (entry) => entry.finishedAt ?? -Infinity;
  const newestFirst = (a, b) => (time(a) === time(b) ? 0 : time(b) > time(a) ? 1 : -1);
  return entries.sort(newestFirst).slice(0, limit);
}

/**
 * `detail` with its `recentCrafts`, reading the history only for a recipe shown in full: a
 * redacted teaser is answered unchanged, and `readHistory` is never called for it.
 *
 * @param {object|null} detail
 * @param {() => object[]} readHistory
 */
export function withRecentCrafts(detail, readHistory) {
  if (!detail || detail.redaction?.redacted === true) return detail;
  return { ...detail, recentCrafts: projectRecentCrafts(readHistory(), detail.id) };
}
