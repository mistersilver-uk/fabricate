/**
 * The system's iterative library, `CraftingSystem.iterative = { version, counters, actions,
 * sessionSupply?, actionAdjustments?, recipeValues?, componentRules?, check?, statuses?,
 * everySession?, circumstances? }`, rebuilt with a fixed key set at every level (`data-models`
 * CraftingSystem 37). A counter or action whose id is missing, malformed or repeated is dropped; a
 * cost, effect, material or material option that does not parse is kept with only its known keys,
 * and a present non-array `availability.rules`, `costs`, `effects`, `materials` or
 * `prerequisiteIds` is kept as authored. A block whose `version` is above this build's is kept
 * verbatim; an older one needs no migration, and a version-3 one reads with no `circumstances`,
 * which is off.
 */
import {
  arrayOrEmpty,
  cloneJson,
  isPlainObject,
  stringOnlyIdList,
  trimString,
} from '../../utils/scalars.js';
import {
  comparisonFault,
  entryFaults,
  enumOrDefault,
  isIterativeId,
  keepKnownKeys,
  normalizeAmount,
  normalizeComparison,
  normalizeCounterRuleList,
  optionalNumber,
  optionalText,
  RULE_COMBINES,
  uniqueIdentified,
} from '../iterative/counterRule.js';

import { everySessionEntry } from './everySessionEffects.js';
import {
  actionAdjustmentsEntry,
  prerequisiteIdsEntry,
  recipeValuesEntry,
} from './iterativeAdjustments.js';
import { difficultyEntry, difficultyFault, iterativeCheckEntry } from './iterativeCheck.js';
import { circumstancesEntry } from './iterativeCircumstances.js';
import { sessionSupplyEntry } from './iterativeSessionSupply.js';
import { componentRulesEntry } from './iterativeStartRules.js';
import { statusEffectFault, statusEffectParts, statusesEntry } from './workpieceStatuses.js';

export { RULE_COMBINES } from '../iterative/counterRule.js';

export const ITERATIVE_LIBRARY_VERSION = 4;
/** An action holds at most this many materials; a later one does not parse. */
export const ACTION_MATERIAL_LIMIT = 32;
export const COUNTER_LIMITS = Object.freeze(['none', 'perRecipe', 'global']);
export const ACTION_CHECKS = Object.freeze(['roll', 'none']);

/** `null` for an action whose `check` and `availability.combine` are in their enums, else the field. */
export function actionEnumFault(action) {
  if (!ACTION_CHECKS.includes(action?.check)) return 'check';
  return RULE_COMBINES.includes(action?.availability?.combine) ? null : 'combine';
}
export const EFFECT_OPS = Object.freeze(['add', 'subtract', 'set']);

const COST_KEYS = Object.freeze(['id', 'counterId', 'amount', 'needsEnough']);
const EFFECT_KEYS = Object.freeze(['id', 'name', 'description', 'when', 'target', 'op', 'amount']);
const TARGET_KEYS = Object.freeze(['kind', 'counterId', 'statusId']);
const WHEN_KEYS = Object.freeze(['combine', 'checkOutcomeIds', 'success', 'value', 'rules']);
const MATERIAL_KEYS = Object.freeze(['id', 'options']);
const MATERIAL_OPTION_KEYS = Object.freeze(['id', 'quantity', 'match']);
const MATCH_KEYS = Object.freeze(['type', 'componentId', 'unit', 'amount']);

export function iterativeLibraryVersionUnsupported(library) {
  return isPlainObject(library) && Number(library.version) > ITERATIVE_LIBRARY_VERSION;
}

