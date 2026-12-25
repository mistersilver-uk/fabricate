import { normalizeCheckEvaluation } from '../../../../../../systems/normalize/checkEvaluation.js';
import { localizeOr } from '../../../../util/localizeOr.js';

/**
 * Checks › Gathering's tier list copy for one check, `{ title, lead, emptyText }`: the lead names
 * what a task writes instead of a tier, which the check's evaluation decides.
 */
export function gatheringTierListCopy(check) {
  const evaluation = normalizeCheckEvaluation(check?.evaluation);
  let lead = 'FABRICATE.Admin.Manager.Checks.Gathering.Tiers.Lead';
  if (evaluation.product === 'count') {
    lead = 'FABRICATE.Admin.Manager.Checks.Gathering.Tiers.LeadCount';
  } else if (evaluation.target.source === 'attribute') {
    lead = 'FABRICATE.Admin.Manager.Checks.Gathering.Tiers.LeadAttribute';
  }
  return {
    title: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Tiers.Title'),
    lead: localizeOr(lead),
    emptyText: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Tiers.Empty'),
  };
}
