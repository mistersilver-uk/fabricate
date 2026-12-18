/**
 * The player's requirement rail over an All-of option: one tile joining its parts, its pip the
 * parts met, short when any part is. `sm-r-allof-met` holds both parts; `sm-r-allof-short` is
 * short its silver ore. Each recipe opens its one choice slot on selection, at the default size and
 * at 1024x640. Under `reward-group-all-of` the crafting outputs draw a result All-of, Bend
 * Horseshoe's smith's kit of two ingots and the guild bounty, as one entry in its group's Well.
 */

import { CRAFTING_SHARED, CRAFTING_SIMPLE } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  CRAFTING_SHARED,
  CRAFTING_SIMPLE,
  /^src\/ui\/svelte\/stores\/craftingStore/,
  /^src\/ui\/presenters\/allOfLabel\.js$/,
  /^src\/systems\/(?:recipeDisplayStates|recipeAllOfDisplay)\.js$/,
  /^src\/ui\/svelte\/util\/requirementSlots\.js$/,
]);

const openRecipe = (id, name) => [
  { selector: '.crafting-browser-search input', fill: name },
  { selector: `.crafting-recipe-row[data-recipe-id="${id}"]` },
];

/** The open choice slot's alternative at `index`, with the All-of's tile marks. */
const ALL_OF_ALTERNATIVE = (index, state) =>
  `.crafting-alt-option[data-option-index="${index}"][title][data-alternative-state="${state}"]`;

function allOfCase({ id, label, recipeId, recipeName, expectSelector, kinds = [], ...rest }) {
  return playerCase({
    id,
    label,
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    steps: openRecipe(recipeId, recipeName),
    expectSelector: `[data-recipe-section="requirement-rail"]${expectSelector}`,
    kinds: ['player', 'crafting', ...kinds],
    sourceMatches: SOURCES,
    ...rest,
  });
}

const MET = {
  recipeId: 'sm-r-allof-met',
  recipeName: 'Wrap a Hafted Axe',
  expectSelector: `:has(${ALL_OF_ALTERNATIVE(0, 'met')})`,
};
const SHORT = {
  recipeId: 'sm-r-allof-short',
  recipeName: 'Wrap a Silvered Axe',
  expectSelector: `:has(${ALL_OF_ALTERNATIVE(1, 'short')})`,
};
const NARROW = { position: { width: 1024, height: 640 }, kinds: ['responsive'] };

export const CASES = Object.freeze([
  allOfCase({
    id: 'player-crafting-all-of-met',
    label: 'Player app — Crafting rail with a met All-of option',
    ...MET,
  }),
  allOfCase({
    id: 'player-crafting-all-of-met-narrow',
    label: 'Player app — Crafting rail with a met All-of option at 1024x640',
    ...NARROW,
    ...MET,
  }),
  allOfCase({
    id: 'player-crafting-all-of-short',
    label: 'Player app — Crafting rail with a short All-of option',
    ...SHORT,
  }),
  allOfCase({
    id: 'player-crafting-all-of-narrow',
    label: 'Player app — Crafting rail with a short All-of option at 1024x640',
    ...NARROW,
    ...SHORT,
  }),
  playerCase({
    id: 'player-crafting-results-choice-group-all-of',
    label: 'Player app — Crafting outputs with an All-of reward drawn by roll',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'reward-group-all-of' },
    steps: [{ selector: '.crafting-recipe-row[data-recipe-id="sm-r-horseshoe"]' }],
    position: { width: 1100, height: 860 },
    expectTab: 'crafting',
    expectSelector:
      '[data-io-group="outputs"] [data-io-output="group"] .fab-well [data-io-output="allOf"]',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      CRAFTING_SHARED,
      CRAFTING_SIMPLE,
      /^src\/ui\/presenters\/(?:allOfLabel|resultOutputRows)\.js$/,
      /^src\/ui\/svelte\/apps\/crafting\/detail\/IoTable\.svelte$/,
    ],
  }),
]);
