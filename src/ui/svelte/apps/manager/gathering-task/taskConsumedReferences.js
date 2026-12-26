/**
 * What the gathering task editor flags about a task's Consumed requirements, read from the draft's
 * `consumedRequirements` and not its normalized form, so a row a save would drop is warned about
 * rather than silently gone. An address is the `ChoiceGroup` validation target the Consumed card
 * draws for that requirement, `ingredient-group-<id>`.
 */
import { normalizeConsumedRequirements } from '../../../../../models/consumedRequirements.js';

const groupsOf = (task) =>
  Array.isArray(task?.consumedRequirements) ? task.consumedRequirements : [];
const targetOf = (group) => `ingredient-group-${group?.id}`;
const idsOf = (options) => new Set((Array.isArray(options) ? options : []).map((o) => o?.id));

/** Whether the task consumes anything a save keeps. */
export const namesConsumed = (task) => normalizeConsumedRequirements(groupsOf(task)).length > 0;

/**
 * Each group holding an option a save would drop, `{ target }`: one with no component,
 * essence or tag picked, or a count below one. Such a group is saved without that option, and
 * without the group when none is left.
 */
export function incompleteConsumedReferences(task) {
  return groupsOf(task)
    .filter((group) => {
      const options = Array.isArray(group?.options) ? group.options : [];
      if (options.length === 0) return true;
      const kept = normalizeConsumedRequirements([{ options }])[0]?.options ?? [];
      return kept.length < options.length;
    })
    .map((group) => ({ target: targetOf(group) }));
}

/**
 * Each component or essence a stored group names that the catalogue does not hold, `{ target }`,
 * aimed at its group. No attempt can cover such an option; the task stays playable only through
 * another member of its group.
 */
export function staleConsumedReferences(task, catalogue) {
  const components = idsOf(catalogue?.componentOptions);
  const essences = idsOf(catalogue?.essenceOptions);
  return groupsOf(task).flatMap((group) =>
    (Array.isArray(group?.options) ? group.options : [])
      .map((option) => option?.match)
      .filter(
        (match) =>
          (match?.type === 'component' &&
            match.componentId &&
            !components.has(match.componentId)) ||
          (match?.type === 'essence' && match.essenceId && !essences.has(match.essenceId))
      )
      .map(() => ({ target: targetOf(group) }))
  );
}
