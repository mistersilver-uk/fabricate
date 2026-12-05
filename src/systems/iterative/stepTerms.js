/**
 * Step Terms: the data one Iterative Attempt reads, gathered once: the system's counters and
 * actions, the recipe's Counter Instances, and one step's configuration and result groups.
 * Everything here is a pure function over that data and never mutates it.
 */
import { iterativeStepsOf } from '../../models/iterativeStepConfig.js';
import { arrayOrEmpty, isPlainObject } from '../../utils/scalars.js';
import { ITERATIVE_LIBRARY_VERSION } from '../normalize/iterativeLibrary.js';

const finiteOrNull = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/**
 * The bounds a counter is held to: `global` uses the counter's own, `perRecipe` uses the Counter
 * Instance's over the counter's, and `none` is unbounded. An unbounded side is `null`. A missing
 * counter is unbounded, and a missing instance leaves a `perRecipe` counter at its own bounds.
 * @returns {{ min: number | null, max: number | null }}
 */
export function effectiveBounds(counter, instance) {
  if (counter?.limit === 'global') {
    return { min: finiteOrNull(counter.min), max: finiteOrNull(counter.max) };
  }
  if (counter?.limit === 'perRecipe') {
    return {
      min: finiteOrNull(instance?.min ?? counter.min),
      max: finiteOrNull(instance?.max ?? counter.max),
    };
  }
  return { min: null, max: null };
}

/** The bounds of `counterId` in `stepTerms`: its first counter and first Counter Instance. */
export function counterBounds(counterId, stepTerms) {
  const counter = arrayOrEmpty(stepTerms?.counters).find((entry) => entry?.id === counterId);
  const instance = arrayOrEmpty(stepTerms?.instances).find(
    (entry) => entry?.counterId === counterId
  );
  return effectiveBounds(counter, instance);
}

/** `value` held to `bounds`; an unbounded side is not applied. */
export function clampToBounds(value, { min, max }) {
  const floored = min === null ? value : Math.max(value, min);
  return max === null ? floored : Math.min(floored, max);
}

/**
 * Gathers one step's data: the system's counters, actions, check switch (`null` for none), Action
 * Adjustments, Recipe Values, Character Prerequisite definitions, statuses, every-session effects
 * and the circumstances block, the recipe's Counter Instances, and the step's index, configuration
 * and result groups, from live or terms-snapshot JSON alike. A step index past the last gives
 * `step: null` and no groups. `statuses` and `everySession` are `[]` when absent, and a present
 * non-array is kept so the `preflight` phase can refuse it; `circumstances` is the system's block, or `null`.
 */
export function buildStepTerms(systemIterative, recipeLike, stepIndex = 0) {
  const view = iterativeStepsOf(recipeLike).find((entry) => entry.stepIndex === stepIndex);
  return {
    version: systemIterative?.version ?? ITERATIVE_LIBRARY_VERSION,
    counters: arrayOrEmpty(systemIterative?.counters),
    actions: arrayOrEmpty(systemIterative?.actions),
    check: systemIterative?.check ?? null,
    actionAdjustments: arrayOrEmpty(systemIterative?.actionAdjustments),
    recipeValues: arrayOrEmpty(systemIterative?.recipeValues),
    prerequisites: arrayOrEmpty(systemIterative?.prerequisites),
    statuses: systemIterative?.statuses ?? [],
    everySession: systemIterative?.everySession ?? [],
    circumstances: systemIterative?.circumstances ?? null,
    instances: arrayOrEmpty(recipeLike?.iterative?.counters),
    stepIndex,
    step: view?.iterative ?? null,
    resultGroups: view?.resultGroups ?? [],
  };
}

/**
 * Every counter, action and circumstance id with its label, for the run to keep when the library
 * later changes.
 */
export function iterativeLabels(stepTerms) {
  const labelled = (entries) =>
    arrayOrEmpty(entries).map((entry) => ({ id: entry?.id, label: entry?.label }));
  return {
    counters: labelled(stepTerms?.counters),
    actions: labelled(stepTerms?.actions),
    circumstances: labelled(stepTerms?.circumstances?.list),
  };
}

