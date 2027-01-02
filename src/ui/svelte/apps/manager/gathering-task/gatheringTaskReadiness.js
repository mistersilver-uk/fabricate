/**
 * The gathering task editor's readiness: the rows its Validation tab draws, which its
 * tab badge and its Results notices also read. The blocking rows are exactly `validation.errors`,
 * the evaluation the header Save reads; the warnings are evaluated over the draft. `text(key,
 * fallback)` is the editor's localizer, and this file is the one copy map the rows and notices share.
 */
import {
  gatheringTaskTierMissing,
  readDcScope,
} from '../../../../../systems/gatheringCheckTarget.js';
import { d100NeverGranted } from '../../../../../systems/gatheringD100Odds.js';
import { gatheringRoutedTiers } from '../../../../../systems/gatheringRoutedGroups.js';
import { ROUTED_TIER_FINDING } from '../../../../../systems/gatheringRoutedTierErrors.js';
import { resolvesWithoutRoll } from '../../../../../systems/gatheringTaskModes.js';
import { normalizeCheckEvaluation } from '../../../../../systems/normalize/checkEvaluation.js';
import { fill } from '../../../../../utils/fillPlaceholders.js';
import { isPlainObject } from '../../../../../utils/scalars.js';
import { failureSetOfError } from '../../../stores/gatheringResultSetLabel.js';
import { checkOverrideField } from '../component/overridePlayerSees.js';
import { deletedTierRow, taskDifficultySubject } from '../component/taskOverrideCopy.js';

import {
  d100FailureRows,
  failureReadinessCopy,
  HELD_FAILURE_TARGET,
  holdsFailureSet,
} from './gatheringFailureReadiness.js';
import { gatheringRollRows, rollCopy } from './gatheringRollReadiness.js';
import { routedEmptyAssignments, routedTierProblems } from './gatheringRoutedResultsModel.js';
import { biomeTermCopy, biomeTermRows } from './gatheringTaskBiomeTerms.js';
import { currencyCopy, currencyRows } from './gatheringTaskCurrencyRows.js';
import { readTaskDuration } from './gatheringTaskDurationModel.js';
import { FAILURE_TAB, TASK_TABS, taskTabFor } from './gatheringTaskTabs.js';
import {
  incompleteConsumedReferences,
  namesConsumed,
  staleConsumedReferences,
} from './taskConsumedReferences.js';
import { isLegacyDrop } from './taskEditorLookups.js';
import {
  namesTools,
  repeatedToolReferences,
  staleToolReferences,
  switchedOffToolReferences,
} from './taskToolReferences.js';

/** The groups, in the editor's tab order: every tab but Validation, which draws them. */
const GROUPS = [...TASK_TABS.filter((tab) => tab.id !== 'validation'), FAILURE_TAB];

/** The control a failing name row focuses: the Overview name input writes it as a literal. */
export const TASK_NAME_TARGET = 'gathering-task-name';
/** The control a switched-off task's row focuses: the Overview's enabled switch. */
export const TASK_ENABLED_TARGET = 'gathering-task-enabled';
/** The control a missing difficulty tier's row focuses: the Overview's tier select. */
export const TASK_CHECK_TIER_TARGET = 'gathering-task-check-tier';
/** The control a duration row focuses: the Duration card's first unit. */
export const TASK_DURATION_TARGET = 'gathering-task-duration';
/** The control a never-granted row focuses: its first such drop rule's own row. */
export const dropRuleTarget = (id) => `gathering-drop-rule-${id}`;

/** The modes whose check reads a task's difficulty tier. */
const TIER_MODES = new Set(['routed', 'simple']);

const RESULT_MODES = new Set(['d100', 'routed', 'progressive']);

function hasRepeatedComponent(dropRows) {
  const ids = dropRows.map((row) => row?.componentId).filter(Boolean);
  return new Set(ids).size < ids.length;
}

/**
 * A store message as a row detail: the store leads with `Task "<id>"`, an internal id that tells the
 * author nothing on the task's own screen, so it is dropped and the sentence re-capitalised. The
 * store's own text is untouched, because other consumers and tests pin it.
 */
