/**
 * The recipe editor's "what players see" controls over the `disclosure-*` lab states
 * (`tests/view-lab/world/labDisclosure.js`): the row controls on Results, Ingredients and Tools, the
 * hidden result's body, and the dialog in the three states that differ. Each case claims a control
 * by selector and by a hit test on its centre.
 */

import { managerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/recipe\//,
  /^src\/ui\/svelte\/apps\/manager\/ProgressiveStageList\.svelte$/,
  /^src\/ui\/managerObserverServices\.js$/,
]);

const NARROW = { width: 1024, height: 640 };
const HIDE_ON = '[data-recipe-disclosure-hide][aria-pressed="true"]';
const HIDDEN_BODY = '[data-recipe-hidden-body]';
const OPEN = '[data-recipe-disclosure-open]';
const LIT = `${OPEN}.is-pressed`;
const DIALOG = '[data-recipe-disclosure-dialog]';
const DONE = `${DIALOG} [data-recipe-disclosure-done]`;
const GROUP = (id) => `[data-recipe-result-group="${id}"]`;
/** The first match, for a step alone: a claim is read with `querySelector`, which takes no such form. */
const first = (selector) => `:nth-match(${selector}, 1)`;

const edit = (recipeId, tab, ...more) => [
  'Crafting',
  { selector: `[data-recipe-edit="${recipeId}"]` },
  { selector: `#recipe-tab-${tab}` },
  ...more,
];

const BLADE = { system: 'lab-runework', resultRowState: 'disclosure-hidden' };
const HORSESHOE = { system: 'lab-smithing', resultRowState: 'disclosure-hidden' };
const DETAILS = { system: 'lab-smithing', resultRowState: 'disclosure-details' };
const RESPONSIVE = { position: NARROW, kinds: ['manager', 'recipes', 'responsive'] };

/** A recipe-editor case, which every entry below opens as a literal so a diff attributes to it. */
const editorCase = (entry) =>
  managerCase({
    smokeLabels: [],
    reaches: 'beyond',
    expectView: 'recipe-edit',
    kinds: ['manager', 'recipes'],
    sourceMatches: SOURCES,
    ...entry,
  });

