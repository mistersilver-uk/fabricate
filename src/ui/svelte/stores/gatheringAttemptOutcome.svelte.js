/**
 * One gathering window's attempt outcome, keyed by the actor, place and task it was made on. An
 * attempt shows a busy state at once. Its reply is used only to refuse, to stop or to name the run:
 * the outcome is then read from the Journal's own listing (ruling 3), again on each write to the
 * gatherer's runs, until the run is there. A terminal reply waits for the finished run, a timed
 * start for the running one, which it then follows until it finishes. The wait is bounded and ends
 * in `lost`, which offers the Journal alone. A new attempt, another selection or `stop` ends the wait, and a read that lands after
 * any of them draws nothing. It also keeps a refusal's reasons for the selection refused.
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
} from '../util/foundryBridge.js';

/** How long an attempt waits for its run to reach the Journal before it offers the Journal. */
export const OUTCOME_WAIT_MS = 20_000;

const sameId = (left, right) => String(left ?? '') === String(right ?? '');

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
  // `{ key, phase, run?, runId?, actorId?, reasons? }`: busy, found, lost or refused.
  let current = $state.raw(null);
  let generation = 0;
  let unwatch = null;
  let timer = null;

  function halt({ follow = false } = {}) {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (follow) return;
    unwatch?.();
    unwatch = null;
  }

  function clear() {
    generation += 1;
    halt();
    current = null;
  }

  /** The run in the gatherer's Journal listing, finished, or running where the reply waits. */
  async function read(turn, target) {
    const listing = await Promise.resolve()
      .then(() => services()?.listJournalForActor?.({ rememberedActorId: target.actorId }))
      .catch(() => null);
    if (turn !== generation || !listing) return;
    const named = (run) => sameId(run?.id, target.runId);
    const finished = (listing.history ?? []).find(named);
    const running = target.terminal ? null : (listing.activeRuns ?? []).find(named);
    if (!finished && !running) return;
    halt({ follow: !finished });
    current = { ...current, phase: 'found', run: finished ?? running };
  }

  /** Wait for the run the reply names; a reply naming none starts no wait. */
  function watch(turn, reply, actorId) {
    const runId = typeof reply?.runId === 'string' && reply.runId !== '' ? reply.runId : null;
    if (!runId) {
      current = null;
      return;
    }
    const target = { runId, actorId, terminal: reply.terminal === true };
    current = { ...current, runId, actorId };
    unwatch = subscribe(() => void read(turn, target), {
      isRelevantActor: (id) => sameId(id, actorId),
    });
    timer = setTimeout(() => {
      if (turn !== generation) return;
      halt();
      current = { ...current, phase: 'lost' };
    }, wait);
    void read(turn, target);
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
   * Make one attempt through `start`, which answers the engine's reply, and follow its run. Every
   * notice is sent; what is drawn is dropped when the selection moved first. A dismissed prompt
   * draws nothing, and a refusal keeps a GM's reasons for the selection it refused.
   */
  async function attempt({ key, actorId, actorName = '', start }) {
    clear();
    const turn = generation;
    current = { key, phase: 'busy' };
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
      if (drawn) current = reasons ? { key, phase: 'refused', reasons } : null;
    } else if (drawn) watch(turn, reply, actorId);
    await offerReleaseForRefusal({ result: reply, services: services(), localize });
    return reply;
  }

  return {
    attempt,
    clear,
    /** What the outcome shows for `key`, the selection drawn, or null for any other. */
    forKey: (key) => (current?.key === key ? current : null),
    /** Drop the outcome once the selection moves off it. */
    keep(key) {
      if (current && current.key !== key) clear();
    },
    /**
     * The task a blind attempt at `key` (`actor|place|null`) discovered, when `tasks` lists it:
     * the outcome moves to the key that selects it. Null for any other outcome or key.
     */
    discovered(key, tasks) {
      const found = current?.key === key && key.endsWith('|null') ? current.run?.taskId : null;
      if (!found || (tasks ?? []).every((task) => task?.id !== found)) return null;
      current = { ...current, key: `${key.slice(0, -'null'.length)}${found}` };
      return found;
    },
    /** A listing reload ends the wait, which offers the Journal, and drops a kept refusal. */
    stop() {
      halt();
      if (current?.phase === 'busy' && current.runId) current = { ...current, phase: 'lost' };
      else if (current?.phase !== 'found') clear();
    },
  };
}
