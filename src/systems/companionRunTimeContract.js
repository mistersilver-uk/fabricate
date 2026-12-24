/**
 * The outcomes, table and answer of `advanceCraftingRunTime`. A Foundry-free leaf that imports
 * nothing, so `companionContract.js` can spread its tokens into the published vocabulary.
 */

/** The outcomes the member adds; it also answers the shared `gmOnly`, `noActor` and `notReady`. */
export const RUN_TIME_ADVANCE_OUTCOMES = Object.freeze({
  advanced: 'advanced',
  alreadyDue: 'alreadyDue',
  runNotFound: 'runNotFound',
  runNotWaiting: 'runNotWaiting',
  runPaused: 'runPaused',
  iterativeStep: 'iterativeStep',
  legacyRun: 'legacyRun',
  staleRevision: 'staleRevision',
  invalidSeconds: 'invalidSeconds',
  advanceFailed: 'advanceFailed',
});

const OUTCOMES = RUN_TIME_ADVANCE_OUTCOMES;

/** The table; `AdvanceFailed` needs `detail`, and the rest interpolate nothing. */
export const RUN_TIME_ADVANCE_MESSAGE_KEYS = Object.freeze({
  [OUTCOMES.advanced]: 'FABRICATE.CraftingRun.TimeAdvance.Advanced',
  [OUTCOMES.alreadyDue]: 'FABRICATE.CraftingRun.TimeAdvance.AlreadyDue',
  [OUTCOMES.runNotFound]: 'FABRICATE.CraftingRun.TimeAdvance.RunNotFound',
  [OUTCOMES.runNotWaiting]: 'FABRICATE.CraftingRun.TimeAdvance.RunNotWaiting',
  [OUTCOMES.runPaused]: 'FABRICATE.CraftingRun.TimeAdvance.RunPaused',
  [OUTCOMES.iterativeStep]: 'FABRICATE.CraftingRun.TimeAdvance.IterativeStep',
  [OUTCOMES.legacyRun]: 'FABRICATE.CraftingRun.TimeAdvance.LegacyRun',
  [OUTCOMES.staleRevision]: 'FABRICATE.CraftingRun.TimeAdvance.StaleRevision',
  [OUTCOMES.invalidSeconds]: 'FABRICATE.CraftingRun.TimeAdvance.InvalidSeconds',
  [OUTCOMES.advanceFailed]: 'FABRICATE.CraftingRun.TimeAdvance.Failed',
  gmOnly: 'FABRICATE.CraftingRun.TimeAdvance.GMOnly',
  noActor: 'FABRICATE.CraftingRun.TimeAdvance.NoActor',
  notReady: 'FABRICATE.CraftingRun.TimeAdvance.NotReady',
});

const SUCCESSFUL = new Set([OUTCOMES.advanced, OUTCOMES.alreadyDue]);

/** A non-negative whole count, else `null`. */
const count = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : null);

/**
 * Build the answer, `{ success, runId, runRevision, usedSeconds, unusedSeconds, outcome, message }`.
 * A refusal answers all four facts `null`: nothing it says about the run is provable.
 */
export function runTimeAdvanceResult(outcome, messageData = null, record = null) {
  const read = SUCCESSFUL.has(outcome);
  const result = {
    success: read,
    runId: read && typeof record?.runId === 'string' ? record.runId : null,
    runRevision: read ? count(record?.runRevision) : null,
    usedSeconds: read ? count(record?.usedSeconds) : null,
    unusedSeconds: read ? count(record?.unusedSeconds) : null,
    outcome,
    message:
      RUN_TIME_ADVANCE_MESSAGE_KEYS[outcome] ??
      RUN_TIME_ADVANCE_MESSAGE_KEYS[OUTCOMES.advanceFailed],
  };
  if (messageData) result.messageData = messageData;
  return Object.freeze(result);
}

/** The request's own refusal before anything is sent, else `null`. */
export function runTimeAdvanceRequestRefusal({ runId, seconds, expectedRevision }) {
  if (typeof runId !== 'string' || runId.trim() === '') return OUTCOMES.runNotFound;
  if (!Number.isSafeInteger(seconds) || seconds <= 0) return OUTCOMES.invalidSeconds;
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
    return OUTCOMES.staleRevision;
  }
  return null;
}

/** The command authority's refusal reasons, by what the member answers. */
const REASON_OUTCOMES = Object.freeze({
  'stale-run': OUTCOMES.staleRevision,
  'run-not-found': OUTCOMES.runNotFound,
  'actor-not-found': 'noActor',
  'unsupported-version': OUTCOMES.legacyRun,
  'gm-required': 'gmOnly',
});

/** The lifecycle guard's refusal codes, by what the member answers. */
const CODE_OUTCOMES = Object.freeze({
  RUN_PAUSED: OUTCOMES.runPaused,
  RUN_NOT_WAITING: OUTCOMES.runNotWaiting,
  ITERATIVE_STEP: OUTCOMES.iterativeStep,
  STALE_RUN_REVISION: OUTCOMES.staleRevision,
  LIFECYCLE_OPERATION_UNAVAILABLE: OUTCOMES.legacyRun,
  INVALID_TIME_ADVANCE: OUTCOMES.invalidSeconds,
});

/** The answer for the command authority's reply to an `advanceTime` command. */
export function runTimeAdvanceReplyResult(reply) {
  if (reply?.success === true) {
    const used = count(reply.detail?.usedSeconds);
    const outcome = used > 0 ? OUTCOMES.advanced : OUTCOMES.alreadyDue;
    return runTimeAdvanceResult(outcome, null, { ...reply, ...reply.detail });
  }
  const reason = typeof reply?.reason === 'string' ? reply.reason : 'operation-failed';
  const outcome =
    (Object.hasOwn(CODE_OUTCOMES, reply?.code) && CODE_OUTCOMES[reply.code]) ||
    (Object.hasOwn(REASON_OUTCOMES, reason) && REASON_OUTCOMES[reason]);
  if (outcome) return runTimeAdvanceResult(outcome);
  return runTimeAdvanceResult(OUTCOMES.advanceFailed, { detail: reply?.code ?? reason });
}
