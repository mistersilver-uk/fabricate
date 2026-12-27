/**
 * A crafting system's gathering rules, `gatheringConfig.systems[id].rules`: the one normalizer
 * the manager and the runtime read them through, how each drop selection mode keeps the rows or
 * events that dropped, and whether a progressive attempt fires component complications.
 */
import { cloneJson, isPlainObject } from '../utils/scalars.js';

import { GATHERING_EVENT_VISIBILITIES } from './gatheringEventVisibility.js';
import { runtimeTaskMode } from './gatheringResolutionMode.js';

export const DROP_SELECTION_MODES = new Set([
  'highestRankedDrop',
  'allDrops',
  'limitedDrops',
  'rarestDrop',
  'limitedRarestDrops',
]);
export const EVENT_POLICIES = new Set(['successWithEvent', 'failureWithEvent']);
const TOOL_BREAKAGE_POLICIES = new Set(['failureOnBreak', 'successDespiteBreak']);
const BIOME_MODIFIER_AGGREGATIONS = new Set(['cumulative', 'strongestOfEach', 'dominant']);
const BLIND_CANDIDATE_GATES = new Set(['attemptableOnly', 'allMatching']);
const REVEAL_POLICIES = new Set(['never', 'onSuccess', 'onAttempt']);
const REVEAL_SCOPES = new Set(['actor', 'user', 'party', 'global']);
// One system-wide mode for character and condition modifiers, never overridden per modifier.
export const DROP_MODIFIER_MODES = new Set(['additive', 'multiplicative']);
const LEGACY_EVENT_POLICIES = Object.freeze({
  successWithHazard: 'successWithEvent',
  failureWithHazard: 'failureWithEvent',
});
/** The selection modes that keep up to a limit, and so show the limit beside the mode. */
export const LIMITED_MODES = new Set(['limitedDrops', 'limitedRarestDrops']);
const RARITY_MODES = new Set(['rarestDrop', 'limitedRarestDrops']);

/** Every value each chosen rule field keeps, which the Rules tab offers. */
export const GATHERING_RULE_VALUES = Object.freeze({
  rewardSelectionMode: DROP_SELECTION_MODES,
  eventSelectionMode: DROP_SELECTION_MODES,
  eventPolicy: EVENT_POLICIES,
  toolBreakagePolicy: TOOL_BREAKAGE_POLICIES,
  biomeModifierAggregation: BIOME_MODIFIER_AGGREGATIONS,
  blindCandidateGate: BLIND_CANDIDATE_GATES,
  revealPolicy: REVEAL_POLICIES,
  revealScope: REVEAL_SCOPES,
  eventVisibility: GATHERING_EVENT_VISIBILITIES,
  dropModifierMode: DROP_MODIFIER_MODES,
});

export const DEFAULT_GATHERING_RULES = Object.freeze({
  rewardSelectionMode: 'highestRankedDrop',
  rewardLimit: 1,
  eventSelectionMode: 'allDrops',
  eventLimit: 1,
  eventPolicy: 'successWithEvent',
  toolBreakagePolicy: 'failureOnBreak',
  biomeModifierAggregation: 'strongestOfEach',
  blindCandidateGate: 'attemptableOnly',
  revealPolicy: 'never',
  revealScope: 'actor',
  eventVisibility: 'encounterChance',
  dropModifierMode: 'additive',
});

/** A stored selection limit as a whole number of at least 1, else `fallback`. */
export function normalizeRuleLimit(value, fallback = 1) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 1 ? Math.floor(number) : fallback;
}

const oneOf = (allowed, value, fallback) => (allowed.has(value) ? value : fallback);

/**
 * Stored rules in their current shape, any unknown value read as its default. The legacy
 * `hazard*` keys are read where the `event*` key is absent, and `characterModifierMode` where
 * `dropModifierMode` is unknown; neither is emitted. `progressiveComplications` and
 * `progressiveEvents` are emitted only when `false`, so rules stored before each switch keep
 * their exact shape.
 */
