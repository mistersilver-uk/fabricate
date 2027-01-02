/**
 * The Favourites page, its Filters panel and empty state, By component with its ticks and drawer, the undo after starring, and the Sort
 * and group panel with the grouped lists it draws, in the library and on a scope page.
 */

import { CRAFTING_SHARED, CRAFTING_SIMPLE } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const SCOPE_SOURCES = [
  CRAFTING_SHARED,
  /^src\/ui\/svelte\/stores\/(?:craftingStore|favouriteRecipes|recipeScope)/,
  /^src\/ui\/model\/(?:recipeScopeList|favouriteOrder|craftingLibraryFilters)\.js$/,
];

const ARRANGE_SOURCES = [
  ...SCOPE_SOURCES,
  /^src\/ui\/model\/craftingLibraryOrder\.js$/,
  /^src\/ui\/svelte\/apps\/crafting\/(?:RecipeGroupList|RecipeArrangePanel|RecipeBrowser|RecipeListRow)\.svelte$/,
];

// The panel is a popover over the page, so a press on the page's title closes it.
const groupBy = (group, button = '[data-crafting-arrange]', title = '.crafting-browser-title') => [
  { selector: button },
  { selector: `[data-crafting-arrange-group] [data-radio-card-option="${group}"]` },
  { selector: title },
];
const fold = (key) => ({
  selector: `[data-crafting-group="${key}"] .fabricate-disclosure-head`,
});

const star = (id) => ({
  selector: `.crafting-recipe-row[data-recipe-id="${id}"] .crafting-recipe-row-fav`,
});
// The library's column holds only filters, so a page is reached through Workshop.
const openFavourites = [
  { selector: '[data-crafting-page-link="workshop"]' },
  { selector: '[data-crafting-page-link="favourites"]' },
];
const openCrafted = [
  { selector: '[data-crafting-page-link="workshop"]' },
  { selector: '[data-crafting-page-link="crafted"]' },
];
const openComponents = [
  { selector: '[data-crafting-page-link="workshop"]' },
  { selector: '[data-crafting-page-link="components"]' },
];
const COMPONENT_TREE = '[data-crafting-components-tree]';
const COMPONENT_SOURCES = [
  ...SCOPE_SOURCES,
  /^src\/ui\/svelte\/stores\/componentPicks\.svelte\.js$/,
  /^src\/ui\/model\/componentTerms\.js$/,
  /^src\/ui\/presenters\/componentIndex\.js$/,
];
const tickCategory = {
  selector: `${COMPONENT_TREE} [data-tree-table-row][data-level="1"] input`,
};
const tickComponent = (nth) => ({
  selector: `${COMPONENT_TREE} [data-tree-table-row^="item:"] input >> nth=${nth}`,
});
// A window cannot go below 1024px, so the layout's container is held at a 700px window's content width.
const NARROW = { selector: '.crafting-view-container', width: 628 };
const BROWSE = { selector: '[data-crafting-browse]' };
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
    id: 'player-crafting-scope-recently-crafted',
    label: 'Player app — Crafting Recently crafted page',
    steps: openCrafted,
    expectSelector: '[data-crafting-scope] [data-crafting-scope-list] [data-recipe-id]',
    sourceMatches: [...SCOPE_SOURCES, /^src\/ui\/presenters\/recentCraftsProjection\.js$/],
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-empty-recently-crafted',
    label: 'Player app — Crafting Recently crafted page with nothing crafted',
    steps: [
      { selector: '.fabricate-app-actor-bar .actor-bar-trigger' },
      { selector: '.actor-bar-popover .manager-travel-option:has-text("Vosk")' },
      ...openCrafted,
    ],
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
  playerCase({
    ...SHARED,
    id: 'player-crafting-library-arrange-panel',
    label: 'Player app — Crafting library Sort and group panel open',
    steps: [{ selector: '[data-crafting-arrange]' }],
    expectSelector: '[data-crafting-arrange-panel] [data-crafting-arrange-group]',
    sourceMatches: ARRANGE_SOURCES,
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-library-group-category',
    label: 'Player app — Crafting library grouped by category',
    steps: groupBy('category'),
    expectSelector: '[data-crafting-browser-list] [data-crafting-group] [data-recipe-id]',
    sourceMatches: ARRANGE_SOURCES,
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-library-group-readiness-folded',
    label: 'Player app — Crafting library grouped by how close, one group folded',
    steps: [...groupBy('readiness'), fold('readiness:craftable')],
    expectSelector: '[data-crafting-group="readiness:craftable"] [aria-expanded="false"]',
    sourceMatches: ARRANGE_SOURCES,
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-scope-grouped',
    label: 'Player app — Crafting Favourites page grouped by how close',
    steps: [
      ...FAVOURITED,
      ...groupBy('readiness', '[data-crafting-scope-sort]', '.crafting-scope-title'),
    ],
    expectSelector: '[data-crafting-scope-list] [data-crafting-group] [data-recipe-id]',
    sourceMatches: [...ARRANGE_SOURCES, CRAFTING_SIMPLE],
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-by-component',
    label: 'Player app — Crafting By component page with nothing ticked',
    steps: openComponents,
    expectSelector: `[data-crafting-components] ${COMPONENT_TREE} [data-tree-table-row]`,
    sourceMatches: COMPONENT_SOURCES,
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-by-component-category',
    label: 'Player app — Crafting By component page with one category ticked',
    steps: [...openComponents, tickCategory],
    expectSelector: '[data-crafting-filter-tags] [data-crafting-filter-tag="term"]',
    sourceMatches: COMPONENT_SOURCES,
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-by-component-one',
    label: 'Player app — Crafting By component page with one component ticked',
    steps: [...openComponents, tickComponent(0)],
    expectSelector: '[data-crafting-scope-list] [data-recipe-note]',
    sourceMatches: COMPONENT_SOURCES,
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-by-component-save-all',
    label: 'Player app — Crafting By component Save all, open over one ticked component',
    steps: [...openComponents, tickComponent(0), { selector: '[data-crafting-save-all]' }],
    expectSelector: '[data-crafting-save] [data-crafting-save-name]',
    sourceMatches: COMPONENT_SOURCES,
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-by-component-two',
    label: 'Player app — Crafting By component page with two components ticked',
    steps: [...openComponents, tickComponent(0), tickComponent(1)],
    expectSelector: '[data-crafting-components] [data-crafting-components-mode]',
    sourceMatches: COMPONENT_SOURCES,
  }),
  playerCase({
    ...SHARED,
    id: 'player-crafting-by-component-drawer-700',
    label: 'Player app — Crafting By component picker in the 700px drawer',
    // The column is a drawer at this width, and the library's holds only Workshop, so the page is
    // reached through the workshop's.
    steps: [
      NARROW,
      BROWSE,
      { selector: '[data-crafting-page-link="workshop"]' },
      BROWSE,
      { selector: '[data-crafting-page-link="components"]' },
      BROWSE,
      tickCategory,
    ],
    position: { width: 1024, height: 800 },
    kinds: ['player', 'crafting', 'responsive'],
    expectSelector: `${COMPONENT_TREE} input:checked`,
    sourceMatches: COMPONENT_SOURCES,
  }),
]);
