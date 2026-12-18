/**
 * An All-of Alternative: one ingredient-group option whose two or more parts are all spent when it
 * is used. It has no id and no `matches()`; the solver plans each part against one shared ledger.
 */
import { isAllOfOption } from '../utils/ingredientOptionLeaves.js';

import { Ingredient } from './Ingredient.js';

export class IngredientAllOf {
  constructor(data = {}) {
    this.parts = (isAllOfOption(data) ? data.allOf : []).map(ingredientOptionFrom);
  }

  /** The persisted key, so one shape check reads this model and its JSON alike. */
  get allOf() {
    return this.parts;
  }

  validate({ requireComplete = true } = {}) {
    const errors = [];
    if (this.parts.length < 2) {
      errors.push('An all-of alternative must hold at least two ingredients');
    }
    for (const part of this.parts) {
      const validation = part.validate({ requireComplete });
      if (!validation.valid) errors.push(...validation.errors.map((err) => `Part: ${err}`));
    }
    return { valid: errors.length === 0, errors };
  }

  toJSON() {
    return { allOf: this.parts.map((part) => part.toJSON()) };
  }

  static fromJSON(data) {
    return new IngredientAllOf(data);
  }
}

/** One option's model: an `Ingredient`, or an All-of Alternative, which is stored as its part when
 * it holds exactly one. */
export function ingredientOptionFrom(data) {
  if (data instanceof Ingredient) return data;
  if (!isAllOfOption(data)) return Ingredient.fromJSON(data);
  if (data.allOf.length === 1) return ingredientOptionFrom(data.allOf[0]);
  return data instanceof IngredientAllOf ? data : new IngredientAllOf(data);
}
