// The crafting list's and the left column's implied modules, beside `impliedComponentModules.js`,
// which spreads them into its list: the list window, By component's column and the filters' tree.
const COMPONENTS = 'src/ui/svelte/components';

export const CRAFTING_COLUMN_IMPLIED_MODULES = [
  [
    'src/ui/svelte/apps/crafting/RecipeGroupList.svelte',
    ['src/ui/svelte/apps/crafting/recipeListWindow.js'],
  ],
  // By component's column: its three-level tree of the listing's components, and its terms.
  [
    'src/ui/svelte/apps/crafting/CraftingColumn.svelte',
    [
      'src/ui/svelte/apps/crafting/ByComponentColumn.svelte',
      'src/ui/model/componentTerms.js',
      `${COMPONENTS}/SearchField.svelte`,
      `${COMPONENTS}/SegmentedControl.svelte`,
    ],
  ],
  // The recipe filters' category tree: one tree table per crafting system, folding under a card.
  [
    'src/ui/svelte/apps/crafting/CraftingFilters.svelte',
    [
      'src/ui/svelte/apps/crafting/ComponentFilter.svelte',
      'src/ui/svelte/apps/crafting/CraftingCategoryTree.svelte',
      'src/ui/svelte/apps/crafting/categoryTreeWords.js',
      'src/ui/model/playerCategoryTree.js',
      `${COMPONENTS}/TreeTable.svelte`,
      `${COMPONENTS}/Disclosure.svelte`,
    ],
  ],
];
