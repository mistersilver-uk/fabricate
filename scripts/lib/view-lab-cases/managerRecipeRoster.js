/**
 * System scope: the iterative recipe editor's "Who can attempt it" roster over a character no
 * player controls, which draws no sub-line, beside one a player runs and one shared with all.
 */

import { managerCase } from './caseFactories.js';

/** The tab and its sub-line; `ListRow` and `Well` are broad signals, so a change to either selects every case. */
const SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/recipe\/iterative\/(?!preview\/)/,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/controllerSubline\.js$/,
]);

export const CASES = Object.freeze([
  managerCase({
    id: 'manager-recipe-edit-iterative-requirements-no-player',
    label: 'Manager — Recipe edit iterative, requirements, a character no player controls',
    // `beyond`: a state the smoke's iterative section never walks.
    reaches: 'beyond',
    smokeLabels: [],
    position: { width: 1280, height: 900 },
    query: {
      system: 'lab-ironworks',
      iterative: 'populated',
      iterativeRecipes: 'requirementsUncontrolled',
    },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="iw-r-blade"]' },
      { selector: '#recipe-tab-requirements' },
      { selector: '[data-iterative-attempt-roster]', scroll: true },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '[data-recipe-tab="requirements"] [data-iterative-attempt-row="lab-actor-idrin"]:not(:has(.fabricate-list-row-meta))',
    kinds: ['manager', 'recipes', 'iterative'],
    sourceMatches: SOURCES,
  }),
]);
