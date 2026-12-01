/**
 * A recipe ingredient option's own Starting Counter Rules (`data-models` Ingredient): they replace
 * its component's rules for this recipe. Only a component-match option holds them, never an entry
 * of its `alternatives[]`, and a present list, even an empty one, is an override.
 */
import { normalizeStartRules } from '../systems/normalize/iterativeStartRules.js';

/** The option's normalized override, or `null` when it holds none or may not hold one. */
export function startRulesOverride(data, match) {
  if (match?.type !== 'component' || !Array.isArray(data?.startingCounterRules)) return null;
  return normalizeStartRules(data.startingCounterRules);
}

/** A serialized alternative with any override dropped, since an `alternatives[]` entry holds none. */
export function withoutStartRules({ startingCounterRules: _dropped, ...alternative }) {
  return alternative;
}
