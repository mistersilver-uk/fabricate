/**
 * A d100 task's failure rows in its readiness: where its Failure-set rows go, and the warnings for
 * failure data the engine never reads or a tie whose event is gone. String-free but for the copy.
 */
import { d100FailureRoutes, failureEventsOf } from './gatheringFailureTab.js';

const FAILURE_SET_ROWS = new Set(['failureSet', 'failureSetOff']);

/** The control a missing-event row focuses: that tie's event select. */
export const failureEventTarget = (tieId) => `gathering-failure-event-${tieId}`;
/** The control an unread-ties row focuses: the Failure tab's remove for those ties. */
export const FAILURE_TIES_TARGET = 'gathering-failure-ties-unread';

/** Whether the task holds a Failure set with a result, which a failed attempt can award. */
export const holdsFailureSet = (task) =>
  Array.isArray(task?.resultGroups) &&
  task.resultGroups.some((group) => group?.role === 'failure' && group.results?.length > 0);

// Ties naming an event the system no longer has, each a warning on its own select. Without the
// system's events nothing is judged.
function missingEventRows(ties, events) {
  if (!Array.isArray(events)) return [];
  const known = new Set(events.map((event) => event?.id).filter(Boolean));
  return ties
    .filter((tie) => !known.has(tie.eventId))
    .map((tie) => ({
      id: `failureEventMissing-${tie.id}`,
      copy: 'failureEventMissing',
      group: 'failure',
      status: 'warn',
      target: 'failure',
      focusTarget: failureEventTarget(tie.id),
    }));
}

/**
 * The rows with a d100 task's failure rows placed. While the system can fail an attempt the
 * Failure-set rows move to the Failure tab, ties no failure reads warn there, and so does a tie
 * whose event is gone; while it cannot, the Failure-set rows go, and a task holding a Failure set
 * or ties warns under Results.
 */
export function d100FailureRows(rows, { task, mode, gatheringCheck, rewardRules, events }) {
  if (mode !== 'd100') return rows;
  const ties = failureEventsOf(task);
  const routes = d100FailureRoutes(gatheringCheck, rewardRules);
  if (!routes) {
    // No Failure tab is drawn, so the set's passing rows and its currency warnings go too.
    const kept = rows.filter((row) => !FAILURE_SET_ROWS.has(row.id) && !row.failureSet);
    const holds = holdsFailureSet(task) || ties.length > 0;
    return holds ? [...kept, { id: 'failureUnread', group: 'results', status: 'warn' }] : kept;
  }
  const moved = rows.map((row) =>
    FAILURE_SET_ROWS.has(row.id) || row.setId || row.failureSet ? { ...row, group: 'failure' } : row
  );
  if (ties.length === 0) return moved;
  if (!routes.ties) {
    const unread = { id: 'failureTiesUnread', group: 'failure', status: 'warn' };
    return [...moved, { ...unread, target: 'failure', focusTarget: FAILURE_TIES_TARGET }];
  }
  return [...moved, ...missingEventRows(ties, events)];
}

/** The failure rows' copy: each `[check name, warning sentence]`. */
export function failureReadinessCopy(text) {
  return {
    failureUnread: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.FailureUnreadPass',
        'Its failure results can be read'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.FailureUnread',
        'This system never fails a d100 attempt, so the Failure set and events on failure are never read. Set a failure rule or trigger on the gathering check to read them.'
      ),
    ],
    failureTiesUnread: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.FailureTiesUnreadPass',
        'Its events on failure can apply'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.FailureTiesUnread',
        'Only an event fails this system’s attempts, and a failure caused by an event does not change other events, so its events on failure never apply. Set a failure rule or a failing trigger on the gathering check, or remove them.'
      ),
    ],
    failureEventMissing: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.FailureEventMissingPass',
        'Each event on failure exists'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.FailureEventMissing',
        'An event on failure names an event this system no longer has, so it never applies. Choose another event, or remove it.'
      ),
    ],
  };
}
