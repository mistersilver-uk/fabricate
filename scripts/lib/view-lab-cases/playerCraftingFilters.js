/** The recipe library's several-ticks filters in the left column, each with its list open. */

import { CRAFTING_SHARED, CRAFTING_SIMPLE } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const FILTER_SOURCES = [
  CRAFTING_SHARED,
  /^src\/ui\/svelte\/stores\/craftingStore/,
  /^src\/ui\/model\/craftingLibraryFilters\.js$/,
];

// The open list, portaled to the application root, with a tickable row.
const OPEN_LIST =
  '.fabricate-app > .fabricate-picker-popover [role="listbox"][aria-multiselectable="true"] ' +
  '[data-crafting-filter-option]';

const FILTER_TAG_SOURCES = [
  ...FILTER_SOURCES,
  /^src\/ui\/svelte\/apps\/crafting\/(?:ActiveFilterTags|FilterNoMatch|CraftingLayout|RecipeListRow|timeBandLabels)/,
];
const TREE_SOURCES = [
  ...FILTER_TAG_SOURCES,
  /^src\/ui\/svelte\/apps\/crafting\/(?:CraftingCategoryTree|CraftingFilters|categoryTreeWords)/,
  /^src\/ui\/model\/playerCategoryTree\.js$/,
  /^src\/ui\/svelte\/util\/treeTableIds\.js$/,
];
const TREE = '[data-crafting-category-tree]';
// More than four systems fold, each under its own card, closed until it holds a tick.
const SYSTEM = (id) => `${TREE} [data-crafting-category-system="${id}"]`;

// A window cannot go below 1024px, so the layout's container is held at a 700px window's content width.
const NARROW = { selector: '.crafting-view-container', width: 628 };
const SHOW = '[data-crafting-filter-trigger="show"]';
const TIME = '[data-crafting-filter-trigger="time"]';

const star = (id) => ({
  selector: `.crafting-recipe-row[data-recipe-id="${id}"] .crafting-recipe-row-fav`,
});
// The library's column holds only filters, so a scope page is reached through Workshop.
const OPEN_FAVOURITES = [
  star('sm-r-horseshoe'),
  star('hb-r-stillroom'),
  star('sm-r-shield'),
  { selector: '[data-crafting-page-link="workshop"]' },
  { selector: '[data-crafting-page-link="favourites"]' },
];

const filterCase = (fields) =>
  playerCase({
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    position: { width: 1280, height: 800 },
    expectTab: 'crafting',
    kinds: ['player', 'crafting'],
    sourceMatches: FILTER_TAG_SOURCES,
    ...fields,
  });

const COMPONENT_SOURCES = [
  ...FILTER_TAG_SOURCES,
  /^src\/ui\/svelte\/apps\/crafting\/(?:ComponentFilter|ByComponentColumn|CraftingFilters|RecipeBrowser|componentTermWords)/,
  /^src\/ui\/svelte\/stores\/componentPicks\.svelte\.js$/,
  /^src\/ui\/model\/componentTerms\.js$/,
];
const CHOOSE = '[data-component-filter-choose]';
const PICKER = '[data-component-filter-picker]';
const pick = (nth) => ({
  selector: `${PICKER} [data-tree-table-row^="item:"] input >> nth=${nth}`,
});

