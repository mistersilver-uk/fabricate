/**
 * System scope: the iterative recipe editor's Preview tab (issue 3013), a dry run of the staged
 * draft over the `workpiece` Ironworks and its Preview recipes.
 */

import { managerCase, previewAsActor } from './caseFactories.js';

const EDIT_VIEW = /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/;
const PREVIEW_FOLDER = /^src\/ui\/svelte\/apps\/manager\/recipe\/iterative\/preview\//;
/** Every Preview case claims the editor and the Preview's own folder. */
const PREVIEW_SOURCES = Object.freeze([EDIT_VIEW, PREVIEW_FOLDER]);
/** The Preview's sources and the Setup card's character picker. */
export const ITERATIVE_PREVIEW_SOURCES = Object.freeze([
  ...PREVIEW_SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/checks\/PreviewAsPicker\.svelte$/,
]);
/** The tab strip that offers the Preview, and the tab ids it shares with the editor. */
const PREVIEW_TAB_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/recipe\/RecipeEditorTabs\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/recipeEditTabs\.js$/,
]);

const PREVIEW = '[data-iterative-preview]';
const START = `${PREVIEW} [data-iterative-preview-start]`;
const RESTART = `${PREVIEW} [data-iterative-preview-restart]`;
const CHARACTER = '[data-iterative-preview-character]';
const NO_ACTOR = previewAsActor('no-actor', CHARACTER);

/** One Preview frame: `recipeId` open on the Preview tab, then `steps`. */
function previewCase({
  id,
  recipeId,
  recipes = 'preview',
  iterative = 'workpiece',
  steps = [],
  ...entry
}) {
  return managerCase({
    id,
    // `beyond`: the smoke walk never builds an iterative system.
    reaches: 'beyond',
    smokeLabels: [],
    position: { width: 1280, height: 900 },
    query: { system: 'lab-ironworks', iterative, iterativeRecipes: recipes },
    steps: [
      'Crafting',
      { selector: `[data-recipe-edit="${recipeId}"]` },
      { selector: '#recipe-tab-preview' },
      ...steps,
    ],
    expectView: 'recipe-edit',
    kinds: ['manager', 'recipes', 'iterative'],
    sourceMatches: PREVIEW_SOURCES,
    ...entry,
  });
}

export const CASES = Object.freeze([
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-ready',
    label: 'Manager — Recipe edit iterative preview, ready',
    recipeId: 'iw-r-longsword',
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="ready"][data-iterative-preview-steps="2"]`,
    expectCenterHit: ['#recipe-tab-preview', RESTART, START, CHARACTER],
    sourceMatches: [...ITERATIVE_PREVIEW_SOURCES, ...PREVIEW_TAB_SOURCES],
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-single',
    label: 'Manager — Recipe edit iterative preview, single step',
    recipeId: 'iw-r-spear',
    expectSelector: `${PREVIEW}[data-iterative-preview-steps="1"]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-blocked',
    label: 'Manager — Recipe edit iterative preview, Start blocked',
    recipeId: 'iw-r-tongs',
    expectSelector: `${PREVIEW} [data-iterative-preview-start-note="blocked"]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-no-actor',
    label: 'Manager — Recipe edit iterative preview, no actor',
    recipeId: 'iw-r-longsword',
    steps: NO_ACTOR,
    expectSelector: `${PREVIEW}[data-iterative-preview-actor="none"]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-start-refused',
    label: 'Manager — Recipe edit iterative preview, Start refused',
    recipeId: 'iw-r-rivet',
    steps: [...NO_ACTOR, { selector: START }],
    expectSelector: `${PREVIEW}[data-iterative-preview-phase="ready"] [data-iterative-preview-last="refusal"]`,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-character',
    label: 'Manager — Recipe edit iterative preview, character picker open',
    recipeId: 'iw-r-longsword',
    steps: [{ selector: CHARACTER }],
    expectSelector:
      `.fabricate-manager:has(${CHARACTER}[aria-expanded="true"]) ` +
      '.fabricate-picker-popover [data-popover-option="no-actor"]',
    sourceMatches: ITERATIVE_PREVIEW_SOURCES,
  }),
  previewCase({
    id: 'manager-recipe-edit-iterative-preview-mid-run',
    label: 'Manager — Recipe edit iterative preview, workpieces in progress',
    recipeId: 'iw-r-blade',
    iterative: 'populated',
    recipes: 'midRun',
    expectSelector:
      '[data-recipe-editor]:has([data-iterative-preview]):not(:has([data-notice-position]))',
  }),
]);
