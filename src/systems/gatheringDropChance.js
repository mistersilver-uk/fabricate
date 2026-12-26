/**
 * The player's d100 chance: the drop rows read through the active conditions, biome aggregation
 * and drop mode of an environment, capped by the system's failure rule. It reads no
 * service state.
 */
import { authoredQuantityFormula } from '../utils/dropRowAmount.js';
import { normalizeConditionId, normalizeTag } from '../utils/scalars.js';

import { d100Rule } from './gatheringD100Rule.js';
import { anyFindChance } from './gatheringD100Settle.js';
import { runtimeTaskMode } from './gatheringResolutionMode.js';
import {
  arrayOrEmpty,
  clampDropRate,
  nonNegativeInteger,
  numberOrNull,
  stringOrFallback,
} from './gatheringRichStateInternals.js';
import {
  DROP_MODIFIER_MODES,
  EVENT_POLICIES,
  normalizeGatheringRules,
  normalizeRuleLimit,
} from './gatheringRules.js';
import { LEGACY_DROP_SELECTION_MODES } from './gatheringTaskNormalizer.js';

/**
 * The condition-adjusted "at least one find" chance for a task: the synchronous no-actor
 * counterpart to `previewDropBreakdown`, and `system`'s d100 failure rule caps each listed chance.
 * @returns {number|null} A 0–1 fraction, or `null` for non-d100 tasks or no enabled rows.
 */
export function d100TaskSuccessChance(task, environment, system = null) {
  if (runtimeTaskMode(task) !== 'd100') return null;
  const rows = arrayOrEmpty(task?.dropRows ?? task?.itemDrops)
    .filter((row) => row?.enabled !== false)
    .map((row) => normalizeItemDrop(row));
  if (rows.length === 0) return null;
  const conditions = environment?.conditions || {};
  const biomes = Array.isArray(environment?.biomes) ? environment.biomes : [];
  const rules = resolveRulesForAttempt(task, environment);
  const biomeAggregation = rules.biomeModifierAggregation;
  const dropModifierMode = rules.dropModifierMode;
  const rates = rows.map((row) => {
    const base = clampDropRate(row.dropRate);
    // The same mixing as `resolveD100Attempt`, so multiplicative condition modifiers count.
    const { finalRate } = applyDropModifierContributions(
      base,
      matchingConditionModifierEntries(
        row.conditionModifiers,
        conditions,
        biomes,
        biomeAggregation,
        dropModifierMode
      )
    );
    return d100Rule.listedRate(finalRate, d100Rule.failingFaces(system)) / 100;
  });
  return anyFindChance(rates);
}

export const CHARACTER_MODIFIER_OPERATORS = new Set(['+', '-']);

/** The drop-modifier mode from the system setting alone, `'additive'` for any unknown value. */
export function resolveDropModifierMode(systemMode) {
  return DROP_MODIFIER_MODES.has(systemMode) ? systemMode : 'additive';
}

export function normalizeItemDrop(row = {}) {
  return {
    id: stringOrFallback(
      row.id,
      `drop-${normalizeTag(row.componentId ?? row.itemUuid ?? row.name) || 'row'}`
    ),
    name: stringOrFallback(row.name, ''),
    componentId: stringOrFallback(row.componentId ?? row.systemItemId, ''),
    itemUuid: stringOrFallback(row.itemUuid, ''),
    quantity: Math.max(1, nonNegativeInteger(row.quantity, 1)),
    ...authoredQuantityFormula(row.quantityFormula),
    dropRate: clampDropRate(row.dropRate),
    conditionModifiers: normalizeDropConditionModifiers(row.conditionModifiers),
    characterModifiers: normalizeDropCharacterModifiers(row.characterModifiers),
    enabled: row.enabled !== false,
  };
}

/** Normalize drop-row character modifier references. */
function normalizeDropCharacterModifiers(refs) {
  return normalizeCharacterModifierReferenceList(refs);
}

