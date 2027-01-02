/**
 * A recipe's recent crafts, read from the Journal's run models so the Journal's own rules decide
 * what a viewer may see: a run redacted for the viewer carries no recipe id and no results, and a
 * crafting run is the only kind that names a recipe. Pure.
 */
import { isTerminalRunStatus } from '../../systems/runLifecycleState.js';
import { runAttentionPresentation } from '../svelte/apps/journal/journalRunStatus.js';

export const RECENT_CRAFTS_LIMIT = 3;

const finiteOrNull = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const statusOf = (run) => String(run?.derivedStatus ?? run?.status ?? '');

function isRecipeRun(run, recipeId) {
  return (
    run?.runType === 'crafting' &&
    run.redacted !== true &&
    Boolean(recipeId) &&
    run.recipeId === recipeId
  );
}

/** Whether the run is a finished one whose recovery is only planned, which the card never lists. */
function isPlannedRecovery(run, listed) {
  const finished = isTerminalRunStatus(statusOf(run)) || listed === 'history';
  return finished && run.recoveryEvidence?.status === 'planned';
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
 * What a craft under way is waiting on, as data the card words: what the player owes (the
 * Journal's own attention member), a pause, a time gate, or nothing it can name.
 */
function waitOf(run, now) {
  const attention = runAttentionPresentation(run, now);
  if (attention) return { kind: 'attention', labelKey: attention.labelKey, data: attention.data };
  if (run.pauseState) {
    return {
      kind: 'paused',
      remainingSeconds: finiteOrNull(Number(run.pauseState.remainingSeconds)),
    };
  }
  const availableAt = run.timeGate?.availableAt == null ? null : Number(run.timeGate.availableAt);
  if (Number.isFinite(availableAt)) {
    return { kind: 'gate', availableAt, finalStep: run.isFinalStep === true };
  }
  return { kind: 'none' };
}

/** The name of each tier by id, from the merged tier groups, whose `ids` and `names` run in step. */
function tierNamesOf(groups) {
  const names = new Map();
  for (const group of Array.isArray(groups) ? groups : []) {
    const { ids = [], names: labels = [] } = group ?? {};
    if (ids.length !== labels.length) continue;
    for (const [index, id] of ids.entries()) if (labels[index]) names.set(id, labels[index]);
  }
  return names;
}

/** The entry for one of the recipe's runs, or `null` when the run is not one the card lists. */
function entryOf(run, { listed, now, outcomeIds, tierNames }) {
  const status = statusOf(run);
  const terminal = isTerminalRunStatus(status);
  // A run the Journal closed is finished even when its status is none of the three terminal ones.
  const finished = terminal || listed === 'history';
  if (isPlannedRecovery(run, listed)) return null;
  const startedAt = finiteOrNull(run.startedAt);
  const entry = {
    runId: String(run.id ?? ''),
    outcome: finished ? (terminal ? status : 'unknown') : 'underWay',
    made: run.historyEntitled === true ? madeOf(run) : [],
    startedAt,
    finishedAt: finished ? finiteOrNull(run.finishedAt) : null,
  };
  if (!finished) return { ...entry, wait: waitOf(run, now) };
  // Only a viewer the Journal entitles to the run's evidence is told what it made or reached.
  if (run.historyEntitled !== true) {
    return {
      ...entry,
      withheld: true,
      ...(run.awardChoicePending === true && { rewardPending: true }),
    };
  }
  const tier = tierNames.get(outcomeIds[entry.runId]);
  return {
    ...entry,
    ...(run.awardChoicePending === true && { rewardPending: true }),
    ...(tier && { tier }),
  };
}

/**
 * The last crafts of `recipeId`, newest started first: crafts under way and the finished ones,
 * including a finished craft that still owes a reward pick. A start time the run never recorded
 * falls back to its finish time, and a run with neither sorts last.
 *
 * @param {object[]} history The Journal's finished run models.
 * @param {string} recipeId
 * @param {{ limit?: number, active?: object[], now?: number, outcomeIds?: Record<string, string>,
 *   tiers?: object[] }} [options] `active` is the Journal's active
 *   run models, `outcomeIds` the outcome each run recorded, `tiers` the recipe's current merged tier groups.
 * @returns {object[]} Entries `{ runId, outcome: succeeded|failed|cancelled|unknown|underWay, made,
 *   startedAt, finishedAt, rewardPending?, withheld?, tier?, wait? }`. `withheld` marks a run whose
 *   results the Journal keeps from this viewer.
 */
export function projectRecentCrafts(
  history,
  recipeId,
  { limit = RECENT_CRAFTS_LIMIT, active = [], now = 0, outcomeIds = {}, tiers = [] } = {}
) {
  const context = {
    now,
    outcomeIds,
    tierNames: tierNamesOf(tiers),
  };
  const entries = [];
  const lists = [
    ['active', active],
    ['history', history],
  ];
  for (const [listed, runs] of lists) {
    for (const run of Array.isArray(runs) ? runs : []) {
      if (!isRecipeRun(run, recipeId)) continue;
      const entry = entryOf(run, { ...context, listed });
      if (entry) entries.push(entry);
    }
  }
  const time = (entry) => entry.startedAt ?? entry.finishedAt ?? -Infinity;
  const newestFirst = (a, b) => (time(a) === time(b) ? 0 : time(b) > time(a) ? 1 : -1);
  return entries.sort(newestFirst).slice(0, limit);
}

/**
 * The recipes this viewer may see were crafted, latest first and each once, from the same runs and
 * rules as the card: crafting runs the Journal did not redact, under way or finished however they
 * ended, dismissed ones included, and not a finished run whose recovery is only planned. The
 * Journal's run models carry no recipe id once redacted, so a hidden recipe is never named.
 *
 * @param {object[]} history The Journal's finished run models.
 * @param {object[]} [active] The Journal's active run models.
 * @returns {string[]} Recipe ids.
 */
export function projectRecentlyCraftedIds(history, active = []) {
  const latest = new Map();
  const lists = [
    ['active', active],
    ['history', history],
  ];
  for (const [listed, runs] of lists) {
    for (const run of Array.isArray(runs) ? runs : []) {
      if (!isRecipeRun(run, run?.recipeId) || isPlannedRecovery(run, listed)) continue;
      const at = finiteOrNull(run.startedAt) ?? finiteOrNull(run.finishedAt) ?? -Infinity;
      if (!(latest.get(run.recipeId) >= at)) latest.set(run.recipeId, at);
    }
  }
  return [...latest].sort((left, right) => right[1] - left[1]).map(([id]) => id);
}

/** The outcome each finished run recorded on its last finished step, by run id. */
export function recordedOutcomeIds(runs) {
  const ids = {};
  for (const run of Array.isArray(runs) ? runs : []) {
    const steps = Array.isArray(run?.steps) ? run.steps : [];
    const last = steps.findLast((step) => ['succeeded', 'failed'].includes(step?.status));
    const id = last?.lastCheckResult?.data?.outcomeId;
    if (run?.id && typeof id === 'string' && id) ids[run.id] = id;
  }
  return ids;
}

/**
 * `detail` with its `recentCrafts`, reading the runs only for a recipe shown in full: a redacted
 * teaser is answered unchanged, and `readRuns` is never called for it. Runs that could not be read
 * (`null`) leave the detail without a list, so the card does not claim the recipe was never crafted.
 * The tier a run reached is named from the recipe's current tiers, so a tier since removed names
 * nothing.
 *
 * @param {object|null} detail
 * @param {(recipeId: string) => ({ history: object[], active: object[], now: number|null,
 *   outcomeIds: object }|null)} readRuns
 */
export function withRecentCrafts(detail, readRuns) {
  if (!detail || typeof detail !== 'object' || detail.redaction?.redacted === true) return detail;
  const runs = readRuns(detail.id);
  if (!runs) return detail;
  const { history, active, now, outcomeIds } = runs;
  const tiers = Array.isArray(detail.outcomeTiers) ? detail.outcomeTiers : [];
  return {
    ...detail,
    recentCrafts: projectRecentCrafts(history, detail.id, { active, now, outcomeIds, tiers }),
  };
}
