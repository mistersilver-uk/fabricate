/**
 * The canonical gathering resource-node normalizers. A node is config and state:
 * `{ enabled, max, current, depletionTiming, respawn, depletedBehavior?, showCountsToPlayers? }`.
 * Library tasks carry the config; each environment keeps its own state in
 * `environment.nodeRuntime[taskId]`, so a task depletes independently per environment. Respawn
 * `policy` is `manual` (GM restock only), `overTime` (per elapsed interval, by `gainMode`
 * `guaranteed` adding `gainAmount`, `chance`, `expression` or `refill`) or `nonRegenerating`
 * (never regrows or restocks).
 * The interval is `intervalUnit` plus `intervalAmount`, resolved against the world calendar; a
 * legacy `intervalSeconds` is kept until the node-interval migration rewrites it.
 */

import { cloneJson, numberOrNull } from '../utils/scalars.js';

import { storedPoolWriteFields } from './gatheringPoolWriteKey.js';

export const VALID_DEPLETION_TIMINGS = new Set(['onStart', 'onSuccess']);
export const VALID_RESPAWN_POLICIES = new Set(['manual', 'overTime', 'nonRegenerating']);
export const VALID_RESPAWN_GAIN_MODES = new Set(['guaranteed', 'chance', 'expression', 'refill']);
export const VALID_RESPAWN_UNITS = new Set(['minutes', 'hours', 'days', 'weeks']);

// Pre-0.4.0 policies, mapped at read time too, as `POLICY_MAP` in `migrateNodeRespawnModes.js`
// does, so an unmigrated world still respawns rather than coercing to `manual`.
const LEGACY_RESPAWN_POLICY_MAP = Object.freeze({
  none: { policy: 'manual' },
  elapsedTime: { policy: 'overTime', gainMode: 'guaranteed' },
  probability: { policy: 'overTime', gainMode: 'chance' },
  manualAndElapsedTime: { policy: 'overTime', gainMode: 'chance' },
});

/**
 * The nodes a `guaranteed` interval adds: a whole number of at least 1, fractions rounded down and
 * anything unreadable 1, so an absent amount reads exactly as 1.
 */
export function respawnGainAmount(value) {
  const amount = Math.floor(Number(value));
  return Number.isFinite(amount) && amount >= 1 ? amount : 1;
}

/**
 * A respawn block; an unknown policy is `manual` and an unknown gain mode `guaranteed`.
 * `gainAmount` is kept under every gain mode, as `chance` and `amountExpression` are, and stored
 * only above 1.
 */
export function normalizeRespawn(data = null) {
  if (!data || typeof data !== 'object') return { policy: 'manual' };
  const legacy = LEGACY_RESPAWN_POLICY_MAP[data.policy];
  const policy = VALID_RESPAWN_POLICIES.has(data.policy)
    ? data.policy
    : (legacy?.policy ?? 'manual');
  // A pool that never regrows carries none of the timing or gain fields.
  if (policy === 'nonRegenerating') return { policy: 'nonRegenerating' };
  const gainMode = VALID_RESPAWN_GAIN_MODES.has(data.gainMode)
    ? data.gainMode
    : (legacy?.gainMode ?? 'guaranteed');
  const chance = numberOrNull(data.chance);
  const amountExpression =
    typeof data.amountExpression === 'string' ? data.amountExpression.trim() : '';
  const gainAmount = respawnGainAmount(data.gainAmount);
  const base = {
    policy,
    gainMode,
    ...(gainAmount > 1 && { gainAmount }),
    chance: chance ?? 0,
    amountExpression,
    lastEvaluatedWorldTime: numberOrNull(data.lastEvaluatedWorldTime),
    nextEvaluationWorldTime: numberOrNull(data.nextEvaluationWorldTime),
    lastRoll: data.lastRoll && typeof data.lastRoll === 'object' ? cloneJson(data.lastRoll) : null,
  };
  // The legacy `intervalSeconds` only when neither unit field is present.
  if (data.intervalUnit !== undefined || data.intervalAmount !== undefined) {
    const intervalUnit = VALID_RESPAWN_UNITS.has(data.intervalUnit) ? data.intervalUnit : 'hours';
    const intervalAmount = numberOrNull(data.intervalAmount);
    return { ...base, intervalUnit, intervalAmount: intervalAmount ?? 0 };
  }
  return { ...base, intervalSeconds: numberOrNull(data.intervalSeconds) ?? 0 };
}

