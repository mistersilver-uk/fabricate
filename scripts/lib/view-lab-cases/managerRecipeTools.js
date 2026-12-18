/**
 * System scope: a multi-step recipe's Tools tab, whose per-step tool lists each open under a
 * step-scoped Tools kicker and the hint naming the "or…" control. Then, under
 * `reward-group-all-of`, Bend Horseshoe's d6 draw between a smith's kit, two ingots with the guild
 * bounty, and a lone ingot: the editor's read-only All-of member keeping its range cell at both
 * widths, and the inspector's one Produces row for the kit under its glyph.
 */

import { managerCase } from './caseFactories.js';

/** The tab and the section it draws once per step. */
const SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/recipe\/RecipeTools(?:Tab|Section)\.svelte$/,
]);

/** Every step's own tool section, never the recipe-level one above the steps. */
const STEP_TOOLS =
  '[data-recipe-tab="tools"] [data-recipe-section^="step-"][data-recipe-section$="tools"]';

const QUERY = Object.freeze({ system: 'lab-smithing', resultRowState: 'reward-group-all-of' });
const LABEL_SOURCE = /^src\/ui\/presenters\/allOfLabel\.js$/;
const KIT_GROUP = '[data-recipe-result-group="sm-r-horseshoe-kit-draw"]';

const EDITOR_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/recipe\//,
  /^src\/ui\/svelte\/components\/(?:ChoiceGroup\.svelte|resultGroupEdits\.js)$/,
  LABEL_SOURCE,
]);

/** The editor's Results tab over the draw, at the default size and at 1024x640. */
const editorCase = ({ suffix, position }) =>
  managerCase({
    id: `manager-recipe-edit-results-group-rolled-all-of${suffix}`,
    label: `Manager — Recipe edit results, an All-of reward drawn by roll${suffix ? ', at the declared floor' : ''}`,
    smokeLabels: [],
    reaches: 'beyond',
    ...(position && { position }),
    query: QUERY,
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="sm-r-horseshoe"]' },
      { selector: '#recipe-tab-results' },
      { selector: KIT_GROUP, scroll: true },
    ],
    expectView: 'recipe-edit',
    expectSelector: `${KIT_GROUP} [data-recipe-result-member]:has([data-recipe-all-of-row]) [data-recipe-range="to"]`,
    expectNoHorizontalOverflow: KIT_GROUP,
    kinds: ['manager', 'recipes'],
    sourceMatches: EDITOR_SOURCES,
  });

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
  editorCase({ suffix: '', position: null }),
  editorCase({ suffix: '-narrow', position: { width: 1024, height: 640 } }),
  managerCase({
    id: 'manager-recipes-inspector-produces-all-of',
    label: 'Manager — Recipes inspector Produces an All-of reward drawn by roll',
    reaches: 'beyond',
    smokeLabels: [],
    query: QUERY,
    steps: [
      'Crafting',
      { selector: '.manager-recipe-row[data-recipe-id="sm-r-horseshoe"] .manager-recipe-identity' },
    ],
    expectView: 'recipes',
    expectSelector:
      '[data-recipe-inspector] [data-recipe-produces-choice] [data-recipe-produces-kind="allOf"] i.fa-layer-group',
    expectContained: [
      { container: '[data-recipe-inspector]', target: '[data-recipe-produces-choice]' },
    ],
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/recipes\/Recipe(?:BrowserInspector|ProduceRow)\.svelte$/,
      /^src\/ui\/model\/recipeBrowserModel\.js$/,
      LABEL_SOURCE,
    ],
  }),
]);
