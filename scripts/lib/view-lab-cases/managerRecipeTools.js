/**
 * System scope: a multi-step recipe's Tools tab, whose per-step tool lists each open under a
 * step-scoped Tools kicker and the hint naming the "or…" control.
 */

import { managerCase } from './caseFactories.js';

/** The tab and the section it draws once per step. */
const SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/recipe\/RecipeTools(?:Tab|Section)\.svelte$/,
]);

/** Every step's own tool section, never the recipe-level one above the steps. */
const STEP_TOOLS =
  '[data-recipe-tab="tools"] [data-recipe-section^="step-"][data-recipe-section$="tools"]';

export const CASES = Object.freeze([
  managerCase({
    id: 'manager-recipe-edit-tools-step-hint',
    label: 'Manager — Recipe edit tools, a step’s Tools kicker and its “or…” hint',
    // `beyond`: no smoke label photographs a step's own tool section.
    reaches: 'beyond',
    smokeLabels: [],
    query: {},
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="sm-r-pattern-blade"]' },
      { selector: '#recipe-tab-tools' },
      { selector: `:nth-match(${STEP_TOOLS}, 1)`, scroll: true },
    ],
    expectView: 'recipe-edit',
    expectSelector: `${STEP_TOOLS} [data-recipe-tools-heading] + [data-recipe-tools-hint]`,
    expectVisible: `:nth-match(${STEP_TOOLS}, 1) [data-recipe-tools-hint]`,
    kinds: ['manager', 'recipes'],
    sourceMatches: SOURCES,
  }),
]);
