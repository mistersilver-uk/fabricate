/**
 * This client's write queues for gathering pools, one per document key. Each turn starts after the
 * last turn on its key settled, so a turn that reads inside itself never writes over another's
 * change; a rejected turn does not block the next. Two clients are not ordered. A turn awaiting a
 * later turn on its own key never settles.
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
 * `{ patch, result }` or `null`, and `patch` holds only what changes. Foundry deep-merges it,
 * replaces arrays whole and shows it only once the server answers, hence the queue.
 */
export function updateActorState(actor, compute) {
  return queuePoolWrite(actorPoolKey(actor), async () => {
    const answer = compute(readState(actor));
    refuseAwaitingChange(answer);
    if (answer?.patch) await actor?.setFlag?.(FLAG_NAMESPACE, STATE_FLAG_KEY, answer.patch);
    return answer ?? null;
  });
}