/** Normalize event-row character modifier references. */
export function normalizeEventCharacterModifiers(refs) {
  return normalizeCharacterModifierReferenceList(refs);
}

export function normalizeCharacterModifierReferenceList(refs) {
  return (Array.isArray(refs) ? refs : [])
    .map((ref, index) => normalizeCharacterModifierReference(ref, index))
    .filter(Boolean);
}

function normalizeCharacterModifierReference(ref, index) {
  if (!ref || typeof ref !== 'object') return null;
  const modifierId = stringOrFallback(ref.modifierId, '');
  if (!modifierId) return null;
  return {
    id: stringOrFallback(ref.id, `char-mod-${modifierId}-${index + 1}`),
    modifierId,
    operator: CHARACTER_MODIFIER_OPERATORS.has(ref.operator) ? ref.operator : '+',
    min: numberOrNull(ref.min),
    max: numberOrNull(ref.max),
    expressionOverride: stringOrFallback(ref.expressionOverride, ''),
  };
}

/**
 * Apply modifier contributions to a base rate: add the additive deltas (a plain number is one),
 * multiply by the factors (`1 ± value/100`, floored at 0), then clamp to [0, 100] and round once.
 */
export function applyDropModifierContributions(baseRate, entries) {
  const list = Array.isArray(entries) ? entries : [];
  let additiveTotal = 0;
  let multiplicativeFactor = 1;
  for (const entry of list) {
    if (entry == null) continue;
    if (typeof entry === 'number') {
      additiveTotal += Number(entry) || 0;
      continue;
    }
    if (entry.mode === 'multiplicative') {
      const value = Number(entry.value) || 0;
      const factor = entry.operator === '-' ? 1 - value / 100 : 1 + value / 100;
      multiplicativeFactor *= Math.max(0, factor);
      continue;
    }
    additiveTotal += Number(entry.contribution) || 0;
  }
  const finalRate = Math.min(
    100,
    Math.max(0, Math.round((Number(baseRate) + additiveTotal) * multiplicativeFactor))
  );
  return { finalRate, additiveTotal, multiplicativeFactor };
}

/** One condition modifier as an aggregation entry under the system `dropModifierMode`, shaped like
 * the character `contributionEntry` for {@link applyDropModifierContributions}. */
export function conditionEntry(modifier, dropModifierMode) {
  const value = Number(modifier.value) || 0;
  return {
    mode: resolveDropModifierMode(dropModifierMode),
    operator: modifier.operator,
    value,
    contribution: modifier.operator === '-' ? -value : value,
  };
}

/**
 * The active condition modifiers as aggregation entries: weather and time-of-day match by
 * `conditionId`, and biomes collapse per mode via {@link matchingBiomeModifierEntries}.
 */
export function matchingConditionModifierEntries(
  modifiers = {},
  conditions = {},
  biomes = [],
  biomeAggregation = 'strongestOfEach',
  dropModifierMode = 'additive'
) {
  const entries = [];
  for (const kind of ['timeOfDay', 'weather']) {
    const current = normalizeConditionId(conditions?.[kind]);
    if (!current) continue;
    for (const modifier of normalizeDropConditionModifierList(modifiers?.[kind])) {
      if (modifier.conditionId !== current) continue;
      entries.push(conditionEntry(modifier, dropModifierMode));
    }
  }
  entries.push(
    ...matchingBiomeModifierEntries(modifiers?.biome, biomes, biomeAggregation, dropModifierMode)
  );
  return entries;
}

export function normalizeDropConditionModifiers(modifiers = {}) {
  return {
    timeOfDay: normalizeDropConditionModifierList(modifiers?.timeOfDay),
    weather: normalizeDropConditionModifierList(modifiers?.weather),
    biome: normalizeDropConditionModifierList(modifiers?.biome),
  };
}

