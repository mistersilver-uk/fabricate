/**
 * A Gathering Resolution Mode change: the check switch it writes and its confirmation's counts.
 * A task is graded by what the start gate and the award path will do after the save, through the
 * engine's own rules.
 */
import { permitsFailureResults } from '../../utils/failureResultPolicy.js';
import { arrayOrEmpty, stringOrNull } from '../../utils/scalars.js';
import { gatheringCurrencyUnits } from '../gatheringCurrencyAward.js';
import { heldCurrencyBlockers } from '../gatheringCurrencyBlockers.js';
import { validateTaskConfiguration } from '../GatheringEngine.js';
import { isBlindWaitingTaskId, successSets } from '../gatheringEngineInternals.js';
import { simpleCheckActive, startTaskRefusal } from '../gatheringResolutionMode.js';
import { activeGatheringRoutedTiers, routedTierGroupErrors } from '../gatheringRoutedTierErrors.js';
import { normalizeRunSnapshot } from '../gatheringRunSnapshot.js';
import { difficultyForResult } from '../gatheringStageDifficulty.js';
import { switchOffMarkerOf } from '../gatheringSwitchOffMarker.js';
import { hasActiveCheck } from '../salvageCheckUsability.js';

/** The check switch a change writes: off for a Simple whose `check` has no active check of its
 * own, on for d100 or leaving Simple, else `null`, which keeps the switch. */
export function gatheringCheckWrite(fromMode, toMode, check = null) {
  if (toMode === 'simple') return simpleCheckActive(check) ? null : false;
  if (toMode === 'd100' || fromMode === 'simple') return true;
  return null;
}

/** Whether `task` holds results that `mode` reads: d100 its drop rows, every other mode its
 * success sets, so a task holding only a Failure set is empty. */
function holdsResultsFor(task, mode) {
  return (mode === 'd100' ? arrayOrEmpty(task?.dropRows) : successSets(task)).length > 0;
}

/** Whether `mode` rolls a system formula that `check` lacks. */
function formulaMissing(check, mode) {
  if (mode !== 'routed' && mode !== 'progressive') return false;
  return !hasActiveCheck(check?.[mode], stringOrNull(check?.[mode]?.rollFormula));
}

/** The award path's known failures: an unrouted tier, a Progressive result with no difficulty. */
function awardFindings(task, mode, system) {
  const groups = successSets(task);
  if (mode === 'routed') {
    const untiered = activeGatheringRoutedTiers(system).length === 0;
    return untiered ? ['untiered'] : routedTierGroupErrors(groups, system, '');
  }
  if (mode !== 'progressive') return [];
  const results = groups.flatMap((group) => arrayOrEmpty(group?.results));
  return results.some((result) => difficultyForResult(system, result) === null)
    ? ['difficulty']
    : [];
}

/**
 * Each task's grade after the save: `empty` (no results for `toMode`), `formula`, `changes` (a
 * validation or award finding, or a currency row the world cannot credit), `check` (the start
 * gate refuses it) or `ready`.
 */
function gradeFor({ fromMode, toMode, system }) {
  const check = system?.gatheringCraftingCheck;
  const checkAfter = gatheringCheckWrite(fromMode, toMode, check) ?? check?.enabled !== false;
  const noFormula = formulaMissing(check, toMode);
  const currency = {
    currencyEnabled: system?.requirements?.currency?.enabled === true,
    units: gatheringCurrencyUnits(system),
    failureAwards: permitsFailureResults(check?.failureResultPolicy),
  };
  return (task) => {
    if (!holdsResultsFor(task, toMode)) return 'empty';
    if (noFormula) return 'formula';
    // Simple's switch is written off unless its own check is active, so it rolls as switched.
    const runtime = { ...task, enabled: true, resolutionMode: toMode, checkEnabled: checkAfter };
    const errors = validateTaskConfiguration(runtime, system);
    const unpaid = heldCurrencyBlockers(runtime, currency);
    if (errors.length + awardFindings(task, toMode, system).length + unpaid.length > 0) {
      return 'changes';
    }
    return startTaskRefusal(runtime) ? 'check' : 'ready';
  };
}

/** `{ kept, legacy }` active runs of `systemId`: those with a start snapshot keep their mode. */
export function gatheringRunCounts(runManager, actors, systemId, blindSecret = () => null) {
  const counts = { kept: 0, legacy: 0 };
  for (const actor of actors ?? []) {
    for (const run of runManager?.getActiveRuns?.(actor) ?? []) {
      if (String(run?.craftingSystemId ?? '') !== String(systemId)) continue;
      // An opaque-blind run keeps its snapshot only in its GM-only secret.
      const raw = isBlindWaitingTaskId(run?.taskId)
        ? blindSecret(run?.id)?.snapshot
        : run?.economyEvidence?.runtimeSnapshot;
      counts[normalizeRunSnapshot(raw)?.task ? 'kept' : 'legacy'] += 1;
    }
  }
  return counts;
}

// A task that passes validation, whether or not the check switch then lets it start.
const VALIDATES = new Set(['ready', 'check']);

/** Whether `task` validates in `toMode` once a change from `fromMode` is saved. */
export function gatheringTaskValidatesIn({ task, fromMode, toMode, system }) {
  return VALIDATES.has(gradeFor({ fromMode, toMode, system })(task));
}

/** The confirmation's input; live tasks are graded, a switched-off one named when it validates. */
export function gatheringModeChangeInput({ tasks, fromMode, toMode, system, runs = {} }) {
  const list = arrayOrEmpty(tasks);
  const grade = gradeFor({ fromMode, toMode, system });
  const grades = new Map(list.map((task) => [task, grade(task)]));
  const live = (task) => task?.enabled !== false && !switchOffMarkerOf(task);
  const names = (keep) => list.filter((task) => keep(task)).map((task) => String(task?.name ?? ''));
  const graded = (...wanted) => names((task) => live(task) && wanted.includes(grades.get(task)));
  const validates = (task) => VALIDATES.has(grades.get(task));
  return {
    taskCount: list.length,
    unusedCount: list.filter((task) => holdsResultsFor(task, fromMode)).length,
    needsResults: graded('empty'),
    needsChanges: graded('changes'),
    ready: graded('ready'),
    switchedOff: names((task) => Boolean(switchOffMarkerOf(task)) && validates(task)),
    checkEnabled: system?.gatheringCraftingCheck?.enabled !== false,
    checkKept: toMode === 'simple' && simpleCheckActive(system?.gatheringCraftingCheck),
    formulaMissing: formulaMissing(system?.gatheringCraftingCheck, toMode),
    runCount: runs.kept ?? 0,
    legacyRunCount: runs.legacy ?? 0,
  };
}
