/** The Favourites page, its Filters panel and empty state, and the undo after starring. */

import { CRAFTING_SHARED, CRAFTING_SIMPLE } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const SCOPE_SOURCES = [
  CRAFTING_SHARED,
  /^src\/ui\/svelte\/stores\/(?:craftingStore|favouriteRecipes|recipeScope)/,
  /^src\/ui\/model\/(?:recipeScopeList|favouriteOrder|craftingLibraryFilters)\.js$/,
];

const star = (id) => ({
  selector: `.crafting-recipe-row[data-recipe-id="${id}"] .crafting-recipe-row-fav`,
});
// The library's column holds only filters, so a page is reached through Workshop.
const openFavourites = [
  { selector: '[data-crafting-page-link="workshop"]' },
  { selector: '[data-crafting-page-link="favourites"]' },
];
const FAVOURITED = [
  star('sm-r-horseshoe'),
  star('hb-r-stillroom'),
  star('sm-r-shield'),
  ...openFavourites,
];

/** What every scope case shares: the tab, the window and the kinds. */
const SHARED = {
  smokeLabels: [],
  reaches: 'beyond',
  query: { tab: 'crafting' },
  position: { width: 1280, height: 800 },
  expectTab: 'crafting',
  kinds: ['player', 'crafting'],
};

export const CASES = Object.freeze([
  playerCase({
    ...SHARED,
    id: 'player-crafting-scope-favourites',
    label: 'Player app — Crafting Favourites page',
    steps: FAVOURITED,
    expectSelector:
      '[data-crafting-scope-list] [data-recipe-id="sm-r-horseshoe"] .crafting-recipe-row-down',
    sourceMatches: [...SCOPE_SOURCES, CRAFTING_SIMPLE],
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-scope-filters-panel',
    label: 'Player app — Crafting Favourites Filters panel open',
    steps: [...FAVOURITED, { selector: '[data-crafting-scope-filters]' }],
    expectSelector: '[data-crafting-scope-panel] [data-crafting-scope-done]',
    sourceMatches: [...SCOPE_SOURCES, CRAFTING_SIMPLE],
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-empty-favourites',
    label: 'Player app — Crafting Favourites page with no favourites',
    steps: [{ selector: '.crafting-recipe-row-fav[aria-pressed="true"]' }, ...openFavourites],
    expectSelector: '[data-crafting-scope-empty] [data-crafting-scope-browse]',
    sourceMatches: SCOPE_SOURCES,
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-undo-favourite',
    label: 'Player app — Crafting undo notice after starring a recipe',
    steps: [star('sm-r-horseshoe')],
    expectSelector: '[data-crafting-undo-region] [data-crafting-undo]',
    sourceMatches: [...SCOPE_SOURCES, CRAFTING_SIMPLE],
  }),
]);
