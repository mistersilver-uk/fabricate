/**
 * The recipe editor's ingredient-side All-of Alternative, at the declared 1024x640 floor. Wrap a
 * Hafted Axe's Grip group offers a haft and a leather strip together, or a deep sapphire instead:
 * at rest the All-of draws as one group whose header carries the pill, Ungroup and remove, and the
 * sapphire member's `and` stays reachable. Pressing that `and` and picking Component converts the
 * sapphire into a second All-of whose new part is still empty, so the box reads invalid, and a
 * third frame stops with that `and` menu open.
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

const STEPS = Object.freeze([
  'Crafting',
  { selector: '[data-recipe-edit="sm-r-allof-met"]' },
  { selector: '#recipe-tab-ingredients' },
  // The whole group, so the sapphire's `and` below the box is in the frame too, not only the box.
  { selector: GROUP, scroll: true },
]);

const allOfCase = ({ steps = [], ...claims }) =>
  managerCase({
    // `beyond`: no smoke label photographs an ingredient-side All-of.
    smokeLabels: [],
    reaches: 'beyond',
    position: { width: 1024, height: 640 },
    query: { system: 'lab-smithing' },
    steps: [...STEPS, ...steps],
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
    expectSelector: `${INVALID} [data-recipe-all-of-part="1"]`,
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
      '.fabricate-action-menu-panel.manager-recipe-or-menu:has(.manager-action-menu-heading)' +
      ':not(:has([data-menu-item="alternative-essence"], [data-menu-item="alternative-tool"])) ' +
      '[data-menu-item="alternative-component"]',
    expectContained: [{ container: '.fabricate-manager', target: '.manager-recipe-or-menu' }],
    expectCenterHit: '.manager-recipe-or-menu [data-menu-item="alternative-component"]',
  }),
]);