export function rowDetailOf(message) {
  const stripped = String(message ?? '').replace(/^Task "[^"]*" +/, '');
  return stripped === message ? stripped : stripped.charAt(0).toUpperCase() + stripped.slice(1);
}

/** The tab a failing row routes to, `{ id, labelKey, label, icon }`, or null. */
export function gatheringTaskIssueTab(id) {
  return GROUPS.find((group) => group.id === id) ?? null;
}

function messages(list) {
  return (Array.isArray(list) ? list : [])
    .map((entry) => String(entry ?? '').trim())
    .filter(Boolean);
}

/**
 * Whether the task's difficulty card draws its tier select: a check is there to pick from, it
 * grades against a target (not fixed bands), and it holds a tier or the task still names one.
 */
export function drawsTaskTierSelect(checkConfig, task) {
  if (!checkConfig || checkConfig.type === 'fixed') return false;
  return (
    (Array.isArray(checkConfig.tiers) && checkConfig.tiers.length > 0) || Boolean(task?.checkTierId)
  );
}

const OWN_DIFFICULTY_FIELDS = Object.freeze([
  'dcOverride',
  'adjustmentOverride',
  'successesOverride',
]);

/**
 * Whether the task's difficulty card is drawn: wherever the check reads each task's own difficulty,
 * and under fixed bands or one DC for every attempt only while the task stores a value it ignores.
 */
export function drawsTaskDifficulty(checkConfig, task) {
  if (!checkConfig || (checkConfig.type !== 'fixed' && readDcScope(checkConfig) === 'task')) {
    return true;
  }
  return Boolean(task?.checkTierId) || OWN_DIFFICULTY_FIELDS.some((field) => task?.[field] != null);
}

/**
 * The Overview row for a task that names a difficulty tier its mode's check reads, drawn only
 * beside the select it points at. A deleted tier's row says what the task reads in its place.
 */
function checkTierRow(task, mode, checkConfig) {
  if (!task?.checkTierId || !TIER_MODES.has(mode) || !drawsTaskTierSelect(checkConfig, task)) {
    return [];
  }
  if (readDcScope(checkConfig) === 'system') return [];
  if (!gatheringTaskTierMissing(checkConfig, task)) {
    return [{ id: 'checkTier', group: 'overview', status: 'pass' }];
  }
  const evaluation = normalizeCheckEvaluation(checkConfig.evaluation);
  const subject = taskDifficultySubject(evaluation);
  const own = task[checkOverrideField(evaluation)] != null;
  return [{ id: 'checkTier', group: 'overview', status: 'warn', subject, own }];
}

/**
 * The Overview rows for the task's Tools: one warning per reference the library no longer holds or
 * has switched off and per Tool two requirements name, each addressed to its row, else one passing
 * row if it names any.
 */
function toolRows(task, toolLibrary) {
  const stale = staleToolReferences(task, toolLibrary).map(({ target }, index) => ({
    id: `toolStale-${index + 1}`,
    copy: 'toolStale',
    focusTarget: target,
  }));
  const off = switchedOffToolReferences(task, toolLibrary).map(({ target }, index) => ({
    id: `toolOff-${index + 1}`,
    copy: 'toolOff',
    focusTarget: target,
  }));
  const repeated = repeatedToolReferences(task).map(({ toolId, target }) => ({
    id: `toolRepeated-${toolId}`,
    copy: 'toolRepeated',
    focusTarget: target,
  }));
  const failing = [...stale, ...off, ...repeated].map((row) => ({
    ...row,
    group: 'overview',
    status: 'warn',
  }));
  if (failing.length > 0) return failing;
  return namesTools(task) ? [{ id: 'tools', group: 'overview', status: 'pass' }] : [];
}

/**
 * The Overview rows for what the task consumes: one warning per stored group a save would trim and,
 * with the catalogue the card reads, per component or essence it no longer holds, each addressed to
 * its group, else one passing row if a save keeps any.
 */
