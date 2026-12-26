/**
 * d100's check triggers, read on `d100Face`, the face as rolled and drawn before the rows: a fired
 * one shifts every item row's throw or fails the attempt. No trigger, no draw and no record.
 */

import { evaluateCheckBreakageCondition } from '../toolBreakageRuntime.js';
import { iterableToArray } from '../utils/scalars.js';

const NO_TRIGGERS = Object.freeze({});
const clampShift = (value) => Math.max(-100, Math.min(100, value));

/** Whether `task` has a drop row an attempt throws, so its face is ever drawn. */
export function hasEnabledDropRows(task) {
  return iterableToArray(task?.dropRows ?? task?.itemDrops).some((row) => row?.enabled !== false);
}

/** The condition view a d100 trigger reads: an engine-evaluated result naming the face. */
export function d100TriggerView(face) {
  return { engineEvaluated: true, data: { d100Face: Number.isInteger(face) ? face : null } };
}

/** `{}` with no trigger; else the face, the `attempt` the rows read, and any forced failure. */
export function prepareD100Triggers({ triggers, answeredFace = null, hasEnabledRows, rollD100 }) {
  const list = iterableToArray(triggers);
  if (list.length === 0) return NO_TRIGGERS;
  const answered = Number.isInteger(answeredFace) ? answeredFace : null;
  const face = hasEnabledRows ? (answered ?? rollD100()) : null;
  const view = d100TriggerView(face);
  // An absent face never matches, even on `!=`, so with no enabled row nothing fires.
  const fired = list.filter((t) => evaluateCheckBreakageCondition(t.condition, view));
  const failure = fired.some((trigger) => trigger.outcome === 'failure');
  // A forced failure undrops every row, so its rows are thrown as no shift would have them.
  const shift = failure ? 0 : fired.reduce((sum, t) => sum + (t.dropChanceShift ?? 0), 0);
  return { face, attempt: { attemptRoll: face, dropChanceShift: clampShift(shift) }, failure };
}

/** `resolved` failed by `rule: 'trigger'`, nothing dropped, unless the failure rule failed it. */
export function applyD100TriggerFailure(resolved, prepared) {
  if (!prepared?.failure || resolved?.failedBy) return resolved;
  if (resolved?.status !== 'succeeded' && resolved?.status !== 'failed') return resolved;
  return {
    ...resolved,
    status: 'failed',
    failedBy: { rule: 'trigger', face: prepared.face },
    itemRows: iterableToArray(resolved.itemRows).map((row) => ({ ...row, dropped: false })),
    items: [],
  };
}

/** What the d100 check result adds for its triggers: nothing without them. */
export function d100TriggerEvidence(prepared) {
  return 'face' in (prepared ?? {}) ? d100TriggerView(prepared.face) : NO_TRIGGERS;
}
