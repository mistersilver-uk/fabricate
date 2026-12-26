/**
 * Readiness of a gathering check's forced events. A trigger's `forceEventId` is inert when it
 * names no library event, a disabled one, or one that no enabled environment composes beside a
 * task this check rolls for. The trigger is still stored; the warning says it will never force.
 */
import {
  environmentComposesRecord,
  resolveGatheringCompositionMode,
} from '../../../../../systems/gatheringComposition.js';
import { evaluateEnvironmentMatch } from '../../../../../systems/gatheringMatch.js';
import { runtimeTaskMode } from '../../../../../systems/gatheringResolutionMode.js';

/** Whether `environment` composes the library `record`, by the runtime's own rule. */
export function environmentComposes(environment, record, kind) {
  const includeDanger = kind === 'event';
  const { matches } = evaluateEnvironmentMatch(record, environment, {}, { includeDanger });
  const mode = resolveGatheringCompositionMode(environment);
  return environmentComposesRecord(environment, record, kind, mode, matches);
}

/**
 * The forced event ids of `check` that can never be forced, or null when it forces none or no
 * library was given to grade them against.
 * @param {object} check The gathering check slot draft.
 * @param {?{events: object[], environments: object[], tasks: object[]}} reach The system's
 *   library events, its environments and its tasks in their resolved modes.
 * @param {string} mode The slot's readiness mode, which a task must resolve in to use the check.
 */
export function unreachableForcedEventIds(check, reach, mode) {
  const triggers = Array.isArray(check?.checkBreakage?.triggers)
    ? check.checkBreakage.triggers
    : [];
  const ids = [...new Set(triggers.map((trigger) => trigger?.forceEventId).filter(Boolean))];
  if (!reach || ids.length === 0) return null;
  const events = new Map((reach.events ?? []).map((event) => [event?.id, event]));
  const tasks = (reach.tasks ?? []).filter((task) => runtimeTaskMode(task) === mode);
  const places = (reach.environments ?? []).filter(
    (environment) =>
      environment?.enabled !== false &&
      tasks.some((task) => environmentComposes(environment, task, 'task'))
  );
  // A missing or switched-off event is composed nowhere, so it falls out here too.
  const reachable = (id) =>
    places.some((environment) => environmentComposes(environment, events.get(id), 'event'));
  return ids.filter((id) => !reachable(id));
}
