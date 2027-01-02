/**
 * The search, ready tab, filters, sort, grouping and folded groups of the recipe scope pages, for
 * the crafting store. One state serves the open scope; every change but a fold starts the list
 * over, so the page draws its first batch again at the top. Session state per window, never saved.
 * The library's own sort, grouping and folds are `createRecipeArrangement`'s.
 */
import { untrimmedStringOrEmpty } from '../../../utils/scalars.js';
import { normalizeTimeBands } from '../../model/craftingLibraryFilters.js';
import { LIBRARY_GROUPS, normalizeArrangement } from '../../model/craftingLibraryOrder.js';
import { NO_SCOPE_VIEW, READY_TABS, SCOPE_SORTS } from '../../model/recipeScopeList.js';

export function createRecipeScope() {
  let view = $state.raw({ ...NO_SCOPE_VIEW });
  let epoch = $state(0);

  function change(patch) {
    view = { ...view, ...patch };
    epoch += 1;
  }
  const idOrNull = (value) => (value ? String(value) : null);

  return {
    get view() {
      return view;
    },
    get epoch() {
      return epoch;
    },
    setSearch: (value) => change({ search: untrimmedStringOrEmpty(value) }),
    setReady: (tab) => change({ ready: READY_TABS.includes(tab) ? tab : 'all' }),
    setSystem: (id) => change({ systemId: idOrNull(id) }),
    setCategory: (category) => change({ category: idOrNull(category) }),
    setTimes: (ids) => change({ times: normalizeTimeBands(ids) }),
    setSort: (sort) => change({ sort: SCOPE_SORTS.includes(sort) ? sort : NO_SCOPE_VIEW.sort }),
    /** A new grouping unfolds every group. */
    setGroup: (group) =>
      change({ group: LIBRARY_GROUPS.includes(group) ? group : NO_SCOPE_VIEW.group, folds: [] }),
    setFolded: (key, folded) => {
      view = { ...view, folds: withFold(view.folds, key, folded) };
    },
    /** Starts a scope over: the given search and sort, ungrouped, and nothing narrowing it. */
    open: (sort, search = '') =>
      change({
        ...NO_SCOPE_VIEW,
        sort: SCOPE_SORTS.includes(sort) ? sort : NO_SCOPE_VIEW.sort,
        search: untrimmedStringOrEmpty(search),
      }),
    /** Clears the search, tab and filters; the sort, grouping and folds stay. */
    clear: () =>
      change({ ...NO_SCOPE_VIEW, sort: view.sort, group: view.group, folds: view.folds }),
  };
}

/** `folds` with `key` folded or unfolded. */
const withFold = (folds, key, folded) =>
  folded ? [...new Set([...folds, String(key)])] : folds.filter((entry) => entry !== String(key));

/**
 * The recipe library's sort, grouping and folded groups, never touched by clearing the filters. A
 * new sort or grouping calls `onChange`, which starts the list over; a new grouping unfolds all.
 */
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