/** `{ combine, checkOutcomeIds?, success?, value?, rules? }`, each optional key only when it holds one. */
export function normalizeEffectWhen(raw) {
  const when = isPlainObject(raw) ? raw : {};
  const checkOutcomeIds = stringOnlyIdList(when.checkOutcomeIds);
  const rules = normalizeCounterRuleList(when.rules);
  return {
    combine: enumOrDefault(when.combine, 'all'),
    ...(checkOutcomeIds.length > 0 && { checkOutcomeIds }),
    ...(typeof when.success === 'boolean' && { success: when.success }),
    ...(when.value != null && { value: normalizeComparison(when.value) }),
    ...(rules.length > 0 && { rules }),
  };
}

/** Whether `value` is present and not a list, which no normalizer may coerce. */
export const presentNonArray = (value) => value != null && !Array.isArray(value);
const holdsNonId = (value) => Array.isArray(value) && value.some((id) => trimString(id) === '');

/**
 * `'when'` for a `when` that does not parse, including a present key of the wrong type and a
 * `checkOutcomeIds` entry that is not a non-empty string.
 */
function effectWhenFault(raw) {
  if (raw == null) return null;
  if (!isPlainObject(raw) || !(raw.combine == null || RULE_COMBINES.includes(raw.combine))) {
    return 'when';
  }
  if (raw.success != null && typeof raw.success !== 'boolean') return 'when';
  if (presentNonArray(raw.checkOutcomeIds) || holdsNonId(raw.checkOutcomeIds)) return 'when';
  if (presentNonArray(raw.rules)) return 'when';
  return raw.value == null || comparisonFault(raw.value) === null ? null : 'when';
}

function costFault(raw) {
  if (!isIterativeId(raw?.id)) return 'id';
  if (!isIterativeId(raw.counterId)) return 'counterId';
  return normalizeAmount(raw.amount) === null ? 'amount' : null;
}

function counterEffectFault(raw) {
  const { target } = raw;
  if (!isPlainObject(target) || target.kind !== 'counter' || !isIterativeId(target.counterId)) {
    return 'target';
  }
  if (!EFFECT_OPS.includes(raw.op)) return 'op';
  return normalizeAmount(raw.amount) === null ? 'amount' : null;
}

/** A counter effect, or a status effect (`target.kind: 'status'`) that applies or removes a status. */
function effectFault(raw) {
  if (!isIterativeId(raw?.id)) return 'id';
  const status = isPlainObject(raw.target) && raw.target.kind === 'status';
  return (status ? statusEffectFault(raw) : counterEffectFault(raw)) ?? effectWhenFault(raw.when);
}

const isReferenceId = (value) => typeof value === 'string' && value.trim() !== '';
const isPositiveInteger = (value) => Number.isInteger(value) && value > 0;
const isPositiveAmount = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

function materialOptionFault(raw) {
  if (!isIterativeId(raw?.id)) return 'id';
  const { match } = raw;
  if (match?.type === 'component') {
    if (!isReferenceId(match.componentId)) return 'componentId';
    return raw.quantity == null || isPositiveInteger(raw.quantity) ? null : 'quantity';
  }
  if (match?.type !== 'currency') return 'match';
  if (!isReferenceId(match.unit)) return 'unit';
  return isPositiveAmount(match.amount) ? null : 'amount';
}

function materialFault(raw) {
  if (!isIterativeId(raw?.id)) return 'id';
  return Array.isArray(raw.options) && raw.options.length > 0 ? null : 'options';
}

const ENTRY_FAULTS = Object.freeze({
  cost: costFault,
  effect: effectFault,
  material: materialFault,
  materialOption: materialOptionFault,
});

/**
 * `null` for a well-formed `'cost'`, `'effect'`, `'material'` or `'materialOption'`, else a short
 * fault code. A repeated id, and a material past the limit, are faults only within their list
 * (`actionEntryFaults`).
 */
export function iterativeEntryFault(kind, entry) {
  return ENTRY_FAULTS[kind](entry);
}

/** Each material with its fault, `'limit'` for every one past {@link ACTION_MATERIAL_LIMIT}. */
function materialEntryFaults(raw) {
  return entryFaults(raw, materialFault).map(({ entry, fault }, index) => ({
    entry,
    fault: fault ?? (index < ACTION_MATERIAL_LIMIT ? null : 'limit'),
  }));
}

