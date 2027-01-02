/** The Crafting workshop landing page, its narrow forms, Search results and the first-run workshop. */

import { CRAFTING_SHARED } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const WORKSHOP_SOURCES = [
  CRAFTING_SHARED,
  /^src\/ui\/svelte\/components\/Shelf\.svelte$/,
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

export const CASES = Object.freeze([
  playerCase({
    ...SHARED,
    id: 'player-crafting-workshop',
    label: 'Player app — Crafting workshop landing page',
    expectSelector: `${SYSTEMS_SHELF} [data-system-id]`,
  }),
  // The window holds at 1024 or wider, so the two narrower forms are 1100 and the 1024 floor, where
  // the content box is under 960 and the column is a drawer behind Browse.
  playerCase({
    ...SHARED,
    id: 'player-crafting-workshop-1100',
    label: 'Player app — Crafting workshop in a 1100px window',
    position: { width: 1100, height: 760 },
    kinds: ['player', 'crafting', 'responsive'],
    expectSelector: `${SYSTEMS_SHELF} [data-system-id]`,
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-workshop-700',
    label: 'Player app — Crafting workshop in the narrowest window, with the column as a drawer',
    position: { width: 1024, height: 760 },
    kinds: ['player', 'crafting', 'responsive'],
    expectSelector: '[data-crafting-browse]',
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-workshop-scrolled',
    label: 'Player app — Crafting workshop scrolled to its recipe shelves',
    steps: [
      { selector: '[data-crafting-workshop] [data-workshop-shelf="craftable"]', scroll: true },
    ],
    expectSelector: '[data-workshop-shelf="craftable"] [data-recipe-id]',
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-search-results',
    label: 'Player app — Crafting Search results from Find any recipe',
    steps: [{ selector: '[data-crafting-workshop] .crafting-browser-search input', fill: 'Forge' }],
    expectSelector: '[data-crafting-scope-list] [data-recipe-id]',
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-empty-workshop',
    label: 'Player app — Crafting workshop of a character with few recipes',
    steps: [
      { selector: '.actor-bar-trigger' },
      { selector: '.actor-bar-popover [data-popover-option="lab-actor-vosk"]' },
    ],
    expectSelector: '[data-crafting-workshop]',
  }),
]);
