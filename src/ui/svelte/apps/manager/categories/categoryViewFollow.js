/**
 * A category rename or delete carried into the library view state that names the category: a
 * filter, a collapsed group and a staged bulk category follow a rename to the new name, and a
 * delete resets the filter to all and the staged category to unchanged.
 */
import { normalizeTag, trimString } from '../../../../../utils/scalars.js';

/** `actions` whose successful `rename` and `remove` also report `{from, to}` to `onChange`. */
export function followingCategoryActions(actions, onChange) {
  const reported = (to) => (result) => {
    if (result?.ok) onChange({ from: result.fromSpellings ?? [], to: to(result) });
    return result;
  };
  return {
    ...actions,
    rename: (key, name) => actions.rename(key, name).then(reported(() => trimString(name))),
    remove: (key, destination) => actions.remove(key, destination).then(reported(() => null)),
  };
}

const named = (change, value) =>
  change.from.some((one) => normalizeTag(one) === normalizeTag(value));

/** A library browser state's category filter and collapsed groups after `change`. */
export function followedLibraryState(state, change) {
  const filter = state.categoryFilter;
  const collapsed = [...(state.collapsedCategories ?? [])];
  return {
    categoryFilter: filter !== 'all' && named(change, filter) ? (change.to ?? 'all') : filter,
    collapsedCategories: new Set(
      collapsed.flatMap((one) => (named(change, one) ? (change.to ? [change.to] : []) : [one]))
    ),
  };
}

/** A staged bulk draft's category after `change`, `''` the unchanged staging. */
export function followedDraft(draft, change) {
  if (!draft?.category || !named(change, draft.category)) return draft;
  return { ...draft, category: change.to ?? '' };
}
