/**
 * Checks › Crafting for an iterative system: its sections, which drop On failure because its
 * policies are inert there, and the rail's activation over the staged switch and routed drafts —
 * the switch and its hint, the Landing Outcome picker and its blocker, the readout's and the roll's
 * per-session copy, and the tiers card's copy.
 */
import {
  iterativeLandingUnknown,
  landedCheckSummary,
} from '../../../../../../systems/iterative/checkLanding.js';
import { ITERATIVE_READINESS_MESSAGES } from '../../../../../../systems/iterative/iterativeReadinessMessages.js';
import { normalizeIterativeCheck } from '../../../../../../systems/normalize/iterativeCheck.js';
import { routedOutcomeTierOptions } from '../../../../../../utils/routedOutcomeKeywords.js';
import { localizeOr } from '../../../../util/localizeOr.js';
import { ITERATIVE_ISSUE_KEYS } from '../../iterative/iterativeIssueCopy.js';
import { CHECK_SECTION_IDS } from '../checksReadiness.js';

import { difficultyTierCopy } from './difficultyTierUsage.js';

/** The section ids: every section, less On failure while the check is iterative. */
export const checkSectionIds = ({ iterative = false } = {}) =>
  iterative ? CHECK_SECTION_IDS.filter((id) => id !== 'on-failure') : CHECK_SECTION_IDS;

/** The Landing Outcome field's caption, which the blocker's next step names. */
export const landingLabel = () =>
  localizeOr(
    'FABRICATE.Admin.Manager.Checks.Iterative.LandingLabel',
    'When off, every session lands on'
  );

/**
 * Readiness's `iterativeCheckLandingUnknown`, by its own predicate and sentence: the field's
 * `error`, and the off pane's blocking `Notice`, whose detail says where to fix it.
 */
function landingFault({ check, routed, actions }) {
  if (!iterativeLandingUnknown({ check, actions, routed })) return { error: '', blocker: null };
  const error = localizeOr(
    ITERATIVE_ISSUE_KEYS.iterativeCheckLandingUnknown,
    ITERATIVE_READINESS_MESSAGES.iterativeCheckLandingUnknown
  );
  const next = 'Choose a success tier under “{label}”.';
  const detail = localizeOr('FABRICATE.Admin.Manager.Checks.Iterative.LandingBlockerDetail', next, {
    label: landingLabel(),
  });
  return { error, blocker: { title: error, detail, 'data-iterative-check-landing-unknown': '' } };
}

/**
 * The crafting activation of an iterative system: always optional, `enabled` from the staged
 * switch, a landing whose `error` and `blocker` are readiness's landing issue, the readout's
 * per-action words, the roll's lead, and the tiers, Difficulty and Formula cards' copy.
 */
export function iterativeActivation({ check, routed, actions = [], recipes = () => [] }) {
  const { enabled, landingOutcomeId } = normalizeIterativeCheck(check);
  const landed = landedCheckSummary({ enabled, landingOutcomeId }, routed);
  const { error, blocker } = landingFault({ check, routed, actions });
  return {
    mode: 'iterative',
    optional: true,
    enabled,
    hint: enabled
      ? localizeOr(
          'FABRICATE.Admin.Manager.Checks.Iterative.SwitchOnHint',
          'Actions that roll the check roll it once per session, against their own difficulty.'
        )
      : localizeOr(
          'FABRICATE.Admin.Manager.Checks.Iterative.SwitchOffHint',
          'Every session of every action succeeds at the outcome below, with no roll.'
        ),
    landing: {
      value: landed?.outcomeId ?? landingOutcomeId,
      options: routedOutcomeTierOptions(routed)
        .filter((tier) => tier.success)
        .map((tier) => ({ value: tier.id, label: tier.name })),
      error,
    },
    blocker,
    readout: {
      iterative: true,
      waitingHint: localizeOr(
        'FABRICATE.Admin.Manager.Checks.Iterative.WaitingHint',
        'Roll a test check to see which outcome an action lands on at this difficulty.'
      ),
    },
    rollLead: localizeOr(
      'FABRICATE.Admin.Manager.Checks.Iterative.RollLead',
      'How this system turns a session into a result — the formula that is rolled and the difficulty it is measured against. Any modifier set on the Modifiers section is added to this roll automatically; it does not appear in the formula.'
    ),
    tierCopy: difficultyTierCopy({ routed, actions, recipes }),
  };
}