function consumedRows(task, catalogue) {
  const incomplete = incompleteConsumedReferences(task).map(({ target }, index) => ({
    id: `consumedIncomplete-${index + 1}`,
    copy: 'consumedIncomplete',
    focusTarget: target,
  }));
  const stale = (catalogue ? staleConsumedReferences(task, catalogue) : []).map(
    ({ target }, index) => ({
      id: `consumedStale-${index + 1}`,
      copy: 'consumedStale',
      focusTarget: target,
    })
  );
  const failing = [...incomplete, ...stale].map((row) => ({
    ...row,
    group: 'overview',
    status: 'warn',
  }));
  if (failing.length > 0) return failing;
  return catalogue && namesConsumed(task)
    ? [{ id: 'consumed', group: 'overview', status: 'pass' }]
    : [];
}

// The store's errors about results. An error in a Failure set lands on that set.
function resultErrorRows(task, resultErrors) {
  return resultErrors.map((message, index) => {
    const setId = failureSetOfError(message, task?.resultGroups);
    return {
      id: `result-${index + 1}`,
      group: 'results',
      status: 'block',
      message,
      ...(setId && { setId }),
    };
  });
}

// A success outcome assigned to no set, or an outcome assigned to several, is refused in play, so
// it blocks Save; a failing outcome assigned to none awards nothing, and one with no name warns, as
// does a success outcome whose set holds no results, naming the outcome and the set.
function routedAssignRows(task, gatheringCheck, text) {
  const tiers = gatheringRoutedTiers(gatheringCheck);
  if (tiers.length === 0) return [];
  const { unassigned, shared, unnamed } = routedTierProblems(tiers, task?.resultGroups);
  const sets = (task?.resultGroups ?? []).filter((group) => group?.role !== 'failure');
  const names = (list) => list.map((tier) => tier.label).join(', ');
  const row = (id, status, extra = {}) => ({ id, group: 'results', status, ...extra });
  return [
    unassigned.length > 0
      ? row('routedAssigned', 'block', { names: names(unassigned) })
      : row('routedAssigned', 'pass'),
    ...(shared.length > 0 ? [row('routedShared', 'block', { names: names(shared) })] : []),
    ...(unnamed.length > 0 ? [row('routedUnnamed', 'warn')] : []),
    ...routedEmptyAssignments(tiers, sets, text).map((found) => row('routedEmpty', 'warn', found)),
  ];
}

// Only a failing row: a rule the Rewards rule never keeps whenever it hits.
function neverGrantedRow(task, gatheringCheck, rules) {
  const system = { gatheringCraftingCheck: gatheringCheck };
  const ruleIds = d100NeverGranted(task, { system, rules });
  if (ruleIds.length === 0) return [];
  return [{ id: 'neverGranted', group: 'results', status: 'warn', ruleIds }];
}

// Only a failing row: a rule that names a Foundry item by uuid rather than a component.
const legacyItemRow = (dropRows) =>
  dropRows.some(isLegacyDrop) ? [{ id: 'legacyItem', group: 'results', status: 'warn' }] : [];

/**
 * The rows, string-free: `{ id, group, status, message? }`. The store's `nameErrors` and
 * `durationErrors` are Overview rows, and every other error in `errors` is a Results row. A check that does not apply is
 * dropped. `switchedOff` adds the Overview warning for a task a mode conversion switched off, and
 * `checkConfig`, the mode's check, the Overview row for the task's difficulty tier. A d100 task
 * holding a Failure set gets a passing row that says whether, under `failureResults`, the
 * system's results-on-failure switch, a failed attempt awards it. A d100 task whose Rewards rule
 * never keeps a rule, under `gatheringCheck`'s failure rule, warns with those rules' ids.
 * `currency`, the system's `{ enabled, units }`, warns on each currency row no attempt can credit.
 * `events`, the system's events, lets a tie naming a deleted event warn.
 */
