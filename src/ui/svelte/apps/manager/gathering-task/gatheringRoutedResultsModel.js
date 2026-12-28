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

/**
 * Each success outcome assigned to one of the success `sets` that holds no results, as
 * `{ outcome, setName, setId? }`: a roll on it awards nothing, which play allows, so the tab warns.
 */
export function routedEmptyAssignments(tiers, sets, text) {
  return routedTierStates(tiers, sets)
    .filter(
      ({ tier, state, sets: listed }) =>
        tier?.success === true && state === 'assigned' && listed.length === 1
    )
    .map(({ tier, sets: [index] }) => ({ tier, index, set: sets[index] }))
    .filter(({ set }) => asArray(set?.results).length === 0)
    .map(({ tier, index, set }) => ({
      outcome: tier.label,
      setName: gatheringSetName(set, index, text),
      ...(set?.id && { setId: set.id }),
    }));
}

const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : null);

/** Whether `outcome` is the lowest of several relative tiers, which also takes every roll below
 * it, as the engine clamps one. */
export function isFloorTier(outcome, routed) {
  if (routed?.type === 'fixed') return false;
  const offsets = asArray(routed?.relativeOutcomes)
    .map((entry) => number(entry?.dc))
    .filter((entry) => entry !== null);
  return offsets.length > 1 && number(outcome?.dc) === Math.min(...offsets);
}

/** A tier's band: a fixed tier's span, or a relative tier's DC resolved against `baseDc`, its
 * offset in brackets unless `offset` is false; the floor tier reads "or below". */
export function bandOf(outcome, routed, baseDc, text, { offset: bracket = true } = {}) {
  if (routed?.type === 'fixed') {
    const [start, end] = [number(outcome?.start), number(outcome?.end)];
    if (start === null) return '';
    return end === null || end === start ? String(start) : `${start}–${end}`;
  }
  const offset = number(outcome?.dc);
  if (offset === null || baseDc === null) return '';
  const sign = offset > 0 ? '+' : '−';
  const shown = offset === 0 || !bracket;
  const band = shown
    ? `DC ${baseDc + offset}`
    : `DC ${baseDc + offset} (${sign}${Math.abs(offset)})`;
  if (!isFloorTier(outcome, routed)) return band;
  return fill(
    text('FABRICATE.Admin.Manager.Environment.Tasks.Results.BandOrBelow', '{band} or below'),
    { band }
  );
}

/**
 * One `RoutingOverview` row per tier of the active list: its band, and the set it is assigned to
 * stated as text. A failing outcome awards nothing while results on failure are off.
 */
export function routedOverviewRows({ tiers, groups, routed, baseDc = null, failureResults, text }) {
  const sets = asArray(groups);
  const stored = [...asArray(routed?.relativeOutcomes), ...asArray(routed?.fixedOutcomes)];
  const labels = sets.map((group, index) => gatheringSetName(group, index, text));
  const names = (indexes) => indexes.map((index) => labels[index]).join(', ');
  return routedTierStates(tiers, sets).map(({ tier, state, sets: listed }) => {
    const outcome = stored.find((entry) => entry?.id === tier.id) ?? tier;
    const face = {
      key: tier.id,
      source:
        String(tier.name ?? '').trim() ||
        text('FABRICATE.Admin.Manager.Environment.Tasks.Results.UnnamedOutcome', 'Unnamed outcome'),
      tone: tier.success ? 'positive' : 'danger',
      summary: bandOf(outcome, routed, baseDc, text),
    };
    if (state === 'assigned' || state === 'optional') {
      // A failing outcome awards nothing while it has no set or results on failure are off.
      const awards = state === 'assigned' && (tier.success || failureResults);
      const target = awards
        ? labels[listed[0]]
        : text('FABRICATE.Admin.Manager.Environment.Tasks.Results.TierNothing', 'nothing');
      return { ...face, kind: 'stated', target, muted: !awards };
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
            'Assigned to {count} result sets ({sets}), so a roll on it is refused'
          ),
          { count: listed.length, sets: names(listed) }
        ),
      unnamed: () =>
        text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.TierUnnamed',
          'Has no name, so it cannot be assigned. Name it on the gathering check.'
        ),
    }[state]();
    return { ...face, kind: 'blocked', blockedReason: state, blocked };
  });
}
