/**
 * A d100 task's Failure tab: whether the system can fail an attempt, what the tab counts, the
 * trigger its banner states, and the edits its events-on-failure rows write. String-free.
 */
import { d100Rule } from '../../../../../systems/gatheringD100Rule.js';
import { normalizeFailureEvents } from '../../../../../utils/gatheringFailureEvents.js';
import { newDraftId } from '../../../util/draftId.js';

const asList = (value) => (Array.isArray(value) ? value : []);
export const failureTriggers = (gatheringCheck) =>
  asList(gatheringCheck?.d100?.checkBreakage?.triggers).filter(
    (trigger) => trigger?.outcome === 'failure'
  );

/**
 * How the system fails a d100 attempt: `{ rule, below, triggers, events, ties }`, the failure rule
 * with its bar, the count of failure triggers, whether a kept event fails it, and whether events
 * on failure can apply, which only a rule or a trigger failure reads; null when nothing can fail.
 */
export function d100FailureRoutes(gatheringCheck, rules) {
  const player = d100Rule.playerRule({ gatheringCraftingCheck: gatheringCheck });
  const triggers = failureTriggers(gatheringCheck).length;
  const events = rules?.eventPolicy === 'failureWithEvent';
  if (!player && triggers === 0 && !events) return null;
  const ties = Boolean(player) || triggers > 0;
  return { rule: player?.rule ?? 'none', below: player?.below ?? 0, triggers, events, ties };
}

/** The ties a task stores, as the save path keeps them. */
export const failureEventsOf = (task) => normalizeFailureEvents(task?.failureEvents);

/** The Failure tab's count: the Failure set's results and the events tied to failure. */
export function failureTabCount(task) {
  const set = asList(task?.resultGroups).find((group) => group?.role === 'failure');
  return asList(set?.results).length + failureEventsOf(task).length;
}

/** The events a tie may name: the system's, less those another tie already names. */
export function tieOptions(events, ties, ownEventId = '') {
  const taken = new Set(ties.map((tie) => tie.eventId).filter((id) => id !== ownEventId));
  return asList(events).filter((event) => event?.id && !taken.has(event.id));
}

/** The ties with a new one on the first untied event, forced; unchanged when every event is tied. */
export function addTie(ties, events) {
  const [first] = tieOptions(events, ties);
  if (!first) return ties;
  return [...ties, { id: newDraftId(), eventId: first.id, mode: 'forced' }];
}

/** The ties with `id` patched; a chance tie keeps a value, a forced one drops it. */
export function patchTie(ties, id, patch) {
  return ties.map((tie) => {
    if (tie.id !== id) return tie;
    const next = { ...tie, ...patch };
    if (next.mode === 'forced') {
      delete next.value;
      return next;
    }
    const value = Math.trunc(Number(next.value)) || 0;
    return { ...next, value: Math.max(-100, Math.min(100, value)) || 0 };
  });
}

export const removeTie = (ties, id) => ties.filter((tie) => tie.id !== id);

/**
 * A shift as spoken: its sign, its size and its unit under the system's Modifier mode, such as
 * "+25 percentage points" or "−40 percent"; zero is unsigned.
 */
export function shiftText(text, value, modifierMode) {
  const number = Math.trunc(Number(value)) || 0;
  const signed = number > 0 ? `+${number}` : number < 0 ? `\u{2212}${Math.abs(number)}` : '0';
  const template =
    modifierMode === 'multiplicative'
      ? text(
          'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.ShiftMultiplicative',
          '{value} percent'
        )
      : text(
          'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.ShiftAdditive',
          '{value} percentage points'
        );
  return template.replace('{value}', () => signed);
}
