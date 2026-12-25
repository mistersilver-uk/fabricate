// Rollability, not parsability: `Roll.validate` skips every non-deterministic node, so the proof is
// a real `maximize: true` roll with a finite total, which also closes the `max(, 2)` empty-head
// trap. `Roll` is a parameter used as a constructor, read from `globalThis` once at `diceEngine`;
// `formulaRolls` fails open without one, and `maximisedTotal` rolls the formula verbatim, because
// `Roll.parse` already substitutes every reference core recognises with `0`.
// `evaluateSync` ignores dice modifiers (`4d6kh3` maximises to 24), so the total floors the `> 0`
// test rather than stating a maximum to anyone.

const ROLL_DATA_PATH = /@\{[-.\w]+\}|@[-.\w]+/g;

export const diceEngine = () => globalThis.Roll;

export function hasRollDataPath(formula) {
  // `match`, never `test`: the `g` flag makes `test` stateful in `lastIndex`.
  return String(formula ?? '').match(ROLL_DATA_PATH) !== null;
}

export function formulaRolls(formula, Roll = diceEngine()) {
  if (typeof Roll !== 'function') return true;
  try {
    const roll = new Roll(String(formula ?? ''));
    if (typeof roll?.evaluateSync !== 'function') return true;
    roll.evaluateSync({ maximize: true });
    return Number.isFinite(roll.total);
  } catch {
    return false;
  }
}

/** `formula` with each distinct reference given its own number, so neither a reference alone nor
 *  the difference of two is 0. */
function withDistinctValues(formula) {
  const values = new Map();
  return formula.replaceAll(ROLL_DATA_PATH, (path) => {
    if (!values.has(path)) values.set(path, 7 + 5 * values.size);
    return values.get(path);
  });
}

/** Whether Foundry can read `formula` at all, whoever rolls it. A reference no actor has filled
 *  reads 0, which a working formula may divide by, so a formula that fails is probed once more
 *  with distinct non-zero values before it is called unreadable. */
export function formulaReads(formula, Roll = diceEngine()) {
  if (formulaRolls(formula, Roll)) return true;
  return hasRollDataPath(formula) && formulaRolls(withDistinctValues(String(formula)), Roll);
}

export function maximisedTotal(formula, Roll = diceEngine()) {
  if (typeof Roll !== 'function') return null;
  try {
    const roll = new Roll(String(formula ?? ''));
    if (typeof roll?.evaluateSync !== 'function') return null;
    roll.evaluateSync({ maximize: true });
    return Number.isFinite(roll.total) ? roll.total : null;
  } catch {
    return null;
  }
}

/** Each way an amount expression fails the rollability floor, with its wording. */
export const QUANTITY_FORMULA_PROBLEMS = Object.freeze({
  unrollable: 'quantity formula cannot be rolled',
  neverPositive: 'quantity formula can never award a positive amount',
});

/** The `QUANTITY_FORMULA_PROBLEMS` key an amount expression fails on, else `null`; `Roll` is
 *  injected, and with none nothing is reported. */
export function quantityFormulaProblem(quantityFormula, Roll) {
  if (!quantityFormula || typeof Roll !== 'function') return null;
  const maximum = maximisedTotal(quantityFormula, Roll);
  if (maximum === null) return 'unrollable';
  return maximum <= 0 && !hasRollDataPath(quantityFormula) ? 'neverPositive' : null;
}

/** The rollability floor an amount expression must clear, as validation errors; `Roll` is injected,
 *  and the gathering data boundary applies the same floor through this one function. */
export function quantityFormulaErrors(quantityFormula, Roll) {
  const problem = quantityFormulaProblem(quantityFormula, Roll);
  return problem ? [QUANTITY_FORMULA_PROBLEMS[problem]] : [];
}

/** The persisted form of an amount formula: a trimmed non-empty string, or `null` for absent. */
export function normalizeQuantityFormula(value) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > 0 ? trimmed : null;
}
