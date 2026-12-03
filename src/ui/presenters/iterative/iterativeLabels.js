/**
 * The one label reader every iterative player surface and the recipe Preview name things through:
 * counters (none for an id in `hidden`, so every rule and delta on one drops out), actions, Workpiece
 * Statuses, Circumstances, and the descriptions of every-session effects.
 */
import { arrayOrEmpty } from '../../../utils/scalars.js';

const byId = (entries, key) =>
  new Map(arrayOrEmpty(entries).map((entry) => [entry?.id, entry?.[key] || null]));

/**
 * `{ counter, action, status, circumstance, everySession }` readers over the vocabulary, each `null`
 * when unknown; `circumstances` is a library's block or an archive's label list.
 */
export function labelReader({ counters, actions, statuses, circumstances, everySession }, hidden) {
  const counterLabels = byId(counters, 'label');
  const actionLabels = byId(actions, 'label');
  const statusLabels = byId(statuses, 'label');
  const circumstanceLabels = byId(circumstances?.list ?? circumstances, 'label');
  const descriptions = byId(everySession, 'description');
  return {
    counter: (id) => (hidden.has(id) ? null : (counterLabels.get(id) ?? null)),
    action: (id) => actionLabels.get(id) ?? null,
    status: (id) => statusLabels.get(id) ?? null,
    circumstance: (id) => circumstanceLabels.get(id) ?? null,
    everySession: (id) => descriptions.get(id) ?? null,
  };
}
