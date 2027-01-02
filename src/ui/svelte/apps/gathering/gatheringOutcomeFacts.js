/**
 * The in-app outcome of one gathering attempt, in words, read from the Journal's own projection of
 * its run and never from the engine's reply: its verdict, why it failed, its roll, what it brought
 * back, spent and used up, the events that fired and the tools that broke, the tier it reached and
 * each award step's state. A failure lists only what its record awarded. A finished run whose facts
 * the Journal withholds from this viewer (its record withheld, its place opaque, or its attempt
 * blind) keeps only its verdict. A wait that ran out says the result is not here yet.
 * Pure: `localize` is passed, and a sentence with a slot is given its values with its key.
 */
import { isTerminalRunStatus } from '../../../../systems/runLifecycleState.js';
import { formatList } from '../../util/foundryLocalize.js';
import { gatheringCauseText, presentGatheringFacts } from '../journal/gatheringHistoryFacts.js';
import { presentHistory } from '../journal/historyPresentation.js';

/** Each phase's head: its title key and glyph. A success names what it found, or that it found
 * nothing; a withheld one only that it succeeded. */
const HEADS = Object.freeze({
  busy: { key: 'FABRICATE.App.Gathering.Outcome.Busy', icon: 'fas fa-spinner fa-spin' },
  lost: { key: 'FABRICATE.App.Gathering.Outcome.Lost', icon: 'fas fa-circle-info' },
  waiting: { key: 'FABRICATE.App.Gathering.Outcome.Waiting', icon: 'fas fa-hourglass-half' },
  ready: { key: 'FABRICATE.App.Journal.Countdown.ReadyToFinish', icon: 'fas fa-hourglass-end' },
  gathered: { key: 'FABRICATE.App.Gathering.Outcome.Gathered', icon: 'fas fa-circle-check' },
  nothing: { key: 'FABRICATE.Chat.GatherNothing', icon: 'fas fa-circle-minus' },
  succeeded: { key: 'FABRICATE.App.Gathering.Outcome.Succeeded', icon: 'fas fa-circle-check' },
  failed: { key: 'FABRICATE.App.Gathering.Outcome.Failed', icon: 'fas fa-circle-xmark' },
  closed: { key: 'FABRICATE.App.Gathering.Outcome.Closed', icon: 'fas fa-circle-stop' },
  recovery: {
    key: 'FABRICATE.App.Gathering.Outcome.Recovery',
    icon: 'fas fa-triangle-exclamation',
  },
});

/** The card's cause alone: the Journal's sentences go on to say its effects are shown below. */
const CAUSES = Object.freeze({
  check: 'FABRICATE.App.Gathering.Outcome.Cause.Check',
  routedOutcome: 'FABRICATE.App.Gathering.Outcome.Cause.RoutedOutcome',
  routedOutside: 'FABRICATE.App.Gathering.Outcome.Cause.RoutedOutside',
  noStep: 'FABRICATE.App.Gathering.Outcome.Cause.NoStep',
  tool: 'FABRICATE.App.Gathering.Outcome.Cause.Tool',
  event: 'FABRICATE.App.Gathering.Outcome.Cause.Event',
  eventUnnamed: 'FABRICATE.App.Gathering.Outcome.Cause.EventUnnamed',
  trigger: 'FABRICATE.App.Gathering.Outcome.Cause.Trigger',
});

/** A d100 attempt's causes, by the face it showed, as its chat card states them. */
const D100_CAUSES = Object.freeze({
  d100Natural1: 'FABRICATE.Chat.GatherReason.D100Natural1',
  d100Below: 'FABRICATE.Chat.GatherReason.D100Below',
  trigger: 'FABRICATE.Chat.GatherReason.D100Trigger',
});

/** Why a failed run failed, its cause alone, or '' where its record names none. */
function causeText(cause, localize) {
  const d100 = D100_CAUSES[cause?.code];
  if (d100 && (cause.code !== 'trigger' || cause.face != null)) {
    return localize(d100, { face: cause.face ?? '', below: cause.below ?? '' });
  }
  return gatheringCauseText(cause, localize, CAUSES);
}

const list = (value) => (Array.isArray(value) ? value : []);

/** The verdict a found run reads, by its record. A run flagged for recovery never reads Gathered. */
function verdictOf(run, awarded, hidden) {
  if (run?.recoveryEvidence?.required === true) return 'recovery';
  const status = String(run?.status ?? '');
  if (!isTerminalRunStatus(status)) return 'waiting';
  if (status === 'cancelled') return 'closed';
  if (status === 'failed') return 'failed';
  if (hidden) return 'succeeded';
  return awarded.length > 0 || run?.awardChoicePending === true ? 'gathered' : 'nothing';
}