export function gatheringTaskReadiness({
  task = null,
  mode = 'd100',
  validation = null,
  routedOutcomeTiers = [],
  rewardRules = null,
  switchedOff = false,
  checkConfig = null,
  toolLibrary = null,
  failureResults = true,
  consumedCatalogue = null,
  gatheringCheck = null,
  currency = null,
  text = (key, fallback) => fallback,
  events,
} = {}) {
  const nameErrors = messages(validation?.nameErrors);
  const nameError = nameErrors[0] ?? null;
  const durationErrors = messages(validation?.durationErrors);
  const overviewErrors = [...nameErrors, ...durationErrors];
  // A Routed outcome Save refuses is drawn as its own row, naming the outcomes, not as a message.
  const drawsRoutedRows = mode === 'routed' && gatheringRoutedTiers(gatheringCheck).length > 0;
  // A roll left blank is drawn on its rule or set, as its own row, not as the store's sentence.
  const rollRows = gatheringRollRows(task, text, dropRuleTarget);
  const drawn = new Set([...overviewErrors, ...rollRows.map((row) => row.message)]);
  const resultErrors = messages(validation?.errors).filter(
    (error) => !drawn.has(error) && !(drawsRoutedRows && ROUTED_TIER_FINDING.test(error))
  );
  const dropRows = Array.isArray(task?.dropRows) ? task.dropRows : [];

  const rows = [
    nameError
      ? { id: 'name', group: 'overview', status: 'block', message: nameError }
      : { id: 'name', group: 'overview', status: 'pass' },
    ...resultErrorRows(task, resultErrors),
    ...rollRows,
  ];
  if (switchedOff) rows.push({ id: 'switchedOff', group: 'overview', status: 'warn' });
  rows.push(...checkTierRow(task, mode, checkConfig), ...biomeTermRows(task, mode, checkConfig));
  // Only a stored duration is read: the store's duration error blocks Save, and a value the
  // engine reads other than it is stored warns.
  if (durationErrors.length > 0) {
    rows.push({ id: 'duration', group: 'overview', status: 'block', message: durationErrors[0] });
  } else if (isPlainObject(task?.timeRequirement)) {
    const exact = readTaskDuration(task.timeRequirement).exact;
    rows.push({ id: 'duration', group: 'overview', status: exact ? 'pass' : 'warn' });
  }
  // Without the library the editor reads, no reference can be judged.
  if (Array.isArray(toolLibrary)) rows.push(...toolRows(task, toolLibrary));
  rows.push(...consumedRows(task, consumedCatalogue));
  if (
    resultErrors.length + rollRows.length === 0 &&
    (RESULT_MODES.has(mode) || resolvesWithoutRoll(mode))
  ) {
    rows.push({ id: 'results', group: 'results', status: 'pass' });
  }
  if (mode === 'routed') {
    const tiers = Array.isArray(routedOutcomeTiers) ? routedOutcomeTiers : [];
    rows.push(
      { id: 'routedTiers', group: 'results', status: tiers.length > 0 ? 'pass' : 'warn' },
      ...routedAssignRows(task, gatheringCheck, text)
    );
  }
  if (mode === 'd100' && rewardRules?.rewardSelectionMode !== 'allDrops') {
    rows.push({
      id: 'rewardRule',
      group: 'results',
      status: hasRepeatedComponent(dropRows) ? 'warn' : 'pass',
    });
  }
  if (mode === 'd100') rows.push(...neverGrantedRow(task, gatheringCheck, rewardRules));
  if (mode === 'd100') rows.push(...legacyItemRow(dropRows));
  rows.push(...currencyRows(task, mode, { currency, failureResults, gatheringCheck }, text));
  // A Simple task reads its Failure set only with the check on, so the row needs that too.
  const simpleChecked = mode === 'simple' && gatheringCheck?.enabled === true;
  if ((mode === 'd100' || simpleChecked) && holdsFailureSet(task)) {
    rows.push({
      id: failureResults ? 'failureSet' : 'failureSetOff',
      group: 'results',
      status: 'pass',
      setId: task.resultGroups.find((group) => group?.role === 'failure').id ?? '',
    });
  }
  const failureRows = d100FailureRows(rows, { task, mode, gatheringCheck, rewardRules, events });
  return {
    rows: failureRows,
    counts: {
      passing: failureRows.filter((row) => row.status === 'pass').length,
      warnings: failureRows.filter((row) => row.status === 'warn').length,
      blocking: failureRows.filter((row) => row.status === 'block').length,
    },
  };
}

/** The d100 drop rule rows' titles; a never-granted row's sentence names its rules. */
function dropRuleCopy(text) {
  return {
    neverGranted: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.NeverGranted',
        'Every drop rule can be granted'
      ),
      '',
    ],
    legacyItem: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.LegacyItem',
        'Every drop rule names a component'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.LegacyItemDetail',
        'A drop rule names a Foundry item from before components. Pick a component for it.'
      ),
    ],
  };
}

