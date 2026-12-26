/**
 * The world effects of a gathering attempt's triggers: stamina and a node unit (and, from P5, a
 * forced event). Each trigger's condition is evaluated once, on the condition view of the final
 * check result, at the end of outcome resolution; what fired travels on the terminal context as
 * `triggerEffects` and never on the check result, the run or anything a player receives.
 */

import { evaluateCheckBreakageCondition } from '../toolBreakageRuntime.js';

import { conditionView, gatheringCheckBreakage } from './gatheringTriggerFacts.js';

const NONE = Object.freeze({
  firedIds: Object.freeze([]),
  refundAll: false,
  staminaChange: 0,
  depletesNode: false,
  forceEventIds: Object.freeze([]),
});

const hasWorldEffect = (trigger) =>
  Boolean(trigger?.stamina || trigger?.depletesNode === true || trigger?.forceEventId);

/**
 * `{ firedIds, refundAll, staminaChange, depletesNode, forceEventIds }` for the triggers whose
 * condition matches `view`, an engine-evaluated check result. `staminaChange` sums every fired
 * `change` amount, positive spending more. Pure: the same triggers and view answer the same.
 */
export function firedTriggerEffects(triggers, view) {
  if (view?.engineEvaluated !== true || !Array.isArray(triggers)) return NONE;
  const fired = triggers.filter(
    (trigger) => hasWorldEffect(trigger) && evaluateCheckBreakageCondition(trigger.condition, view)
  );
  if (fired.length === 0) return NONE;
  const changes = fired.map((trigger) => trigger.stamina?.amount ?? 0);
  return {
    firedIds: fired.map((trigger) => trigger.id),
    refundAll: fired.some((trigger) => trigger.stamina?.mode === 'refundAll'),
    staminaChange: changes.reduce((sum, amount) => sum + (Number(amount) || 0), 0),
    depletesNode: fired.some((trigger) => trigger.depletesNode === true),
    forceEventIds: fired.map((trigger) => trigger.forceEventId).filter(Boolean),
  };
}

/**
 * The terminal context's trigger effects: the run's start-time triggers for its mode, read on the
 * final check result with the GM-only facts the execution grant carried. A Simple attempt with no
 * roll, a d100 attempt and a legacy unversioned run (no `versionedContext`) have none.
 */
export function terminalTriggerEffects({ system, task, outcome, versionedContext = null }) {
  if (!versionedContext) return NONE;
  const triggers = gatheringCheckBreakage(system, task)?.triggers;
  const view = conditionView(outcome?.checkResult ?? null, versionedContext?.triggerFacts);
  return firedTriggerEffects(triggers, view);
}