function trimmedOrNull(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}

/**
 * What a placed interactable's linked marker does while its node is depleted, or `null` for
 * nothing: `swapImage` retextures a Tile until respawn, and `postfixName` labels a Drawing
 * "(depleted)". Unrelated to `depletionTiming`, which is when a node decrements.
 */
export function normalizeDepletedBehavior(data = null) {
  if (!data || typeof data !== 'object') return null;

  const behavior = {};
  const swapImage = trimmedOrNull(data.swapImage);
  if (swapImage) behavior.swapImage = swapImage;
  if (data.postfixName === true) behavior.postfixName = true;
  return Object.keys(behavior).length > 0 ? behavior : null;
}

const NODE_SCHEMA_FIELDS = new Set([
  'enabled',
  'max',
  'current',
  'depletionTiming',
  'respawn',
  'showCountsToPlayers',
  'depletedBehavior',
  'maxCount',
  'availableCount',
]);

/** A stored pool's fields outside the node schema, the Pool Write Key's among them. */
export function nodeExtraFields(data) {
  const extras = {};
  for (const [field, value] of Object.entries(data ?? {})) {
    if (!NODE_SCHEMA_FIELDS.has(field) && value !== undefined) extras[field] = cloneJson(value);
  }
  return extras;
}

/**
 * A node, or `null` when there is none; a stored `current` is kept, never reset. The Pool Write
 * Key fields always survive, and `keepExtras` keeps every other unknown field of a stored pool.
 */
export function normalizeNodeConfig(data = null, { keepExtras = false } = {}) {
  if (!data || typeof data !== 'object') return null;
  const max = numberOrNull(data.max ?? data.maxCount);
  const current = numberOrNull(data.current ?? data.availableCount);
  const config = {
    enabled: data.enabled === true || max !== null || current !== null,
    max: max ?? 0,
    current: current ?? max ?? 0,
    depletionTiming: VALID_DEPLETION_TIMINGS.has(data.depletionTiming)
      ? data.depletionTiming
      : 'onStart',
    respawn: normalizeRespawn(data.respawn),
  };
  if (data.showCountsToPlayers === true) config.showCountsToPlayers = true;
  const depletedBehavior = normalizeDepletedBehavior(data.depletedBehavior);
  if (depletedBehavior) config.depletedBehavior = depletedBehavior;
  if (!config.enabled) return null;
  return { ...(keepExtras ? nodeExtraFields(data) : storedPoolWriteFields(data)), ...config };
}

/**
 * A placed interactable's own pool: a node as {@link normalizeNodeConfig} reads it, except that
 * it takes neither new respawn rule, so `refill` reads as one node per interval and `gainAmount`
 * is dropped. Every canvas reader and writer goes through it.
 */
export function normalizeIndependentNode(data = null) {
  const node = normalizeNodeConfig(data);
  if (!node || node.respawn.policy === 'nonRegenerating') return node;
  const { gainAmount: _dropped, ...respawn } = node.respawn;
  if (respawn.gainMode === 'refill') respawn.gainMode = 'guaranteed';
  return { ...node, respawn };
}

/**
 * Consume one unit without mutating the input, clamping `current` into `[0, max]`; a missing
 * `max` means no cap, never zero. An `overTime` pool's first depletion seeds its anchor at
 * `worldTime`, or the first advance would only re-anchor. The acting client and the GM applier
 * (`gatheringNodeSocket.js`) share it.
 */
