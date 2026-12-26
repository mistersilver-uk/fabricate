import { stringOrEmpty } from '../utils/scalars.js';

/**
 * A gathering task's Consumed Requirements: `consumedRequirements: [{ id, options: [{ quantity,
 * match }] }]`, Ingredient Groups whose options match a component, a tag set or an essence total
 * (`gathering-and-harvesting` § Gathering Consumed Requirements). Absence means the task
 * consumes nothing.
 */

/** The match types a consumed option may use; currency, item uuids and All-of are not among them. */
export const CONSUMED_MATCH_TYPES = Object.freeze(['component', 'tags', 'essence']);

/** One option's canonical match, or null when it is of another type or incomplete. */
function consumedMatch(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.type === 'component') {
    const componentId = stringOrEmpty(raw.componentId);
    return componentId ? { type: 'component', componentId } : null;
  }
  if (raw.type === 'tags') {
    const tags = [
      ...new Set((Array.isArray(raw.tags) ? raw.tags : []).map(stringOrEmpty).filter(Boolean)),
    ];
    if (tags.length === 0) return null;
    return { type: 'tags', tags, tagMatch: raw.tagMatch === 'all' ? 'all' : 'any' };
  }
  if (raw.type === 'essence') {
    const essenceId = stringOrEmpty(raw.essenceId);
    const amount = Math.floor(Number(raw.amount));
    return essenceId && amount >= 1 ? { type: 'essence', essenceId, amount } : null;
  }
  return null;
}

/** One option `{ quantity, match }`; an essence total's quantity is 1, its `amount` the total. */
function consumedOption(raw) {
  const match = consumedMatch(raw?.match);
  if (!match) return null;
  if (match.type === 'essence') return { quantity: 1, match };
  const quantity = Math.floor(Number(raw?.quantity ?? 1));
  return quantity >= 1 ? { quantity, match } : null;
}

/** The groups with their unusable options dropped, a group left with none dropped, ids `consumed-<n>`. */
export function normalizeConsumedRequirements(raw) {
  if (!Array.isArray(raw)) return [];
  const groups = raw
    .map((group) => (Array.isArray(group?.options) ? group.options : []))
    .map((options) => options.map(consumedOption).filter(Boolean))
    .filter((options) => options.length > 0);
  return groups.map((options, index) => ({ id: `consumed-${index + 1}`, options }));
}

/** `{ consumedRequirements }` when any group is authored, else `{}`, so an untouched task stays byte-identical. */
export function consumedRequirementsEntry(raw) {
  const consumedRequirements = normalizeConsumedRequirements(raw);
  return consumedRequirements.length > 0 ? { consumedRequirements } : {};
}

/** Whether a task consumes anything on its attempts. */
export const hasConsumedRequirements = (task) =>
  normalizeConsumedRequirements(task?.consumedRequirements).length > 0;

/** The component ids a task's Consumed Requirements name, once each. */
export function consumedComponentIds(task) {
  const options = normalizeConsumedRequirements(task?.consumedRequirements).flatMap(
    (g) => g.options
  );
  const ids = options.map((option) => option.match.componentId).filter(Boolean);
  return [...new Set(ids)];
}
