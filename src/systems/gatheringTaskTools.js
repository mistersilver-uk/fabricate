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
  const library = libraryOf(environment);
  const tools = [];
  const missingToolIds = [];
  const disabledToolIds = [];
  for (const toolId of normalizeStringList(task?.toolIds)) {
    const tool = library.get(toolId) ?? null;
    if (!tool) missingToolIds.push(toolId);
    else if (tool.enabled === false) disabledToolIds.push(toolId);
    else tools.push(tool);
  }
  // A group naming a Tool the task already requires is met by that requirement and adds nothing.
  const required = new Set(tools.map((tool) => tool.id));
  for (const group of alternativesOf(task)) {
    const usable = normalizeStringList(group?.toolIds)
      .map((toolId) => library.get(toolId))
      .filter((tool) => tool && tool.enabled !== false);
    if (usable.some((tool) => required.has(tool.id))) continue;
    const toolIds = usable.map((tool) => tool.id);
    const standIn = toolAlternativeStandIn({ id: group?.id, toolIds }, usable, describe);
    if (standIn) tools.push(standIn);
    else missingToolIds.push(groupReferenceId(group));
  }
  tools.push(...iterableToArray(task?.tools)); // ratchet-exempt(world-scope): not-a-system
  return { tools, missingToolIds, disabledToolIds };
}

/**
 * The Tools an attempt uses, each any-one-of stand-in replaced by `toolAvailability.choose`, the
 * gate-aware choice the start check makes; without that service the matcher's first match stands.
 */
export async function chosenTaskTools({ toolAvailability, tools, ...context }) {
  if (typeof toolAvailability?.choose !== 'function') return tools;
  return toolAvailability.choose({ ...context, tools });
}

const libraryOf = (environment) =>
  environment?.__libraryTools instanceof Map ? environment.__libraryTools : new Map();

/**
 * A blocked group's listing name: its members the library still holds, switched off or not, named
 * as a stand-in names them, else `unavailableLabel`; never the raw group reference.
 */
function blockedGroupName({ group, library, describe, unavailableLabel }) {
  const members = normalizeStringList(group?.toolIds)
    .map((toolId) => library.get(toolId))
    .filter(Boolean);
  const toolIds = members.map((tool) => tool.id);
  const named = toolAlternativeStandIn({ id: group?.id, toolIds }, members, describe);
  return named ? describe.nameOf(named) : unavailableLabel;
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
 * entry named for its usable members, and adds `anyOf: true` with `chosenName`. Its state, image
 * and `chosenName` are the alternative the start would use, the gate-aware choice of
 * `toolAvailability.choose`; when no held alternative passes its gates, the first held one, whose
 * failure the start's refusal names; else null. A blocked reference, which no item can meet, is
 * `missing` and `blocked: true` under its raw id. Tolerates a null actor or system.
 */
export async function taskToolStates({
  actor,
  system,
  environment,
  task,
  componentsById,
  craftingSystemManager,
  presentTools = null,
  toolAvailability = null,
  unknownLabel,
  unavailableLabel,
}) {
  const linked = (tool) => componentsById.get(stringOrNull(tool?.componentId)) ?? null;
  const nameOf = (tool) => resolveToolDisplayName(tool, linked(tool), unknownLabel);
  const imgOf = (tool) => resolveToolDisplayImage(tool, linked(tool));
  const describe = { nameOf, imgOf };
  const { tools, missingToolIds, disabledToolIds } = resolveTaskTools({
    environment,
    task,
    describe,
  });
  const groups = new Map(alternativesOf(task).map((group) => [groupReferenceId(group), group]));
  const library = libraryOf(environment);
  const context = { actor, system, task, craftingSystemManager, presentTools };
  const picked = await chosenTaskTools({ toolAvailability, tools, environment, ...context });
  const states = classifyGatheringToolStates({ ...context, tools }).map((entry, index) => {
    const pick = picked[index];
    if (!entry.tool?.alternatives || !pick || pick === entry.tool) return entry;
    const [own] = classifyGatheringToolStates({ ...context, tools: [pick] });
    return { ...entry, state: own.state, chosen: pick };
  });
  const resolved = states.map(({ tool, state, chosen }) => ({
    id: stringOrNull(tool?.id) || stringOrNull(tool?.componentId),
    name: nameOf(tool),
    img: imgOf(chosen ?? tool),
    state,
    required: true,
    ...(Array.isArray(tool?.alternatives) && {
      anyOf: true,
      chosenName: chosen ? nameOf(chosen) : null,
    }),
  }));
  for (const toolId of [...missingToolIds, ...disabledToolIds]) {
    const id = stringOrNull(toolId);
    if (!id) continue;
    const group = groups.get(id);
    const name = group ? blockedGroupName({ group, library, describe, unavailableLabel }) : id;
    const anyOf = group ? { anyOf: true, chosenName: null } : {};
    const entry = { id, name, img: DEFAULT_TOOL_IMG, state: 'missing', required: true };
    resolved.push({ ...entry, blocked: true, ...anyOf });
  }
  return resolved;
}
