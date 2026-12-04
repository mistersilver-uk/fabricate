/**
 * The data one Iterative Attempt reads, gathered once: the system's counters and actions, the
 * recipe's Counter Instances, and one step's configuration and result groups. Everything here is
 * a pure function over that data and never mutates it.
 */
import { iterativeStepsOf } from '../../models/iterativeStepConfig.js';
import { arrayOrEmpty, isPlainObject } from '../../utils/scalars.js';
import { ITERATIVE_LIBRARY_VERSION } from '../normalize/iterativeLibrary.js';

const finiteOrNull = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/**
 * The bounds a counter is held to: `global` uses the counter's own, `perRecipe` uses the Counter
 * Instance's over the counter's, and `none` is unbounded. An unbounded side is `null`.
 * @returns {{ min: number | null, max: number | null }}
 */
export function effectiveBounds(counterId, library) {
  const counter = arrayOrEmpty(library?.counters).find((entry) => entry?.id === counterId);
  const instance = arrayOrEmpty(library?.instances).find((entry) => entry?.counterId === counterId);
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
 * non-array is kept so phase 1 can refuse it; `circumstances` is the system's block, or `null`.
 */
export function buildAttemptLibrary(systemIterative, recipeLike, stepIndex = 0) {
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
export function iterativeLabels(library) {
  const labelled = (entries) =>
    arrayOrEmpty(entries).map((entry) => ({ id: entry?.id, label: entry?.label }));
  return {
    counters: labelled(library?.counters),
    actions: labelled(library?.actions),
    circumstances: labelled(library?.circumstances?.list),
  };
}

/** Each Recipe Value's number at this step: the step's own value, else the value's default. */
function recipeValueRoots(library) {
  const stepValues = new Map(
    arrayOrEmpty(library?.step?.values).map((entry) => [entry?.recipeValueId, entry?.value])
  );
  return new Map(
    arrayOrEmpty(library?.recipeValues).map((entry) => [
      entry?.id,
      stepValues.has(entry?.id) ? stepValues.get(entry?.id) : entry?.defaultValue,
    ])
  );
}

/** Every library status's stacks: its held stacks while active, 0 otherwise. */
const statusRoots = (library, statuses) =>
  new Map(
    arrayOrEmpty(library?.statuses).map((entry) => [
      entry?.id,
      statuses?.get(entry?.id)?.stacks ?? 0,
    ])
  );

/** 1 for `circumstanceId` and 0 for every other listed circumstance, on or off. */
const circumstanceRoots = (library, circumstanceId) =>
  new Map(
    arrayOrEmpty(library?.circumstances?.list).map((entry) => [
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
  library,
  { counters, sessionCount, checkValue, statuses, circumstanceId }
) {
  const instances = arrayOrEmpty(library?.instances);
  const side = (name) =>
    new Map(
      instances.flatMap(({ counterId }) => {
        const bound = effectiveBounds(counterId, library)[name];
        return bound === null ? [] : [[counterId, bound]];
      })
    );
  const targets = instances.filter((entry) => Number.isFinite(entry?.target));
  return {
    counters,
    min: side('min'),
    max: side('max'),
    target: new Map(targets.map((entry) => [entry.counterId, entry.target])),
    recipe: recipeValueRoots(library),
    statuses: statusRoots(library, statuses),
    circumstance: circumstanceRoots(library, circumstanceId ?? null),
    sessionCount,
    checkValue,
  };
}

/** The roots an expression reads over rule `facts`; `checkValue` is the check's value, `null` for none. */
export const rootsFor = (library, facts, checkValue = null) =>
  expressionRoots(library, {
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
