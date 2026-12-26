/**
 * Which of a gathering check's triggers the held preview roll fired, so each row can say so. It
 * runs the engine's own condition evaluator on the preview's result, with the engine's `dcMargin`:
 * the benefit-signed distance from the DC target, none for Progressive or fixed bands, where no DC
 * grades the roll. A relative Routed result reports its margin from the tier it reached, so the
 * DC target is its recorded target without that tier's term. The preview captures no applied
 * modifier, so a trigger on it never reads as fired here. Pure: editing a trigger changes the
 * answer without a new roll.
 */
import { effectiveMargin } from '../../../../../../systems/checkEvaluation.js';
import { evaluateCheckBreakageCondition } from '../../../../../../toolBreakageRuntime.js';
import { numberOrNull } from '../../../../../../utils/scalars.js';

/**
 * The DC target a relative Routed result was graded from: its target terms less the reached
 * tier's term, the last one no benefit sourced; with no terms, a roll over a fixed DC, the DC.
 */
function routedDcTarget(data) {
  const terms = Array.isArray(data.targetTerms) ? data.targetTerms : null;
  if (!terms) return numberOrNull(data.dc);
  const tier = terms.findLastIndex((term) => !('source' in term));
  return terms.reduce((sum, term, index) => (index === tier ? sum : sum + Number(term.value)), 0);
}

/** The engine's `dcMargin` for a held result, or null where no DC grades the roll. */
function dcMargin(data, { slot, fixedBands, direction }) {
  if (slot === 'progressive' || fixedBands || typeof data.margin !== 'number') return null;
  if (slot !== 'routed') return data.margin;
  const target = routedDcTarget(data);
  return target === null ? null : effectiveMargin(Number(data.total), target, direction);
}

/**
 * @param {object[]} triggers The slot's triggers.
 * @param {object|null} result The held preview result.
 * @param {object} context
 * @param {string} context.slot `simple` | `routed` | `progressive`.
 * @param {boolean} [context.fixedBands] Whether a Routed check grades on fixed bands.
 * @param {string} [context.direction] The check's direction, `over` or `under`.
 * @returns {string[]} The fired triggers' ids.
 */
export function previewFiredIds(
  triggers,
  result,
  { slot, fixedBands = false, direction = 'over' }
) {
  if (!result?.data || !Array.isArray(triggers)) return [];
  const margin = dcMargin(result.data, { slot, fixedBands, direction });
  const view = { ...result, data: { ...result.data, dcMargin: margin } };
  return triggers
    .filter((trigger) => trigger?.id && evaluateCheckBreakageCondition(trigger.condition, view))
    .map((trigger) => trigger.id);
}
