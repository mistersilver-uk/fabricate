/**
 * A d100 drop row's amount, in the results' own model: `quantity` is always stored, and a trimmed
 * `quantityFormula` beside it makes the row rolled. The formula is attached only when non-empty,
 * so a fixed row carries no key and an older row is unchanged.
 */
import {
  diceEngine,
  normalizeQuantityFormula,
  quantityFormulaErrors,
} from './rollFormulaRollability.js';

/** The absence-preserving `quantityFormula` attach, spread into a drop-row rebuild. */
export function authoredQuantityFormula(value) {
  const quantityFormula = normalizeQuantityFormula(value);
  return quantityFormula ? { quantityFormula } : {};
}

/** The admin store's drop-row amount: a finite positive `quantity`, else 1, and its formula. */
export function storeDropAmount(row) {
  const quantity = Number(row?.quantity);
  return {
    quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
    ...authoredQuantityFormula(row?.quantityFormula),
  };
}

/** A normalized row's amount as a reader receives it: its `quantity`, and its formula when rolled. */
export function dropAmountFields(row) {
  return { quantity: row?.quantity, ...authoredQuantityFormula(row?.quantityFormula) };
}

/** A dice row's rollability floor under the system's dice, the one a result's amount clears; its
 *  fixed `quantity` keeps its own positive check wherever that is made. */
export function dropFormulaErrors(row, Roll = diceEngine()) {
  return quantityFormulaErrors(normalizeQuantityFormula(row?.quantityFormula), Roll);
}
