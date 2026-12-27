/**
 * The gathering `start` Journal run command's payload, at both ends: what the starting client
 * sends, and the start arguments the GM's authority reads back from it. A player's order travels
 * as sent; the engine keeps only what the task allows when it takes the start snapshot.
 */

/** The payload a start request sends; `sourceActorUuids` is the Component Sources' uuid list, or
 * null when the start names none. */
export function gatheringStartPayload({
  rememberedActorId,
  environmentId,
  taskId,
  presentTools,
  interactableRef,
  completionMode = 'manual',
  sourceActorUuids = null,
  resultOrder = null,
} = {}) {
  return {
    rememberedActorId,
    environmentId,
    taskId,
    presentTools,
    interactableRef,
    completionMode,
    ...(sourceActorUuids && { sourceActorUuids }),
    ...(Array.isArray(resultOrder) && { resultOrder }),
  };
}

/** The start arguments a received payload names, for `startVersionedRun`. */
export function gatheringStartArgs(payload = {}) {
  return {
    rememberedActorId: payload.rememberedActorId,
    environmentId: payload.environmentId,
    taskId: payload.taskId,
    presentTools: payload.presentTools,
    interactableRef: payload.interactableRef,
    completionMode: payload.completionMode ?? 'manual',
    resultOrder: payload.resultOrder ?? null,
  };
}
