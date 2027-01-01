/** How a recipe's ingredient states merge into the rows a shopping list buys. */

import { essenceNameLabel } from './essenceAmountLabel.js';

/** The dedup key one ingredient state merges under. Kind-qualified, because a component's
 * `need` is a quantity and a currency option's is a price, and the merge keeps the higher. */
export function shoppingIngredientKey(state) {
  if (state.componentId) return `cid:${state.componentId}`;
  const label = state.description ?? state.name ?? '';
  if (state.isCurrency === true) return `currency:${label}`;
  if (state.isEssence === true && state.essenceId) return `essence:${state.essenceId}`;
  if (state.isEssence === true) return `essence:${label}`;
  return `desc:${label}`;
}

/** One set's essence rows, one per essence: two groups asking for one essence draw on one pool, so
 * their needs add up. The row takes the essence's own name, because an amount in it would go stale. */
export function mergeSetEssences(states, essenceName) {
  const merged = new Map();
  for (const state of states) {
    const key = shoppingIngredientKey(state);
    const existing = state.essenceId ? merged.get(key) : null;
    if (existing) {
      existing.need += state.need ?? 0;
      existing.owned = Math.max(existing.owned ?? 0, state.owned ?? 0);
    } else if (state.essenceId) {
      merged.set(key, { ...state, name: essenceNameLabel(essenceName(state.essenceId)) });
    } else {
      merged.set(Symbol(key), state);
    }
  }
  return [...merged.values()];
}
