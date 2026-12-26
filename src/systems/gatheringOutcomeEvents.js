/**
 * A gathering outcome's environmental events: the ordinary roll a Simple, Routed or d100 attempt
 * makes, then the events a fired trigger forces, in every mode. A forced event skips its chance
 * and the event limit, but never its own gate: it must be in the run's event set, enabled, and
 * open under the same weather and time gate as the ordinary roll. The event rule then applies to
 * every event alike, so `failureWithEvent` fails the attempt.
 */

import { cloneJson, iterableToArray, stringOrNull } from '../utils/scalars.js';

import { resolveRulesForAttempt } from './gatheringDropChance.js';
import {
  mergeCharacterModifierSnapshots,
  misconfiguredOutcome,
  plainObjectOrNull,
} from './gatheringEngineInternals.js';
import { eventGateOpen } from './gatheringMatch.js';
import { eventPolicyFails } from './gatheringRules.js';

const RESOLVED = new Set(['succeeded', 'failed']);

/** The outcome after the environment's ordinary event roll, with its events on the check result. */
export async function resolveOutcomeEvents(
  richState,
  { viewer, actor, system, environment, task, outcome }
) {
  if (!RESOLVED.has(outcome?.status)) return outcome;
  if (typeof richState?.resolveEnvironmentalEvents !== 'function') return outcome;
  const eventModifier = Number(
    environment?.eventModifier?.value ?? environment?.eventModifier ?? 0
  );
  const resolved = await richState.resolveEnvironmentalEvents({
    task,
    environment,
    actor,
    viewer,
    system,
    eventModifier: Number.isFinite(eventModifier) ? eventModifier : 0,
  });
  if (resolved?.status === 'misconfigured') {
    return misconfiguredOutcome({
      code: 'CHARACTER_MODIFIER_MISCONFIGURED',
      diagnostics: iterableToArray(resolved.diagnostics),
    });
  }
  const characterModifierSnapshot = mergeCharacterModifierSnapshots(
    outcome.characterModifierSnapshot,
    resolved?.characterModifierSnapshot
  );
  return {
    ...outcome,
    status: resolved?.status === 'failed' ? 'failed' : outcome.status,
    characterModifierSnapshot,
    checkResult: {
      ...plainObjectOrNull(outcome.checkResult),
      events: iterableToArray(resolved?.events),
      eventPolicy: stringOrNull(resolved?.eventPolicy),
      characterModifierSnapshot,
    },
  };
}

/**
 * The events `forceEventIds` add to `selected`, each once: an event already selected, missing
 * from the run's set, disabled or closed by its weather or time is skipped, never an error.
 */
export function forceEvents({ environment, selected = [], forceEventIds = [] }) {
  const taken = new Set(iterableToArray(selected).map((event) => event?.id));
  // Ranked over the enabled, gate-open events, as the ordinary roll ranks the events it throws.
  const events = iterableToArray(environment?.events).filter(
    (event) => event && event.enabled !== false && eventGateOpen(event, environment)
  );
  const forced = [];
  for (const id of new Set(iterableToArray(forceEventIds))) {
    const rank = events.findIndex((event) => event.id === id);
    const event = events[rank];
    if (taken.has(id) || !event) continue;
    taken.add(id);
    forced.push({ ...cloneJson(event), rank, forced: true, dropped: true, roll: null });
  }
  return forced;
}

/**
 * The final event step of a versioned attempt in every mode: the trigger-forced events join the
 * outcome's own, and the event rule reads them all. An outcome nothing forces is returned as is.
 */
export function withForcedEvents({ task, environment, outcome, triggerEffects }) {
  if (!RESOLVED.has(outcome?.status)) return outcome;
  const checkResult = plainObjectOrNull(outcome.checkResult) ?? {};
  const selected = iterableToArray(checkResult.events);
  const forceEventIds = triggerEffects?.forceEventIds;
  const forced = forceEvents({ environment, selected, forceEventIds });
  if (forced.length === 0) return outcome;
  const { eventPolicy } = resolveRulesForAttempt(task, environment);
  return {
    ...outcome,
    status: eventPolicyFails(forced, eventPolicy) ? 'failed' : outcome.status,
    checkResult: { ...checkResult, events: [...selected, ...forced], eventPolicy },
  };
}
