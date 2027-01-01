/** How a recipe's ingredient states merge into the rows a shopping list buys. */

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

/** One set's rows with one row per essence: two groups asking for one essence, or a group and the
 * set itself, draw on one pool, so their needs add up. The row takes the essence's own name,
 * because an amount in it would go stale. `essences` keeps what no group asked for. */
function foldSetEssences(states, setEssences, essenceName) {
  const pools = new Map();
  const rows = [];
  for (const state of states) {
    const pool = state.essenceId ? pools.get(state.essenceId) : null;
    if (pool) {
      pool.need += state.need ?? 0;
      pool.owned = Math.max(pool.owned ?? 0, state.owned ?? 0);
      continue;
    }
    const row = state.essenceId ? { ...state, name: essenceName(state.essenceId) } : state;
    if (state.essenceId) pools.set(state.essenceId, row);
    rows.push(row);
  }
  const essences = setEssences.filter((essence) => {
    const pool = pools.get(essence.type);
    if (pool) pool.need += essence.need ?? 0;
    return !pool;
  });
  return { rows, essences };
}

/** The rows of a recipe's alternative ingredient sets, each at the need of its most demanding set.
 * An essence is compared across both ways of asking for it, so it never appears twice. */
export function createShoppingRows(essenceName) {
  const ingredientByKey = new Map();
  const essenceByType = new Map();

  const keepHighest = (map, key, state, rival, rivalKey) => {
    const existing = map.get(key) ?? rival.get(rivalKey);
    if (existing && (state.need ?? 0) <= (existing.need ?? 0)) return;
    rival.delete(rivalKey);
    map.set(key, { ...state });
  };

  return {
    addSet(states, setEssences) {
      const { rows, essences } = foldSetEssences(states, setEssences, essenceName);
      for (const row of rows) {
        keepHighest(ingredientByKey, shoppingIngredientKey(row), row, essenceByType, row.essenceId);
      }
      for (const essence of essences) {
        const key = shoppingIngredientKey({ isEssence: true, essenceId: essence.type });
        keepHighest(essenceByType, essence.type, essence, ingredientByKey, key);
      }
    },
    ingredients: () => [...ingredientByKey.values()],
    essences: () => [...essenceByType.values()],
  };
}