export function normalizeDropConditionModifierList(values = []) {
  return (Array.isArray(values) ? values : [])
    .map((modifier, index) => {
      const conditionId = normalizeConditionId(modifier?.conditionId ?? modifier?.id);
      const rawValue = Number(modifier?.value);
      if (!conditionId || !Number.isFinite(rawValue)) return null;
      const truncated = Math.trunc(rawValue);
      const explicitOperator =
        modifier?.operator === '-' || modifier?.operator === '+' ? modifier.operator : null;
      const operator = explicitOperator ?? (truncated < 0 ? '-' : '+');
      return {
        id: stringOrFallback(modifier?.id, `${conditionId}-${index + 1}`),
        conditionId,
        operator,
        value: Math.abs(truncated),
      };
    })
    .filter(Boolean);
}

/**
 * The active biome modifiers as at most two entries, one additive and one multiplicative, each
 * aggregated by {@link aggregateBiomeModifierValues} over signed values, not a product of factors.
 */
export function matchingBiomeModifierEntries(
  biomeModifiers = [],
  biomes = [],
  aggregation = 'strongestOfEach',
  dropModifierMode = 'additive'
) {
  const activeBiomes = new Set(
    (Array.isArray(biomes) ? biomes : []).map(normalizeTag).filter(Boolean)
  );
  if (activeBiomes.size === 0) return [];
  const matching = normalizeDropConditionModifierList(biomeModifiers).filter((modifier) =>
    activeBiomes.has(normalizeTag(modifier.conditionId))
  );
  const additiveValues = [];
  const multiplicativeValues = [];
  for (const modifier of matching) {
    const signed = modifier.operator === '-' ? -modifier.value : modifier.value;
    if (resolveDropModifierMode(dropModifierMode) === 'multiplicative') {
      multiplicativeValues.push(signed);
    } else {
      additiveValues.push(signed);
    }
  }
  const entries = [];
  const additiveDelta = aggregateBiomeModifierValues(additiveValues, aggregation);
  if (additiveDelta !== 0) {
    entries.push({
      mode: 'additive',
      operator: additiveDelta < 0 ? '-' : '+',
      value: Math.abs(additiveDelta),
      contribution: additiveDelta,
    });
  }
  const multiplicativePercent = aggregateBiomeModifierValues(multiplicativeValues, aggregation);
  if (multiplicativePercent !== 0) {
    entries.push({
      mode: 'multiplicative',
      operator: multiplicativePercent < 0 ? '-' : '+',
      value: Math.abs(multiplicativePercent),
    });
  }
  return entries;
}

function aggregateBiomeModifierValues(values = [], aggregation = 'strongestOfEach') {
  if (!Array.isArray(values) || values.length === 0) return 0;
  if (aggregation === 'cumulative') return values.reduce((sum, value) => sum + value, 0);
  if (aggregation === 'dominant') {
    return values.reduce((best, value) => (Math.abs(value) > Math.abs(best) ? value : best), 0);
  }
  // strongestOfEach: largest boost plus largest penalty.
  const positives = values.filter((value) => value > 0);
  const negatives = values.filter((value) => value < 0);
  const maxPositive = positives.length > 0 ? Math.max(...positives) : 0;
  const minNegative = negatives.length > 0 ? Math.min(...negatives) : 0;
  return maxPositive + minNegative;
}

export function resolveRulesForAttempt(task = {}, environment = {}) {
  const normalized = normalizeGatheringRules(environment?.rules);
  if (environment?.useLegacyTaskItemSelectionMode !== true && environment?.rules) {
    return normalized;
  }
  return {
    ...normalized,
    rewardSelectionMode: LEGACY_DROP_SELECTION_MODES.has(task?.itemSelectionMode)
      ? task.itemSelectionMode
      : normalized.rewardSelectionMode,
    eventSelectionMode: LEGACY_DROP_SELECTION_MODES.has(environment?.eventSelectionMode)
      ? environment.eventSelectionMode
      : normalized.eventSelectionMode,
    eventLimit: normalizeRuleLimit(environment?.eventLimit, normalized.eventLimit),
    eventPolicy: EVENT_POLICIES.has(environment?.eventPolicy)
      ? environment.eventPolicy
      : normalized.eventPolicy,
  };
}
