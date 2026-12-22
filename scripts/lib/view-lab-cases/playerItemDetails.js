/**
 * The player's item details and hidden results, over the `disclosure-*` lab states
 * (`tests/view-lab/world/labDisclosure.js`). Each `pcd-` case presses one openable row on the
 * Crafting tab and claims the dialog it opens, keyed by the row's details key, then the part of the
 * dialog that case exists for. The veiled rows, the discovery notice and the Journal's masked yield
 * are claimed on their own windows.
 */

import {
  CRAFTING_PROGRESSIVE,
  CRAFTING_ROUTED_CHECK,
  CRAFTING_SHARED,
  CRAFTING_SIMPLE,
  JOURNAL_SOURCES,
} from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  CRAFTING_SHARED,
  /^src\/ui\/svelte\/stores\/craftingStore/,
  /^src\/ui\/presenters\/(?:CraftingListingBuilder|itemDetails(?:Keys|Projection)|resultIdentity|resultOutputRows)\.js$/,
]);

const BY_MODE = Object.freeze({
  simple: [...SOURCES, CRAFTING_SIMPLE],
  routedByCheck: [...SOURCES, CRAFTING_ROUTED_CHECK],
  progressive: [...SOURCES, CRAFTING_PROGRESSIVE],
});

const openRecipe = (id, name) => [
  { selector: '.crafting-browser-search input', fill: name },
  { selector: `.crafting-recipe-row[data-recipe-id="${id}"]` },
];
const press = (key) => ({ selector: `[data-details-key="${key}"]` });
const dialog = (key) => `[data-item-details="${key}"]`;
const DESCRIPTION = '[data-item-details-description]';
const NARROW = { width: 1024, height: 640 };

/** One `pcd-` case: the recipe opened, the row pressed and the dialog claimed. */
function detailsCase({ id, label, state, recipe, key, expect = DESCRIPTION, ...rest }) {
  return playerCase({
    id,
    label: `Player app — Crafting item details, ${label}`,
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: state },
    steps: [...openRecipe(recipe[0], recipe[1]), press(key)],
    expectTab: 'crafting',
    expectSelector: `${dialog(key)}:has(${expect})`,
    expectCenterHit: `${dialog(key)} ${expect}`,
    kinds: ['player', 'crafting'],
    sourceMatches: BY_MODE[recipe[2] ?? 'simple'],
    ...rest,
  });
}

const RUNEBLADE = ['rw-r-blade', 'Runeblade', 'routedByCheck'];
const HORSESHOE = ['sm-r-horseshoe', 'Bend Horseshoe'];

