/**
 * The smithing system's two category vocabularies with a tree over each. No record changes
 * category: the parents below are added names, and every existing category keeps its records.
 */
const RECIPE_CATEGORIES = [
  'Refining',
  'Weaponsmithing',
  'Armoursmithing',
  'Sundries',
  'Forging',
  'Cordage',
];

/** `Forging` over two categories; `Sundries` off with one child. */
const RECIPE_TREE = {
  parents: { weaponsmithing: 'forging', armoursmithing: 'forging', cordage: 'sundries' },
  disabled: ['sundries'],
  order: {},
};

/** `Materials` over two categories; `Curios` off with one child. */
const COMPONENT_TREE = {
  parents: { 'raw materials': 'materials', refined: 'materials', reagents: 'curios' },
  disabled: ['curios'],
  order: {},
};

/** The vocabularies and trees to spread into the smithing system. */
export function smithingCategoryFixture(componentVocabulary) {
  return {
    categories: RECIPE_CATEGORIES,
    categoryTree: RECIPE_TREE,
    componentCategories: [...componentVocabulary, 'Materials', 'Curios'],
    componentCategoryTree: COMPONENT_TREE,
  };
}