export const CASES = Object.freeze([
  playerCase({
    id: 'player-crafting-filters-show',
    label: 'Player app — Crafting Show filter open',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    steps: [{ selector: '[data-crafting-filter-trigger="show"]' }],
    position: { width: 1280, height: 800 },
    expectTab: 'crafting',
    expectSelector: OPEN_LIST,
    expectContained: [{ container: '.fabricate-app', target: '.fabricate-picker-popover' }],
    kinds: ['player', 'crafting'],
    sourceMatches: FILTER_SOURCES,
  }),
  playerCase({
    id: 'player-crafting-filters-time',
    label: 'Player app — Crafting Time to make filter open',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    steps: [{ selector: '[data-crafting-filter-trigger="time"]' }],
    position: { width: 1280, height: 800 },
    expectTab: 'crafting',
    expectSelector: OPEN_LIST,
    expectContained: [{ container: '.fabricate-app', target: '.fabricate-picker-popover' }],
    kinds: ['player', 'crafting'],
    sourceMatches: FILTER_SOURCES,
  }),
  // A Show tick and a time band, each a removable tag above the list, with a time on every row.
  filterCase({
    id: 'player-crafting-filters-active-chips',
    label: 'Player app — Crafting library with active filter tags',
    steps: [
      { selector: SHOW },
      { selector: '[data-crafting-filter-option="craftable"]' },
      // The open list covers the Time trigger, so a press outside closes it first.
      { selector: '.crafting-browser-title' },
      { selector: TIME },
      { selector: '[data-crafting-filter-option="0"]' },
      { selector: '.crafting-browser-title' },
    ],
    expectSelector: '[data-crafting-filter-tags] [data-crafting-filter-tag]',
    kinds: ['player', 'crafting'],
  }),
  // One subcategory ticked, so its category draws part-ticked, and a whole category in another
  // system, each a tag above the list.
  filterCase({
    id: 'player-crafting-category-tree',
    label: 'Player app — Crafting category tree with a part-ticked category and tags',
    sourceMatches: TREE_SOURCES,
    steps: [
      { selector: `${SYSTEM('lab-smithing')} .fabricate-disclosure-head` },
      { selector: `${SYSTEM('lab-smithing')} [data-tree-table-row][data-level="2"] input` },
      { selector: `${SYSTEM('lab-glasswork')} .fabricate-disclosure-head` },
      {
        selector: `${SYSTEM('lab-glasswork')} [data-tree-table-row][data-level="1"] .fabricate-tree-table-label`,
      },
    ],
    expectSelector: '[data-crafting-filter-tags] [data-crafting-filter-tag="category"]',
  }),
  filterCase({
    id: 'player-crafting-category-tree-drawer-700',
    label: 'Player app — Crafting category tree in the 700px drawer, a category part-ticked',
    sourceMatches: TREE_SOURCES,
    steps: [
      NARROW,
      { selector: '[data-crafting-browse]' },
      { selector: `${SYSTEM('lab-smithing')} .fabricate-disclosure-head` },
      { selector: `${SYSTEM('lab-smithing')} [data-tree-table-row][data-level="2"] input` },
    ],
    position: { width: 1024, height: 800 },
    kinds: ['player', 'crafting', 'responsive'],
    expectSelector: `${SYSTEM('lab-smithing')} input:indeterminate`,
  }),
  filterCase({
    id: 'player-crafting-filters-component-picker',
    label: 'Player app — Crafting Uses component picker open',
    sourceMatches: COMPONENT_SOURCES,
    steps: [{ selector: CHOOSE }],
    expectSelector: `${PICKER} [data-tree-table-row^="item:"]`,
    expectContained: [{ container: '.fabricate-app', target: '.fabricate-popover' }],
  }),
  filterCase({
    id: 'player-crafting-filters-component-picker-small',
    label: 'Player app — Crafting Uses component picker open in a 1024 by 700 window',
    sourceMatches: COMPONENT_SOURCES,
    position: { width: 1024, height: 700 },
    steps: [{ selector: '[data-crafting-browse]' }, { selector: CHOOSE }],
    expectSelector: `${PICKER} [data-tree-table-row^="item:"]`,
    expectContained: [{ container: '.fabricate-app', target: '.fabricate-popover' }],
  }),
  filterCase({
    id: 'player-crafting-filters-component-chosen',
    label: 'Player app — Crafting library with two components chosen',
    sourceMatches: COMPONENT_SOURCES,
    steps: [{ selector: CHOOSE }, pick(0), pick(1), { selector: '[data-component-filter-done]' }],
    expectSelector: '[data-component-filter] [data-component-filter-mode]',
  }),
  filterCase({
    id: 'player-crafting-search-component',
    label: 'Player app — Crafting search offering a component as a filter',
    sourceMatches: COMPONENT_SOURCES,
    steps: [{ selector: '.crafting-browser-search input', fill: 'iron' }],
    expectSelector: '[data-crafting-component-suggestion]',
  }),
  filterCase({
    id: 'player-crafting-library-none-match',
    label: 'Player app — Crafting library where nothing matches',
    steps: [{ selector: '.crafting-browser-search input', fill: 'zzzz' }],
    expectSelector: '[data-crafting-filter-none] [data-crafting-clear-everything]',
  }),
  filterCase({
    id: 'player-crafting-library-filters-700',
    label: 'Player app — Crafting library at 700px, with a Filters button',
    steps: [NARROW],
    position: { width: 1024, height: 800 },
    kinds: ['player', 'crafting', 'responsive'],
    expectSelector: '[data-crafting-page] [data-crafting-browse]',
  }),
  filterCase({
    id: 'player-crafting-library-drawer-700',
    label: 'Player app — Crafting library at 700px with the filters drawer open',
    steps: [NARROW, { selector: '[data-crafting-browse]' }],
    position: { width: 1024, height: 800 },
    kinds: ['player', 'crafting', 'responsive'],
    expectSelector: '[data-crafting-scrim]',
  }),
  // A time filter on and the details pane open: the row's filing gives way first, then its time.
  filterCase({
    id: 'player-crafting-library-pane-time',
    label: 'Player app — Crafting library with the details pane open and a time filter on',
    steps: [
      { selector: TIME },
      { selector: '[data-crafting-filter-option="0"]' },
      { selector: '.crafting-browser-title' },
      { selector: '.crafting-recipe-row' },
    ],
    expectSelector: '[data-crafting-detail] [data-recipe-header]',
  }),
  filterCase({
    id: 'player-crafting-scope-tags',
    label: 'Player app — Crafting Favourites page with a filter tag',
    sourceMatches: [...FILTER_TAG_SOURCES, CRAFTING_SIMPLE],
    steps: [
      ...OPEN_FAVOURITES,
      { selector: '[data-crafting-scope-filters]' },
      { selector: TIME },
      { selector: '[data-crafting-filter-option="0"]' },
      // The open time list covers the panel's own Done button, so the Filters button closes the panel.
      { selector: '.crafting-scope-title' },
      { selector: '[data-crafting-scope-filters]' },
    ],
    expectSelector: '[data-crafting-scope] [data-crafting-filter-tag]',
  }),
  filterCase({
    id: 'player-crafting-scope-none-match',
    label: 'Player app — Crafting Favourites page where nothing matches',
    sourceMatches: [...FILTER_TAG_SOURCES, CRAFTING_SIMPLE],
    steps: [...OPEN_FAVOURITES, { selector: '[data-crafting-scope] input', fill: 'zzzz' }],
    expectSelector: '[data-crafting-scope-none] [data-crafting-clear-everything]',
  }),
]);
