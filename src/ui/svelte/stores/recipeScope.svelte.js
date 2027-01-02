/**
 * The search, ready tab, filters, sort, grouping and folded groups of the recipe scope pages, for
 * the crafting store. One state serves the open scope; every change but a fold starts the list
 * over, so the page draws its first batch again at the top. Session state per window, never saved.
 */
import { untrimmedStringOrEmpty } from '../../../utils/scalars.js';
import { normalizeTimeBands } from '../../model/craftingLibraryFilters.js';
import { LIBRARY_GROUPS } from '../../model/craftingLibraryOrder.js';
import { NO_SCOPE_VIEW, READY_TABS, SCOPE_SORTS } from '../../model/recipeScopeList.js';
import { withFold } from './recipeArrangement.svelte.js';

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
