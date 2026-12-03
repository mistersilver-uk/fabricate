/**
 * The one label reader every iterative player surface and the recipe Preview name things through:
 * counters (none for an id in `hidden`, so every rule and delta on one drops out), actions, Workpiece
 * Statuses, and the descriptions of every-session effects.
 */
import { arrayOrEmpty } from '../../../utils/scalars.js';

const byId = (entries, key) =>
  new Map(arrayOrEmpty(entries).map((entry) => [entry?.id, entry?.[key] || null]));

/** `{ counter, action, status, everySession }` readers over the vocabulary, each `null` when unknown. */
export function labelReader({ counters, actions, statuses, everySession }, hidden) {
  const counterLabels = byId(counters, 'label');
  const actionLabels = byId(actions, 'label');
  const statusLabels = byId(statuses, 'label');
  const descriptions = byId(everySession, 'description');
  return {
    counter: (id) => (hidden.has(id) ? null : (counterLabels.get(id) ?? null)),
    action: (id) => actionLabels.get(id) ?? null,
    status: (id) => statusLabels.get(id) ?? null,
    everySession: (id) => descriptions.get(id) ?? null,
  };
}
