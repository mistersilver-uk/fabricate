/**
 * The Actions browser's filter model: the category choices, the toggles and the match rule over
 * plain values and the shell's `text(key, fallback)` localizer. Categories fold with
 * `sameCategory`, and "No category" means an action with no non-blank category.
 */
import { actionCategoryNames, sameCategory } from './actionCategories.js';

/** The category filter value for the actions that have none. */
export const NO_CATEGORY = '__none';

/** The browse axes Clear filters, and a change of system, return to their defaults. */
export const ACTIONS_RESET_AXES = Object.freeze({
  searchTerm: '',
  rollsCheck: false,
  noCheck: false,
  hasIssues: false,
  category: '',
  pageIndex: 0,
});

const isUncategorised = (action) => actionCategoryNames([action]).length === 0;
const usesCategory = (action, name) =>
  (action.categories ?? []).some((own) => sameCategory(own, name));

/** The category filter in force: "No category" while an action lacks one, a category an action still uses, else `''`. */
export function resolvedCategory(actions, uiCategory) {
  if (uiCategory === NO_CATEGORY && actions.some(isUncategorised)) return NO_CATEGORY;
  return actionCategoryNames(actions).find((name) => sameCategory(name, uiCategory)) ?? '';
}

/** Whether `action` passes the search, the check toggles, the issue toggle and the resolved `category`. */
export function actionMatches(
  action,
  { needle, rollsCheck, noCheck, hasIssues, category, issues }
) {
  const haystack = `${action.label} ${action.description ?? ''}`.toLowerCase();
  if (needle && !haystack.includes(needle)) return false;
  if (rollsCheck && action.check !== 'roll') return false;
  if (noCheck && action.check === 'roll') return false;
  if (hasIssues && (issues.get(action.id) ?? 0) === 0) return false;
  if (category === NO_CATEGORY) return isUncategorised(action);
  return !category || usesCategory(action, category);
}

/** Whether any filter narrows the list; the page index is not one. */
export const actionFiltersActive = ({ needle, rollsCheck, noCheck, hasIssues, category }) =>
  Boolean(needle || rollsCheck || noCheck || hasIssues || category);

/** The category `Select` options: All, each category in use, then No category, each with its count. */
export function actionCategoryOptions(actions, text) {
  const uncategorised = actions.filter(isUncategorised);
  return [
    {
      value: '',
      label: text('FABRICATE.Admin.Manager.Iterative.CategoryAll', 'All categories'),
      hint: String(actions.length),
    },
    ...actionCategoryNames(actions).map((name) => ({
      value: name,
      label: name,
      hint: String(actions.filter((action) => usesCategory(action, name)).length),
    })),
    ...(uncategorised.length > 0
      ? [
          {
            value: NO_CATEGORY,
            label: text('FABRICATE.Admin.Manager.Iterative.CategoryNone', 'No category'),
            hint: String(uncategorised.length),
          },
        ]
      : []),
  ];
}

/** The filter toggles in order, each keyed by the browse axis it flips. */
export const actionFilterToggles = (text) => [
  {
    key: 'rollsCheck',
    icon: 'fas fa-dice-d20',
    label: text('FABRICATE.Admin.Manager.Iterative.RollsCheck', 'Rolls check'),
  },
  {
    key: 'noCheck',
    icon: 'fas fa-ban',
    label: text('FABRICATE.Admin.Manager.Iterative.NoCheck', 'No check'),
  },
  {
    key: 'hasIssues',
    icon: 'fas fa-circle-exclamation',
    label: text('FABRICATE.Admin.Manager.Iterative.FilterHasIssues', 'Has issues'),
  },
];
