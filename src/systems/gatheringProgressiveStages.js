/**
 * Progressive gathering's award rule: the stored `awardMode` and `awardStages` pair, and which of
 * the steps the value covered are granted. `awardStages: 'highest'` grants only the last step of
 * the awarded prefix; the earlier steps still spend the value and are reported as met. Partial
 * awards every step, so `partial` with `highest` reads as `all`. Import-free, so the engine, the
 * normalizer and the Checks page read the one rule.
 */

export const AWARD_MODES = Object.freeze(['equal', 'exceed', 'partial']);
export const AWARD_STAGES = Object.freeze(['all', 'highest']);

/** `{ awardMode, awardStages }` as a progressive check block stores them, absent ones as today. */
export function readAwardRule(progressive) {
  const awardMode = AWARD_MODES.includes(progressive?.awardMode) ? progressive.awardMode : 'equal';
  const highest = progressive?.awardStages === 'highest' && awardMode !== 'partial';
  return { awardMode, awardStages: highest ? 'highest' : 'all' };
}

/** A normalized or cloned progressive block with the gathering-only `awardStages` key added. */
export function withAwardStages(normalized, source) {
  return { ...normalized, awardStages: readAwardRule(source).awardStages };
}

/**
 * The steps granted from the loop's `awarded` prefix, and the ids of those met but not granted:
 * none under `all`, every step but the last under `highest`.
 */
export function grantedSteps(awarded, awardStages) {
  if (awardStages !== 'highest' || awarded.length === 0) return { granted: awarded, metIds: [] };
  return {
    granted: awarded.slice(-1),
    metIds: awarded.slice(0, -1).map((result) => result?.id),
  };
}
