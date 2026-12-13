import { holdsUnsettledAwardChoice } from './choiceGroupAward.js';
import { HISTORY_EFFECT_CODES } from './runHistoryEvidence.js';

/** The answers a versioned crafting command returns: a transition, an authority outage, a refusal. */

export function versionedTransitionResult(run, outcome = {}) {
  return {
    success: outcome?.success === true,
    runId: run?.id ?? null,
    status: run?.status ?? null,
    runRevision: Number(run?.runRevision) || 0,
    waiting: run?.status === 'waitingTime',
    terminal: run?.currentStepIndex === null,
    disposition: outcome?.disposition ?? null,
    createdResultUuids: Array.isArray(outcome?.createdResultUuids)
      ? [...outcome.createdResultUuids]
      : [],
    ...(Object.hasOwn(outcome || {}, 'consumed') && { consumed: outcome.consumed === true }),
    // The tier a successful routed roll went through, in the run record's shape.
    ...(outcome?.outcomeId && { checkResult: { data: { outcomeId: outcome.outcomeId } } }),
    // A stage that left the player a reward to pick says so.
    ...(holdsUnsettledAwardChoice(run) && { awardChoicePending: true }),
  };
}

export function authorityUnavailableResult() {
  return {
    success: false,
    authorityUnavailable: true,
    results: null,
    message: 'Versioned crafting authority is unavailable.',
  };
}

/** A refusal; `blocker` is the machine-readable code a stage preparation names, if any. */
export function versionedFailure(message, blocker = null) {
  return { success: false, results: null, message, ...(blocker && { blocker }) };
}

/** The stable `code` on a versioned command refusal whose English message carries no lang key. */
export const VERSIONED_REFUSAL_CODES = Object.freeze({
  ALCHEMY_SYSTEM_UNAVAILABLE: 'ALCHEMY_SYSTEM_UNAVAILABLE',
  COMPONENT_SOURCES_CHANGED: 'COMPONENT_SOURCES_CHANGED',
  RESTORE_SOURCE_OUT_OF_REACH: 'RESTORE_SOURCE_OUT_OF_REACH',
  STAGE_ALREADY_STARTED: 'STAGE_ALREADY_STARTED',
  STAGE_NOT_STARTED: 'STAGE_NOT_STARTED',
  STALE_ALCHEMY_SUBMISSION: 'STALE_ALCHEMY_SUBMISSION',
});

/** The refusal of a begin whose stage has already started. */
export const stageAlreadyStartedFailure = () => ({
  ...versionedFailure('This crafting stage has already started.'),
  code: VERSIONED_REFUSAL_CODES.STAGE_ALREADY_STARTED,
});

/** The refusal of a manual execute whose stage has not been begun. */
export const stageNotStartedFailure = () => ({
  ...versionedFailure('Begin this crafting stage before it can be resolved.'),
  code: VERSIONED_REFUSAL_CODES.STAGE_NOT_STARTED,
});

function sameStringSet(left, right) {
  const leftValues = [...new Set((left || []).map(String))].sort((a, b) => a.localeCompare(b));
  const rightValues = [...new Set((right || []).map(String))].sort((a, b) => a.localeCompare(b));
  return (
    leftValues.length === rightValues.length &&
    leftValues.every((value, index) => value === rightValues[index])
  );
}

/** The stage preparation refusal when `componentSourceActors` are not the sources `run` started
 *  with, else null. */
export function componentSourcesChangedPreparation(run, componentSourceActors) {
  const uuids = (componentSourceActors || []).map((source) => source?.uuid).filter(Boolean);
  if (sameStringSet(run?.componentSourceActorUuids, uuids)) return null;
  return {
    valid: false,
    message: 'The crafting component sources changed after the run started.',
    code: VERSIONED_REFUSAL_CODES.COMPONENT_SOURCES_CHANGED,
  };
}

/** The refusal answering a failed stage preparation or start commit, keeping its blocker and code. */
export const preparedStageFailure = ({ message, blocker, code }) => ({
  ...versionedFailure(message, blocker),
  ...(code && { code }),
});

/** The refusal of an alchemy craft whose system is absent or not in alchemy mode. */
export const alchemySystemUnavailableFailure = (message) => ({
  ...versionedFailure(message),
  code: VERSIONED_REFUSAL_CODES.ALCHEMY_SYSTEM_UNAVAILABLE,
});

/** The refusal of a cancel that names a source the actor cannot restore to. */
export const restoreSourceOutOfReachFailure = () => ({
  ...versionedFailure('This craft names a source this character cannot restore to.'),
  code: VERSIONED_REFUSAL_CODES.RESTORE_SOURCE_OUT_OF_REACH,
});

const DECLARED_CODES = new Set([
  ...Object.values(VERSIONED_REFUSAL_CODES),
  ...Object.values(HISTORY_EFFECT_CODES),
]);

/** The refusal answering a thrown `error`, keeping its declared `code` and its `reason`. */
export const versionedErrorFailure = (error, fallback) => ({
  ...versionedFailure(error?.message || fallback),
  ...(DECLARED_CODES.has(error?.code) && { code: error.code }),
  ...(error?.reason && { reason: error.reason }),
});
