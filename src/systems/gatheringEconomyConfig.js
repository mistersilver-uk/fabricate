/**
 * A system's gathering economy block, `gatheringConfig.systems[id].economy`: the stamina and
 * resource-node switches, stamina's pool and regeneration, and the stored defaults a task's new
 * node pool is copied from. Its normaliser and the merge a write makes inside its queue turn.
 */
import { cloneJson } from '../utils/scalars.js';

import { normalizeNodeDefaults } from './gatheringNodeConfig.js';

// Legacy limitation-mode values, read only to map them onto the two switches.
const ECONOMY_MODES = new Set(['none', 'stamina', 'nodes']);
const STAMINA_REGEN_POLICIES = new Set(['none', 'overTime']);
// The pre-1.2.0 stamina-regen policy, read as `overTime` so an unmigrated world still regenerates;
// distinct from the node-respawn `elapsedTime` value.
const LEGACY_STAMINA_REGEN_POLICY_MAP = Object.freeze({ elapsedTime: 'overTime' });
const STAMINA_REGEN_UNITS = new Set(['minutes', 'hours', 'days', 'weeks']);

function stringOrFallback(value, fallback) {
  const normalized = String(value ?? '').trim();
  return normalized || fallback;
}

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** The stored node defaults, or `null` when none are stored. */
function storedNodeDefaults(nodes) {
  return isPlainObject(nodes?.defaults) ? normalizeNodeDefaults(nodes.defaults) : null;
}

/**
 * A system's economy block, its two switches independent, `nodes.defaults` only when stored, and
 * no `resolutionMode`. A legacy `mode` maps to the switches only when neither switch key exists.
 *
 * @returns {{stamina: {enabled: boolean, regen: object},
 *   nodes: {enabled: boolean, defaults?: object}}}
 */
export function normalizeGatheringEconomy(raw = {}) {
  const regen = raw?.stamina?.regen || {};
  // A flag counts as present when its key exists, not when it is truthy.
  const hasStaminaFlag =
    raw?.stamina != null && Object.prototype.hasOwnProperty.call(raw.stamina, 'enabled');
  const hasNodesFlag =
    raw?.nodes != null && Object.prototype.hasOwnProperty.call(raw.nodes, 'enabled');
  const legacyMode = ECONOMY_MODES.has(raw?.mode) ? raw.mode : 'none';
  const staminaEnabled = hasStaminaFlag ? raw.stamina.enabled === true : legacyMode === 'stamina';
  const nodesEnabled = hasNodesFlag ? raw.nodes.enabled === true : legacyMode === 'nodes';
  const defaults = storedNodeDefaults(raw?.nodes);
  return {
    stamina: {
      enabled: staminaEnabled,
      // Expressions rolled once per character at seed time; a blank `start` starts full.
      max: stringOrFallback(raw?.stamina?.max, ''),
      start: stringOrFallback(raw?.stamina?.start, ''),
      regen: {
        policy: STAMINA_REGEN_POLICIES.has(regen.policy)
          ? regen.policy
          : (LEGACY_STAMINA_REGEN_POLICY_MAP[regen.policy] ?? 'none'),
        unit: STAMINA_REGEN_UNITS.has(regen.unit) ? regen.unit : 'hours',
        // One expression, a number or a formula with character references, evaluated per actor.
        amount: stringOrFallback(regen.amount, ''),
        lastRoll:
          regen.lastRoll && typeof regen.lastRoll === 'object' ? cloneJson(regen.lastRoll) : null,
      },
    },
    nodes: { enabled: nodesEnabled, ...(defaults && { defaults }) },
  };
}

/**
 * The block a write leaves over `stored`. A `patch` changes only the keys it names in `stamina`
 * or `nodes`, replacing `nodes.defaults` whole and clearing it on `null`. A whole `economy` is
 * read as today, except that stored defaults survive unless it names `nodes.defaults` itself.
 */
export function nextGatheringEconomy(stored, { economy, patch } = {}) {
  const current = normalizeGatheringEconomy(stored ?? null);
  if (isPlainObject(patch)) {
    const half = (key) =>
      isPlainObject(patch[key]) ? { ...current[key], ...patch[key] } : current[key];
    return normalizeGatheringEconomy({ stamina: half('stamina'), nodes: half('nodes') });
  }
  const next = normalizeGatheringEconomy(economy);
  if (Object.hasOwn(economy?.nodes ?? {}, 'defaults') || !current.nodes.defaults) return next;
  return { ...next, nodes: { ...next.nodes, defaults: current.nodes.defaults } };
}

/** Whether `stored` already reads as `economy`, so writing it would change nothing. */
export function sameGatheringEconomy(stored, economy) {
  return JSON.stringify(normalizeGatheringEconomy(stored ?? null)) === JSON.stringify(economy);
}

/**
 * Whether the manager must refresh its copy after a write that left `next`: the stamina switch or
 * anything about nodes changed. Never for a write that answered nothing or a stamina formula.
 */
export function economyNeedsRefresh(previous, next) {
  if (!isPlainObject(next)) return false;
  const before = normalizeGatheringEconomy(previous ?? null);
  if (before.stamina.enabled !== (next.stamina?.enabled === true)) return true;
  return JSON.stringify(before.nodes) !== JSON.stringify(normalizeGatheringEconomy(next).nodes);
}
