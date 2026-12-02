/**
 * A recipe ingredient option's own Starting Counter Rules (`data-models` Ingredient): they replace
 * its component's rules for this recipe. Only a component-match option holds them, never an entry
 * of its `alternatives[]`, and a present value, even an empty list, is an override.
 */
import { normalizeStartRules } from '../systems/normalize/iterativeStartRules.js';
import { cloneJson } from '../utils/scalars.js';

/**
 * The option's override, or `null` when it holds none or may not hold one. A list is normalized;
 * a present non-list is kept as authored, so it blocks rather than silently reverting to the
 * component's own rules.
 */
export function startRulesOverride(data, match) {
  if (match?.type !== 'component' || data?.startingCounterRules == null) return null;
  const raw = data.startingCounterRules;
  return Array.isArray(raw) ? normalizeStartRules(raw) : cloneJson(raw);
}

/** A serialized alternative with any override dropped, since an `alternatives[]` entry holds none. */
export function withoutStartRules({ startingCounterRules: _dropped, ...alternative }) {
  return alternative;
}