export function normalizeGatheringRules(rules = {}) {
  const defaults = DEFAULT_GATHERING_RULES;
  const eventPolicy = rules?.eventPolicy ?? rules?.hazardPolicy;
  const normalized = {
    rewardSelectionMode: oneOf(
      DROP_SELECTION_MODES,
      rules?.rewardSelectionMode,
      defaults.rewardSelectionMode
    ),
    rewardLimit: normalizeRuleLimit(rules?.rewardLimit, defaults.rewardLimit),
    eventSelectionMode: oneOf(
      DROP_SELECTION_MODES,
      rules?.eventSelectionMode ?? rules?.hazardSelectionMode,
      defaults.eventSelectionMode
    ),
    eventLimit: normalizeRuleLimit(rules?.eventLimit ?? rules?.hazardLimit, defaults.eventLimit),
    eventPolicy: oneOf(
      EVENT_POLICIES,
      LEGACY_EVENT_POLICIES[eventPolicy] ?? eventPolicy,
      defaults.eventPolicy
    ),
    toolBreakagePolicy: oneOf(
      TOOL_BREAKAGE_POLICIES,
      rules?.toolBreakagePolicy,
      defaults.toolBreakagePolicy
    ),
    biomeModifierAggregation: oneOf(
      BIOME_MODIFIER_AGGREGATIONS,
      rules?.biomeModifierAggregation,
      defaults.biomeModifierAggregation
    ),
    blindCandidateGate: oneOf(
      BLIND_CANDIDATE_GATES,
      rules?.blindCandidateGate,
      defaults.blindCandidateGate
    ),
    revealPolicy: oneOf(REVEAL_POLICIES, rules?.revealPolicy, defaults.revealPolicy),
    revealScope: oneOf(REVEAL_SCOPES, rules?.revealScope, defaults.revealScope),
    eventVisibility: oneOf(
      GATHERING_EVENT_VISIBILITIES,
      rules?.eventVisibility ?? rules?.hazardVisibility,
      defaults.eventVisibility
    ),
    dropModifierMode: oneOf(
      DROP_MODIFIER_MODES,
      rules?.dropModifierMode,
      oneOf(DROP_MODIFIER_MODES, rules?.characterModifierMode, defaults.dropModifierMode)
    ),
  };
  if (rules?.progressiveComplications === false) normalized.progressiveComplications = false;
  if (rules?.progressiveEvents === false) normalized.progressiveEvents = false;
  return normalized;
}

/** Whether stored rules replace each place's own: any rules object but one the `1.40.0` pass made,
 * which holds the Progressive events switch alone. */
function authorsGatheringRules(rules) {
  if (!isPlainObject(rules)) return false;
  const keys = Object.keys(rules);
  return !(keys.length === 1 && keys[0] === 'progressiveEvents');
}

/** The rules a place resolves under: its system's when `storedRules` author any, else its own
 * legacy event keys with the system's Progressive events switch. */
export function rulesForPlace(storedRules, systemRules, environment) {
  const hasSystemRules = authorsGatheringRules(storedRules);
  if (hasSystemRules) return { hasSystemRules, rules: normalizeGatheringRules(systemRules) };
  const { eventSelectionMode, eventLimit, eventPolicy } = environment;
  const legacy = { eventSelectionMode, eventLimit, eventPolicy };
  const { progressiveEvents } = systemRules ?? {};
  return { hasSystemRules, rules: normalizeGatheringRules({ ...legacy, progressiveEvents }) };
}

/** Signed values combined under a biome modifier rule: `cumulative` sums them, `dominant` keeps
 * the largest magnitude, and `strongestOfEach` adds the largest boost to the largest penalty. */