/**
 * `true` when `availability.rules`, `costs` and `effects` are lists, and `materials` and
 * `prerequisiteIds` are each absent or one.
 */
export function actionListsHold(action) {
  const lists = [action?.availability?.rules, action?.costs, action?.effects];
  const optional = [action?.materials, action?.prerequisiteIds];
  return lists.every(Array.isArray) && !optional.some(presentNonArray);
}

/**
 * Every cost, effect, material and material option kept as authored, and a malformed
 * `difficulty`, as `{ kind, entry, fault }`.
 */
export function actionEntryFaults(action) {
  const faulted = (kind, list) =>
    list.filter(({ fault }) => fault !== null).map(({ entry, fault }) => ({ kind, entry, fault }));
  const faults = (kind, list) => faulted(kind, entryFaults(list, ENTRY_FAULTS[kind]));
  const materials = arrayOrEmpty(action?.materials);
  return [
    ...faults('cost', action?.costs),
    ...faults('effect', action?.effects),
    ...faulted('material', materialEntryFaults(materials)),
    ...materials.flatMap((material) => faults('materialOption', material?.options)),
    ...faulted('difficulty', [
      { entry: action?.difficulty, fault: difficultyFault(action?.difficulty) },
    ]),
  ];
}

function normalizeCost(entry, fault) {
  if (fault) return keepKnownKeys(entry, COST_KEYS);
  return {
    id: entry.id,
    counterId: entry.counterId,
    amount: normalizeAmount(entry.amount),
    needsEnough: entry.needsEnough !== false,
  };
}

/**
 * The `when` of an effect kept as authored: its known keys, with an object `value` and an array
 * of `rules` re-normalized, so a second pass raises the same fault.
 */
function keptWhen(raw) {
  const when = keepKnownKeys(raw, WHEN_KEYS);
  if (isPlainObject(when.value)) when.value = normalizeComparison(raw.value);
  if (Array.isArray(when.rules)) when.rules = normalizeCounterRuleList(raw.rules);
  return when;
}

function normalizeEffect(entry, fault) {
  if (fault) {
    const kept = keepKnownKeys(entry, EFFECT_KEYS);
    if (isPlainObject(entry?.when)) kept.when = keptWhen(entry.when);
    if (isPlainObject(entry?.target)) kept.target = keepKnownKeys(entry.target, TARGET_KEYS);
    return kept;
  }
  return {
    id: entry.id,
    ...optionalText('name', entry.name),
    ...optionalText('description', entry.description),
    when: normalizeEffectWhen(entry.when),
    ...(entry.target.kind === 'status'
      ? statusEffectParts(entry)
      : {
          target: { kind: 'counter', counterId: entry.target.counterId },
          op: entry.op,
          amount: normalizeAmount(entry.amount),
        }),
  };
}

/** `null` for a counter whose `min` and `max` did not parse to `null`, else the first such field. */
export function counterNumberFault(counter) {
  return ['min', 'max'].find((key) => counter?.[key] === null) ?? null;
}

function normalizeCounter(raw) {
  return {
    id: raw.id,
    label: trimString(raw.label),
    ...optionalText('description', raw.description),
    limit: enumOrDefault(raw.limit, 'none'),
    ...optionalNumber('min', raw.min),
    ...optionalNumber('max', raw.max),
  };
}

/** `normalize(raw)` for an absent or array `raw`; a present non-array is kept as authored. */
const listOrAuthored = (raw, normalize) => (presentNonArray(raw) ? cloneJson(raw) : normalize(raw));

/** The default for an absent `availability`; a present non-object one is kept as authored. */
function normalizeAvailability(raw) {
  if (raw != null && !isPlainObject(raw)) return cloneJson(raw);
  const availability = raw ?? {};
  return {
    combine: enumOrDefault(availability.combine, 'all'),
    rules: listOrAuthored(availability.rules, normalizeCounterRuleList),
  };
}

