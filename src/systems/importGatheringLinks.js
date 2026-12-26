/**
 * An import payload's gathering links that name no library record: environment task and event
 * links, check triggers' `forceEventId`s and tasks' failure event ties. Each gap goes to
 * `push(kind, ownerType, owner, id)` under the resolver's `kinds`.
 */

const LINK_KEYS = Object.freeze({
  Task: ['enabledTaskIds', 'disabledTaskIds', 'forcedTaskIds', 'taskOrder'],
  Event: ['enabledEventIds', 'disabledEventIds', 'forcedEventIds', 'eventOrder'],
});
const CHECK_SLOTS = Object.freeze(['simple', 'routed', 'progressive', 'd100']);

const arrayOf = (value) => (Array.isArray(value) ? value : []);
const idSet = (records) => new Set(arrayOf(records).flatMap((record) => record?.id || []));

/** The `Task` or `Event` ids an environment names, its drop rate adjustments included. */
function linkIds(env, noun) {
  const ids = new Set(LINK_KEYS[noun].flatMap((key) => arrayOf(env[key])));
  for (const id of Object.keys(env[`${noun.toLowerCase()}DropRateAdjustments`] || {})) ids.add(id);
  return ids;
}

/** Report every gathering link in `payload` that names no record of `slice` (with a library). */
export function reportGatheringLinks(payload, slice, push, kinds) {
  const taskIds = idSet(slice.tasks);
  const eventIds = idSet(slice.events);
  const report = (kind, known, ownerType, owner, id) => {
    if (id && !known.has(id)) push(kind, ownerType, owner, id);
  };
  for (const env of arrayOf(payload.gatheringEnvironments)) {
    if (!env || typeof env !== 'object') continue;
    for (const id of linkIds(env, 'Task')) report(kinds.TASK_LINK, taskIds, 'environment', env, id);
    for (const id of linkIds(env, 'Event')) {
      report(kinds.EVENT_LINK, eventIds, 'environment', env, id);
    }
  }
  if (!payload.gatheringConfig) return;
  const check = payload.system?.gatheringCraftingCheck;
  for (const slot of CHECK_SLOTS) {
    for (const trigger of arrayOf(check?.[slot]?.checkBreakage?.triggers)) {
      report(kinds.EVENT_LINK, eventIds, 'trigger', trigger, trigger?.forceEventId);
    }
  }
  for (const task of arrayOf(slice.tasks)) {
    for (const tie of arrayOf(task?.failureEvents)) {
      report(kinds.EVENT_LINK, eventIds, 'task', task, tie?.eventId);
    }
  }
}
