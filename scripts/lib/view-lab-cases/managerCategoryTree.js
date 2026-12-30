/**
 * System scope: the category tree managers on the tags and categories route, and the GM and
 * player category lists that nest by the same tree.
 */
import { ANCHORED_POPOVER_SOURCES, BROWSER_LIST_STATE_MATCH } from './caseConstants.js';
import { chooseSelectOption, managerCase } from './caseFactories.js';

const TREE_SOURCES = [
  /^src\/ui\/svelte\/apps\/manager\/(TagsCategories|categories\/)/,
  /^src\/ui\/svelte\/components\/TreeTable\.svelte$/,
  /^src\/systems\/categoryTree\.js$/,
];
const RECIPE = '[data-category-tree="recipe"]';
const ROUTE = [{ selector: '#manager-nav-tags' }];
const ROW = (key) => ({ selector: `${RECIPE} [data-tree-table-row="${key}"]` });
const CONTAINED = (tree, target) => ({ container: `[data-category-tree="${tree}"]`, target });

/** A frame of one tree's manager: the route, then `steps`, with `expectSelector` drawn. */
function treeCase(id, label, { steps = [], position, ...rest }) {
  return managerCase({
    id,
    label: `Manager — Category tree ${label}`,
    smokeLabels: [],
    reaches: 'beyond',
    query: {},
    steps: [...ROUTE, ...steps],
    expectView: 'tags',
    position: position ?? { width: 1280, height: 1000 },
    kinds: ['manager', 'tags'],
    sourceMatches: TREE_SOURCES,
    ...rest,
  });
}

export const CASES = Object.freeze([
  treeCase('manager-category-tree-parent', 'parent selected beside a switched-off sibling', {
    steps: [ROW('forging')],
    expectSelector: `${RECIPE} [data-category-inspector="forging"] [data-category-new-child]`,
    expectContained: [
      CONTAINED('recipe', '[data-tree-table-row="cordage"]'),
      CONTAINED('recipe', '[data-category-switch]'),
    ],
  }),
  treeCase('manager-category-tree-new', 'new category form', {
    steps: [{ selector: `${RECIPE} [data-category-tree-new]` }],
    expectSelector: `${RECIPE} [data-category-inspector="new"] [data-category-new-add]`,
    expectContained: [CONTAINED('recipe', '[data-category-new-add]')],
  }),
  treeCase('manager-category-tree-delete-armed', 'delete armed with a destination', {
    steps: [ROW('refining'), { selector: `${RECIPE} [data-category-delete] [data-armed="false"]` }],
    expectSelector: `${RECIPE} [data-category-delete] [data-category-destination]`,
    expectContained: [CONTAINED('recipe', '[data-category-delete]')],
  }),
  treeCase('manager-category-tree-narrow', 'armed delete at a narrow width', {
    position: { width: 700, height: 900 },
    steps: [ROW('refining'), { selector: `${RECIPE} [data-category-delete] [data-armed="false"]` }],
    expectSelector: `${RECIPE} [data-category-delete] [data-category-destination]`,
    expectContained: [CONTAINED('recipe', '[data-category-delete]')],
    kinds: ['manager', 'tags', 'responsive'],
  }),
  treeCase('manager-category-tree-component', 'component tree, custom selected', {
    steps: [
      { selector: '[data-category-tree="component"] [data-tree-table-row="materials"]' },
      { selector: '[data-category-tree="component"]', scroll: true },
    ],
    expectSelector: '[data-category-tree="component"] [data-category-inspector="materials"]',
    expectContained: [CONTAINED('component', '[data-tree-table-row="curios"]')],
  }),
  managerCase({
    id: 'manager-recipes-category-filter-open',
    label: 'Manager — Recipes category filter open on a nested list',
    smokeLabels: [],
    reaches: 'beyond',
    query: {},
    steps: ['Crafting', { selector: '[data-recipe-category-filter]' }],
    expectView: 'recipes',
    expectSelector:
      '.fabricate-manager > .fabricate-select-popover [data-popover-option][aria-describedby]',
    expectContained: [{ container: '.fabricate-manager', target: '.fabricate-select-popover' }],
    kinds: ['manager', 'recipes'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/Recipe/, ...ANCHORED_POPOVER_SOURCES],
  }),
  managerCase({
    id: 'manager-recipes-category-filtered-by-parent',
    label: 'Manager — Recipes filtered by a parent category',
    smokeLabels: [],
    reaches: 'beyond',
    query: {},
    steps: ['Crafting', ...chooseSelectOption('[data-recipe-category-filter]', 'Forging')],
    expectView: 'recipes',
    kinds: ['manager', 'recipes'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/Recipe/, BROWSER_LIST_STATE_MATCH],
  }),
]);
