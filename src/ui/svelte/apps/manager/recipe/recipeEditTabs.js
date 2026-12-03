/**
 * The recipe editor's tab ids and the routes a validation row may address. `RecipeEditorTabs`
 * builds its buttons from the same `visibilityEffect` and `preview` flag, so a deep link can never
 * select a tab the strip does not draw.
 */

/**
 * The tab ids in strip order: Access and Books & Scrolls by the mode, and Requirements and Preview
 * in an iterative system.
 */
export function recipeTabIds(visibilityEffect, { preview = false } = {}) {
  return [
    'overview',
    'ingredients',
    'results',
    'tools',
    ...(preview ? ['requirements'] : []),
    ...(visibilityEffect?.showAccess ? ['access'] : []),
    ...(visibilityEffect?.showBooksScrolls ? ['books-scrolls'] : []),
    ...(preview ? ['preview'] : []),
    'validation',
  ];
}

/** Whether a tab states the recipe's workpieces in progress: every tab but Preview and Validation. */
export const statesRunCount = (tab) => tab !== 'preview' && tab !== 'validation';

/** The routes a validation row may address, each with its tab label; Requirements is iterative only. */
export const RECIPE_ISSUE_TABS = Object.freeze({
  overview: { key: 'FABRICATE.Admin.Manager.Recipe.Tabs.Overview', fallback: 'Overview' },
  ingredients: { key: 'FABRICATE.Admin.Manager.Recipe.Tabs.Ingredients', fallback: 'Ingredients' },
  results: { key: 'FABRICATE.Admin.Manager.Recipe.Tabs.Results', fallback: 'Results' },
  tools: { key: 'FABRICATE.Admin.Manager.Recipe.Tabs.Tools', fallback: 'Tools' },
  requirements: {
    key: 'FABRICATE.Admin.Manager.Recipe.Tabs.Requirements',
    fallback: 'Requirements',
  },
});
