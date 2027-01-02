/**
 * One gathering window's attempt outcome. A task attempt is keyed by its actor, place and task; a
 * blind attempt, which names no task, by its actor and place, so it shows over whatever task that
 * place selects. An attempt shows a busy state at once. Its reply is used only to refuse, to stop
 * or to name the run: the outcome is read from the Journal's own listing (ruling 3), again on each
 * write to the gatherer's runs. A finished reply waits for the run in history with its awards
 * settled; a timed start counts its running run as arrived and follows it until it settles, with
 * the world time (`now`), since a run whose time has come waits to be finished in the Journal.
 * After `wait` an unarrived run shows `lost`, the Journal alone, and is still followed; a Journal
 * read that throws ends the wait in `lost` at once and warns once. A new attempt, another
 * selection or `clear` ends the wait, and a read that lands after any of them draws nothing. A
 * refusal keeps its reasons for the selection refused until a data change drops them (`stop`).
 */
import { notifyAdditionalDice } from '../../presenters/additionalDicePrompt.js';
import { journalRefusalMessage } from '../../presenters/journalRunReasons.js';
import {
  describeBlockedReasons,
  reportRefusal,
} from '../apps/gathering/gatheringBlockedReasons.js';
import { offerReleaseForRefusal } from '../apps/journal/runRecovery.js';
import {
  isGameMaster,
  localize,
  notifyWarn,
  subscribeActorRunFlagChange,
  subscribeWorldTime,
} from '../util/foundryBridge.js';

/** How long an attempt waits for its run to reach the Journal before it offers the Journal. */
export const OUTCOME_WAIT_MS = 20_000;

const sameId = (left, right) => String(left ?? '') === String(right ?? '');

/** `terminalRun`'s statuses (`journalRunReply.js`), held here so the window loads none of its
 *  imports; a test holds the two to one list. */
const TERMINAL_STATUSES = new Set([
  'succeeded',
  'complete',
  'completed',
  'cancelled',
  'failed',
  'archived',
]);
export const isTerminalStatus = (status) =>
  TERMINAL_STATUSES.has(String(status ?? '').toLowerCase());

/** A history row whose awards are still being applied: the engine records it first. */
const unsettled = (run) => run?.recoveryEvidence?.status === 'planned';

/**
 * Whether the reply says the run finished: an executed attempt's `terminal`, else the status a
 * secret check's settle carries over the start's, else a never-executed start's `runStatus`.
 */
const finishedReply = (reply) =>
  reply?.terminal === true || isTerminalStatus(reply?.status) || isTerminalStatus(reply?.runStatus);

/**
 * The wait for one run: it reads the Journal at once and on each write to the gatherer's runs, and
 * answers what to draw through `show`. `live(turn)` says whether that attempt is still the newest,
 * and `phase` what is drawn now. `halt` ends the wait.
 */
function createRunFollow({ services, wait, subscribe, live, phase, show }) {
  let unwatch = null;
  let timer = null;

  function halt() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    unwatch?.();
    unwatch = null;
  }

  /** A read that threw: the Journal alone, and one warning. */
  function readFailed(error) {
    halt();
    show({ phase: 'lost' });
    console.warn('Fabricate | the gathering outcome could not read the Journal', error);
    notifyWarn(localize('FABRICATE.App.Gathering.Outcome.ReadFailed'));
  }

  const worldTime = () => Number(services()?.getWorldTime?.() ?? 0);

  /** The run in the gatherer's Journal listing: settled, or running for a timed start. */
  async function read(turn, target) {
    let listing;
    try {
      listing = await services()?.listJournalForActor?.({ rememberedActorId: target.actorId });
    } catch (error) {
      if (live(turn)) readFailed(error);
      return;
    }
    if (!live(turn) || !listing) return;
    const named = (run) => sameId(run?.id, target.runId);
    // A finished run still owing a pick is listed among the active runs until it is settled.
    const owing = (run) =>
      named(run) && run.awardChoicePending === true && isTerminalStatus(run.status);
    const finished = (listing.history ?? []).find(named) ?? (listing.activeRuns ?? []).find(owing);
    if (finished && !unsettled(finished)) {
      halt();
      show({ phase: 'found', run: finished });
      return;
    }
    const running = target.finished ? null : (listing.activeRuns ?? []).find(named);
    if (running) show({ phase: 'found', run: running, now: worldTime() });
  }

  /** Follow `target`, `{ runId, actorId, finished }`, for the attempt `turn`. */
  function follow(turn, target) {
    const unfollow = subscribe(() => void read(turn, target), {
      isRelevantActor: (id) => sameId(id, target.actorId),
    });
    const untick = subscribeWorldTime(() => {
      if (phase() === 'found') show({ now: worldTime() });
    });
    unwatch = () => (unfollow?.(), untick?.());
    // Only a wait still busy turns lost; it is still followed, and turns to its verdict. A new
    // turn starts with `clear`, which cancels this timer, so it never reaches a newer attempt.
    timer = setTimeout(() => {
      timer = null;
      if (phase() === 'busy') show({ phase: 'lost' });
    }, wait);
    void read(turn, target);
  }

  return { follow, halt };
}

