import { holdsUnsettledAwardChoice } from './choiceGroupAward.js';
import { discoveryFields } from './discoveredResults.js';
import { awardedQuantities, rewardReplyFields } from './resultKindAward.js';
import { HISTORY_EFFECT_CODES } from './runHistoryEvidence.js';

/** The answers a versioned crafting command returns: a transition, an authority outage, a refusal. */

/**
 * What each created Item was awarded this time, read from the run's committed `award-results`
 * receipt rather than the persisted outcome, whose bytes a component-only run keeps unchanged.
 */
function awardedFromJournal(run, outcome) {
  const uuids = new Set(
    Array.isArray(outcome?.createdResultUuids) ? outcome.createdResultUuids : []
  );
  const effects = Array.isArray(run?.executionJournal?.effects) ? run.executionJournal.effects : [];
  const receipt = effects.find((effect) => effect.effectId === 'award-results')?.receipt;
  const awards = awardedQuantities(
    (Array.isArray(receipt?.results) ? receipt.results : []).filter((record) =>
      uuids.has(record?.itemUuid)
    )
  );
  return awards.length > 0 ? { createdResultAwards: awards } : {};
}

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
    ...discoveryFields(outcome?.discoveries),
    ...rewardReplyFields(outcome),
    ...awardedFromJournal(run, outcome),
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
  RESTORE_SOURCE_OUT_OF_REACH: 'RESTORE_SOURCE_OUT_OF_REACH',
  STALE_ALCHEMY_SUBMISSION: 'STALE_ALCHEMY_SUBMISSION',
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
