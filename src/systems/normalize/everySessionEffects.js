/**
 * The system's Every-session Effects, `CraftingSystem.iterative.everySession` (`data-models`
 * CraftingSystem 37): counter changes applied after each Crafting Session that does not end the
 * step. The list is emitted only when it holds an entry, and a present non-array is kept as
 * authored. An entry that does not parse is kept with only its known keys, so it blocks. A `when`
 * keeps only `combine` and `rules`, because nothing between sessions reads a check.
 */
import { cloneJson, isPlainObject } from '../../utils/scalars.js';

import { normalizeCounterRuleList, RULE_COMBINES } from './iterativeCounterRule.js';
import {
  entryFaults,
  enumOrDefault,
  isIterativeId,
  keepKnownKeys,
  normalizeAmount,
  optionalText,
} from './iterativeRecord.js';

export const EVERY_SESSION_OPS = Object.freeze(['add', 'subtract', 'set']);

const ENTRY_KEYS = Object.freeze(['id', 'description', 'when', 'target', 'op', 'amount']);
const WHEN_KEYS = Object.freeze(['combine', 'rules']);
const TARGET_KEYS = Object.freeze(['kind', 'counterId']);

function whenFault(raw) {
  if (raw == null) return null;
  if (!isPlainObject(raw) || !(raw.combine == null || RULE_COMBINES.includes(raw.combine))) {
    return 'when';
  }
  return raw.rules == null || Array.isArray(raw.rules) ? null : 'when';
}

/** `null` for a well-formed every-session entry, else `'id'`, `'target'`, `'op'`, `'amount'` or `'when'`. */
export function everySessionFault(raw) {
  if (!isIterativeId(raw?.id)) return 'id';
  const { target } = raw;
  if (!isPlainObject(target) || target.kind !== 'counter' || !isIterativeId(target.counterId)) {
    return 'target';
  }
  if (!EVERY_SESSION_OPS.includes(raw.op)) return 'op';
  if (normalizeAmount(raw.amount) === null) return 'amount';
  return whenFault(raw.when);
}

/** Each entry with its fault, a repeated id included, as `{ entry, fault }`. */
export const everySessionEntryFaults = (raw) => entryFaults(raw, everySessionFault);

function keptWhen(raw) {
  const when = keepKnownKeys(raw, WHEN_KEYS);
  if (Array.isArray(raw.rules)) when.rules = normalizeCounterRuleList(raw.rules);
  return when;
}

function normalizeEntry(entry, fault) {
  if (fault) {
    const kept = keepKnownKeys(entry, ENTRY_KEYS);
    if (isPlainObject(entry?.when)) kept.when = keptWhen(entry.when);
    if (isPlainObject(entry?.target)) kept.target = keepKnownKeys(entry.target, TARGET_KEYS);
    return kept;
  }
  const rules = normalizeCounterRuleList(entry.when?.rules);
  return {
    id: entry.id,
    ...optionalText('description', entry.description),
    when: {
      combine: enumOrDefault(entry.when?.combine, 'all'),
      ...(rules.length > 0 && { rules }),
    },
    target: { kind: 'counter', counterId: entry.target.counterId },
    op: entry.op,
    amount: normalizeAmount(entry.amount),
  };
}

/** `{ everySession }` for a list holding an entry or a present non-array kept as authored, else `{}`. */
export function everySessionEntry(raw) {
  if (raw != null && !Array.isArray(raw)) return { everySession: cloneJson(raw) };
  const everySession = everySessionEntryFaults(raw).map(({ entry, fault }) =>
    normalizeEntry(entry, fault)
  );
  return everySession.length > 0 ? { everySession } : {};
}