/** Say why an unstarted reply was refused; answers a GM's reasons to keep, or null. */
function refuse(reply) {
  if (reply.accepted === false) {
    return reportRefusal(reply.blockedReasons, localize, notifyWarn, isGameMaster()) ?? null;
  }
  // A versioned start's refusal is `{success:false, reason}` with no `accepted` or `message`.
  if (!reply.additionalDiceRefusal) {
    notifyWarn(journalRefusalMessage(reply, localize, describeBlockedReasons(null, localize)));
  }
  return null;
}

/**
 * @param {object} options
 * @param {() => object|null} options.services the player services, read at each call
 * @param {number} [options.wait] the bound on the wait, in milliseconds
 * @param {Function} [options.subscribe] `(handler, { isRelevantActor }) => unsubscribe`
 */
export function createGatheringAttemptOutcome({
  services,
  wait = OUTCOME_WAIT_MS,
  subscribe = subscribeActorRunFlagChange,
} = {}) {
  // `{ key, blind, place, phase, run?, now?, runId?, actorId?, reasons? }`: busy, found, lost or
  // refused.
  let current = $state.raw(null);
  let generation = 0;
  const run = createRunFollow({
    services,
    wait,
    subscribe,
    live: (turn) => turn === generation,
    phase: () => current?.phase,
    show: (fields) => {
      current = { ...current, ...fields };
    },
  });

  function clear() {
    generation += 1;
    run.halt();
    current = null;
  }

  /** Wait for the run the reply names; a reply naming none starts no wait. */
  function watch(turn, reply, actorId) {
    const runId = typeof reply?.runId === 'string' && reply.runId !== '' ? reply.runId : null;
    current = runId ? { ...current, runId, actorId } : null;
    if (runId) run.follow(turn, { runId, actorId, finished: finishedReply(reply) });
  }

  /**
   * Make one attempt through `start`, which answers the engine's reply, and follow its run. Every
   * notice is sent; what is drawn is dropped when the selection moved first. A dismissed prompt
   * draws nothing, and a refusal keeps a GM's reasons for the selection it refused. `blind`, an
   * attempt naming no task, keys the outcome to its place, whose name is `place`: `key` is then
   * `actor|place`.
   */
  async function attempt({ key, blind = false, place = '', actorId, actorName = '', start }) {
    clear();
    const turn = generation;
    current = { key, blind, place, phase: 'busy' };
    let reply;
    try {
      reply = await start();
    } catch (error) {
      if (turn === generation) current = null; // A thrown start draws no busy head forever.
      throw error;
    }
    const drawn = turn === generation;
    // A dismissed roll prompt notifies only a refused additional-dice choice.
    notifyAdditionalDice(reply, { notify: notifyWarn, localize }, actorName);
    if (!reply || reply.cancelled === true) {
      if (drawn) current = null;
      return reply;
    }
    if (reply.accepted === false || reply.success === false) {
      const reasons = refuse(reply);
      if (drawn) current = reasons ? { key, blind, phase: 'refused', reasons } : null;
    } else if (drawn) watch(turn, reply, actorId);
    await offerReleaseForRefusal({ result: reply, services: services(), localize });
    return reply;
  }

  /** Whether the outcome belongs to the selection `key` (`actor|place|task`). */
  const owns = (key) =>
    current !== null &&
    (current.key === key || (current.blind && String(key).startsWith(`${current.key}|`)));

  return {
    attempt,
    clear,
    /** What the outcome shows for `key`, the selection drawn, or null for any other. */
    forKey: (key) => (owns(key) ? current : null),
    /** Drop the outcome once the selection moves off it. */
    keep(key) {
      if (current && !owns(key)) clear();
    },
    /** A data change drops a kept refusal only; a wait goes on, and its listing reloads. */
    stop() {
      if (current?.phase === 'refused') clear();
    },
  };
}
