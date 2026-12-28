/**
 * The data rules a gathering task must pass to start: its result sets, its mode's own needs, its
 * duration and its failure outcome, each worded as a configuration error.
 */
import { dropFormulaErrors } from '../utils/dropRowAmount.js';
import { diceEngine, formulaReads } from '../utils/rollFormulaRollability.js';
import { normalizeRoutedName } from '../utils/routedOutcomeKeywords.js';
import { iterableToArray, stringOrNull } from '../utils/scalars.js';
import { timeRequirementErrors } from '../utils/timeRequirement.js';

import { resolveActiveGatheringCheckFormula } from './checkModifierResolver.js';
import { activeCheckEvaluation } from './checkTarget.js';
import { biomeTermErrors } from './gatheringBiomeCheckTerm.js';
import { failureSets, successSets } from './gatheringEngineInternals.js';
import { runtimeResolutionBranch } from './gatheringResolutionMode.js';
import { gatheringResultAmountErrors, gatheringSetShape } from './gatheringResultGroups.js';
import { isGatheringTaskMode } from './gatheringTaskModes.js';
import { JOURNAL_RUN_REFUSALS } from './iterative/iterativeRefusals.js';
import { hasActiveCheck } from './salvageCheckUsability.js';

/** The outcome names that read as a failure, which no success set may take. */
export const FAILURE_KEYWORDS = new Set([
  'f',
  'fail',
  'failed',
  'failure',
  'miss',
  'missed',
  'm',
  'none',
  'nothing',
  'whiff',
  'whiffed',
  'hazard',
  'danger',
  'complication',
  'trap',
  'oops',
]);

/**
 * A runtime task's configuration errors under its branch, as the start gate and the mode change
 * read them. Simple reads every set and d100 its Failure set, which a failed attempt awards; every
 * other branch reads the success sets alone. `Roll` probes the formula a rolling branch grades with.
 */
export function validateTaskConfiguration(task, system = null, Roll = diceEngine()) {
  const errors = [];
  const resolutionMode = runtimeResolutionBranch(task);
  const resultGroups =
    resolutionMode === 'simple' ? iterableToArray(task?.resultGroups) : successSets(task);

  if (resolutionMode !== 'simple' && !isGatheringTaskMode(resolutionMode)) {
    errors.push('Gathering task requires a straight, d100, progressive, or routed resolution mode');
    return errors;
  }

  if (resolutionMode !== 'd100' && resultGroups.length === 0) {
    errors.push('Gathering task requires at least one result group');
  }
  if (resolutionMode !== 'd100') {
    // Routed sets route by the outcome ids they list, so their names are labels and decide nothing.
    if (resolutionMode !== 'routed') errors.push(...validateResultGroupNames(resultGroups));
    if (hasInvalidFixedResultQuantity(resultGroups)) {
      errors.push('Gathering results require finite positive numeric quantities');
    }
    const shape = gatheringSetShape(resolutionMode);
    errors.push(...gatheringResultAmountErrors(resultGroups, diceEngine(), shape));
  }

  if (resolutionMode === 'd100') {
    const rows = iterableToArray(task?.dropRows ?? task?.itemDrops).filter(
      (row) => row?.enabled !== false
    );
    if (rows.length === 0) {
      errors.push('D100 gathering task requires at least one item drop row');
    }
    for (const row of rows) {
      const dropRate = Number(row?.dropRate);
      if (!Number.isInteger(dropRate) || dropRate < 0 || dropRate > 100) {
        errors.push('D100 gathering item drop rows require dropRate from 0 to 100');
      }
      if (!stringOrNull(row?.componentId) && !stringOrNull(row?.itemUuid)) {
        errors.push('D100 gathering item drop rows require componentId or itemUuid');
      }
      const quantity = Number(row?.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        errors.push('D100 gathering item drop rows require positive quantity');
      }
      errors.push(
        ...dropFormulaErrors(row, Roll).map((error) => `D100 gathering drop row ${error}`)
      );
    }
    errors.push(...d100FailureSetErrors(task, Roll));
  }

  if (resolutionMode === 'straight' || resolutionMode === 'simple') {
    errors.push(...simpleSetErrors(task));
  }
  if (resolutionMode === 'simple') errors.push(...simpleCheckErrors(system));
  if (checkFormulaUnreadable(system, resolutionMode, Roll)) {
    errors.push('Gathering check formula cannot be rolled');
  }
  errors.push(...biomeTermErrors(task, resolutionMode, Roll));

  // Routed gathering resolves through the system-level check formula, not a per-task provider.
  const routedCheck = system?.gatheringCraftingCheck?.routed;
  if (
    resolutionMode === 'routed' &&
    !hasActiveCheck(routedCheck, stringOrNull(routedCheck?.rollFormula))
  ) {
    errors.push('Routed gathering task requires a system-level gathering check roll formula');
  }

  if (resolutionMode === 'progressive') {
    if (resultGroups.length !== 1) {
      errors.push('Progressive gathering task requires exactly one result group');
    }
    if (resultGroups.length === 1 && iterableToArray(resultGroups[0]?.results).length === 0) {
      errors.push('Progressive gathering task requires at least one result');
    }
  }

  errors.push(...timeRequirementErrors(task?.timeRequirement));

  if (task?.failureOutcome) {
    errors.push(...validateFailureOutcome(task.failureOutcome));
  }

  return errors;
}

