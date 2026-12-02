import { supplyIsEmpty } from '../../../presenters/iterative/iterativeSupply.js';

// Shared, pure tone+icon+label vocabulary for the player-facing Journal run
// status presentation. The frozen map supplies the active/detail chips and
// the Finished list's labeled outcome glyph, which explicitly requests unknown,
// recovery or inProgress for incomplete evidence rather than assuming success.
//
// Tones reuse the existing status palette (no new `--fab-*` tokens) and the
// RuntimeStatePill vocabulary: paused=neutral+pause; ready=success+play;
// succeeded=success+check; failed=danger+xmark; cancelled (and any un-mapped
// status, e.g. a step `pending`) = a neutral chip; inProgress=info. Ready never
// co-occurs with Succeeded (Ready only appears on ACTIVE runs, Succeeded only in
// HISTORY), so the shared success tone is disambiguated by icon + column context.
//
// `waiting` AND `inProgress` PRESENT AS ONE BADGE (issue 1648, D-029/M19). An unpaused active
// craft reads `In progress` whether it is counting the world clock down or sitting between
// stages: the two badges were interchangeable to read, and one of them named a state no filter
// tab selected. `derivedStatus` keeps both values because the projection still distinguishes
// where the clock is; the PLAYER is shown one word, and the difference they can act on is
// carried beside it by the attention vocabulary below and beneath it by the progress rail.

/**
 * Presentation descriptor for a run status pill.
 *
 * @typedef {{tone: 'success'|'warning'|'danger'|'info'|'neutral', icon: string, labelKey: string}} RunStatusPresentation
 */

/** The one badge an unpaused active run wears, whatever the clock is doing (D-029). */
const IN_PROGRESS_PRESENTATION = Object.freeze({
  tone: 'info',
  icon: 'fa-gear',
  labelKey: 'FABRICATE.App.Journal.Status.inProgress',
});

/** @type {Readonly<Record<string, RunStatusPresentation>>} */
const STATUS_PRESENTATION = Object.freeze({
  unknown: {
    tone: 'neutral',
    icon: 'fa-circle-question',
    labelKey: 'FABRICATE.App.Journal.Status.unknown',
  },
  recovery: {
    tone: 'warning',
    icon: 'fa-triangle-exclamation',
    labelKey: 'FABRICATE.App.Journal.Notice.RecoveryTitle',
  },
  paused: {
    tone: 'neutral',
    icon: 'fa-pause',
    labelKey: 'FABRICATE.App.Journal.Status.paused',
  },
  // ONE object, deliberately shared: the merged badge cannot drift into two that merely read
  // alike, and the surviving badge is adopted whole rather than a third look invented for it.
  waiting: IN_PROGRESS_PRESENTATION,
  ready: {
    tone: 'success',
    icon: 'fa-circle-play',
    labelKey: 'FABRICATE.App.Journal.Status.ready',
  },
  inProgress: IN_PROGRESS_PRESENTATION,
  succeeded: {
    tone: 'success',
    icon: 'fa-circle-check',
    labelKey: 'FABRICATE.App.Journal.Status.succeeded',
  },
  failed: {
    tone: 'danger',
    icon: 'fa-circle-xmark',
    labelKey: 'FABRICATE.App.Journal.Status.failed',
  },
  cancelled: {
    tone: 'neutral',
    icon: 'fa-ban',
    labelKey: 'FABRICATE.App.Journal.Status.cancelled',
  },
});

// Fallback for an un-mapped status (e.g. a step's `pending`): a neutral chip.
const NEUTRAL_PRESENTATION = Object.freeze({
  tone: 'neutral',
  icon: 'fa-circle',
  labelKey: 'FABRICATE.App.Journal.Status.inProgress',
});

/**
 * Resolve the icon/tone/label descriptor for a run's derived status. Unknown
 * statuses fall back to a neutral chip.
 *
 * @param {string} status A `RunModel.derivedStatus` value.
 * @returns {RunStatusPresentation}
 */
export function runStatusPresentation(status) {
  return STATUS_PRESENTATION[status] ?? NEUTRAL_PRESENTATION;
}

