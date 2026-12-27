/**
 * A d100 task's failure ties: the events a failed attempt forces (`forced`) or rolls at a signed
 * chance (`chance`, its whole `value` clamped to -100..100 and read under the system's Modifier
 * mode). One tie per event; an entry with no event or an unknown mode is dropped. The field is
 * attached only when non-empty.
 */

export const FAILURE_EVENT_MODES = Object.freeze(['forced', 'chance']);

export const FAILURE_EVENT_SHIFT_LIMIT = 100;

function chanceValue(raw) {
  const value = Math.trunc(Number(raw));
  if (!Number.isFinite(value)) return 0;
  return Math.max(-FAILURE_EVENT_SHIFT_LIMIT, Math.min(FAILURE_EVENT_SHIFT_LIMIT, value)) || 0;
}

function tieOf(entry) {
  if (entry == null || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const eventId = typeof entry.eventId === 'string' ? entry.eventId.trim() : '';
  if (!eventId || !FAILURE_EVENT_MODES.includes(entry.mode)) return null;
  const id = (typeof entry.id === 'string' && entry.id.trim()) || `failure-${eventId}`;
  if (entry.mode === 'forced') return { id, eventId, mode: 'forced' };
  return { id, eventId, mode: 'chance', value: chanceValue(entry.value) };
}

/** The ties as stored, the first tie of each event kept. */
export function normalizeFailureEvents(value) {
  const ties = new Map();
  for (const entry of Array.isArray(value) ? value : []) {
    const tie = tieOf(entry);
    if (tie && !ties.has(tie.eventId)) ties.set(tie.eventId, tie);
  }
  return [...ties.values()];
}

/** The absence-preserving `failureEvents` attach, spread into a gathering-task rebuild. */
export function authoredFailureEvents(value) {
  const failureEvents = normalizeFailureEvents(value);
  return failureEvents.length > 0 ? { failureEvents } : {};
}
