/**
 * The recipe library's sort, grouping and folded groups, for the crafting store. Session state per
 * window, never saved, and untouched by clearing the filters. A new sort or grouping calls
 * `onChange`, which starts the list over; a new grouping unfolds every group.
 */
import { LIBRARY_GROUPS, normalizeArrangement } from '../../model/craftingLibraryOrder.js';

/** `folds` with `key` folded or unfolded. */
export const withFold = (folds, key, folded) =>
  folded ? [...new Set([...folds, String(key)])] : folds.filter((entry) => entry !== String(key));

export function createRecipeArrangement({ onChange = null } = {}) {
  let state = $state.raw(normalizeArrangement({}));

  return {
    get sort() {
      return state.sort;
    },
    get group() {
      return state.group;
    },
    get folds() {
      return state.folds;
    },
    setSort(sort) {
      state = normalizeArrangement({ ...state, sort });
      onChange?.();
    },
    setGroup(group) {
      state = { ...state, group: LIBRARY_GROUPS.includes(group) ? group : 'auto', folds: [] };
      onChange?.();
    },
    setFolded(key, folded) {
      state = { ...state, folds: withFold(state.folds, key, folded) };
    },
  };
}