/** Simple's sets: one success set with at least one result, and at most one Failure set. */
function simpleSetErrors(task) {
  const errors = [];
  const sets = successSets(task);
  if (sets.length !== 1) errors.push('Straight gathering task requires exactly one result group');
  if (sets.length === 1 && iterableToArray(sets[0]?.results).length === 0) {
    errors.push('Straight gathering task requires at least one result');
  }
  if (failureSets(task).length > 1) {
    errors.push('Simple gathering task allows at most one Failure set');
  }
  return errors;
}

/** A d100 task's Failure set: at most one, each result with an amount the award can make. */
function d100FailureSetErrors(task, Roll) {
  const sets = failureSets(task);
  const errors = sets.length > 1 ? ['D100 gathering task allows at most one Failure set'] : [];
  if (hasInvalidFixedResultQuantity(sets)) {
    errors.push('Gathering results require finite positive numeric quantities');
  }
  return [...errors, ...gatheringResultAmountErrors(sets, Roll, gatheringSetShape('d100'))];
}

/** A rolling Simple check's need: an active check. */
function simpleCheckErrors(system) {
  if (resolveActiveGatheringCheckFormula(system, 'simple').checkUsable) return [];
  return ['Simple gathering task requires a gathering check roll formula'];
}

/** Whether the check `mode` rolls has a formula Foundry cannot read. d100 and an attempt with no
 * roll have no formula, so neither is unreadable. */
export function checkFormulaUnreadable(system, mode, Roll = diceEngine()) {
  const { config, rollFormula } = resolveActiveGatheringCheckFormula(system, mode);
  // A count check can keep a formula it no longer rolls, so its text is never probed.
  if (rollFormula === '' || activeCheckEvaluation(config).product === 'count') return false;
  return !formulaReads(rollFormula, Roll);
}

/** The describe answer for a task that cannot start: a rolling Simple task, and any task whose check
 * formula or biome check term cannot be read, names the refusal, so its player is told before
 * anything runs. Any other task, and every blind run, describes no check, and its execution clears
 * the run; a blind answer therefore names no mode. */
export function misconfiguredCheckDescription({ task, system }, secret) {
  const branch = runtimeResolutionBranch(task);
  const refused =
    branch === 'simple' ||
    checkFormulaUnreadable(system, branch) ||
    biomeTermErrors(task, branch, diceEngine()).length > 0;
  if (secret || !refused) return { required: false };
  const blocked = JOURNAL_RUN_REFUSALS.lifecycleRefused;
  return { required: false, blocked, detail: { code: 'TASK_MISCONFIGURED' } };
}

function hasInvalidFixedResultQuantity(resultGroups) {
  return resultGroups.some((group) =>
    iterableToArray(group?.results).some((result) => {
      if (!result || typeof result !== 'object' || !Object.hasOwn(result, 'quantity')) return false;
      return (
        typeof result.quantity !== 'number' ||
        !Number.isFinite(result.quantity) ||
        result.quantity <= 0
      );
    })
  );
}

function validateFailureOutcome(failureOutcome) {
  const errors = [];
  const mode = stringOrNull(failureOutcome?.mode);
  if (mode !== 'text' && mode !== 'macro') {
    errors.push('Gathering failureOutcome.mode must be text or macro');
  }
  if (mode === 'text' && !stringOrNull(failureOutcome?.text)) {
    errors.push('Gathering failureOutcome text mode requires text');
  }
  if (mode === 'macro' && !stringOrNull(failureOutcome?.macroUuid)) {
    errors.push('Gathering failureOutcome macro mode requires macroUuid');
  }
  return errors;
}

function validateResultGroupNames(resultGroups) {
  const errors = [];
  const seen = new Map();

  for (const group of resultGroups) {
    // Validation uses the routed match path's `normalizeRoutedName`, so a name can never
    // validate yet fail to route.
    const normalizedName = normalizeRoutedName(group?.name);
    if (!normalizedName) {
      errors.push('Gathering result groups require names');
      continue;
    }
    // A Failure set is named for what it is, so only the success sets avoid the keywords.
    if (group?.role !== 'failure' && FAILURE_KEYWORDS.has(normalizedName)) {
      errors.push(`Gathering result group "${group.name}" collides with reserved failure keyword`);
    }
    if (seen.has(normalizedName)) {
      errors.push(
        `Gathering result group "${group.name}" duplicates "${seen.get(normalizedName)}"`
      );
    } else {
      seen.set(normalizedName, group.name);
    }
  }

  return errors;
}
