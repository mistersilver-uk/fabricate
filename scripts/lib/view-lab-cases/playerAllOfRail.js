/**
 * The player's requirement rail over a band group: a Choose one band whose All-of option is one
 * frame of a tile per part. `sm-r-allof-met` opens on its held All-of; `sm-r-allof-short` opens on
 * its coal, and pressing the short All-of frame chooses it and refuses the craft with its reason;
 * `sm-r-allof-none` funds neither option, so its default frame opens short; `sm-r-allof-claimed`
 * draws its fixed row above two bands, the first's All-of short through the steel ingot claimed above.
 * `rw-r-coin-claimed` opens its coin band on 10 gp, met, with the 30 gp frame short beside the 30 gp
 * fee claimed above it, its foot and detail in the current band wording.
 * Each runs at the default size and at 1024x640, where every frame stays inside its band.
 * Under `reward-group-all-of` the crafting outputs draw a result All-of, Bend Horseshoe's smith's
 * kit of two ingots and the guild bounty, as one entry in its group's Well.
 */

import { CRAFTING_ROUTED_CHECK, CRAFTING_SHARED, CRAFTING_SIMPLE } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  CRAFTING_SHARED,
  CRAFTING_SIMPLE,
  /^src\/ui\/svelte\/stores\/craftingStore/,
  /^src\/ui\/presenters\/(?:allOfLabel|choiceBandFrames)\.js$/,
  /^src\/systems\/(?:recipeDisplayStates|recipeAllOfDisplay|recipeBandDisplay|choiceBandReport)\.js$/,
  /^src\/ui\/svelte\/util\/requirementSlots\.js$/,
]);

const openRecipe = (id, name) => [
  { selector: '.crafting-browser-search input', fill: name },
  { selector: `.crafting-recipe-row[data-recipe-id="${id}"]` },
];

const BAND = '[data-recipe-section="requirement-rail"] [data-requirement-band]';
const frame = (index, state, checked) =>
  `${BAND} [data-choice-band-frame="${index}"][data-frame-state="${state}"][aria-checked="${checked}"]`;

function allOfCase({
  id,
  label,
  recipeId,
  recipeName,
  expectHas,
  steps = [],
  kinds = [],
  ...rest
}) {
  return playerCase({
    id,
    label,
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting' },
    steps: [...openRecipe(recipeId, recipeName), ...steps],
    expectSelector: `.fabricate-app${expectHas.map((selector) => `:has(${selector})`).join('')}`,
    expectContained: [{ container: BAND, target: `${BAND} [data-choice-band-frame]` }],
    kinds: ['player', 'crafting', ...kinds],
    sourceMatches: SOURCES,
    ...rest,
  });
}

const MET = {
  recipeId: 'sm-r-allof-met',
  recipeName: 'Wrap a Hafted Axe',
  expectHas: [frame(0, 'ready', 'true')],
};
const SHORT = {
  recipeId: 'sm-r-allof-short',
  recipeName: 'Wrap a Silvered Axe',
  // Choosing a short option lengthens the notice above, which can move the option off a low window.
  steps: [
    { selector: `${BAND} [data-choice-band-frame="1"]` },
    { selector: `${BAND} [data-choice-band-frame="1"]`, scroll: true },
  ],
  expectHas: [frame(1, 'short', 'true'), '[data-recipe-blocking]'],
  expectCenterHit: `${BAND} [data-choice-band-frame="1"]`,
};
const NONE = {
  recipeId: 'sm-r-allof-none',
  recipeName: 'Wrap a Moonsilver Axe',
  expectHas: [frame(0, 'short', 'true')],
};
const claimedBand = (group) => `[data-requirement-band="sm-set-allof-claimed-${group}"]`;
const CLAIMED = {
  recipeId: 'sm-r-allof-claimed',
  recipeName: 'Wrap a Bound Axe',
  expectHas: [
    '[data-recipe-section="requirement-rail"] [data-requirement-rail-region]',
    `${claimedBand('g2')} [data-choice-band-frame="0"][data-frame-state="short"]`,
    `${claimedBand('g3')} [data-choice-band-frame="0"][aria-checked="true"]`,
  ],
};
const coinBand = '[data-requirement-band="rw-set-coin-claimed-g2"]';
const COIN = {
  recipeId: 'rw-r-coin-claimed',
  recipeName: 'Ward a Guild Seal',
  // A Runework recipe, the world's currency system, so it renders the routed-by-check body.
  sourceMatches: [
    CRAFTING_ROUTED_CHECK,
    ...SOURCES.filter((pattern) => pattern !== CRAFTING_SIMPLE),
  ],
  steps: [{ selector: coinBand, scroll: true }],
  // Frame 0 is described by its "used above" detail.
  expectHas: [
    `${coinBand} [data-choice-band-frame="0"][data-frame-state="short"][aria-checked="false"][aria-describedby]`,
    `${coinBand} [data-choice-band-frame="1"][data-frame-state="ready"][aria-checked="true"]`,
  ],
};
const NARROW = { position: { width: 1024, height: 640 }, kinds: ['responsive'] };

export const CASES = Object.freeze([
  allOfCase({
    id: 'player-crafting-all-of-met',
    label: 'Player app — Crafting band opened on a held All-of option',
    ...MET,
  }),
  allOfCase({
    id: 'player-crafting-all-of-met-narrow',
    label: 'Player app — Crafting band opened on a held All-of option at 1024x640',
    ...NARROW,
    ...MET,
  }),
  allOfCase({
    id: 'player-crafting-all-of-short',
    label: 'Player app — Crafting band with a short All-of option chosen',
    ...SHORT,
  }),
  allOfCase({
    id: 'player-crafting-all-of-narrow',
    label: 'Player app — Crafting band with a short All-of option chosen at 1024x640',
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
  allOfCase({
    id: 'player-crafting-all-of-claimed',
    label: 'Player app — Crafting bands below a fixed row that claims the All-of part',
    ...CLAIMED,
  }),
  allOfCase({
    id: 'player-crafting-all-of-none',
    label: 'Player app — Crafting band with no option it can fund',
    ...NONE,
  }),
  allOfCase({
    id: 'player-crafting-band-coin-claimed-above',
    label: 'Player app — Crafting coin band short beside the fee claimed above it',
    ...COIN,
  }),
  allOfCase({
    id: 'player-crafting-band-coin-claimed-above-narrow',
    label: 'Player app — Crafting coin band short beside the fee claimed above it at 1024x640',
    ...NARROW,
    ...COIN,
  }),
]);