export function depleteNodeOnce(node, { worldTime = 0 } = {}) {
  if (!node || typeof node !== 'object') return null;
  const max = numberOrNull(node.max);
  const decremented = Math.max(0, Number(node.current || 0) - 1);
  const current = max === null ? decremented : Math.min(max, decremented);
  const next = { ...cloneJson(node), current };
  if (next.respawn?.policy === 'overTime' && next.respawn.lastEvaluatedWorldTime == null) {
    next.respawn = {
      ...next.respawn,
      lastEvaluatedWorldTime: Number(worldTime) || 0,
    };
  }
  return next;
}

/** A per-environment `taskId` to node map, dropping entries that are not nodes. */
export function normalizeNodeRuntime(data = null) {
  if (!data || typeof data !== 'object') return {};
  const out = {};
  for (const [taskId, value] of Object.entries(data)) {
    const node = normalizeNodeConfig(value, { keepExtras: true });
    if (node) out[String(taskId)] = node;
  }
  return out;
}

/**
 * Whether this commit consumes the node for a multi-commit run. A timed run commits at
 * `waitingStart` and `timedMaturity`, and `shouldDepleteNode` is true at both for `onStart`, so
 * `onStart` consumes at start and `onSuccess` at resolution; an `immediate` attempt always does.
 *
 * @param {'immediate'|'waitingStart'|'timedMaturity'} phase
 */
export function depletionPhaseMatches(node, phase) {
  if (phase !== 'waitingStart' && phase !== 'timedMaturity') return true;
  const consumesOnStart = node?.depletionTiming !== 'onSuccess';
  return consumesOnStart ? phase === 'waitingStart' : phase === 'timedMaturity';
}

/** Whether `outcome` consumes `task`'s node: always on start, only a success on success. */
export function shouldDepleteNode(task, outcome) {
  if (!task?.nodes) return false;
  if (task.nodes.depletionTiming === 'onSuccess') return outcome?.status === 'succeeded';
  return true;
}

/** The rule a new pool takes when a system stores no defaults: 1 node, on start, GM restock. */
export const BUILT_IN_NODE_DEFAULTS = Object.freeze({
  max: 1,
  depletionTiming: 'onStart',
  respawn: Object.freeze({
    policy: 'manual',
    gainMode: 'guaranteed',
    amountExpression: '',
    chance: 0,
    intervalUnit: 'days',
    intervalAmount: 1,
  }),
});

/** A default's respawn: the authoring fields only, and an interval of 1 day when it has none. */
function normalizeDefaultRespawn(data) {
  const readable = data && typeof data === 'object' && !Array.isArray(data);
  const respawn = normalizeRespawn(readable ? data : BUILT_IN_NODE_DEFAULTS.respawn);
  if (respawn.policy === 'nonRegenerating') return respawn;
  const { policy, gainMode, gainAmount, amountExpression, chance } = respawn;
  const amount = Math.floor(Number(respawn.intervalAmount));
  const timed = respawn.intervalUnit && amount >= 1;
  return {
    policy,
    gainMode,
    ...(gainAmount && { gainAmount }),
    amountExpression,
    chance,
    intervalUnit: timed ? respawn.intervalUnit : 'days',
    intervalAmount: timed ? amount : 1,
  };
}

/**
 * A system's stored `economy.nodes.defaults`: each missing or unreadable field takes its built-in
 * value. It carries no count, anchor, roll, marker behaviour or pool-write field.
 */
export function normalizeNodeDefaults(data = null) {
  const source = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  const max = Math.floor(Number(source.max));
  return {
    max: Number.isFinite(max) && max >= 1 ? max : BUILT_IN_NODE_DEFAULTS.max,
    depletionTiming: VALID_DEPLETION_TIMINGS.has(source.depletionTiming)
      ? source.depletionTiming
      : BUILT_IN_NODE_DEFAULTS.depletionTiming,
    respawn: normalizeDefaultRespawn(source.respawn),
  };
}

/** A task's new pool, copied by value from `defaults` (the built-in ones when absent), full. */
export function newPoolFromDefaults(defaults = null) {
  const { max, depletionTiming, respawn } = normalizeNodeDefaults(
    defaults ?? BUILT_IN_NODE_DEFAULTS
  );
  return normalizeNodeConfig({ enabled: true, max, current: max, depletionTiming, respawn });
}