/** The Routed assignment rows' title pairs; a blocking row's detail names its outcomes. */
function routedCopy(text) {
  return {
    routedAssigned: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.RoutedAssignedPass',
        'Every success outcome is assigned to a result set'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.RoutedAssignedFail',
        'A success outcome is assigned to no result set'
      ),
    ],
    routedShared: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.RoutedSharedPass',
        'Each outcome is assigned to one result set'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.RoutedSharedFail',
        'An outcome is assigned to several result sets'
      ),
    ],
    routedUnnamed: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.RoutedUnnamedPass',
        'Every check outcome has a name'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.RoutedUnnamedFail',
        'An outcome has no name, so it cannot be assigned and a roll on it awards nothing. Name it on the gathering check.'
      ),
    ],
    routedEmpty: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.RoutedEmptyPass',
        'A success outcome awards nothing'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.RoutedEmptyFail',
        'The outcome {outcome} is assigned to the set {set}, which holds no results, so a roll on it awards nothing. Add a result to that set, or assign the outcome to another set.'
      ),
    ],
  };
}

/** A blocking Routed row's detail: the outcomes it names, and what to do. */
function routedDetail(row, text) {
  const template =
    row.id === 'routedShared'
      ? text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Validation.RoutedSharedDetail',
          'A roll on {names} is refused in play. Assign each to one result set only.'
        )
      : text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Validation.RoutedAssignedDetail',
          'A roll on {names} is refused in play. Assign each to a result set.'
        );
  return fill(template, { names: row.names });
}

/** The required-tool rows' title and detail pairs. */
function toolCopy(text) {
  return {
    tools: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ToolsPass',
        'Each required tool is in this system, once'
      ),
      '',
    ],
    toolStale: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ToolStale',
        'A required tool is missing'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ToolStaleDetail',
        'A required tool is no longer in this system. Remove it or pick another tool.'
      ),
    ],
    toolOff: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ToolOff',
        'A required tool is switched off'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ToolOffDetail',
        "Players can't use it until you switch it on in Tool Rules or pick another tool."
      ),
    ],
    toolRepeated: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ToolRepeated',
        'A tool is asked for twice'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ToolRepeatedDetail',
        'Two requirements name the same tool. When an attempt uses it for both, it is worn once.'
      ),
    ],
  };
}

/** The consumed rows' title and detail pairs. */
function consumedCopy(text) {
  return {
    consumed: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ConsumedPass',
        'Everything it consumes is in this system'
      ),
      '',
    ],
    consumedIncomplete: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ConsumedIncomplete',
        'A consumed requirement is incomplete'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ConsumedIncompleteDetail',
        'A row names nothing to consume, or counts below one, so saving drops it. Fix it or remove it.'
      ),
    ],
    consumedStale: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ConsumedStale',
        'A consumed requirement is missing'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ConsumedStaleDetail',
        'A component or essence it consumes is no longer in this system. Remove it or pick another.'
      ),
    ],
  };
}

