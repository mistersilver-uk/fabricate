/**
 * A recipe category's place in its system's recipe category tree, as a listing publishes it.
 */
import { categoryParentName, categoryRank, categoryTreeView } from '../../systems/categoryTree.js';

/**
 * A reader `(system, category) => {categoryParent, categoryRank}` that builds each system's tree
 * view once for its lifetime, so one reader per listing pass costs one view per system.
 */
export function createCategoryPlacement() {
  const views = new Map();
  const viewOf = (system) => {
    const id = system?.id ?? system;
    if (!views.has(id)) views.set(id, categoryTreeView(system?.categories, system?.categoryTree));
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
