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
]);