/** The one copy map: each row's title in its passing and its failing branch. */
function copyFor(text, mode) {
  const dropRules = mode === 'd100';
  return {
    name: [
      text('FABRICATE.Admin.Manager.Environment.Tasks.Validation.NamePass', 'It has a name'),
      text('FABRICATE.Admin.Manager.Environment.Tasks.Validation.NameFail', 'It needs a name'),
    ],
    results: [
      dropRules
        ? text(
            'FABRICATE.Admin.Manager.Environment.Tasks.Validation.DropRulesPass',
            'Every drop rule is complete'
          )
        : text(
            'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ResultSetsPass',
            'Every result set is complete'
          ),
      dropRules
        ? text(
            'FABRICATE.Admin.Manager.Environment.Tasks.Validation.DropRuleFail',
            'A drop rule is incomplete'
          )
        : text(
            'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ResultSetFail',
            'The result sets are incomplete'
          ),
    ],
    ...rollCopy(text),
    routedTiers: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.RoutedTiersPass',
        'The gathering check defines its outcomes'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.NoRoutedTiers',
        'Define the gathering check’s outcomes before assigning them to result sets.'
      ),
    ],
    ...routedCopy(text),
    switchedOff: [
      text(
        'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.ValidationTitle',
        'It was switched off by a mode change'
      ),
      text(
        'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.ValidationDetail',
        'Switch it on in Task identity once its saved results fit this system’s mode.'
      ),
    ],
    // A deleted tier's sentence names what the task reads instead: see `gatheringTaskValidation`.
    checkTier: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.CheckTierPass',
        'Its difficulty tier exists'
      ),
      '',
    ],
    duration: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.DurationPass',
        'Its duration is stored as the editor writes it'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.DurationOdd',
        'Its duration was stored outside the editor. The Duration card says what players wait.'
      ),
    ],
    ...toolCopy(text),
    ...dropRuleCopy(text),
    ...failureReadinessCopy(text),
    failureSet: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.FailureSetAwarded',
        'A failed attempt awards its Failure set'
      ),
      '',
    ],
    failureSetOff: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.FailureSetUnread',
        'Its Failure set awards nothing while results on failure are off'
      ),
      '',
    ],
    ...consumedCopy(text),
    ...currencyCopy(text),
    ...biomeTermCopy(text),
    rewardRule: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.RewardRulePass',
        'Each component has one drop row'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.RewardRuleNotice',
        'Multiple drop rows use this component. Current drop rules may award only one matching row.'
      ),
    ],
  };
}

/** The Results notice's title: how many Results rows block save, named award steps in Progressive. */
function blockingNoticeTitle(text, count, mode) {
  if (mode === 'progressive') {
    return count === 1
      ? text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.ValidationBlocksSaveStepOne',
          '1 award step issue blocks save'
        )
      : text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.ValidationBlocksSaveSteps',
          '{count} award step issues block save'
        ).replace('{count}', String(count));
  }
  return count === 1
    ? text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.ValidationBlocksSaveOne',
        '1 result issue blocks save'
      )
    : text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.ValidationBlocksSave',
        '{count} result issues block save'
      ).replace('{count}', String(count));
}

const SUMMARY_ICONS = {
  pass: 'fas fa-circle-check',
  warn: 'fas fa-triangle-exclamation',
  block: 'fas fa-circle-xmark',
};

/** The verdict, in Save's words: a gathering task is gated by Save, not by an enable switch. */
function summaryFor(text, counts) {
  if (counts.blocking > 0) {
    return {
      status: 'block',
      icon: SUMMARY_ICONS.block,
      title: text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.SummaryBlocked',
        'Cannot be saved'
      ),
      sub: text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.SummaryBlockedSub',
        'Clear every blocking issue before this task can be saved.'
      ),
    };
  }
  if (counts.warnings > 0) {
    return {
      status: 'warn',
      icon: SUMMARY_ICONS.warn,
      title: text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.SummaryWarnings',
        'Saves with warnings'
      ),
      sub: text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.SummaryWarningsSub',
        'It saves — review the warnings when you can.'
      ),
    };
  }
  return {
    status: 'pass',
    icon: SUMMARY_ICONS.pass,
    title: text('FABRICATE.Admin.Manager.Validation.SummaryAllClear', 'All clear'),
    sub: text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Validation.SummaryAllClearSub',
      'Every check passes. Ready to save.'
    ),
  };
}

/** A failing row's address. A passing row draws no View, but a Failure set row lands on its set. */
function addressOf(row) {
  if (row.rowTarget) {
    return { target: row.group === 'failure' ? 'failure' : 'results', focusTarget: row.rowTarget };
  }
  if (row.ruleIds) return { target: 'results', focusTarget: dropRuleTarget(row.ruleIds[0]) };
  if (row.setId) return { target: row.group, focusTarget: `result-group-${row.setId}` };
  if (row.status === 'pass') return {};
  if (row.target) return { target: row.target, focusTarget: row.focusTarget };
  if (row.id === 'switchedOff') return { target: 'overview', focusTarget: TASK_ENABLED_TARGET };
  if (row.id === 'checkTier') return { target: 'overview', focusTarget: TASK_CHECK_TIER_TARGET };
  if (row.id === 'duration') return { target: 'overview', focusTarget: TASK_DURATION_TARGET };
  if (row.focusTarget) return { target: 'overview', focusTarget: row.focusTarget };
  return row.id === 'name'
    ? { target: 'overview', focusTarget: TASK_NAME_TARGET }
    : { target: 'results' };
}

