/**
 * The search, ready tab, filters, sort, grouping and folded groups of the recipe scope pages, for
 * the crafting store. One view serves the open scope, and every change to it starts the list over,
 * so the page draws its first batch again at the top. The folds are apart from the view, so a fold
 * redraws the list where it is and never narrows, sorts or groups it again. Session state per
 * window, never saved. The library's own sort, grouping and folds are `createRecipeArrangement`'s.
 */
import { untrimmedStringOrEmpty } from '../../../utils/scalars.js';
import { normalizeTimeBands } from '../../model/craftingLibraryFilters.js';
import { LIBRARY_GROUPS, LIBRARY_SORTS, NO_ARRANGEMENT } from '../../model/craftingLibraryOrder.js';
import { ticksForSystem } from '../../model/playerCategoryTree.js';
import { NO_SCOPE_VIEW, READY_TABS, SCOPE_SORTS } from '../../model/recipeScopeList.js';

export function createRecipeScope() {
  let view = $state.raw({ ...NO_SCOPE_VIEW });
  let folds = $state.raw([]);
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
    get folds() {
      return folds;
    },
    get epoch() {
      return epoch;
    },
    setSearch: (value) => change({ search: untrimmedStringOrEmpty(value) }),
    setReady: (tab) => change({ ready: READY_TABS.includes(tab) ? tab : 'all' }),
    setSystem: (id) =>
      change({ systemId: idOrNull(id), categories: ticksForSystem(view.categories, idOrNull(id)) }),
    setCategories: (ids) =>
      change({ categories: (Array.isArray(ids) ? ids : []).map(String).filter(Boolean) }),
    setTimes: (ids) => change({ times: normalizeTimeBands(ids) }),
    setSort: (sort) => change({ sort: SCOPE_SORTS.includes(sort) ? sort : NO_SCOPE_VIEW.sort }),
    /** A new grouping unfolds every group. */
    setGroup: (group) => {
      folds = [];
      change({ group: LIBRARY_GROUPS.includes(group) ? group : NO_SCOPE_VIEW.group });
    },
    setFolded: (key, folded) => {
      folds = withFold(folds, key, folded);
    },
    /** Starts a scope over: the given search and sort, ungrouped, and nothing narrowing it. */
    open: (sort, search = '') => {
      folds = [];
      change({
        ...NO_SCOPE_VIEW,
        sort: SCOPE_SORTS.includes(sort) ? sort : NO_SCOPE_VIEW.sort,
        search: untrimmedStringOrEmpty(search),
      });
    },
    /** Clears the search, tab and filters; the sort, grouping and folds stay. */
    clear: () => change({ ...NO_SCOPE_VIEW, sort: view.sort, group: view.group }),
  };
}

/** `folds` with `key` folded or unfolded. */
const withFold = (folds, key, folded) =>
  folded ? [...new Set([...folds, String(key)])] : folds.filter((entry) => entry !== String(key));

/**
 * The recipe library's sort, grouping and folded groups, never touched by clearing the filters. A
 * new sort or grouping calls `onChange`, which starts the list over; a new grouping unfolds all.
 * Each is its own state, so a fold redraws the list without sorting or grouping it again.
 */
export function createRecipeArrangement({ onChange = null } = {}) {
  let sort = $state(NO_ARRANGEMENT.sort);
  let group = $state(NO_ARRANGEMENT.group);
  let folds = $state.raw([]);

  return {
    get sort() {
      return sort;
    },
    get group() {
      return group;
    },
    get folds() {
      return folds;
    },
    setSort(next) {
      sort = LIBRARY_SORTS.includes(next) ? next : NO_ARRANGEMENT.sort;
      onChange?.();
    },
    setGroup(next) {
      group = LIBRARY_GROUPS.includes(next) ? next : NO_ARRANGEMENT.group;
      folds = [];
      onChange?.();
    },
    setFolded(key, folded) {
      folds = withFold(folds, key, folded);
    },
  };
}
