/** The d100 failure rule, import-free so the engine, the Journal and the Checks page share it. */

export const D100_FAILURE_RULES = Object.freeze(['none', 'natural1', 'threshold']);
export const D100_DEFAULT_FAILURE_BELOW = 5;

function failureBar(value) {
  const bar = typeof value === 'string' && value.trim() === '' ? NaN : Number(value);
  return Number.isInteger(bar) && bar >= 2 && bar <= 99 ? bar : null;
}

export function normalizeD100Rule(source) {
  const rule = D100_FAILURE_RULES.includes(source?.failureRule) ? source.failureRule : 'none';
  return {
    failureRule: rule,
    failureBelow: failureBar(source?.failureBelow) ?? D100_DEFAULT_FAILURE_BELOW,
  };
}

/** Which raw faces fail an attempt; `natural1` is `threshold` with a bar of 2. */
export const d100Rule = Object.freeze({
  failingFaces(system) {
    const rule = normalizeD100Rule(system?.gatheringCraftingCheck?.d100);
    if (rule.failureRule === 'natural1') return 1;
    return rule.failureRule === 'threshold' ? rule.failureBelow - 1 : 0;
  },
  /** The rule a player reads among the finds, `{ rule, below }` with the bar it applies, or null
   *  when no face fails. */
  playerRule(system) {
    const failing = this.failingFaces(system);
    if (failing <= 0) return null;
    return {
      rule: normalizeD100Rule(system?.gatheringCraftingCheck?.d100).failureRule,
      below: failing + 1,
    };
  },
  /** A 0–100 chance capped at the faces the rule lets through. */
  listedRate: (rate, failingFaces = 0) => Math.min(rate, 100 - (Number(failingFaces) || 0)),
  /** A face below the bar drops no row and records why; a null face never fails. */
  apply(settled, system) {
    const failing = this.failingFaces(system);
    if (!Number.isInteger(settled.roll) || settled.roll > failing) return settled;
    const { failureRule } = normalizeD100Rule(system?.gatheringCraftingCheck?.d100);
    return {
      ...settled,
      itemRows: settled.itemRows.map((row) => ({ ...row, dropped: false })),
      selectedItems: [],
      failedBy: { rule: failureRule, below: failing + 1, face: settled.roll },
    };
  },
});
