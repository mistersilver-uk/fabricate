/**
 * A recipe's iterative configuration: `Recipe.iterative = { counters, step?, prerequisiteIds?, actionDifficulty? }`,
 * `Step.iterative` and `ResultGroup.producedWhen` (`data-models` Recipe 19, Step 4). Each is absent
 * unless authored, and each record is rebuilt with a fixed key set.
 */
import {
  prerequisiteIdsEntry,
  stepValuesEntry,
} from '../systems/normalize/iterativeAdjustments.js';
import { normalizeDifficulty } from '../systems/normalize/iterativeCheck.js';
import { normalizeCounterRuleList } from '../systems/normalize/iterativeCounterRule.js';
import {
  enumOrDefault,
  isIterativeId,
  iterativeNumber,
  keepKnownKeys,
  normalizeAmount,
  optionalNumber,
  uniqueIdentified,
} from '../systems/normalize/iterativeRecord.js';
import {
  arrayOrEmpty,
  cloneJson,
  isPlainObject,
  stringOnlyIdList,
  trimString,
} from '../utils/scalars.js';

export const STEP_ACTION_MODES = Object.freeze(['all', 'only']);

const COUNTER_INSTANCE_NUMBER_KEYS = Object.freeze([
  'start',
  'startFormula',
  'min',
  'max',
  'target',
]);
export const PRODUCED_WHEN_ENDS = Object.freeze(['success', 'failure']);
export const REST_TIME_UNITS = Object.freeze(['years', 'months', 'days', 'hours', 'minutes']);

/**
 * `{ startFormula }` for an authored expression, `{ startFormula: null }` for a present one that is
 * not an expression (a persisted `null` included), and `{}` for an absent or empty one.
 */
function startFormulaEntry(value) {
  if (value === undefined) return {};
  const startFormula = value === null ? null : normalizeAmount(value);
  return startFormula === '' ? {} : { startFormula };
}

/** An instance's `startFormula` replaces `start` when present. */
function normalizeCounterInstance(raw) {
  return {
    counterId: raw.counterId,
    start: raw.start === undefined ? 0 : iterativeNumber(raw.start),
    ...startFormulaEntry(raw.startFormula),
    ...optionalNumber('min', raw.min),
    ...optionalNumber('max', raw.max),
    ...optionalNumber('target', raw.target),
    visible: raw.visible !== false,
  };
}

/** `true` for a present id list that is not an array or holds an entry that is not an id. */
export function stepIdListFault(value) {
  if (value == null) return false;
  return !Array.isArray(value) || !value.every(isIterativeId);
}

/** `null` for a step allow-list that parses, else `'list'`, `'mode'` or `idsKey`. */
export function stepAllowListFault(list, idsKey) {
  if (!isPlainObject(list)) return 'list';
  if (!STEP_ACTION_MODES.includes(list.mode)) return 'mode';
  return stepIdListFault(list[idsKey]) ? idsKey : null;
}

/** The Counter Rule sources that never decide an outcome: the session count and the previous action. */
const NON_OUTCOME_SOURCES = Object.freeze(['sessionCount', 'previousAction']);

/** Whether no rule of a step's success or failure list reads the session count or the previous action. */
const decidesOutcome = (rules) =>
  arrayOrEmpty(rules).every((rule) => !NON_OUTCOME_SOURCES.includes(rule?.source));

/** The well-formed sources that are not counters; a rule of one of them cannot route a result set. */
const NON_COUNTER_SOURCES = Object.freeze([...NON_OUTCOME_SOURCES, 'status', 'circumstance']);

/** Whether no rule names a non-counter source: only counters decide which result set is produced. */
const readsOnlyCounters = (rules) =>
  arrayOrEmpty(rules).every((rule) => !NON_COUNTER_SOURCES.includes(rule?.source));

/** `null` for a step whose `actions`, counter id lists and outcome rules parse, else `'actions'`, `'hiddenCounterIds'`, `'lockedCounterIds'`, `'success'` or `'failure'` (a rule reading the session count or the previous action). */
export function stepConfigFault(config) {
  if (stepAllowListFault(config?.actions, 'actionIds')) return 'actions';
  const rulesFault = ['success', 'failure'].find((key) => !decidesOutcome(config?.[key]));
  if (rulesFault) return rulesFault;
  return (
    ['hiddenCounterIds', 'lockedCounterIds'].find((key) => stepIdListFault(config?.[key])) ?? null
  );
}

