/**
 * Starting Counter Rules: the library's `componentRules`, each component's rules for how consuming
 * it at a step start changes a counter's starting value, and the same list a recipe ingredient
 * holds as an override (`data-models` CraftingSystem 37, Ingredient). A rule that does not parse is
 * kept with only its known keys, so it blocks; `per`, `cap` and `floorAtZero` are coerced, as they only
 * narrow it.
 */
import { arrayOrEmpty, cloneJson, trimString } from '../../utils/scalars.js';

import {
  isIterativeId,
  iterativeNumber,
  keepKnownKeys,
  normalizeAmount,
  uniqueIdentified,
} from './iterativeRecord.js';

export const START_RULE_OPS = Object.freeze(['add', 'subtract']);
export const START_RULE_PERS = Object.freeze(['unit', 'once']);

const START_RULE_KEYS = Object.freeze(['id', 'counterId', 'op', 'amount']);

/** `null` for a well-formed Starting Counter Rule, else a short fault code. */
export function startRuleFault(raw) {
  if (!isIterativeId(raw?.id)) return 'id';
  if (!isIterativeId(raw.counterId)) return 'counterId';
  if (!START_RULE_OPS.includes(raw.op)) return 'op';
  return normalizeAmount(raw.amount) === null ? 'amount' : null;
}

/**
 * `per`, `'unit'` unless authored `'once'`, a positive `cap`, offered only per unit, and
 * `floorAtZero`, written only when authored `true`: the amount is held at 0 rather than signed.
 */
function perAndCap(raw) {
  const per = raw.per === 'once' ? 'once' : 'unit';
  const cap = iterativeNumber(raw.cap);
  return {
    per,
    ...(per === 'unit' && cap > 0 && { cap }),
    ...(raw.floorAtZero === true && { floorAtZero: true }),
  };
}

function normalizeStartRule(raw) {
  const known = startRuleFault(raw)
    ? keepKnownKeys(raw, START_RULE_KEYS)
    : { id: raw.id, counterId: raw.counterId, op: raw.op, amount: normalizeAmount(raw.amount) };
  return { ...known, ...perAndCap(raw) };
}

/** A rule list, the first of a repeated id winning and an entry with no id dropped. */
export function normalizeStartRules(raw) {
  return uniqueIdentified(raw).map(normalizeStartRule);
}

/**
 * `{ componentRules }` for one entry per component holding a rule, or `{}`. A component id is any
 * non-empty string, so the first entry holding rules wins and a later one is dropped; one whose
 * `rules` is present and not a list is kept as authored, so it blocks.
 */
export function componentRulesEntry(raw) {
  const seen = new Set();
  const componentRules = arrayOrEmpty(raw).flatMap((entry) => {
    const componentId = trimString(entry?.componentId);
    if (!componentId || seen.has(componentId)) return [];
    if (entry.rules != null && !Array.isArray(entry.rules)) {
      seen.add(componentId);
      return [{ componentId, rules: cloneJson(entry.rules) }];
    }
    const rules = normalizeStartRules(entry.rules);
    if (rules.length === 0) return [];
    seen.add(componentId);
    return [{ componentId, rules }];
  });
  return componentRules.length > 0 ? { componentRules } : {};
}