const normalizeCosts = (raw) =>
  entryFaults(raw, costFault).map(({ entry, fault }) => normalizeCost(entry, fault));

const normalizeEffects = (raw) =>
  entryFaults(raw, effectFault).map(({ entry, fault }) => normalizeEffect(entry, fault));

function normalizeMaterialOption(entry, fault) {
  if (fault) {
    const kept = keepKnownKeys(entry, MATERIAL_OPTION_KEYS);
    if (isPlainObject(entry?.match)) kept.match = keepKnownKeys(entry.match, MATCH_KEYS);
    return kept;
  }
  const { id, quantity, match } = entry;
  return match.type === 'component'
    ? { id, quantity: quantity ?? 1, match: { type: 'component', componentId: match.componentId } }
    : { id, quantity: 1, match: { type: 'currency', unit: match.unit, amount: match.amount } };
}

const normalizeMaterialOptions = (raw) =>
  entryFaults(raw, materialOptionFault).map(({ entry, fault }) =>
    normalizeMaterialOption(entry, fault)
  );

/** A material's options normalized one by one, the ones that do not parse kept as authored. */
function normalizeMaterial(entry, fault) {
  if (fault) {
    const kept = keepKnownKeys(entry, MATERIAL_KEYS);
    if (Array.isArray(entry?.options)) kept.options = normalizeMaterialOptions(entry.options);
    return kept;
  }
  return { id: entry.id, options: normalizeMaterialOptions(entry.options) };
}

/** `{ materials }` for a non-empty list or a present non-array kept as authored, else `{}`. */
function materialsEntry(raw) {
  if (presentNonArray(raw)) return { materials: cloneJson(raw) };
  const materials = materialEntryFaults(raw).map(({ entry, fault }) =>
    normalizeMaterial(entry, fault)
  );
  return materials.length > 0 ? { materials } : {};
}

function normalizeAction(raw) {
  return {
    id: raw.id,
    label: trimString(raw.label),
    ...optionalText('description', raw.description),
    ...optionalText('icon', raw.icon),
    categories: stringOnlyIdList(raw.categories),
    usesSession: raw.usesSession !== false,
    availability: normalizeAvailability(raw.availability),
    costs: listOrAuthored(raw.costs, normalizeCosts),
    check: enumOrDefault(raw.check, 'none'),
    effects: listOrAuthored(raw.effects, normalizeEffects),
    ...materialsEntry(raw.materials),
    ...prerequisiteIdsEntry(raw.prerequisiteIds),
    ...difficultyEntry(raw.difficulty),
  };
}

/** The normalized library, or `null` for an absent, `null` or non-object block. */
export function normalizeIterativeLibrary(raw) {
  if (!isPlainObject(raw)) return null;
  if (iterativeLibraryVersionUnsupported(raw)) return cloneJson(raw);
  return {
    version: ITERATIVE_LIBRARY_VERSION,
    counters: uniqueIdentified(raw.counters).map(normalizeCounter),
    actions: uniqueIdentified(raw.actions).map(normalizeAction),
    ...sessionSupplyEntry(raw.sessionSupply),
    ...actionAdjustmentsEntry(raw.actionAdjustments),
    ...recipeValuesEntry(raw.recipeValues),
    ...componentRulesEntry(raw.componentRules),
    ...iterativeCheckEntry(raw.check),
    ...statusesEntry(raw.statuses),
    ...everySessionEntry(raw.everySession),
    ...circumstancesEntry(raw.circumstances),
  };
}

/** `{ iterative }` for the system spread, or `{}`, so an unauthored library persists no key. */
export function iterativeLibraryEntry(raw) {
  const iterative = normalizeIterativeLibrary(raw);
  return iterative ? { iterative } : {};
}
