/**
 * A system's gathering economy block, `gatheringConfig.systems[id].economy`: the stamina and
 * resource-node switches and stamina's pool and regeneration, normalised on read and write.
 */
import { cloneJson } from '../utils/scalars.js';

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

/**
 * A system's economy block, its two switches independent, and no `resolutionMode`. A legacy `mode`
 * maps to the switches only when neither switch key exists.
 *
 * @returns {{stamina: {enabled: boolean, regen: object}, nodes: {enabled: boolean}}}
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
    nodes: { enabled: nodesEnabled },
  };
}
