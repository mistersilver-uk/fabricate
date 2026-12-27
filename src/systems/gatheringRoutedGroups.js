/**
 * The one rule for which result set a Routed gathering tier, `{ id, name, success }` after any
 * step, routes to, which the engine, Save and every editor read. A tier routes by name, ignoring
 * outer spaces and case, to success sets only; a tier with no name routes nowhere and fails.
 */
import { permitsFailureResults } from '../utils/failureResultPolicy.js';
import { normalizeRoutedName } from '../utils/routedOutcomeKeywords.js';
import { iterableToArray } from '../utils/scalars.js';

export const ROUTED_TIER_UNROUTED = 'ROUTED_TIER_UNROUTED';
export const ROUTED_TIER_AMBIGUOUS = 'ROUTED_TIER_AMBIGUOUS';

/** The active Routed list's tiers with an id, as `{ id, name, success, label }`, `label` the name
 * else the id; `offered` keeps the success tiers alone while results on failure are off. */
export function gatheringRoutedTiers(check, { offered = false } = {}) {
  const routed = check?.routed;
  const list = routed?.type === 'fixed' ? routed.fixedOutcomes : routed?.relativeOutcomes;
  const failureTiers = !offered || permitsFailureResults(check?.failureResultPolicy);
  return (Array.isArray(list) ? list : [])
    .filter((tier) => tier?.id && (failureTiers || tier.success === true))
    .map((tier) => {
      const name = String(tier.name ?? '').trim();
      return { id: tier.id, name, success: tier.success === true, label: name || tier.id };
    });
}

/**
 * Where `tier` routes among a task's sets, `{ status, groups, matched, code }`, `matched` being
 * every set it names: `succeeded` for a success tier naming one; `failed` for a failing tier
 * naming at most one, or a tier with no name; else `refused` before any cost, a success tier
 * naming none or any tier naming several, whatever the policy, which only gates the award.
 */
export function routedGroupsFor({ groups, tier }) {
  const name = normalizeRoutedName(tier?.name);
  const matched = name
    ? iterableToArray(groups).filter(
        (group) => group?.role !== 'failure' && normalizeRoutedName(group?.name) === name
      )
    : [];
  if (matched.length > 1) {
    return { status: 'refused', groups: [], matched, code: ROUTED_TIER_AMBIGUOUS };
  }
  if (tier?.success !== true || !name) return { status: 'failed', groups: matched, matched };
  if (matched.length === 0) {
    return { status: 'refused', groups: [], matched, code: ROUTED_TIER_UNROUTED };
  }
  return { status: 'succeeded', groups: matched, matched };
}

/** A refused route's diagnostic, `{ code, messageKey?, message }`, naming the tier and the task. */
export function routedRefusalDiagnostic(route, tier, task) {
  const taskName = task?.name || task?.id || 'unnamed';
  if (route.code === ROUTED_TIER_UNROUTED) {
    return {
      code: route.code,
      messageKey: 'FABRICATE.Gathering.Diagnostics.RoutedTierUnrouted',
      message: `Gathering success tier "${tier?.name}" has no result group of that name on task "${taskName}"`,
    };
  }
  return {
    code: route.code,
    message: `Gathering tier "${tier?.name}" matches more than one result group on task "${taskName}"`,
  };
}

/** The Results tab's tier list: each offered tier with how many success sets it names. */
export function routedTierMatches(groups, tiers) {
  return (Array.isArray(tiers) ? tiers : []).map((tier) => ({
    ...tier,
    label: tier?.label ?? tier?.name,
    matchCount: routedGroupsFor({ groups, tier }).matched.length,
  }));
}
