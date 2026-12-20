/**
 * The recipe editor's All-of Alternative, at the declared 1024x640 floor. On the ingredient side, Wrap a
 * Hafted Axe's Grip group offers a haft and a leather strip together, or a deep sapphire instead:
 * at rest the All-of draws as one group whose header carries the pill, Ungroup and remove, and the
 * sapphire member's `and` stays reachable. Pressing that `and` and picking Component converts the
 * sapphire into a second All-of whose new part is still empty, so the box reads invalid, and a
 * third frame stops with that `and` menu open. On the result side, under `reward-group-all-of`,
 * Bend Horseshoe's d6 draw holds a smith's kit as an All-of beside a lone ingot: switched to Player
 * chooses, the kit's box reads "awarded together" and the ingot offers `and`; left rolled, the box
 * carries its one range cell in its header and no member offers `and`.
 */

import { managerCase } from './caseFactories.js';

/** The components draw through broad-signal overrides; these are the editor files around them. */
const SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/recipe\/RecipeIngredient(?:s(?:Tab|Section)|SetCard)\.svelte$/,
]);

const GROUP = '[data-recipe-group]:has([data-recipe-all-of])';
const ALL_OF = `${GROUP} [data-recipe-all-of]`;
/** The sapphire, the group's one plain member, and its `and`. */
const MEMBER_AND = `${GROUP} [data-recipe-option]:not([data-recipe-all-of]) .manager-recipe-or-trigger`;

/** The box the `and` pick makes, whose new part names nothing yet. */
const INVALID = `${GROUP} [data-recipe-all-of].is-invalid`;

/** The result side's draw, its kit, and the lone ingot's `and`. */
const KIT_GROUP = '[data-recipe-result-group="sm-r-horseshoe-kit-draw"]';
const KIT_ALL_OF = `${KIT_GROUP} [data-recipe-all-of]`;
const KIT_MEMBER = `${KIT_GROUP} [data-recipe-result-member]:has(.manager-recipe-or-trigger)`;
const KIT_MEMBER_AND = `${KIT_MEMBER} .manager-recipe-or-trigger`;
const RESULT_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/recipe\/RecipeResult(?:sTab|sSection|GroupCard)\.svelte$/,
]);
const RESULT_STEPS = Object.freeze([
  'Crafting',
  { selector: '[data-recipe-edit="sm-r-horseshoe"]' },
  { selector: '#recipe-tab-results' },
  { selector: KIT_GROUP, scroll: true },
]);

const STEPS = Object.freeze([
  'Crafting',
  { selector: '[data-recipe-edit="sm-r-allof-met"]' },
  { selector: '#recipe-tab-ingredients' },
  // The whole group, so the sapphire's `and` below the box is in the frame too, not only the box.
  { selector: GROUP, scroll: true },
]);

const allOfCase = ({ steps = [], stepsFrom = STEPS, ...claims }) =>
  managerCase({
    // `beyond`: no smoke label photographs an All-of Alternative.
    smokeLabels: [],
    reaches: 'beyond',
    position: { width: 1024, height: 640 },
    query: { system: 'lab-smithing' },
    steps: [...stepsFrom, ...steps],
    expectView: 'recipe-edit',
    kinds: ['manager', 'recipes', 'responsive'],
    sourceMatches: SOURCES,
    ...claims,
  });