// WHAT THE RUN IS WAITING ON, WHEN THAT IS THE PLAYER (issue 1648, M10).
//
// `derivedStatus` answers where the clock is, and an unstarted stage has no clock: it reads
// `inProgress` whether the run needs nothing or cannot move until the player picks its
// materials. So the two states a person has to act on are carried BESIDE the status chip
// rather than inside it, on every surface a player scans.
//
// The two are deliberately separate: one is fixed by choosing and the other by acquiring, and
// telling a player to choose when nothing they can choose will help is the worse of the two
// failures. `accent` is the neutral "your move" family; `warning` is the blocked one.
// A reward an earlier stage left to pick (issue 1773). It outranks every other member: until it
// is settled the run can neither go on nor be dismissed. A viewer who cannot pick is not asked to.
const REWARD_ATTENTION = Object.freeze({
  kind: 'reward',
  tone: 'accent',
  icon: 'fa-gift',
  labelKey: 'FABRICATE.App.Journal.Status.awaitingReward',
});
const REWARD_ELSEWHERE_ATTENTION = Object.freeze({
  ...REWARD_ATTENTION,
  labelKey: 'FABRICATE.App.Journal.Status.rewardPending',
});
const PICKS_ELSEWHERE = new Set(['notOwner', 'notEntitled']);
const CHOICE_ATTENTION = Object.freeze({
  kind: 'choice',
  tone: 'accent',
  icon: 'fa-hand-pointer',
  labelKey: 'FABRICATE.App.Journal.Status.awaitingChoice',
});
// The third member (issue 1648, U2): a timed stage with every requirement met and its start
// not yet taken. It needs an irreversible click and nothing else, so under the merged badge it
// is otherwise indistinguishable from a run counting the world clock down. `accent` is the same
// "your move" family as a choice, because both are the player's to make rather than a refusal.
const START_ATTENTION = Object.freeze({
  kind: 'start',
  tone: 'accent',
  icon: 'fa-circle-play',
  labelKey: 'FABRICATE.App.Journal.Status.readyToBegin',
});
// An iterative step that has just succeeded, with the next one still to begin (issue 3011). It
// takes the start member's place: the begin control is the same click, but what the player sees
// is that the step is done, beside `In progress` because the workpiece itself is not.
const STEP_DONE_ATTENTION = Object.freeze({
  kind: 'stepDone',
  tone: 'success',
  icon: 'fa-check',
  labelKey: 'FABRICATE.App.Journal.Status.stepDone',
});
// A step whose goal is met and whose Post-goal Rest is pending (issue 3081). Its `data.label` is the
// rest's own name as authored, which both keys interpolate: "{label}", then "{label} is over" once
// world time reaches it.
const RESTING_ATTENTION = Object.freeze({
  kind: 'resting',
  tone: 'info',
  icon: 'fa-hourglass-half',
  labelKey: 'FABRICATE.App.Journal.Status.restLabel',
});
const REST_OVER_ATTENTION = Object.freeze({
  ...RESTING_ATTENTION,
  labelKey: 'FABRICATE.App.Journal.Status.restOver',
});
// A worked step whose limited supply holds no session to spend (issue 3081).
const NO_SESSIONS_ATTENTION = Object.freeze({
  kind: 'noSessions',
  tone: 'warning',
  icon: 'fa-hourglass-half',
  labelKey: 'FABRICATE.App.Journal.Status.noSessions',
});
const MATERIALS_ATTENTION = Object.freeze({
  kind: 'materials',
  tone: 'warning',
  icon: 'fa-box-open',
  labelKey: 'FABRICATE.App.Journal.Status.needsMaterials',
});
// An essence gap, a price and a missing tool are different problems with different fixes, so
// each says so in its own words rather than collapsing into "materials" (issue 1648).
const ACQUISITION_ATTENTION = Object.freeze({
  selectionRequired: MATERIALS_ATTENTION,
  essenceRequired: Object.freeze({
    kind: 'essences',
    tone: 'warning',
    icon: 'fa-atom',
    labelKey: 'FABRICATE.App.Journal.Status.needsEssences',
  }),
  currencyRequired: Object.freeze({
    kind: 'currency',
    tone: 'warning',
    icon: 'fa-coins',
    labelKey: 'FABRICATE.App.Journal.Status.needsCurrency',
  }),
  toolRequired: Object.freeze({
    kind: 'tools',
    tone: 'warning',
    icon: 'fa-hammer',
    labelKey: 'FABRICATE.App.Journal.Status.needsTools',
  }),
});

/**
 * What this run needs from the player, or `null` when it needs nothing from them. A resting step
 * ranks under the reward and choice members, as does a worked step with no session left, and both
 * above the start member; `now` is the world time they are read at.
 *
 * @param {object|null} run A `RunModel`.
 * @param {number} [now] The journal's world time.
 * @returns {(RunStatusPresentation & {kind: string, data?: {label: string}})|null} `data` is the
 *   authored rest name a resting member's `labelKey` interpolates.
 */
export function runAttentionPresentation(run, now) {
  if (run?.awardChoicePending === true) {
    return PICKS_ELSEWHERE.has(run.awardChoiceBlocker)
      ? REWARD_ELSEWHERE_ATTENTION
      : REWARD_ATTENTION;
  }
  if (run?.awaitingChoice === true) return CHOICE_ATTENTION;
  const rest = run?.iterative?.rest;
  if (rest) {
    const over = Number.isFinite(now) && now >= rest.readyAt;
    return { ...(over ? REST_OVER_ATTENTION : RESTING_ATTENTION), data: { label: rest.label } };
  }
  if (supplyIsEmpty(run, now)) return NO_SESSIONS_ATTENTION;
  // Ranked under the two BLOCKED states: a stage that can be begun is asked for only once
  // nothing else is owed, which `beginStep` already answers — it is the projection's own
  // "`beginVersionedStage` would commit this" predicate, so the chip cannot invite a click the
  // command refuses. An iterative step boundary says "Step done" in its place, and still says it
  // when the next step cannot be begun for a reason the acquisition members do not name.
  const boundary = run?.iterative?.boundary != null;
  if (run?.actions?.atStageStart === true && run?.actions?.beginStep === true)
    return boundary ? STEP_DONE_ATTENTION : START_ATTENTION;
  return (
    ACQUISITION_ATTENTION[run?.actions?.disabledReason] ?? (boundary ? STEP_DONE_ATTENTION : null)
  );
}
