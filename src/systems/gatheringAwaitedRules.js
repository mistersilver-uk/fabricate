/**
 * What a write keeps while the world awaits the `1.41.0` gathering rules migration
 * (`awaitsGatheringRulesUpgrade`): the event rules a place held of its own, a task's own reward
 * selection, and a slice's absent `rules`, each as stored, since that migration votes on them. A
 * deferred pass retries on the next load, so a save in between must leave them as it found them.
 * Nothing at runtime reads the kept values; from `1.41.0` on, writers drop them.
 */
import { cloneJson, isPlainObject } from '../utils/scalars.js';

import {
  awaitsGatheringRulesUpgrade,
  MIGRATION_VERSION_SETTING,
} from './gatheringResolutionMode.js';

/** Whether the world whose settings `getSetting` reads awaits the `1.41.0` migration. */
export const awaitsRulesUpgradeIn = (getSetting) =>
  awaitsGatheringRulesUpgrade(getSetting?.(MIGRATION_VERSION_SETTING));

/** The event rules a place could hold of its own before `1.41.0`, `hazard*` spellings included. */
export const RETIRED_PLACE_RULE_KEYS = Object.freeze([
  'eventSelectionMode',
  'eventLimit',
  'eventPolicy',
  'hazardSelectionMode',
  'hazardLimit',
  'hazardPolicy',
]);

/** `record`'s own event rules exactly as stored, neither defaulted nor validated. */
export function retiredPlaceRules(record) {
  if (!isPlainObject(record)) return {};
  const kept = {};
  for (const key of RETIRED_PLACE_RULE_KEYS) {
    if (Object.hasOwn(record, key)) kept[key] = cloneJson(record[key]);
  }
  return kept;
}

/** `record` without any event rule of its own, for a reader that must never see one. */
export function withoutRetiredPlaceRules(record) {
  if (!isPlainObject(record)) return record;
  const rest = { ...record };
  for (const key of RETIRED_PLACE_RULE_KEYS) delete rest[key];
  return rest;
}

/** Whether a stored slice authored no rules the migration would keep: none, or the Progressive
 * events switch alone. */
function storesNoAuthoredRules(slice) {
  const rules = slice?.rules;
  return !isPlainObject(rules) || Object.keys(rules).every((key) => key === 'progressiveEvents');
}

/**
 * `next`, a normalized gathering config about to be written over `stored`, with what the migration
 * reads put back as stored: each slice that authored no rules keeps its `rules` absent, or its
 * Progressive switch alone, unless the write edited that system's rules (`authored`, system ids);
 * and each task keeps its own `itemSelectionMode`. Mutates and answers `next`.
 */
export function keepAwaitedGatheringRules(next, stored, { authored = new Set() } = {}) {
  for (const [systemId, slice] of Object.entries(next?.systems ?? {})) {
    if (!isPlainObject(slice)) continue;
    const storedSlice = stored?.systems?.[systemId];
    if (!authored.has(systemId) && storesNoAuthoredRules(storedSlice)) {
      if (isPlainObject(storedSlice?.rules)) slice.rules = cloneJson(storedSlice.rules);
      else delete slice.rules;
    }
    const storedTasks = new Map(
      (Array.isArray(storedSlice?.tasks) ? storedSlice.tasks : [])
        .filter((task) => isPlainObject(task) && task.id !== undefined)
        .map((task) => [String(task.id), task])
    );
    for (const task of Array.isArray(slice.tasks) ? slice.tasks : []) {
      const own = storedTasks.get(String(task?.id));
      if (own && Object.hasOwn(own, 'itemSelectionMode')) {
        task.itemSelectionMode = cloneJson(own.itemSelectionMode);
      }
    }
  }
  return next;
}

/** `next` as {@link keepAwaitedGatheringRules} keeps it where the world awaits the migration. */
export function keptWhileAwaited(getSetting, next, stored, options) {
  return awaitsRulesUpgradeIn(getSetting) ? keepAwaitedGatheringRules(next, stored, options) : next;
}
