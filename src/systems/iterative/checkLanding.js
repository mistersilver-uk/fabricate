/** The Landing Outcome a rolling action lands on while the iterative check is off. */
import { routedOutcomeTierOptions } from '../../utils/routedOutcomeKeywords.js';
import { arrayOrEmpty } from '../../utils/scalars.js';
import { routedOutcomeOrder } from '../checkRouting.js';
import { activeCheckEvaluation } from '../checkTarget.js';
import { normalizeIterativeCheck } from '../normalize/iterativeCheck.js';

/** Whether an iterative `check` switch, a library's or the run's accepted terms', is off. */
export const iterativeCheckOff = (check) => normalizeIterativeCheck(check).enabled === false;

/** The least demanding ranked success outcome, else the first authored one, else `null`. */
function leastDemandingSuccess(routed, successIds) {
  const type = routed.type === 'fixed' ? 'fixed' : 'relative';
  const order = routedOutcomeOrder({ ...routed, type, evaluation: activeCheckEvaluation(routed) });
  return order.find((id) => successIds.has(id)) ?? [...successIds][0] ?? null;
}

function landingOutcomeId(check, routed, successIds) {
  const landingId = check?.landingOutcomeId ?? null;
  if (landingId !== null) return successIds.has(landingId) ? landingId : null;
  return leastDemandingSuccess(routed, successIds);
}

/**
 * `{ success: true, outcomeId, value: null, landed: true }` on the named success outcome, else the
 * least demanding one when none is named; `null` for an unknown id or no success outcome.
 */
export function landedCheckSummary(check, routed) {
  if (!routed) return null;
  const successIds = new Set(
    routedOutcomeTierOptions(routed)
      .filter((outcome) => outcome.success)
      .map((outcome) => outcome.id)
  );
  const outcomeId = landingOutcomeId(check, routed, successIds);
  return outcomeId === null ? null : { success: true, outcomeId, value: null, landed: true };
}

/**
 * While the check is off and an action rolls it, whether no Landing Outcome resolves: readiness's
 * `iterativeCheckLandingUnknown`, and the Checks screen's landing error and blocker.
 */
export function iterativeLandingUnknown({ check, actions, routed }) {
  const normalized = normalizeIterativeCheck(check);
  if (normalized.enabled) return false;
  const rolls = arrayOrEmpty(actions).some((action) => action?.check === 'roll');
  return rolls && landedCheckSummary(normalized, routed) === null;
}
