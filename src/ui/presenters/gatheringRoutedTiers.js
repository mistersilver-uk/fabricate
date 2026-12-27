/**
 * A Routed gathering task's outcome tiers as a player and the Journal preview them: one per
 * outcome of the active list, with its band and what it yields, read through the engine's router
 * (`routedGroupsFor`). The Journal and the player's listing both read this one builder.
 */
import {
  iterableToArray,
  plainObjectOrNull,
  stringOrEmpty,
  stringOrNull,
} from '../../systems/gatheringEngineInternals.js';
import { routedGroupsFor } from '../../systems/gatheringRoutedGroups.js';
import {
  routedOutcomeBand,
  taskCountRequired,
  UNBOUNDED_BAND,
  withCountBotch,
} from '../../systems/runJournalOutcomeBands.js';
import { activityPermitsFailureResults } from '../../utils/failureResultPolicy.js';

/** A ladder's localized band words: a multiply ladder's tier with no adjustment is Otherwise. */
export function routedBandLabels(localize) {
  return {
    otherwise: localize('FABRICATE.App.Journal.StepDetails.BandOtherwise'),
    needed: localize('FABRICATE.App.Journal.StepDetails.BandNeeded'),
    named: (tier, adjustment) =>
      localize('FABRICATE.App.Journal.StepDetails.BandAdjustment', { tier, adjustment }),
  };
}

/**
 * `[{ id, name, band, fail, yields, refused? }]` for `task`. A tier the router refuses (shared by
 * several sets, or a success no set lists) carries the router's code as `refused` and yields
 * nothing; a tier fails where the router fails it, a success with no name included, and yields
 * nothing while the failure policy forbids it. A ladder's only tier, which covers every roll, has
 * no band. `yieldOf(result, index)` is the reader's own yield.
 *
 * @param {{task: object, system: object, localize: Function, yieldOf: Function}} args
 */
export function routedYieldTiers({ task, system, localize, yieldOf }) {
  const routed = plainObjectOrNull(system?.gatheringCraftingCheck?.routed) ?? {};
  const outcomes = iterableToArray(
    routed.type === 'fixed' ? routed.fixedOutcomes : routed.relativeOutcomes
  );
  const permitFailure = activityPermitsFailureResults(system, 'gathering');
  const labels = routedBandLabels(localize);
  const tiers = outcomes.map((outcome, index) => {
    const route = routedGroupsFor({ groups: task?.resultGroups, tier: outcome });
    const fail = outcome?.success !== true || route.status === 'failed';
    const band = routedOutcomeBand(outcome, routed, task, labels);
    const refused = route.status === 'refused';
    const awards = !refused && (!fail || permitFailure);
    const results = awards ? route.matched.flatMap((group) => iterableToArray(group?.results)) : [];
    return {
      id: stringOrNull(outcome?.id) || `tier-${index + 1}`,
      name: stringOrEmpty(outcome?.name).trim(),
      band: band === UNBOUNDED_BAND ? '' : band,
      fail,
      ...(refused && { refused: route.code }),
      yields: results.map((result, resultIndex) => yieldOf(result, resultIndex)),
    };
  });
  const botch = localize('FABRICATE.Check.CountEvidence.Botch');
  return withCountBotch(tiers, routed, botch, taskCountRequired(routed, task));
}
