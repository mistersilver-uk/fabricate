/**
 * What the gathering task editor flags about a task's Tool references. Requirement ids match
 * `toolRequirementRows.js`: a group by its own id, a single Tool as `single:<id>`. An address is
 * the `ChoiceGroup` validation target the Required tools card draws for that requirement.
 */
import { alternativesOf, groupToolIdsOf } from '../../../../../models/toolAlternatives.js';

/** The control a stale reference's row focuses when the library is empty and draws no rows. */
export const TASK_TOOLS_CLEAR_TARGET = 'gathering-task-tools-clear';

const singlesOf = (task) => (Array.isArray(task?.toolIds) ? task.toolIds : []);

/**
 * The task's requirements as `{ id, toolIds }`, groups first, as the card draws them; a group's
 * Tools include its all-of entries', each once.
 */
function requirementsOf(task) {
  return [
    ...alternativesOf(task).map((group) => ({
      id: group.id,
      toolIds: [...new Set(groupToolIdsOf(group))],
    })),
    ...singlesOf(task).map((toolId) => ({ id: `single:${toolId}`, toolIds: [toolId] })),
  ];
}

/** Whether the task names any Tool. */
export const namesTools = (task) => requirementsOf(task).some((entry) => entry.toolIds.length > 0);

/**
 * Each reference to a Tool the library does not hold, `{ toolId, target }`, in drawn order, aimed
 * at the requirement that holds it. Over an empty library no row is drawn, so every target is the
 * card's clear button.
 */
export function staleToolReferences(task, library) {
  const tools = Array.isArray(library) ? library : [];
  const known = new Set(tools.map((tool) => tool?.id));
  return requirementsOf(task).flatMap((entry) =>
    entry.toolIds
      .filter((toolId) => !known.has(toolId))
      .map((toolId) => ({
        toolId,
        target: tools.length === 0 ? TASK_TOOLS_CLEAR_TARGET : `ingredient-group-${entry.id}`,
      }))
  );
}

/**
 * Each reference to a Tool the library holds switched off, `{ toolId, target }`, in drawn order,
 * aimed at the requirement that holds it: no player can use it.
 */
export function switchedOffToolReferences(task, library) {
  const off = new Set(
    (Array.isArray(library) ? library : [])
      .filter((tool) => tool?.enabled === false)
      .map((tool) => tool.id)
  );
  return requirementsOf(task).flatMap((entry) =>
    entry.toolIds
      .filter((toolId) => off.has(toolId))
      .map((toolId) => ({ toolId, target: `ingredient-group-${entry.id}` }))
  );
}

/**
 * Each Tool more than one requirement names, `{ toolId, target }`, addressed to the first group
 * that names it.
 */
export function repeatedToolReferences(task) {
  const holders = new Map();
  for (const entry of requirementsOf(task)) {
    for (const toolId of new Set(entry.toolIds)) {
      holders.set(toolId, [...(holders.get(toolId) ?? []), entry.id]);
    }
  }
  return [...holders]
    .filter(([, ids]) => ids.length > 1)
    .map(([toolId, ids]) => ({ toolId, target: `ingredient-group-${ids[0]}` }));
}
