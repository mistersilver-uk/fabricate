import { consumedRequirementsEntry } from '../models/consumedRequirements.js';
import { toolAlternativesEntry } from '../models/toolAlternatives.js';
import { authoredCheckModifierIds } from '../utils/checkModifierPicks.js';
import { authoredFailureEvents } from '../utils/gatheringFailureEvents.js';
import { authoredFailureOutcome } from '../utils/gatheringFailureOutcome.js';
import { cloneJson, normalizeTag } from '../utils/scalars.js';

import { biomeCheckTermsEntry, placedBiomeCheck } from './gatheringBiomeCheckTerm.js';
import { hideConditionRequirements } from './gatheringConditionGate.js';
import { normalizeNodeConfig } from './gatheringNodeConfig.js';
import { normalizeGatheringResultGroups } from './gatheringResultGroups.js';
import { nonNegativeNumber } from './gatheringRichStateInternals.js';
import { modeSwitchOffOf } from './gatheringSwitchOffMarker.js';
import { authoredTaskMode, isGatheringSystemMode } from './gatheringTaskModes.js';
import {
  normalizeNullableAdjustment,
  normalizeNullableSuccesses,
} from './normalize/checkEvaluation.js';

export const LEGACY_DROP_SELECTION_MODES = new Set(['highestRankedDrop', 'allDrops']);

/** A runtime task's stamp when its caller gives none: no mode, so it cannot be gathered. */
const NO_MODE_STAMP = Object.freeze({ resolutionMode: null, checkEnabled: false });

/** Whether `slice` keeps each task's authored mode, the input of the `1.38.0` election that deletes
 * it: only one that stores no system mode yet, so a write before a failed or pending election
 * loses nothing. Every write of a slice that stores one leaves them out. */
export function keepsLegacyModes(slice) {
  return !isGatheringSystemMode(slice?.resolutionMode);
}

function toolIdsOf(toolIds) {
  return Array.isArray(toolIds) ? toolIds.map((id) => String(id ?? '').trim()).filter(Boolean) : [];
}

