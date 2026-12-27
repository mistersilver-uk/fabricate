/**
 * The Routed Results rail's warning captions: one per cause the router refuses an outcome for, in
 * the router's order (a success no set lists, then an outcome several sets list), naming its
 * outcomes in a localized list, with one sentence for one outcome and one for several. The count
 * check's Botch row copies its lowest outcome, so it is never named. Pure; `text(key, fallback,
 * data)` and `formatList(names)` are injected.
 */
import {
  ROUTED_TIER_AMBIGUOUS,
  ROUTED_TIER_UNROUTED,
} from '../../../../../systems/gatheringRoutedGroups.js';

const BOTCH = 'count-botch';

const SENTENCES = {
  [ROUTED_TIER_UNROUTED]: {
    one: [
      'FABRICATE.Admin.Manager.Environment.Tasks.Preview.OutcomesUnroutedOne',
      'An attempt that lands on {name} is refused until it has a result set of its own.',
    ],
    many: [
      'FABRICATE.Admin.Manager.Environment.Tasks.Preview.OutcomesUnroutedMany',
      'An attempt that lands on {names} is refused until each has a result set of its own.',
    ],
  },
  [ROUTED_TIER_AMBIGUOUS]: {
    one: [
      'FABRICATE.Admin.Manager.Environment.Tasks.Preview.OutcomesSharedOne',
      'An attempt that lands on {name} is refused because several result sets are assigned to it. Keep one.',
    ],
    many: [
      'FABRICATE.Admin.Manager.Environment.Tasks.Preview.OutcomesSharedMany',
      'An attempt that lands on any of {names} is refused because each has several result sets. Keep one for each.',
    ],
  },
};

/** `[{ code, text }]` for `tiers`, as `routedLadderTiers` gives them; none while none is refused. */
export function routedRefusalCaptions(tiers, { text, formatList }) {
  const named = (Array.isArray(tiers) ? tiers : []).filter((tier) => tier?.id !== BOTCH);
  return Object.entries(SENTENCES).flatMap(([code, { one, many }]) => {
    const names = named.filter((tier) => tier.refused === code).map((tier) => tier.name);
    if (names.length === 0) return [];
    const [key, fallback] = names.length === 1 ? one : many;
    const data = names.length === 1 ? { name: names[0] } : { names: formatList(names) };
    return [{ code, text: text(key, fallback, data) }];
  });
}