export const CASES = Object.freeze([
  allOfCase({
    id: 'manager-recipe-edit-ingredients-all-of',
    label: 'Manager — Recipe edit ingredients, an All-of Alternative at rest at 1024x640',
    // The All-of's header carries the pill, Ungroup and remove; its two parts draw no convert
    // control, and the plain member beside it keeps its `and`.
    expectSelector:
      `${ALL_OF}:not(.is-invalid):not(:has(.manager-recipe-or-trigger))` +
      ':has([data-recipe-all-of-pill]):has([data-recipe-all-of-part="1"]) [data-recipe-all-of-ungroup]',
    expectCenterHit: [
      MEMBER_AND,
      `${ALL_OF} [data-recipe-all-of-ungroup]`,
      `${ALL_OF} [data-recipe-remove="all-of"]`,
    ],
    expectNoHorizontalOverflow: GROUP,
  }),
  allOfCase({
    id: 'manager-recipe-edit-ingredients-all-of-invalid',
    label:
      'Manager — Recipe edit ingredients, an All-of Alternative with an empty part at 1024x640',
    steps: [
      { selector: MEMBER_AND },
      { selector: '.manager-recipe-or-menu [data-menu-item="alternative-component"]' },
      // Focus lands in the new part's search: a click on the box's pill moves it onto the box,
      // so no results panel covers the danger edge.
      { selector: `${INVALID} [data-recipe-all-of-pill]` },
      { selector: INVALID, scroll: true },
    ],
    // The caption the box is described by sits above the empty part, whose search is invalid.
    expectSelector: `${INVALID} [data-recipe-all-of-invalid] ~ [data-recipe-all-of-part="1"] [data-recipe-option-search][aria-invalid="true"]`,
    // The whole danger edge is in the window, not under the tab strip or past its foot.
    expectContained: [{ container: '.fabricate-manager', target: INVALID }],
    expectCenterHit: [
      `${INVALID} [data-recipe-all-of-ungroup]`,
      `${INVALID} [data-recipe-remove="all-of"]`,
    ],
    expectNoHorizontalOverflow: GROUP,
  }),
  allOfCase({
    id: 'manager-recipe-edit-ingredients-all-of-menu',
    label: 'Manager — Recipe edit ingredients, a member row’s and menu open at 1024x640',
    steps: [{ selector: MEMBER_AND }],
    // Headed "Needed with" the sapphire, over the part kinds: no essence, no tool.
    expectSelector:
      '.fabricate-action-menu-panel.manager-recipe-or-menu.manager-recipe-and-menu:has(.manager-action-menu-heading)' +
      ':not(:has([data-menu-item="alternative-essence"], [data-menu-item="alternative-tool"])) ' +
      '[data-menu-item="alternative-component"]',
    expectContained: [{ container: '.fabricate-manager', target: '.manager-recipe-or-menu' }],
    expectCenterHit: '.manager-recipe-or-menu [data-menu-item="alternative-component"]',
  }),
  ...[
    {
      id: 'manager-recipe-edit-results-all-of',
      label: 'Manager — Recipe edit results, an All-of reward the player chooses at 1024x640',
      steps: [{ selector: `${KIT_GROUP} [data-recipe-group-chooser="playerChooses"]` }],
      // The box carries no range under the player; the ingot below it offers `and`.
      expectSelector: `${KIT_ALL_OF}:not(:has([data-recipe-range-cell])) [data-recipe-all-of-ungroup]`,
      // The whole group is taller than the editor's scroller at this size, so the frame scrolls
      // to the ingot and claims only its `and`; the rolled case claims the box's header controls.
      scrollTo: KIT_MEMBER,
      expectCenterHit: KIT_MEMBER_AND,
    },
    {
      id: 'manager-recipe-edit-results-all-of-rolled',
      label: 'Manager — Recipe edit results, an All-of reward drawn by roll at 1024x640',
      steps: [],
      // The box, not the whole group, so its header controls stay inside the scroller.
      scrollTo: KIT_ALL_OF,
      // One range cell in the box's header, none in its rows, and no member offers `and`.
      // The `:has` is relative to the group, so it must not restate the group's own selector.
      expectSelector:
        `${KIT_GROUP}:not(:has([data-recipe-result-member] .manager-recipe-or-trigger)) ` +
        '[data-recipe-all-of] .choice-group-all-of-head [data-recipe-range="to"]',
      expectCenterHit: [
        `${KIT_ALL_OF} .choice-group-all-of-head [data-recipe-range="to"]`,
        `${KIT_ALL_OF} [data-recipe-all-of-ungroup]`,
        `${KIT_ALL_OF} [data-recipe-remove="all-of"]`,
      ],
    },
  ].map(({ steps, scrollTo = KIT_GROUP, ...claims }) =>
    allOfCase({
      query: { system: 'lab-smithing', resultRowState: 'reward-group-all-of' },
      stepsFrom: RESULT_STEPS,
      steps: [...steps, { selector: scrollTo, scroll: true }],
      expectNoHorizontalOverflow: KIT_GROUP,
      sourceMatches: RESULT_SOURCES,
      ...claims,
    })
  ),
]);
