import { normalizeCheckEvaluation } from '../../../../../../systems/normalize/checkEvaluation.js';
import { localizeOr } from '../../../../util/localizeOr.js';

const KEY = 'FABRICATE.Admin.Manager.Checks.Gathering.Tiers';

/**
 * Checks › Gathering's tier list copy for one check, `{ title, lead, emptyText }`: the lead names
 * what a task writes instead of a tier, which the check's evaluation decides.
 */
export function gatheringTierListCopy(check) {
  const evaluation = normalizeCheckEvaluation(check?.evaluation);
  const lead =
    evaluation.product === 'count'
      ? 'LeadCount'
      : evaluation.target.source === 'attribute'
        ? 'LeadAttribute'
        : 'Lead';
  return {
    title: localizeOr(`${KEY}.Title`),
    lead: localizeOr(`${KEY}.${lead}`),
    emptyText: localizeOr(`${KEY}.Empty`),
  };
}
