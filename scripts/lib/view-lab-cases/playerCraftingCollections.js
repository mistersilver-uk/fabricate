/**
 * The Crafting tab's collections: the New collection dialog, its icon grid and name error, a
 * collection's page and its Add recipes panel, and the dialog in a 700px window's drawer.
 */

import { CRAFTING_SHARED } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const COLLECTION_SOURCES = [
  CRAFTING_SHARED,
  /^src\/ui\/svelte\/stores\/(?:craftingStore|recipeCollections|recipeScope)/,
  /^src\/ui\/model\/(?:recipeCollectionView|craftingScreens|recipeScopeList)\.js$/,
  /^src\/systems\/playerRecipeLists\.js$/,
];

const SHARED = {
  smokeLabels: [],
  reaches: 'beyond',
  query: { tab: 'crafting', landing: 'workshop' },
  position: { width: 1280, height: 800 },
  expectTab: 'crafting',
  kinds: ['player', 'crafting'],
  sourceMatches: COLLECTION_SOURCES,
};

const NEW = { selector: '[data-crafting-collection-new]' };
const DIALOG = '[data-crafting-collection-dialog="new"]';
const tick = (name) => [
  { selector: '[data-crafting-add-recipes-search]', fill: name },
  { selector: '[data-crafting-add-recipes] label:has([data-crafting-add-recipe])' },
];
// A second collection stands in the column, and the pictured one holds a recipe the character is
// short of, so Shop for shows.
const CREATED = [
  NEW,
  { selector: '[data-crafting-collection-name]', fill: 'Camp supplies' },
  { selector: '[data-crafting-collection-save]' },
  NEW,
  { selector: '[data-crafting-collection-name]', fill: 'Ruins kit' },
  { selector: '[data-crafting-collection-note]', fill: 'For the flooded ruin.' },
  { selector: '[data-crafting-collection-save]' },
  { selector: '[data-crafting-collection-add]' },
  ...tick('Horseshoe'),
  ...tick('Circlet'),
  ...tick('Shield'),
  // The panel is pictured unfiltered, with its ticks, its art and its full length.
  { selector: '[data-crafting-add-recipes-search]', fill: '' },
];

// A window cannot go below 1024px, so the container is held at a 700px window's content width.
const NARROW = { selector: '.crafting-view-container', width: 628 };

export const CASES = Object.freeze([
  playerCase({
    ...SHARED,
    id: 'player-crafting-collection-new',
    label: 'Player app — Crafting New collection dialog',
    steps: [NEW],
    expectSelector: `${DIALOG} [data-crafting-collection-preview]`,
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-collection-icon-picker',
    label: 'Player app — Crafting New collection dialog with the icon grid open',
    steps: [NEW, { selector: '[data-crafting-collection-icon]' }],
    expectSelector: '.fabricate-picker-popover [data-picker-tiles="square"]',
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-collection-name-error',
    label: 'Player app — Crafting New collection dialog refusing an empty name',
    steps: [NEW, { selector: '[data-crafting-collection-save]' }],
    expectSelector: `${DIALOG} [data-crafting-collection-name][aria-invalid="true"]`,
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-collection-add-recipes',
    label: 'Player app — Crafting collection page with Add recipes open',
    steps: CREATED,
    expectSelector: '[data-crafting-add-recipes] [data-crafting-add-recipes-done]',
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-collection-page',
    label: 'Player app — Crafting collection page',
    steps: [...CREATED, { selector: '[data-crafting-add-recipes-done]' }],
    expectSelector: '[data-crafting-collection-shop]',
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-collection-dialog-700',
    label: 'Player app — Crafting New collection dialog at 700px, from the drawer',
    steps: [NARROW, { selector: '[data-crafting-browse]' }, NEW],
    position: { width: 1024, height: 800 },
    kinds: ['player', 'crafting', 'responsive'],
    expectSelector: `${DIALOG} [data-crafting-collection-name]`,
  }),
]);