/** `null` for a Counter Instance with no `null` number, else the first such key. */
export function counterInstanceNumberFault(instance) {
  return COUNTER_INSTANCE_NUMBER_KEYS.find((key) => instance?.[key] === null) ?? null;
}

/** A list that does not parse is kept as authored, so it still blocks; an absent one is `[]`. */
const stepIdList = (value) => (stepIdListFault(value) ? cloneJson(value) : stringOnlyIdList(value));

/** A present `actions` that is not an object is kept as authored, so it still blocks. */
function stepActions(raw) {
  if (raw != null && !isPlainObject(raw)) return cloneJson(raw);
  const actions = raw ?? {};
  return {
    mode: enumOrDefault(actions.mode, 'all'),
    actionIds: stepIdList(actions.actionIds),
  };
}

/**
 * `{ circumstances: { mode, circumstanceIds } }` when authored, else `{}`, so an untouched step
 * stays byte-identical and reads `{ mode: 'all' }`. A present non-object is kept as authored.
 */
function stepCircumstancesEntry(raw) {
  if (raw == null) return {};
  if (!isPlainObject(raw)) return { circumstances: cloneJson(raw) };
  return {
    circumstances: {
      mode: enumOrDefault(raw.mode, 'all'),
      circumstanceIds: stepIdList(raw.circumstanceIds),
    },
  };
}

const restUnit = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.trunc(number) : 0;
};

/**
 * `{ rest }`, the step's Post-goal Rest, coerced: each time unit a non-negative integer and the
 * copy trimmed. A malformed rest can only lose a wait, so a non-object one, or one whose units sum
 * to zero, emits `{}`.
 */
function restEntry(raw) {
  if (!isPlainObject(raw)) return {};
  const time = Object.fromEntries(
    REST_TIME_UNITS.map((unit) => [unit, restUnit(raw.time?.[unit])])
  );
  if (Object.values(time).every((value) => value === 0)) return {};
  return {
    rest: { time, label: trimString(raw.label), description: trimString(raw.description) },
  };
}

/**
 * `{ actions: { mode, actionIds }, hiddenCounterIds, lockedCounterIds, success, failure, rest?,
 * values?, circumstances? }`, or `null`.
 */
export function normalizeStepIterative(raw) {
  if (!isPlainObject(raw)) return null;
  return {
    actions: stepActions(raw.actions),
    hiddenCounterIds: stepIdList(raw.hiddenCounterIds),
    lockedCounterIds: stepIdList(raw.lockedCounterIds),
    success: normalizeCounterRuleList(raw.success),
    failure: normalizeCounterRuleList(raw.failure),
    ...restEntry(raw.rest),
    ...stepValuesEntry(raw.values),
    ...stepCircumstancesEntry(raw.circumstances),
  };
}

/**
 * `{ actionDifficulty }`, one recipe override per action in authored order, an entry with no
 * `actionId` or a repeated one dropped; an entry's empty `difficulty` forces the check's default.
 * A present non-array is kept as authored, and an empty list emits `{}`.
 */
function actionDifficultyEntry(raw) {
  if (raw == null) return {};
  if (!Array.isArray(raw)) return { actionDifficulty: cloneJson(raw) };
  const actionDifficulty = uniqueIdentified(raw, 'actionId').map((entry) => ({
    actionId: entry.actionId,
    difficulty: normalizeDifficulty(entry.difficulty ?? {}),
  }));
  return actionDifficulty.length > 0 ? { actionDifficulty } : {};
}

/**
 * `{ counters, step?, prerequisiteIds?, actionDifficulty? }`, or `null`; `step` is dropped on a recipe
 * with explicit steps.
 */
