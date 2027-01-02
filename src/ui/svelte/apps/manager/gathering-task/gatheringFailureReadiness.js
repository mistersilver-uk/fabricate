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
/** The control a held Failure set's row focuses while nothing can fail: the notice's Remove. */
export const HELD_FAILURE_TARGET = 'gathering-held-failure-remove';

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

// A Failure-set row the start gate still reads while nothing can fail, landing on the held
// notice's Remove; `heldWhy` says why the notice's attempts cannot start.
const heldRow = (row) => ({
  ...row,
  rowTarget: undefined,
  setId: undefined,
  failureSet: undefined,
  target: 'results',
  focusTarget: HELD_FAILURE_TARGET,
  heldWhy: row.copy ?? 'amount',
});

/** The rows while nothing can fail: the set's passing rows go, a row the start gate still refuses
 * stays under Drops, and held data warns, as blocking every attempt when such a row stays. */
function heldRows(rows, task, ties) {
  const kept = rows
    .filter((row) => !FAILURE_SET_ROWS.has(row.id))
    .map((row) => ((row.failureSet || row.setId) && !row.roll ? heldRow(row) : row));
  if (!holdsFailureSet(task) && ties.length === 0) return kept;
  const blocks = kept.some((row) => row.heldWhy);
  const id = blocks ? 'failureHeldBlocks' : 'failureUnread';
  return [...kept, { id, group: 'results', status: 'warn' }];
}

/**
 * The rows with a d100 task's failure rows placed. While the system can fail an attempt the
 * Failure-set rows move to the Failure tab, ties no failure reads warn there, and so does a tie
 * whose event is gone; while it cannot, `heldRows` places them.
 */
export function d100FailureRows(rows, { task, mode, gatheringCheck, rewardRules, events }) {
  if (mode !== 'd100') return rows;
  const ties = failureEventsOf(task);
  const routes = d100FailureRoutes(gatheringCheck, rewardRules);
  if (!routes) return heldRows(rows, task, ties);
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
    failureHeldBlocks: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.FailureUnreadPass',
        'Its failure results can be read'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.FailureHeldBlocks',
        'This system never fails a d100 attempt, yet every attempt still checks the Failure set, and a row in it can’t be awarded, so no attempt can start. Remove the failure results, or set a failure rule or trigger on the gathering check to show them on a Failure tab.'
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
