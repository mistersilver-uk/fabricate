/**
 * A d100 task's failure ties at roll time. They are world-side event effects, read on a versioned
 * run only, and only when the attempt failed before its events roll: by the failure rule or by a
 * trigger. An attempt its events fail never reads them.
 */

import { iterableToArray } from '../utils/scalars.js';

import { resolveDropModifierMode } from './gatheringDropChance.js';
import { forceEvents } from './gatheringOutcomeEvents.js';

const NO_TIES = Object.freeze({ forceEventIds: Object.freeze([]) });

/** What `resolveD100Attempt` reads: null on a legacy run or a task with no ties. */
export function d100FailureTies({ task, triggered, versionedContext }) {
  const ties = iterableToArray(task?.failureEvents);
  if (!versionedContext || ties.length === 0) return null;
  return { ties, triggerFailed: triggered?.failure === true };
}

/** A chance tie as one more modifier entry under the system's Modifier mode. */
function chanceEntry(value, dropModifierMode) {
  const magnitude = Math.abs(value);
  return {
    source: 'failure',
    mode: resolveDropModifierMode(dropModifierMode),
    operator: value < 0 ? '-' : '+',
    value: magnitude,
    contribution: value,
  };
}

/**
 * Each event's contributions with its chance tie added, and the ids its forced ties name; the
 * contributions as given when the ties do not apply.
 */
export function tieFailureEvents(failureTies, failedBy, eventContributions, rules) {
  if (!failureTies || !(failedBy || failureTies.triggerFailed)) {
    return { ...NO_TIES, eventContributions };
  }
  const chances = new Map();
  const forceEventIds = [];
  for (const tie of failureTies.ties) {
    if (tie.mode === 'forced') forceEventIds.push(tie.eventId);
    else if (Number.isFinite(tie.value) && tie.value !== 0) chances.set(tie.eventId, tie.value);
  }
  const tied = iterableToArray(eventContributions).map((entry) => {
    const value = chances.get(entry.event?.id);
    if (value === undefined) return entry;
    const failure = chanceEntry(value, rules?.dropModifierMode);
    return { ...entry, contributions: [...iterableToArray(entry.contributions), failure] };
  });
  return { eventContributions: tied, forceEventIds };
}

/** `events` and, after them, the events the forced ties add, each marked `forcedBy: 'failure'`. */
export function withFailureForcedEvents(events, { forceEventIds }, environment) {
  const selected = iterableToArray(events);
  const forced = forceEvents({ environment, selected, forceEventIds });
  if (forced.length === 0) return selected;
  return [...selected, ...forced.map((event) => ({ ...event, forcedBy: 'failure' }))];
}