export const CASES = Object.freeze([
  detailsCase({
    id: 'player-crafting-item-details-default',
    label: 'a Tool with no description',
    state: 'disclosure-details',
    recipe: HORSESHOE,
    key: 'tool:sm-tool-hammer',
    expect: '[data-item-details-owned]',
  }),
  detailsCase({
    id: 'player-crafting-item-details-ingredient-short',
    label: 'an ingredient the character is short of',
    state: 'disclosure-short',
    recipe: RUNEBLADE,
    key: 'ingredient:rw-set-stock-g1:0',
    expect: '[data-item-details-context]',
  }),
  detailsCase({
    id: 'player-crafting-item-details-sheet',
    label: 'the line’s own text with the Item sheet permitted',
    state: 'disclosure-details',
    recipe: RUNEBLADE,
    key: 'ingredient:rw-set-stock-g2:0',
    expect: '[data-item-details-sheet]',
  }),
  detailsCase({
    id: 'player-crafting-item-details-blank',
    label: 'a component with no description',
    state: 'disclosure-details',
    recipe: HORSESHOE,
    key: 'result:sm-r-horseshoe-shoe',
  }),
  detailsCase({
    id: 'player-crafting-item-details-tool',
    label: 'a held Tool with the line’s own text',
    state: 'disclosure-details',
    recipe: HORSESHOE,
    key: 'tool:sm-tool-anvil',
  }),
  detailsCase({
    id: 'player-crafting-item-details-tool-missing',
    label: 'a Tool the character does not hold',
    state: 'disclosure-details',
    recipe: HORSESHOE,
    key: 'tool:sm-tool-quench',
    expect: '[data-item-details-context]',
  }),
  detailsCase({
    id: 'player-crafting-item-details-choice',
    label: 'a choice member',
    state: 'disclosure-details',
    recipe: HORSESHOE,
    key: 'result:nails-iron',
    expect: '[data-item-details-context]',
  }),
  detailsCase({
    id: 'player-crafting-item-details-undiscovered',
    label: 'a result the character has not made',
    state: 'disclosure-hidden',
    recipe: RUNEBLADE,
    key: 'result:rw-res-master',
  }),
  detailsCase({
    id: 'player-crafting-item-details-discovered',
    label: 'a result the character has made',
    state: 'disclosure-discovered',
    recipe: RUNEBLADE,
    key: 'result:rw-res-master',
    expect: '[data-item-details-sheet]',
  }),
  detailsCase({
    id: 'player-crafting-item-details-long-narrow',
    label: 'long own text in a narrow window',
    state: 'disclosure-details',
    recipe: ['sm-r-tidebound', 'Tidebound'],
    key: 'result:sm-r-tidebound-edge',
    position: NARROW,
    kinds: ['player', 'crafting', 'responsive'],
  }),
  playerCase({
    id: 'player-crafting-results-hidden',
    label: 'Player app — Crafting outputs with veiled results and a veiled choice member',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'disclosure-hidden' },
    steps: openRecipe(RUNEBLADE[0], RUNEBLADE[1]),
    expectTab: 'crafting',
    expectSelector:
      '.fabricate-app' +
      ':has([data-recipe-section="outcome-tiers"] [data-details-key="result:rw-res-master"] i.fa-question)' +
      ':has([data-io-output="group"] [data-details-key="result:pick-slag"] i.fa-question)',
    expectCenterHit:
      '[data-recipe-section="outcome-tiers"] [data-details-key="result:rw-res-master"]',
    kinds: ['player', 'crafting'],
    sourceMatches: BY_MODE.routedByCheck,
  }),
  playerCase({
    id: 'player-crafting-progressive-hidden',
    label: 'Player app — Crafting progressive stages with a veiled stage',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'disclosure-progressive' },
    steps: openRecipe('hb-r-stillroom', 'Reduce a Stillroom'),
    expectTab: 'crafting',
    expectSelector:
      '[data-recipe-section="progressive-stages"] [data-progressive-stage]:has(i.fa-question)',
    expectCenterHit:
      '[data-recipe-section="progressive-stages"] [data-details-key="result:hb-still-dust"]',
    kinds: ['player', 'crafting'],
    sourceMatches: BY_MODE.progressive,
  }),
  playerCase({
    id: 'player-crafting-run-discovery',
    label: 'Player app — Crafting run summary naming a result the craft just unveiled',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'disclosure-hidden' },
    steps: [
      ...openRecipe(RUNEBLADE[0], RUNEBLADE[1]),
      { selector: '[data-crafting-craft][data-crafting-craft-disabled="false"]' },
    ],
    expectTab: 'crafting',
    expectSelector: '[data-crafting-run-summary] [data-crafting-discovery]',
    expectCenterHit:
      '[data-crafting-run-summary] [data-crafting-discovery="result:rw-res-master"] button',
    kinds: ['player', 'crafting'],
    sourceMatches: [
      ...BY_MODE.routedByCheck,
      /^src\/systems\/(?:CraftingEngine|discoveredResults|versionedCommandResults)\.js$/,
    ],
  }),
  playerCase({
    id: 'player-journal-yield-hidden',
    label: 'Player Journal — a future yield masked by its stand-in',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'journal', journalCaseState: 'check-route', resultRowState: 'disclosure-hidden' },
    steps: [{ selector: '[data-run-id="lab-v1-check-route"]' }],
    expectTab: 'journal',
    expectSelector:
      '[data-journal-detail] [data-journal-crafting-yield="tiers"] [data-outcome-yield]:has(i.fa-question)',
    expectCenterHit: '[data-journal-detail] [data-journal-crafting-yield="tiers"]',
    kinds: ['player', 'journal'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/ui\/presenters\/(?:RunJournalBuilder|journalYieldRows|resultIdentity)\.js$/,
    ],
  }),
]);
