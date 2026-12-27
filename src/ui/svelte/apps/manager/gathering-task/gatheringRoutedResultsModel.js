/**
 * A Routed gathering task's Results, read through the one router (`routedGroupsFor`): what each
 * check outcome is assigned to, the outcome rows `RoutingOverview` draws, and the problems the
 * Validation tab blocks Save on. An outcome is assigned to a result set by listing its id in the
 * set's `checkOutcomeIds`; names never route.
 */
import {
  ROUTED_TIER_AMBIGUOUS,
  ROUTED_TIER_UNROUTED,
  routedGroupsFor,
} from '../../../../../systems/gatheringRoutedGroups.js';
import { fill } from '../../../../../utils/fillPlaceholders.js';

const asArray = (value) => (Array.isArray(value) ? value : []);

/** A set's name, else "Result set N", the one name an unnamed gathering set goes by. */
export function gatheringSetName(group, index, text) {
  const name = String(group?.name ?? '').trim();
  if (name) return name;
  const template = text(
    'FABRICATE.Admin.Manager.Environment.Tasks.Results.UnnamedSet',
    'Result set {n}'
  );
  return fill(template, { n: index + 1 });
}

/**
 * Where `tier` routes among `groups`, as `buildRoutingModel`'s `routeTier` answers it: the one set
 * it is assigned to, else why none. A failing outcome assigned to no set awards nothing.
 */
export function gatheringTierRoute(tier, groups) {
  const route = routedGroupsFor({ groups, tier });
  if (route.code === ROUTED_TIER_AMBIGUOUS) return [[], null, 'shared-tier'];
  if (route.code === ROUTED_TIER_UNROUTED) return [[], null, 'unrouted-tier'];
  if (!String(tier?.name ?? '').trim()) return [[], null, 'unnamed-tier'];
  if (route.groups.length === 0) return [[], null, 'failure-unassigned'];
  return [route.groups.map((group) => groups.indexOf(group)), 'explicit', null];
}

/** Each tier with its route: `{ tier, state, sets }`, `state` one of `assigned`, `unassigned`,
 * `shared`, `unnamed` or `optional`, and `sets` the indexes of the sets it is assigned to. */
export function routedTierStates(tiers, groups) {
  const sets = asArray(groups);
  return asArray(tiers).map((tier) => {
    const route = routedGroupsFor({ groups: sets, tier });
    const listed = route.matched.map((group) => sets.indexOf(group));
    if (route.code === ROUTED_TIER_AMBIGUOUS) return { tier, state: 'shared', sets: listed };
    if (!String(tier?.name ?? '').trim()) return { tier, state: 'unnamed', sets: [] };
    if (route.code === ROUTED_TIER_UNROUTED) return { tier, state: 'unassigned', sets: [] };
    return { tier, state: listed.length > 0 ? 'assigned' : 'optional', sets: listed };
  });
}

/** The tiers in each problem state, for Save's Validation rows. */
export function routedTierProblems(tiers, groups) {
  const states = routedTierStates(tiers, groups);
  const of = (state) => states.filter((entry) => entry.state === state).map((entry) => entry.tier);
  return { unassigned: of('unassigned'), shared: of('shared'), unnamed: of('unnamed') };
}

/** A tier's band: a fixed tier's span, or a relative tier's offset from the task's DC. */
function bandOf(outcome, routed) {
  const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : null);
  if (routed?.type === 'fixed') {
    const [start, end] = [number(outcome?.start), number(outcome?.end)];
    if (start === null) return '';
    return end === null || end === start ? String(start) : `${start}–${end}`;
  }
  const offset = number(outcome?.dc);
  if (offset === null) return '';
  if (offset === 0) return 'DC';
  return `DC ${offset > 0 ? '+' : '−'}${Math.abs(offset)}`;
}

/** One `RoutingOverview` row per tier: its band, and the set it is assigned to, read-only. */
export function routedOverviewRows({ tiers, groups, routed, text }) {
  const sets = asArray(groups);
  const stored = [...asArray(routed?.relativeOutcomes), ...asArray(routed?.fixedOutcomes)];
  const options = sets.map((group, index) => ({
    value: group?.id || `set-${index}`,
    label: gatheringSetName(group, index, text),
  }));
  const names = (indexes) => indexes.map((index) => options[index]?.label).join(', ');
  return routedTierStates(tiers, sets).map(({ tier, state, sets: listed }) => {
    const outcome = stored.find((entry) => entry?.id === tier.id) ?? tier;
    const face = {
      key: tier.id,
      source:
        String(tier.name ?? '').trim() ||
        text('FABRICATE.Admin.Manager.Environment.Tasks.Results.UnnamedOutcome', 'Unnamed outcome'),
      tone: tier.success ? 'positive' : 'danger',
      summary: bandOf(outcome, routed),
    };
    if (state === 'assigned' || state === 'optional') {
      // A failing outcome assigned to no set reads "Awards nothing", with no warning skin.
      const value = state === 'assigned' ? options[listed[0]].value : '';
      const placeholder = text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.TierAwardsNothing',
        'Awards nothing'
      );
      return { ...face, kind: 'source', readonly: true, options, value, placeholder };
    }
    const blocked = {
      unassigned: () =>
        text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.TierUnassigned',
          'Assigned to no result set, so a roll on it is refused'
        ),
      shared: () =>
        fill(
          text(
            'FABRICATE.Admin.Manager.Environment.Tasks.Results.TierShared',
            'Assigned to {sets}, so a roll on it is refused'
          ),
          { sets: names(listed) }
        ),
      unnamed: () =>
        text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.TierUnnamed',
          'Has no name, so it cannot be assigned. Name it on the gathering check'
        ),
    }[state]();
    return { ...face, kind: 'blocked', blockedReason: state, blocked };
  });
}
