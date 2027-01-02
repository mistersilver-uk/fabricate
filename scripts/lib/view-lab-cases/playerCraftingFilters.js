/** The recipe library's several-ticks filters in the left column, each with its list open. */

import { CRAFTING_SHARED } from './caseConstants.js';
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
  /^src\/ui\/svelte\/components\/EmptyState\.svelte$/,
];

// A window cannot go below 1024px, so the layout's container is held at a 700px window's content width.
const NARROW = { selector: '.crafting-view-container', width: 628 };
const SHOW = '[data-crafting-filter-trigger="show"]';
const TIME = '[data-crafting-filter-trigger="time"]';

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
      { selector: TIME },
      { selector: '[data-crafting-filter-option="0"]' },
      { selector: '.crafting-browser-title' },
    ],
    expectSelector: '[data-crafting-filter-tags] [data-crafting-filter-tag]',
    kinds: ['player', 'crafting'],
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
]);