export const CASES = Object.freeze([
  editorCase({
    id: 'manager-recipe-edit-results-hidden',
    label:
      'Manager — Recipe edit results, a lit row, an unlit row and a hidden result with its body',
    query: BLADE,
    steps: edit('rw-r-blade', 'results', { selector: first(HIDE_ON), scroll: true }),
    expectSelector: `.fabricate-manager:has(${HIDDEN_BODY}):has(${HIDE_ON}):has(${LIT})`,
    expectCenterHit: HIDE_ON,
  }),
  editorCase({
    id: 'manager-recipe-edit-results-hidden-light',
    label: 'Manager — Recipe edit results, lit row buttons in the light colour scheme',
    query: { ...BLADE, colorScheme: 'light' },
    steps: edit('rw-r-blade', 'results', { selector: first(HIDE_ON), scroll: true }),
    expectSelector: `.fabricate-manager:has(${HIDDEN_BODY}):has(${HIDE_ON}):has(${LIT})`,
    expectCenterHit: LIT,
  }),
  editorCase({
    id: 'manager-recipe-edit-results-hidden-narrow',
    label: 'Manager — Recipe edit results with a hidden result at the declared floor',
    query: BLADE,
    steps: edit('rw-r-blade', 'results', { selector: first(HIDE_ON), scroll: true }),
    expectSelector: `.fabricate-manager:has(${HIDDEN_BODY}):has(${HIDE_ON})`,
    expectCenterHit: HIDE_ON,
    ...RESPONSIVE,
  }),
  editorCase({
    id: 'manager-recipe-edit-results-group-hidden-narrow',
    label: 'Manager — Recipe edit results with a hidden choice member at the declared floor',
    query: HORSESHOE,
    steps: edit('sm-r-horseshoe', 'results', {
      selector: GROUP('sm-r-horseshoe-nails'),
      scroll: true,
    }),
    expectSelector: `${GROUP('sm-r-horseshoe-nails')}:has(${HIDE_ON}):has(${HIDDEN_BODY})`,
    expectCenterHit: `${GROUP('sm-r-horseshoe-nails')} ${HIDE_ON}`,
    ...RESPONSIVE,
  }),
  editorCase({
    id: 'manager-recipe-edit-results-all-of-hidden-narrow',
    label: 'Manager — Recipe edit results with a hidden All-of part at the declared floor',
    query: HORSESHOE,
    steps: edit('sm-r-horseshoe', 'results', {
      selector: GROUP('sm-r-horseshoe-kit-draw'),
      scroll: true,
    }),
    expectSelector: `${GROUP('sm-r-horseshoe-kit-draw')}:has(${HIDE_ON}):has(${HIDDEN_BODY})`,
    expectCenterHit: `${GROUP('sm-r-horseshoe-kit-draw')} ${HIDE_ON}`,
    ...RESPONSIVE,
  }),
  editorCase({
    id: 'manager-recipe-edit-results-progressive-hidden-narrow',
    label: 'Manager — Recipe edit progressive results with a hidden stage at the declared floor',
    query: { system: 'lab-herbalism', resultRowState: 'disclosure-progressive' },
    steps: edit('hb-r-grind', 'results', { selector: first(HIDE_ON), scroll: true }),
    expectSelector: `.fabricate-manager [data-recipe-result-row]:has(${HIDE_ON}):has(${HIDDEN_BODY})`,
    expectCenterHit: HIDE_ON,
    ...RESPONSIVE,
  }),
  editorCase({
    id: 'manager-recipe-edit-ingredients-disclosure',
    label: 'Manager — Recipe edit ingredients, lines lit by what players read',
    query: { system: 'lab-runework', resultRowState: 'disclosure-details' },
    steps: edit('rw-r-blade', 'ingredients', { selector: first(LIT), scroll: true }),
    expectSelector: `[data-recipe-tab="ingredients"]:has(${LIT})`,
    expectCenterHit: `[data-recipe-tab="ingredients"] ${LIT}`,
  }),
  editorCase({
    id: 'manager-recipe-edit-ingredients-disclosure-narrow',
    label: 'Manager — Recipe edit ingredients with lit lines at the declared floor',
    query: { system: 'lab-runework', resultRowState: 'disclosure-details' },
    steps: edit('rw-r-blade', 'ingredients', { selector: first(LIT), scroll: true }),
    expectSelector: `[data-recipe-tab="ingredients"]:has(${LIT})`,
    expectCenterHit: `[data-recipe-tab="ingredients"] ${LIT}`,
    ...RESPONSIVE,
  }),
  editorCase({
    id: 'manager-recipe-edit-tools-disclosure',
    label: 'Manager — Recipe edit tools, a lit Tool and a lit any-one-of alternative',
    query: DETAILS,
    steps: edit('sm-r-horseshoe', 'tools', { selector: first(LIT), scroll: true }),
    expectSelector: `[data-recipe-tab="tools"]:has(${LIT})`,
    expectCenterHit: `[data-recipe-tab="tools"] ${LIT}`,
  }),
  editorCase({
    id: 'manager-recipe-edit-disclosure',
    label: 'Manager — Recipe edit what players see, Component text on a hidden result',
    query: BLADE,
    steps: [...edit('rw-r-blade', 'results'), { selector: first(OPEN) }],
    expectSelector: `${DIALOG}[data-description-heading="once-crafted"][data-observer-state="some"]:has([data-recipe-disclosure-source])`,
    expectCenterHit: DONE,
  }),
  editorCase({
    id: 'manager-recipe-edit-disclosure-own-blank',
    label: 'Manager — Recipe edit what players see, Yours chosen and still blank',
    query: DETAILS,
    steps: [
      ...edit('sm-r-horseshoe', 'ingredients'),
      { selector: first(`[data-recipe-tab="ingredients"] ${OPEN}:not(.is-pressed)`) },
      { selector: `${DIALOG} [data-recipe-disclosure-modes] label:has(input[value="own"])` },
    ],
    expectSelector: `${DIALOG}:has([data-recipe-disclosure-text]):has([data-recipe-disclosure-status])`,
    expectCenterHit: DONE,
  }),
  editorCase({
    id: 'manager-recipe-edit-disclosure-tool',
    label: 'Manager — Recipe edit what players see on a Tool nobody holds Observer access to',
    query: DETAILS,
    steps: [...edit('sm-r-horseshoe', 'tools'), { selector: `${OPEN}[aria-label*="Anvil"]` }],
    expectSelector: `${DIALOG}[data-observer-state="none"]:has([data-recipe-disclosure-modes])`,
    expectCenterHit: DONE,
  }),
]);
