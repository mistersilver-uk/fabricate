/**
 * Checks › Crafting for an iterative system: its sections, which drop On failure because its
 * policies are inert there, and the rail's activation over the staged switch and routed drafts —
 * the switch and its hint, the Landing Outcome picker and the tiers card's copy.
 */
import { landedCheckSummary } from '../../../../../../systems/iterative/checkLanding.js';
import { normalizeIterativeCheck } from '../../../../../../systems/normalize/iterativeCheck.js';
import { routedOutcomeTierOptions } from '../../../../../../utils/routedOutcomeKeywords.js';
import { arrayOrEmpty } from '../../../../../../utils/scalars.js';
import { localizeOr } from '../../../../util/localizeOr.js';
import { ITERATIVE_ISSUE_KEYS } from '../../iterative/iterativeIssueCopy.js';
import { CHECK_SECTION_IDS } from '../checksReadiness.js';

import { difficultyTierCopy } from './difficultyTierUsage.js';

const KEY = 'FABRICATE.Admin.Manager.Checks.Iterative.';

/** The route's section ids: every section, less On failure while the check is iterative. */
export const checkSectionIds = ({ iterative = false } = {}) =>
  iterative ? CHECK_SECTION_IDS.filter((id) => id !== 'on-failure') : CHECK_SECTION_IDS;

function landingError() {
  return localizeOr(
    ITERATIVE_ISSUE_KEYS.iterativeCheckLandingUnknown,
    'The crafting check is turned off, but the outcome a rolling action lands on can’t be found.'
  );
}

/**
 * The crafting activation of an iterative system: always optional, `enabled` from the staged
 * switch, and a landing whose `error` is readiness's `iterativeCheckLandingUnknown` while the check
 * is off, an action rolls and no success tier resolves.
 */
export function iterativeActivation({ check, routed, actions = [], recipes = () => [] }) {
  const { enabled, landingOutcomeId } = normalizeIterativeCheck(check);
  const landed = landedCheckSummary({ enabled, landingOutcomeId }, routed);
  const rolls = arrayOrEmpty(actions).some((action) => action?.check === 'roll');
  return {
    mode: 'iterative',
    optional: true,
    enabled,
    hint: enabled
      ? localizeOr(
          `${KEY}SwitchOnHint`,
          'Actions that roll the check roll it once per session, against their own difficulty.'
        )
      : localizeOr(
          `${KEY}SwitchOffHint`,
          'Every session of every action succeeds at the outcome below, with no roll.'
        ),
    landing: {
      value: landed?.outcomeId ?? landingOutcomeId,
      options: routedOutcomeTierOptions(routed)
        .filter((tier) => tier.success)
        .map((tier) => ({ value: tier.id, label: tier.name })),
      error: !enabled && rolls && !landed ? landingError() : '',
    },
    tierCopy: difficultyTierCopy({ routed, actions, recipes }),
  };
}