/**
 * The ladder tier the roll reached, only where the record says so: a Routed outcome's id, a rolled
 * Simple check's pass or fail by its recorded result (an event or tool can fail a passed check),
 * and an unrolled success's "every". With no such evidence, none.
 */
function reachedTier(run, facts) {
  const mode = run?.gatheringYield?.mode;
  if (mode === 'routed') return facts?.outcomeId ?? null;
  if (mode !== 'simple' && mode !== 'straight') return null;
  if (run?.gatheringYield?.rolled !== true) return run?.status === 'succeeded' ? 'every' : null;
  if (facts?.checkPassed === true) return 'pass';
  return facts?.checkPassed === false ? 'fail' : null;
}

/** What the run brought back: each item, then each credit, as award pills. */
function awardsOf(account) {
  const items = account.results.map((item) => ({
    id: item.id,
    name: item.name,
    img: item.img ?? '',
    qty: item.quantity ?? null,
  }));
  const credits = account.rewards.map((reward) => ({
    id: reward.id,
    kind: reward.kind,
    name: reward.label,
    amountText: [reward.value].flat().join(''),
  }));
  return [...items, ...credits];
}

/** One roll a d100 attempt made, where its record keeps the one shared roll. */
function oneRoll(run) {
  const yielded = run?.gatheringYield;
  if (yielded?.mode !== 'd100' || (yielded.rollModel ?? 'shared') !== 'shared') return null;
  return Number.isFinite(yielded.roll) ? yielded.roll : null;
}

/**
 * The outcome card's model for `phase` (`busy`, `lost` or `found`) and the run the Journal lists.
 *
 * @param {{phase: string, run?: object, blind?: boolean, place?: string, now?: number}} state
 *   `place` names the place of a `blind` attempt, which is never the selected task's; `now` is the
 *   world time a running run is read at
 * @param {{localize: Function, readyAt?: (at: number) => string}} options
 */
export function gatheringOutcomeView(
  { phase, run = null, blind = false, place = '', now = 0 },
  { localize, readyAt = () => '' }
) {
  const at = blind ? { place } : {};
  if (phase !== 'found' || !run) {
    const lost = phase !== 'busy';
    const head = lost ? HEADS.lost : HEADS.busy;
    return {
      ...at,
      verdict: lost ? 'lost' : 'busy',
      hidden: false,
      title: localize(head.key),
      icon: head.icon,
      message: lost ? localize('FABRICATE.App.Gathering.Outcome.LostLine') : '',
    };
  }
  // The Journal leaves a finished run's facts out exactly where this viewer may not see them.
  const hidden =
    run.redacted === true ||
    (isTerminalRunStatus(String(run.status)) && run.gatheringFacts == null);
  const account = hidden ? null : presentHistory(run, localize);
  const record = hidden ? null : presentGatheringFacts(run.gatheringFacts, localize);
  const awarded = account ? awardsOf(account) : [];
  const verdict = verdictOf(run, awarded, hidden);
  const head = HEADS[verdict];
  const view = { ...at, verdict, hidden, title: localize(head.key), icon: head.icon };
  if (hidden) return view;
  // A timed run's head says when it is ready, where the world clock can say it, and once its time
  // has come that it waits to be finished, as the Journal's run card does.
  const availableAt = Number(run.timeGate?.availableAt ?? NaN);
  const ready = verdict === 'waiting' ? readyAt(availableAt) : '';
  if (verdict === 'waiting' && run.derivedStatus !== 'paused' && availableAt <= now) {
    view.title = localize(HEADS.ready.key);
    view.icon = HEADS.ready.icon;
  } else if (ready) {
    view.title = localize('FABRICATE.App.Gathering.Outcome.ReadyAt', { time: ready });
    view.readyAt = ready;
  }
  return {
    ...view,
    message: verdict === 'failed' ? causeText(run.gatheringFacts?.cause, localize) : '',
    roll: oneRoll(run),
    rolled: ['simple', 'progressive'].includes(account.mode) ? account.gatheringCheck : '',
    check: record?.check ?? null,
    awarded,
    spent: record?.spent ?? '',
    usedUp: record?.usedUp ?? [],
    events: formatList((record?.events ?? []).map((event) => event.name)),
    broken: formatList(
      (record?.tools ?? []).filter((tool) => tool.broken).map((tool) => tool.name)
    ),
    reachedId: reachedTier(run, run.gatheringFacts),
    stepStates: Object.fromEntries(
      list(record?.steps).map((step) => [step.id, { state: step.state, label: step.stateLabel }])
    ),
  };
}
