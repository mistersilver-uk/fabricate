/**
 * This client's write queues for gathering pools, one per document key. A turn starts once the
 * last on its key settled, rejected or not, so a turn reading inside itself keeps every change.
 * Two clients are not ordered: a player's interactable depletion, which only the older unversioned
 * start runs, sends its node to the GM outside the GM's queue. A turn awaiting a later turn on its
 * own key never settles.
 */
import { refuseAwaitingChange } from './gatheringConfigWriteQueue.js';
import { FLAG_NAMESPACE, readState, STATE_FLAG_KEY } from './gatheringRichStateInternals.js';

const tails = new Map();

export function queuePoolWrite(key, turn) {
  const run = (tails.get(key) ?? Promise.resolve()).then(() => turn());
  const tail = run.then(
    () => {},
    () => {}
  );
  tails.set(key, tail);
  // An idle key is dropped, so the map holds only keys with a turn still pending.
  tail.then(() => {
    if (tails.get(key) === tail) tails.delete(key);
  });
  return run;
}

/** The queue key of an actor's `gatheringState` flag. */
export function actorPoolKey(actor) {
  return `actor:${actor?.uuid ?? actor?.id ?? ''}`;
}

/** The queue key of an unlinked interactable's own node, which lives on its region behaviour. */
export function interactablePoolKey(ref) {
  return `interactable:${ref?.sceneId}.${ref?.regionId}.${ref?.behaviorId}`;
}

/**
 * One `gatheringState` change in this actor's queue: synchronous `compute(freshState)` answers
 * `{ patch, result }` or `null`; `patch` holds only what changes, which Foundry deep-merges.
 */
export function updateActorState(actor, compute) {
  return queuePoolWrite(actorPoolKey(actor), async () => {
    const answer = compute(readState(actor));
    refuseAwaitingChange(answer);
    if (answer?.patch) await actor?.setFlag?.(FLAG_NAMESPACE, STATE_FLAG_KEY, answer.patch);
    return answer ?? null;
  });
}
