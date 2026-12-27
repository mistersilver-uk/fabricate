/**
 * A gathering Routed check's tiers each need an id that stays the same on every read, since sets
 * list tiers by id. A tier stored without one takes `<list>-tier-<position>`, suffixed until clear
 * of every id in both lists: the `1.39.0` pass stores these, and the gathering check normaliser
 * gives the same ids to a tier stored without one later. Pure.
 */
import { isPlainObject, stringOrNull } from '../../utils/scalars.js';

/** The two tier lists, each with the prefix of the ids it gives. */
export const ROUTED_TIER_LISTS = Object.freeze([
  ['fixedOutcomes', 'fixed'],
  ['relativeOutcomes', 'relative'],
]);

/** `{ routed, given }`: `routed` with every stored tier given an id, and how many were given. */
export function withStableTierIds(routed) {
  const taken = new Set();
  for (const [key] of ROUTED_TIER_LISTS) {
    for (const tier of Array.isArray(routed[key]) ? routed[key] : []) {
      if (stringOrNull(tier?.id)) taken.add(tier.id);
    }
  }
  let given = 0;
  const next = { ...routed };
  for (const [key, prefix] of ROUTED_TIER_LISTS) {
    if (!Array.isArray(routed[key])) continue;
    next[key] = routed[key].map((tier, index) => {
      if (!isPlainObject(tier) || stringOrNull(tier.id)) return tier;
      let id = `${prefix}-tier-${index + 1}`;
      for (let suffix = 2; taken.has(id); suffix += 1) id = `${prefix}-tier-${index + 1}-${suffix}`;
      taken.add(id);
      given += 1;
      return { ...tier, id };
    });
  }
  return { routed: next, given };
}
