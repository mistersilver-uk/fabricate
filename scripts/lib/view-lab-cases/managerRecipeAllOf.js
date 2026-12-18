/**
 * The recipe editor's ingredient-side All-of Alternative, at the declared 1024x640 floor. Wrap a
 * Hafted Axe's Grip group offers a haft and a leather strip together, or a deep sapphire instead:
 * at rest the All-of draws as one group whose header carries the pill, Ungroup and remove, and the
 * sapphire member's `and` stays reachable. Pressing that `and` and picking Component converts the
 * sapphire into a second All-of whose new part is still empty, so the box reads invalid.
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

const STEPS = Object.freeze([
  'Crafting',
  { selector: '[data-recipe-edit="sm-r-allof-met"]' },
  { selector: '#recipe-tab-ingredients' },
  { selector: ALL_OF, scroll: true },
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
    ],
    expectSelector: `${GROUP} [data-recipe-all-of].is-invalid [data-recipe-all-of-part="1"]`,
    expectCenterHit: [
      `${GROUP} [data-recipe-all-of].is-invalid [data-recipe-all-of-ungroup]`,
      `${GROUP} [data-recipe-all-of].is-invalid [data-recipe-remove="all-of"]`,
    ],
    expectNoHorizontalOverflow: GROUP,
  }),
]);
