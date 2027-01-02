/**
 * Forced group disadvantage (resolution-modes § Forced Group Disadvantage): the check's own
 * advantage record applied as disadvantage whatever it offers, and whether it can apply at all.
 */
import { resolveAdvantageOffer } from '../checkAdvantage.js';
import { normalizeCheckAdvantage } from '../normalize/checkAdvantage.js';

/** The advantage record a forced roll takes: disadvantage always offered, `off` read as `keep`. */
export function forcedDisadvantageRule(advantage) {
  const rule = normalizeCheckAdvantage(advantage);
  return {
    ...rule,
    offerDisadvantage: true,
    countEnabled: true,
    mode: rule.mode === 'off' ? 'keep' : rule.mode,
  };
}

/**
 * Whether forced disadvantage changes the roll: false when the authored first dice group cannot
 * be kept and the record is not `bonus`, so the roll is made without it.
 */
export function forcedDisadvantageApplies({
  advantage,
  evaluation,
  authoredFormula,
  Roll = globalThis.Roll,
}) {
  const offer = resolveAdvantageOffer({
    advantage: forcedDisadvantageRule(advantage),
    evaluation,
    authoredFormula,
    Roll,
  });
  return offer.disadvantage === true;
}
