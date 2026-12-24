/**
 * The outcomes of a pinned `advanceCraftingRun`, the one called with `expectedRevision`, and the
 * answer it adds to the reply's own `success` and `message`. Foundry-free.
 */
import { terminalRun } from './journalRunReply.js';
import { STAGE_BLOCKERS } from './stageReadiness.js';

/** Every outcome, reusing the token `advanceCraftingRunTime` or the contract has for the same fact. */
export const RUN_ADVANCE_OUTCOMES = Object.freeze({
  advanced: 'advanced',
  stageBegun: 'stageBegun',
  checkFailed: 'checkFailed',
  awaitingPlayer: 'awaitingPlayer',
  awaitingChoice: 'awaitingChoice',
  notDue: 'notDue',
  runNotFound: 'runNotFound',
  runPaused: 'runPaused',
  iterativeStep: 'iterativeStep',
  legacyRun: 'legacyRun',
  staleRevision: 'staleRevision',
  ownerRequired: 'ownerRequired',
  cancelled: 'cancelled',
  outcomeUnknown: 'outcomeUnknown',
  advanceFailed: 'advanceFailed',
  noActor: 'noActor',
  notReady: 'notReady',
});

const O = RUN_ADVANCE_OUTCOMES;

/** The message of an answer refused before anything is sent; a sent one keeps the reply's. */
export const RUN_ADVANCE_MESSAGE_KEYS = Object.freeze({
  [O.awaitingPlayer]: 'FABRICATE.CraftingRun.StageAdvance.AwaitingPlayer',
  [O.awaitingChoice]: 'FABRICATE.CraftingRun.StageAdvance.AwaitingChoice',
  [O.notDue]: 'FABRICATE.CraftingRun.StageAdvance.NotDue',
  [O.runNotFound]: 'FABRICATE.App.Journal.Actions.NoRun',
  [O.runPaused]: 'FABRICATE.CraftingRun.StageAdvance.RunPaused',
  [O.iterativeStep]: 'FABRICATE.CraftingRun.StageAdvance.IterativeStep',
  [O.legacyRun]: 'FABRICATE.CraftingRun.StageAdvance.LegacyRun',
  [O.staleRevision]: 'FABRICATE.CraftingRun.StageAdvance.StaleRevision',
  [O.ownerRequired]: 'FABRICATE.App.Journal.Actions.NeedsOwner',
  [O.noActor]: 'FABRICATE.CraftingRun.StageAdvance.NoActor',
  [O.notReady]: 'FABRICATE.CraftingRun.StageAdvance.NotReady',
});

/** The command authority's refusal reasons, by what the call answers. */
const REASON_OUTCOMES = Object.freeze({
  'stale-run': O.staleRevision,
  'command-timeout': O.outcomeUnknown,
  'run-not-found': O.runNotFound,
  'actor-not-found': O.noActor,
  'unsupported-version': O.legacyRun,
  'owner-required': O.ownerRequired,
  'source-owner-required': O.ownerRequired,
  'roll-cancelled': O.cancelled,
});

const CODE_OUTCOMES = Object.freeze({
  STALE_RUN_REVISION: O.staleRevision,
  RUN_PAUSED: O.runPaused,
});

const CHOICE_BLOCKERS = new Set([
  STAGE_BLOCKERS.award,
  STAGE_BLOCKERS.choice,
  STAGE_BLOCKERS.route,
]);
const RESOLVED_FAILURES = new Set(['failed', 'produced-on-failure']);

/** A non-negative whole revision, else `null`. */
export const validRevision = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : null);

/**
 * What the authority's reply answers, and the detail it names. `done` is the outcome of a success:
 * `advanced` for the `execute` command, `stageBegun` for `beginStep`.
 */
export function runAdvanceReplyOutcome(reply, done = O.advanced) {
  if (reply?.success === true) return { outcome: done };
  if (RESOLVED_FAILURES.has(reply?.disposition)) return { outcome: O.checkFailed };
  const reason = typeof reply?.reason === 'string' ? reply.reason : null;
  const known =
    (Object.hasOwn(CODE_OUTCOMES, reply?.code) && CODE_OUTCOMES[reply.code]) ||
    (reason && Object.hasOwn(REASON_OUTCOMES, reason) && REASON_OUTCOMES[reason]);
  if (known) return { outcome: known };
  const blocker = typeof reply?.blocker === 'string' ? reply.blocker : null;
  if (blocker) {
    const outcome = CHOICE_BLOCKERS.has(blocker) ? O.awaitingChoice : O.awaitingPlayer;
    return { outcome, detail: blocker };
  }
  return { outcome: O.advanceFailed, detail: reply?.code ?? reason ?? reply?.message ?? null };
}

/**
 * The answer: `base` (the reply, or `{ success: false, message }`) with `outcome`, the run's
 * `runRevision` and `currentStepIndex` as this client reads them afterwards, `finished`, and any
 * `detail`. `run` is the record read after the call; a revision only rises, so the higher counts.
 */
export function runAdvanceResult(outcome, { base, run = null, detail = null }) {
  const revisions = [base?.runRevision, run?.runRevision].map(validRevision);
  const known = revisions.filter((value) => value !== null);
  const finished = base?.terminal === true || terminalRun(run);
  const index = run?.currentStepIndex;
  return {
    ...base,
    success: (outcome === O.advanced || outcome === O.stageBegun) && base?.success === true,
    outcome,
    runRevision: known.length > 0 ? Math.max(...known) : null,
    currentStepIndex: !finished && Number.isSafeInteger(index) ? index : null,
    finished,
    ...(detail !== null && detail !== undefined && { detail }),
  };
}
