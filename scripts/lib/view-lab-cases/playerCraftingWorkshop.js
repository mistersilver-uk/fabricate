/** The Crafting workshop landing page, its narrow forms, Search results and a character with no shelves. */

import { CRAFTING_SHARED } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const WORKSHOP_SOURCES = [
  CRAFTING_SHARED,
  /^src\/ui\/svelte\/stores\/(?:craftingStore|recipeScope)/,
  /^src\/ui\/model\/(?:workshopShelves|craftingScreens|recipeScopeList)\.js$/,
  /^src\/ui\/presenters\/listingSystems\.js$/,
];

/** What every workshop case shares: the tab, asked to open on the workshop, and the kinds. */
const SHARED = {
  smokeLabels: [],
  reaches: 'beyond',
  query: { tab: 'crafting', landing: 'workshop' },
  position: { width: 1280, height: 800 },
  expectTab: 'crafting',
  kinds: ['player', 'crafting'],
  sourceMatches: WORKSHOP_SOURCES,
};

const SYSTEMS_SHELF = '[data-crafting-workshop] [data-workshop-shelf="systems"]';

// A window cannot go below 1024px, so the container is held at the content width of the window
// the case names, as the library's 700 case does: a window's rail and frame take 72px.
const CONTAINER = '.crafting-view-container';

export const CASES = Object.freeze([
  playerCase({
    ...SHARED,
    id: 'player-crafting-workshop',
    label: 'Player app — Crafting workshop landing page',
    expectSelector: `${SYSTEMS_SHELF} [data-system-id]`,
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-workshop-1100',
    label: 'Player app — Crafting workshop in a 1100px window',
    position: { width: 1100, height: 760 },
    kinds: ['player', 'crafting', 'responsive'],
    expectSelector: `${SYSTEMS_SHELF} [data-system-id]`,
  }),
  // At 900px the column is a drawer, and Browse sits in the page's header beside the search field.
  playerCase({
    ...SHARED,
    id: 'player-crafting-workshop-900',
    label: 'Player app — Crafting workshop at 900px, with Browse beside the search',
    position: { width: 1024, height: 760 },
    steps: [{ selector: CONTAINER, width: 828 }],
    kinds: ['player', 'crafting', 'responsive'],
    expectSelector: '[data-crafting-workshop] [data-crafting-browse]',
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-workshop-700',
    label: 'Player app — Crafting workshop at 700px, with the column as a drawer',
    position: { width: 1024, height: 760 },
    steps: [{ selector: CONTAINER, width: 628 }],
    kinds: ['player', 'crafting', 'responsive'],
    expectSelector: '[data-crafting-workshop] [data-crafting-browse]',
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-workshop-scrolled',
    label: 'Player app — Crafting workshop scrolled to its recipe shelves',
    steps: [{ selector: '[data-crafting-workshop] [data-workshop-shelf="almost"]', scroll: true }],
    expectSelector: '[data-workshop-shelf="almost"] [data-recipe-id]',
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-workshop-recently-crafted',
    label: 'Player app — Crafting workshop Recently crafted shelf',
    steps: [{ selector: '[data-crafting-workshop] [data-workshop-shelf="crafted"]', scroll: true }],
    expectSelector: '[data-workshop-shelf="crafted"] [data-recipe-id]',
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-search-results',
    label: 'Player app — Crafting Search results from Find any recipe',
    steps: [{ selector: '[data-crafting-workshop] .workshop-search input', fill: 'Forge' }],
    expectSelector: '[data-crafting-scope-list] [data-recipe-id]',
  }),
  // Another character's workshop draws only the shelves that character has items for.
  playerCase({
    ...SHARED,
    id: 'player-crafting-empty-workshop',
    label: 'Player app — Crafting workshop of another character',
    steps: [
      { selector: '.fabricate-app-actor-bar .actor-bar-trigger' },
      { selector: '.actor-bar-popover .manager-travel-option:has-text("Vosk")' },
    ],
    expectSelector: '[data-crafting-workshop]',
  }),
]);
