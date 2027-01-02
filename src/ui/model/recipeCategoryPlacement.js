/**
 * A recipe category's place in its system's recipe category tree, as a listing publishes it.
 */
import { categoryParentName, categoryRank, categoryTreeView } from '../../systems/categoryTree.js';

/** The system fields that hold each vocabulary and its tree. */
export const RECIPE_CATEGORY_FIELDS = Object.freeze({
  vocabulary: 'categories',
  tree: 'categoryTree',
});
export const COMPONENT_CATEGORY_FIELDS = Object.freeze({
  vocabulary: 'componentCategories',
  tree: 'componentCategoryTree',
});

/**
 * A reader `(system, category) => {categoryParent, categoryRank}` that builds each system's tree
 * view once for its lifetime, so one reader per listing pass costs one view per system.
 * `fields` names the vocabulary being placed, recipes by default.
 */
export function createCategoryPlacement(fields = RECIPE_CATEGORY_FIELDS) {
  const views = new Map();
  const viewOf = (system) => {
    const id = system?.id ?? system;
    if (!views.has(id)) {
      views.set(id, categoryTreeView(system?.[fields.vocabulary], system?.[fields.tree]));
    }
    return views.get(id);
  };
  return (system, category) => {
    const view = viewOf(system);
    return {
      categoryParent: categoryParentName(view, category),
      categoryRank: categoryRank(view, category),
    };
  };
}