/** Each Recipe Value's number at this step: the step's own value, else the value's default. */
function recipeValueRoots(stepTerms) {
  const stepValues = new Map(
    arrayOrEmpty(stepTerms?.step?.values).map((entry) => [entry?.recipeValueId, entry?.value])
  );
  return new Map(
    arrayOrEmpty(stepTerms?.recipeValues).map((entry) => [
      entry?.id,
      stepValues.has(entry?.id) ? stepValues.get(entry?.id) : entry?.defaultValue,
    ])
  );
}

/** Every library status's stacks: its held stacks while active, 0 otherwise. */
const statusRoots = (stepTerms, statuses) =>
  new Map(
    arrayOrEmpty(stepTerms?.statuses).map((entry) => [
      entry?.id,
      statuses?.get(entry?.id)?.stacks ?? 0,
    ])
  );

/** 1 for `circumstanceId` and 0 for every other listed circumstance, on or off. */
const circumstanceRoots = (stepTerms, circumstanceId) =>
  new Map(
    arrayOrEmpty(stepTerms?.circumstances?.list).map((entry) => [
      entry?.id,
      entry?.id === circumstanceId ? 1 : 0,
    ])
  );

/**
 * The roots an expression reads: counter values, effective bounds, targets, recipe values, status
 * stacks, the circumstance in force, session count and check. `statuses` is a fact map; absent,
 * every status reads 0.
 */
export function expressionRoots(
  stepTerms,
  { counters, sessionCount, checkValue, statuses, circumstanceId }
) {
  const instances = arrayOrEmpty(stepTerms?.instances);
  const side = (name) =>
    new Map(
      instances.flatMap(({ counterId }) => {
        const bound = counterBounds(counterId, stepTerms)[name];
        return bound === null ? [] : [[counterId, bound]];
      })
    );
  const targets = instances.filter((entry) => Number.isFinite(entry?.target));
  return {
    counters,
    min: side('min'),
    max: side('max'),
    target: new Map(targets.map((entry) => [entry.counterId, entry.target])),
    recipe: recipeValueRoots(stepTerms),
    statuses: statusRoots(stepTerms, statuses),
    circumstance: circumstanceRoots(stepTerms, circumstanceId ?? null),
    sessionCount,
    checkValue,
  };
}

/** The roots an expression reads over rule `facts`; `checkValue` is the check's value, `null` for none. */
export const rootsFor = (stepTerms, facts, checkValue = null) =>
  expressionRoots(stepTerms, {
    counters: facts.counters,
    sessionCount: facts.sessionCount,
    checkValue,
    statuses: facts.statuses,
    circumstanceId: facts.circumstanceId,
  });

/**
 * The facts a rule reads as the state stood: counter values, active statuses
 * (`{ remaining, stacks }` by status id, in state order), session count, the newest log action and
 * the circumstance in force.
 */
export function stateFacts(state) {
  const rows = (key) => arrayOrEmpty(state?.[key]).filter(isPlainObject);
  return {
    counters: new Map(rows('counters').map((row) => [row.counterId, row.value])),
    statuses: new Map(
      rows('statuses').map(({ statusId, remaining, stacks }) => [statusId, { remaining, stacks }])
    ),
    sessionCount: state?.sessionCount,
    previousActionId: arrayOrEmpty(state?.log).at(-1)?.actionId ?? null,
    circumstanceId: state?.circumstanceId ?? null,
  };
}

/** `all` needs every condition and `any` needs one; no condition at all is unconditional. */
export function combineHolds(combine, conditions) {
  if (conditions.length === 0) return true;
  return combine === 'any' ? conditions.some(Boolean) : conditions.every(Boolean);
}

/** Whether an effect's `when` reads the check: an outcome id, `success` or `value`. */
export const namesCheckFact = (when) =>
  arrayOrEmpty(when?.checkOutcomeIds).length > 0 ||
  typeof when?.success === 'boolean' ||
  when?.value != null;