/** A row's failing title; a duration players cannot start blocks under its own words. */
function failOf(row, rowFail, text) {
  if (row.id !== 'duration' || row.status !== 'block') return rowFail;
  return text(
    'FABRICATE.Admin.Manager.Environment.Tasks.Validation.DurationUnusable',
    'Its duration is invalid, so no player can start it'
  );
}

/** The never-granted sentence: the one rule by name, or how many rules. */
function neverGrantedDetail(row, context, text) {
  const ids = row.ruleIds;
  if (ids.length > 1) {
    return fill(
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.NeverGrantedSeveral',
        '{count} drop rules are never granted at their set chances: whenever one hits, the Rewards rule keeps another rule. Move them higher, or change their chances.'
      ),
      { count: ids.length }
    );
  }
  const row0 = (context?.task?.dropRows ?? []).find((drop) => drop?.id === ids[0]);
  const name =
    (context?.managedItemOptions ?? []).find((option) => option.id === row0?.componentId)?.name ||
    row0?.name ||
    ids[0];
  return fill(
    text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Validation.NeverGrantedOne',
      '{name} is never granted at its set chance: whenever it hits, the Rewards rule keeps another rule. Move it higher, or change its chance.'
    ),
    { name }
  );
}

function detailOf(row, fail) {
  if (row.status !== 'warn') {
    return row.status === 'block' && row.group !== 'overview' ? rowDetailOf(row.message) : '';
  }
  return row.setName ? fill(fail, { set: row.setName, outcome: row.outcome ?? '' }) : fail;
}

/**
 * Everything the editor draws from one readiness: the surface's counts, grouped rows and verdict,
 * the Validation tab's marks, and the Results notices — the blocking count and the warning rows.
 */
export function gatheringTaskValidation(context, text) {
  const { rows, counts } = gatheringTaskReadiness({ ...context, text });
  const copy = copyFor(text, context?.mode);
  const presented = rows.map((row) => {
    const [pass, rowFail] = copy[row.copy ?? (row.id.startsWith('result-') ? 'results' : row.id)];
    const fail = row.subject
      ? deletedTierRow(row.subject, row.own, text)
      : failOf(row, rowFail, text);
    return {
      id: row.id,
      group: row.group,
      status: row.status,
      // A warning is titled by its check name (the passing copy), with its sentence as the detail.
      title: row.status === 'block' ? fail : pass,
      detail: row.ruleIds
        ? neverGrantedDetail(row, context, text)
        : row.names
          ? routedDetail(row, text)
          : detailOf(row, fail),
      ...addressOf(row),
    };
  });
  const blockingIn = (group) =>
    presented.filter((row) => row.group === group && row.status === 'block').length;
  const resultsBlocking = blockingIn('results');
  const failureBlocking = blockingIn('failure');
  return {
    counts,
    summary: summaryFor(text, counts),
    groups: GROUPS.map((tab) => taskTabFor(tab, context?.mode))
      .map((group) => ({
        id: group.id,
        label: text(group.labelKey, group.label),
        icon: group.icon,
        rows: presented.filter((row) => row.group === group.id),
      }))
      .filter((group) => group.rows.length > 0),
    marks: [
      counts.blocking > 0 && { label: String(counts.blocking), tone: 'danger' },
      counts.warnings > 0 && { label: String(counts.warnings), tone: 'warning' },
    ].filter(Boolean),
    blockingNotice:
      resultsBlocking > 0 ? blockingNoticeTitle(text, resultsBlocking, context?.mode) : '',
    failureBlockingNotice:
      failureBlocking > 0 ? blockingNoticeTitle(text, failureBlocking, 'failure') : '',
    // The Results notice reads the sentence: its title is the warning's detail. A held Failure
    // set's row is told by its notice instead, as `heldBlock`, why no attempt can start.
    warnings: presented
      .filter((row) => row.status === 'warn' && row.group === 'results')
      .filter((row) => row.focusTarget !== HELD_FAILURE_TARGET)
      .map((row) => ({ ...row, title: row.detail })),
    heldBlock: rows.find((row) => row.heldWhy)?.heldWhy ?? '',
  };
}