export function normalizeRecipeIterative(raw, { hasSteps = false } = {}) {
  if (!isPlainObject(raw)) return null;
  const step = hasSteps ? null : normalizeStepIterative(raw.step);
  return {
    counters: uniqueIdentified(raw.counters, 'counterId').map(normalizeCounterInstance),
    ...(step && { step }),
    ...prerequisiteIdsEntry(raw.prerequisiteIds),
    ...actionDifficultyEntry(raw.actionDifficulty),
  };
}

/** Whether the step at `stepIndex` of `stepCount` needs a result set: every step but a non-final iterative one. */
export function resultGroupRequired(stepIndex, stepCount, iterative = false) {
  return !iterative || stepIndex >= stepCount - 1;
}

/**
 * `null` for a well-formed routing line, else `'line'`, `'end'` or `'rules'`. A line is an end and at
 * most ONE counter comparison, absent for any value: only counters decide what a step produces.
 */
export function producedWhenLineFault(line) {
  if (!isPlainObject(line)) return 'line';
  if (!PRODUCED_WHEN_ENDS.includes(line.end)) return 'end';
  if (line.rules === undefined) return null;
  return Array.isArray(line.rules) && line.rules.length <= 1 && readsOnlyCounters(line.rules)
    ? null
    : 'rules';
}

function normalizeProducedWhenLine(raw) {
  if (producedWhenLineFault(raw)) {
    const kept = keepKnownKeys(raw, ['end', 'rules']);
    if (Array.isArray(kept.rules)) kept.rules = normalizeCounterRuleList(raw.rules);
    return kept;
  }
  return { end: raw.end, rules: normalizeCounterRuleList(raw.rules) };
}

/** The routing lines, or `null` when none is authored. */
export function normalizeProducedWhen(raw) {
  const lines = arrayOrEmpty(raw).map(normalizeProducedWhenLine);
  return lines.length > 0 ? lines : null;
}

export function stepIterativeEntry(raw) {
  const iterative = normalizeStepIterative(raw);
  return iterative ? { iterative } : {};
}

export function producedWhenEntry(raw) {
  const producedWhen = normalizeProducedWhen(raw);
  return producedWhen ? { producedWhen } : {};
}

/**
 * @typedef {{ id: string, role?: 'failure', producedWhen?: object[] }} IterativeStepGroup
 * @typedef {{ stepIndex: number, iterative: object | null, resultGroups: IterativeStepGroup[] }}
 *   IterativeStepView `iterative` is the step's `StepIterative`, or `null` when none is authored.
 */

const stepGroups = (groups) =>
  arrayOrEmpty(groups).map((group) => ({
    id: group?.id,
    ...(group?.role === 'failure' && { role: 'failure' }),
    ...(group?.producedWhen && { producedWhen: group.producedWhen }),
  }));

/** Step `stepIndex`'s result groups as authored, names and results included. */
export function authoredStepGroups(recipeLike, stepIndex) {
  const steps = arrayOrEmpty(recipeLike?.steps);
  return arrayOrEmpty(steps.length > 0 ? steps[stepIndex]?.resultGroups : recipeLike?.resultGroups);
}

/** A predicate on the action ids a recipe's steps allow: every one unless each step names its own. */
export function recipeAllowsAction(recipeLike) {
  const configs = iterativeStepsOf(recipeLike).map((view) => view.iterative);
  if (configs.some((config) => config?.actions?.mode !== 'only')) return () => true;
  const named = new Set(configs.flatMap((config) => arrayOrEmpty(config.actions.actionIds)));
  return (actionId) => named.has(actionId);
}

/**
 * One `IterativeStepView` per execution step, for a `Recipe` or its plain JSON alike: each
 * explicit step's own configuration and groups, else the implicit step's `Recipe.iterative.step`
 * with the recipe-level groups.
 * @returns {IterativeStepView[]}
 */
export function iterativeStepsOf(recipeLike) {
  const steps = arrayOrEmpty(recipeLike?.steps);
  if (steps.length === 0) {
    const iterative = recipeLike?.iterative?.step ?? null;
    return [{ stepIndex: 0, iterative, resultGroups: stepGroups(recipeLike?.resultGroups) }];
  }
  return steps.map((step, stepIndex) => ({
    stepIndex,
    iterative: step?.iterative ?? null,
    resultGroups: stepGroups(step?.resultGroups),
  }));
}