/** `null`, `undefined` and `''` stay null because `Number(null)` is a spurious `0` override. */
function dcOverrideOf(raw) {
  if ([null, undefined, ''].includes(raw)) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

/** The persisted projections' `enabled` and their marker, attached only when stored. */
function switchOffFields(task) {
  const modeSwitchOff = modeSwitchOffOf(task.modeSwitchOff);
  return {
    enabled: task.enabled !== false && !modeSwitchOff,
    ...(modeSwitchOff && { modeSwitchOff }),
  };
}

/** Fields attached only when authored: the modifier pick, failure feedback, ties, what is
 * consumed, and a forbidden player result order (absent reads as allowed, so only `false` is
 * stored). */
function authoredFields(task) {
  return {
    ...authoredCheckModifierIds(task.checkModifierIds),
    ...authoredFailureOutcome(task.failureOutcome),
    ...consumedRequirementsEntry(task.consumedRequirements),
    ...authoredFailureEvents(task.failureEvents),
    ...(task.allowPlayerResultReorder === false && { allowPlayerResultReorder: false }),
  };
}

/** The task's own difficulty overrides, and its chosen difficulty tier attached only when set. */
function overrideFields(task) {
  return {
    dcOverride: dcOverrideOf(task.dcOverride),
    adjustmentOverride: normalizeNullableAdjustment(task.adjustmentOverride),
    successesOverride: normalizeNullableSuccesses(task.successesOverride),
    ...checkTierFields(task.checkTierId),
  };
}

/** A tier id is kept as stored, never remapped, so a deleted tier still reads as missing. */
function checkTierFields(raw) {
  const checkTierId = typeof raw === 'string' ? raw.trim() : '';
  return checkTierId ? { checkTierId } : {};
}

/**
 * The admin store's task projection: random fallback ids, store-side helpers from `helpers`
 * (`img`, `tagList`, `conditionIdList`, `dropRow`, `modifierReferences`, `clonePlain`), the
 * modifier and time requirement as plain clones, `defaultEnvironmentId`, and `nodes` only when set.
 * `keepMode` false leaves out the task's authored `resolutionMode`, as a slice storing a mode does.
 */
export function normalizeStoreTask(task, randomID, helpers, keepMode = true) {
  const id = String(task.id || randomID());
  const rows = task.dropRows ?? task.itemDrops;
  const nodes = normalizeNodeConfig(task.nodes);
  const plainClone = (value) =>
    value && typeof value === 'object' ? helpers.clonePlain(value) : null;
  const biomes = helpers.tagList(task.biomes);
  return {
    id,
    name: String(task.name || 'Gather'),
    description: String(task.description || ''),
    img: String(task.img || helpers.img),
    ...switchOffFields(task),
    biomes,
    weather: helpers.conditionIdList(task.weather),
    timeOfDay: helpers.conditionIdList(task.timeOfDay),
    itemSelectionMode: task.itemSelectionMode === 'allDrops' ? 'allDrops' : 'highestRankedDrop',
    ...(keepMode && { resolutionMode: authoredTaskMode(task) }),
    resultGroups: normalizeGatheringResultGroups(task.resultGroups, {
      createId: () => randomID(),
      fallbackPrefix: id,
    }),
    dropRows: (Array.isArray(rows) ? rows : []).map((row) => helpers.dropRow(row, randomID)),
    staminaCost:
      Number.isFinite(Number(task.staminaCost)) && Number(task.staminaCost) > 0
        ? Number(task.staminaCost)
        : 0,
    staminaCostModifiers: helpers.modifierReferences(task.staminaCostModifiers, randomID),
    gatheringModifier: plainClone(task.gatheringModifier),
    timeRequirement: plainClone(task.timeRequirement),
    toolIds: toolIdsOf(task.toolIds),
    ...toolAlternativesEntry(task.toolAlternatives),
    defaultEnvironmentId:
      (typeof task.defaultEnvironmentId === 'string' ? task.defaultEnvironmentId.trim() : '') ||
      null,
    ...(nodes && { nodes }),
    ...authoredFields(task),
    ...biomeCheckTermsEntry(task.biomeCheckTerms, biomes),
    ...overrideFields(task),
  };
}

/**
 * The runtime's library read: ids derived from names, legacy `modifier` alias and drop selection
 * modes, `nodes` always a key, no `defaultEnvironmentId`, and `keepMode` as the store's. `helpers`
 * carries the service-private normalizers (`text`, `conditionIdList`, `itemDrop`,
 * `modifierReferences`, `modifierProvider`, `plainObjectOrNull`, `arrayOrEmpty`, `tagList`).
 */
export function normalizeLibraryTask(task, helpers, keepMode = true) {
  const id = helpers.text(task.id, `task-${normalizeTag(task.name) || 'gather'}`);
  const biomes = helpers.tagList(task.biomes);
  return {
    id,
    name: helpers.text(task.name, 'Gather'),
    description: helpers.text(task.description, ''),
    img: helpers.text(task.img, 'icons/svg/item-bag.svg'),
    ...switchOffFields(task),
    biomes,
    weather: helpers.conditionIdList(task.weather),
    timeOfDay: helpers.conditionIdList(task.timeOfDay),
    itemSelectionMode: LEGACY_DROP_SELECTION_MODES.has(task.itemSelectionMode)
      ? task.itemSelectionMode
      : 'highestRankedDrop',
    ...(keepMode && { resolutionMode: authoredTaskMode(task) }),
    resultGroups: normalizeGatheringResultGroups(task.resultGroups, { fallbackPrefix: id }),
    dropRows: helpers.arrayOrEmpty(task.dropRows ?? task.itemDrops).map(helpers.itemDrop),
    staminaCost: nonNegativeNumber(task.staminaCost, 0),
    staminaCostModifiers: helpers.modifierReferences(task.staminaCostModifiers),
    gatheringModifier: helpers.modifierProvider(task.gatheringModifier ?? task.modifier),
    timeRequirement: helpers.plainObjectOrNull(task.timeRequirement),
    toolIds: toolIdsOf(task.toolIds),
    ...toolAlternativesEntry(task.toolAlternatives),
    nodes: normalizeNodeConfig(task.nodes),
    ...authoredFields(task),
    ...biomeCheckTermsEntry(task.biomeCheckTerms, biomes),
    ...overrideFields(task),
  };
}

/**
 * The engine-facing projection of a normalized library task, without `nodes` (the caller merges
 * the per-environment pool), its required weather and time of day hidden on it. `mapDropRow`
 * applies the environment's drop-rate adjustment, and `stamp`, from `runtimeResolutionStamp`, is
 * the task's mode and check switch, never its own: absent, the task has no mode and cannot be
 * gathered. `place`, the `{ environment, rules }` it is listed in, places the biome check terms of a
 * task its stamp does not make d100.
 */
export function projectRuntimeTask(normalized, mapDropRow, stamp = NO_MODE_STAMP, place = {}) {
  const runtimeTask = {
    id: normalized.id,
    name: normalized.name,
    description: normalized.description,
    img: normalized.img,
    enabled: normalized.enabled,
    resolutionMode: stamp.resolutionMode,
    checkEnabled: stamp.checkEnabled,
    itemSelectionMode: normalized.itemSelectionMode,
    dropRows: normalized.dropRows.map(mapDropRow),
    staminaCost: normalized.staminaCost,
    staminaCostModifiers: Array.isArray(normalized.staminaCostModifiers)
      ? cloneJson(normalized.staminaCostModifiers)
      : [],
    gatheringModifier: normalized.gatheringModifier,
    resultGroups: cloneJson(normalized.resultGroups),
    ...authoredFields(normalized),
    ...(stamp.resolutionMode !== 'd100' && placedBiomeCheck(normalized, place)),
    dcOverride: normalized.dcOverride,
    adjustmentOverride: normalized.adjustmentOverride,
    successesOverride: normalized.successesOverride,
    ...checkTierFields(normalized.checkTierId),
    catalysts: [],
    toolIds: Array.isArray(normalized.toolIds) ? [...normalized.toolIds] : [],
    ...toolAlternativesEntry(normalized.toolAlternatives),
  };
  if (normalized.timeRequirement)
    runtimeTask.timeRequirement = cloneJson(normalized.timeRequirement);
  return hideConditionRequirements(runtimeTask, normalized);
}
