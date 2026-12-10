/**
 * The one label reader every iterative player surface and the recipe Preview name things through:
 * counters (none for an id in `hidden`, so every rule and delta on one drops out), actions, Workpiece
 * Statuses, Circumstances, the descriptions of every-session effects, and Action Adjustments.
 */
import { arrayOrEmpty } from '../../../utils/scalars.js';

const byId = (entries, key) =>
  new Map(arrayOrEmpty(entries).map((entry) => [entry?.id, entry?.[key] || null]));

/** `"cost:{actionId}:{entryId}"` or `"effect:…"` to the counter that cost or effect moves. */
function entryCounters(actions) {
  const targets = new Map();
  for (const action of arrayOrEmpty(actions)) {
    for (const cost of arrayOrEmpty(action?.costs)) {
      targets.set(`cost:${action.id}:${cost?.id}`, cost?.counterId);
    }
    for (const effect of arrayOrEmpty(action?.effects)) {
      targets.set(`effect:${action.id}:${effect?.id}`, effect?.target?.counterId);
    }
  }
  return targets;
}

/**
 * `{ counter, action, status, circumstance, everySession, adjustment, entryCounter }` readers over
 * the vocabulary, each `null` when unknown; `circumstances` is a library's block or an archive's
 * label list. `entryCounter(kind, actionId, entryId)` is the counter an action's cost or effect moves.
 */
export function labelReader(vocabulary, hidden) {
  const { counters, actions, statuses, circumstances, everySession, actionAdjustments } =
    vocabulary;
  const counterLabels = byId(counters, 'label');
  const actionLabels = byId(actions, 'label');
  const statusLabels = byId(statuses, 'label');
  const circumstanceLabels = byId(circumstances?.list ?? circumstances, 'label');
  const descriptions = byId(everySession, 'description');
  const adjustmentNames = byId(actionAdjustments, 'name');
  const targets = entryCounters(actions);
  return {
    counter: (id) => (hidden.has(id) ? null : (counterLabels.get(id) ?? null)),
    action: (id) => actionLabels.get(id) ?? null,
    status: (id) => statusLabels.get(id) ?? null,
    circumstance: (id) => circumstanceLabels.get(id) ?? null,
    everySession: (id) => descriptions.get(id) ?? null,
    adjustment: (id) => adjustmentNames.get(id) ?? null,
    entryCounter: (kind, actionId, entryId) =>
      targets.get(`${kind}:${actionId}:${entryId}`) ?? null,
  };
}