export function aggregateBiomeModifierValues(values = [], aggregation = 'strongestOfEach') {
  if (!Array.isArray(values) || values.length === 0) return 0;
  if (aggregation === 'cumulative') return values.reduce((sum, value) => sum + value, 0);
  if (aggregation === 'dominant') {
    return values.reduce((best, value) => (Math.abs(value) > Math.abs(best) ? value : best), 0);
  }
  const positives = values.filter((value) => value > 0);
  const negatives = values.filter((value) => value < 0);
  const maxPositive = positives.length > 0 ? Math.max(...positives) : 0;
  const minNegative = negatives.length > 0 ? Math.min(...negatives) : 0;
  return maxPositive + minNegative;
}

/** `rules` with the Progressive events switch stored, reading as the same rules otherwise: absent
 * rules stay unauthored, and empty ones, which read as the defaults, are written out as them. */
export function withProgressiveEventsStored(rules, progressiveEvents) {
  if (!isPlainObject(rules)) return { progressiveEvents };
  const kept = Object.keys(rules).length === 0 ? normalizeGatheringRules(rules) : rules;
  return { ...kept, progressiveEvents };
}

/** Whether a selection mode keeps every row or event that dropped. */
export function keepsEveryHit(mode) {
  return mode === 'allDrops';
}

/** Whether authored order decides which hits a mode keeps; in the rarest modes it only breaks
 * ties. */
export function isRankedSelection(mode) {
  return mode === 'highestRankedDrop' || mode === 'limitedDrops';
}

/** A hit's real chance this attempt: its final rate plus its roll modifier, clamped to 0..100.
 * The d100 face is whole, so a fractional modifier moves the chance by its floor. A non-finite or
 * non-numeric rate counts as the commonest. */
function effectiveChance(drop) {
  const rate = drop?.finalDropRate;
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return Infinity;
  const modifier = Number.isFinite(drop?.modifier) ? Math.floor(drop.modifier) : 0;
  return Math.min(100, Math.max(0, rate + modifier));
}

const rankKey = (drop) => {
  const rank = Number(drop?.rank);
  return Number.isFinite(rank) ? rank : Infinity;
};
const ascending = (left, right) => (left < right ? -1 : left > right ? 1 : 0);
const byRankKey = (left, right) => ascending(rankKey(left), rankKey(right));

/**
 * The hits a selection mode keeps, cloned; the input is never reordered. Ranked modes keep the
 * lowest ranks. The rarest modes keep the lowest effective chances, the lower rank winning a
 * tie, returned in rank order. An unknown mode keeps one hit, as `highestRankedDrop` does.
 */
export function selectDrops(drops, mode, limit = 1) {
  if (keepsEveryHit(mode)) return drops.map((drop) => cloneJson(drop));
  const count = LIMITED_MODES.has(mode) ? normalizeRuleLimit(limit, 1) : 1;
  if (RARITY_MODES.has(mode)) {
    return [...drops]
      .sort(
        (left, right) =>
          ascending(effectiveChance(left), effectiveChance(right)) || byRankKey(left, right)
      )
      .slice(0, count)
      .sort(byRankKey)
      .map((drop) => cloneJson(drop));
  }
  const ranked = [...drops].sort((left, right) => Number(left.rank) - Number(right.rank));
  return ranked.slice(0, count).map((drop) => cloneJson(drop));
}

/** Whether a progressive attempt fires its component complications: only literal `false` in the
 * rules it resolves against switches them off. */
export function complicationsEnabled(task, environment) {
  return (
    runtimeTaskMode(task) === 'progressive' &&
    environment?.rules?.progressiveComplications !== false
  );
}

/** Whether a Progressive attempt skips its ordinary event roll: only literal `false` in the rules
 * it resolves against does. A trigger-forced event is never stopped. */
export function progressiveEventsOff(task, environment) {
  return runtimeTaskMode(task) === 'progressive' && environment?.rules?.progressiveEvents === false;
}

/** Whether `events`, the events an attempt keeps, fail it under the event `policy`. */
export function eventPolicyFails(events, policy) {
  return policy === 'failureWithEvent' && Array.isArray(events) && events.length > 0;
}
