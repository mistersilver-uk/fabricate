/**
 * A gathering task's required Tools: its `toolIds`, each required, and its `toolAlternatives`,
 * each satisfied by any one of its members, resolved against the system's Tool library and checked
 * for the start, the listing and completion. Every collaborator arrives as an argument.
 */
import {
  classifyGatheringToolStates,
  resolvePresentComponentIds,
  resolvePresentToolIds,
} from '../gatheringToolRuntime.js';
import { alternativesOf, toolAlternativeStandIn } from '../models/toolAlternatives.js';
import { resolveToolDisplayImage, resolveToolDisplayName } from '../models/toolDisplay.js';

import { iterableToArray, normalizeStringList, stringOrNull } from './gatheringEngineInternals.js';

const DEFAULT_TOOL_IMG = 'icons/svg/item-bag.svg';

/** The id a group's blocked reference carries when none of its members can be used. */
export const groupReferenceId = (group) => `alternatives:${String(group?.id ?? '')}`;

/**
 * `{ tools, missingToolIds, disabledToolIds }` for `task` against the environment's Tool library.
 * A required id the library lacks or has switched off is a blocked reference. A group uses only
 * its members in the library and enabled: none is a blocked reference, one is that Tool, and more
 * are one stand-in carrying them as `alternatives`, named and drawn through `describe`.
 */
export function resolveTaskTools({ environment, task, describe } = {}) {
  const library =
    environment?.__libraryTools instanceof Map ? environment.__libraryTools : new Map();
  const tools = [];
  const missingToolIds = [];
  const disabledToolIds = [];
  for (const toolId of normalizeStringList(task?.toolIds)) {
    const tool = library.get(toolId) ?? null;
    if (!tool) missingToolIds.push(toolId);
    else if (tool.enabled === false) disabledToolIds.push(toolId);
    else tools.push(tool);
  }
  for (const group of alternativesOf(task)) {
    const usable = normalizeStringList(group?.toolIds)
      .map((toolId) => library.get(toolId))
      .filter((tool) => tool && tool.enabled !== false);
    const toolIds = usable.map((tool) => tool.id);
    const standIn = toolAlternativeStandIn({ id: group?.id, toolIds }, usable, describe);
    if (standIn) tools.push(standIn);
    else missingToolIds.push(groupReferenceId(group));
  }
  tools.push(...iterableToArray(task?.tools)); // ratchet-exempt(world-scope): not-a-system
  return { tools, missingToolIds, disabledToolIds };
}

/** Whether a resolution holds a reference no character can satisfy. */
export function hasBlockedToolReferences(resolvedTools) {
  return (
    iterableToArray(resolvedTools?.missingToolIds).length > 0 ||
    iterableToArray(resolvedTools?.disabledToolIds).length > 0
  );
}

/** The `TOOL_BLOCKED` reason's data. */
export function toolBlockedData({ task, resolvedTools, toolResult = null }) {
  return {
    taskId: stringOrNull(task?.id),
    missingToolIds: iterableToArray(resolvedTools?.missingToolIds),
    disabledToolIds: iterableToArray(resolvedTools?.disabledToolIds),
    missing: iterableToArray(toolResult?.missing),
    failedRequirements: iterableToArray(toolResult?.failedRequirements),
  };
}

/** A Tool availability answer as the engine reads it, keeping the matched owned items. */
export function normalizeToolResult(result) {
  if (result === true) return { available: true, missing: [], failedRequirements: [], items: [] };
  if (result === false || !result || typeof result !== 'object') {
    return { available: false, missing: [], failedRequirements: [], items: [] };
  }
  return {
    available: result.available === true,
    missing: iterableToArray(result.missing),
    failedRequirements: iterableToArray(result.failedRequirements),
    items: iterableToArray(result.items),
  };
}

/**
 * Availability with no availability service: a Tool is satisfied only when the station's
 * `presentTools` holds it for this task's system, and a stand-in when it holds any alternative.
 */
export function presentToolsAvailability({ tools, presentTools, system, task }) {
  const presentScope = { presentTools, systemId: system?.id ?? task?.craftingSystemId ?? null };
  const presentComponents = resolvePresentComponentIds(presentScope);
  const presentToolIds = resolvePresentToolIds(presentScope);
  const present = (tool) =>
    presentToolIds.has(tool?.id) || presentComponents.has(tool?.componentId);
  const missing = tools.filter((tool) => !(tool?.alternatives ?? [tool]).some(present));
  return { available: missing.length === 0, missing, failedRequirements: [], items: [] };
}

/**
 * `{ data }` when the task's Tools refuse it, else null: a blocked reference, then the check
 * `checkTools(tools)` answers. `redact` nulls the data, as an opaque blind task needs.
 */
export async function taskToolRefusal({ task, resolvedTools, redact, checkTools }) {
  if (hasBlockedToolReferences(resolvedTools)) {
    return { data: redact ? null : toolBlockedData({ task, resolvedTools }) };
  }
  const { tools } = resolvedTools; // ratchet-exempt(world-scope): not-a-system
  if (tools.length === 0) return null;
  const toolResult = await checkTools(tools);
  if (toolResult.available === true) return null;
  return { data: redact ? null : toolBlockedData({ task, resolvedTools, toolResult }) };
}

/**
 * The required-tools list, each `{ id, name, img, state, required: true }` with `state` from
 * {@link classifyGatheringToolStates}, the matcher attempt validation uses. A group reads as one
 * entry named for its usable members, in the state of the one an attempt would use. A blocked
 * reference is `missing` under its raw id. Tolerates a null actor or system.
 */
export function taskToolStates({
  actor,
  system,
  environment,
  task,
  componentsById,
  craftingSystemManager,
  presentTools = null,
  unknownLabel,
}) {
  const linked = (tool) => componentsById.get(stringOrNull(tool?.componentId)) ?? null;
  const nameOf = (tool) => resolveToolDisplayName(tool, linked(tool), unknownLabel);
  const imgOf = (tool) => resolveToolDisplayImage(tool, linked(tool));
  const { tools, missingToolIds, disabledToolIds } = resolveTaskTools({
    environment,
    task,
    describe: { nameOf, imgOf },
  });
  const states = classifyGatheringToolStates({
    actor,
    system,
    task,
    tools,
    craftingSystemManager,
    presentTools,
  });
  const resolved = states.map(({ tool, state }) => ({
    id: stringOrNull(tool?.id) || stringOrNull(tool?.componentId),
    name: nameOf(tool),
    img: imgOf(tool),
    state,
    required: true,
  }));
  for (const toolId of [...missingToolIds, ...disabledToolIds]) {
    const id = stringOrNull(toolId);
    if (id)
      resolved.push({ id, name: id, img: DEFAULT_TOOL_IMG, state: 'missing', required: true });
  }
  return resolved;
}
