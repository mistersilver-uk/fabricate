/**
 * The player's item details and hidden results, over the `disclosure-*` lab states
 * (`tests/view-lab/world/labDisclosure.js`). Each `pcd-` case presses one openable row on the
 * Crafting tab and claims the dialog it opens, keyed by the row's details key, then the part of the
 * dialog that case exists for. The veiled rows, the discovery notice and the Journal's masked yield
 * are claimed on their own windows, and so is a choice group in the Journal's yield preview, as a
 * stage's direct output and in its tiers.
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
const SHORT = '[data-item-details-context][data-tone="short"]';
const NARROW = { width: 1024, height: 640 };

/**
 * One details case: the recipe opened, the row pressed and the dialog claimed by `expect` inside
 * it, `on` on the dialog itself and `without` absent from it.
 */
function detailsCase({
  id,
  label,
  state,
  recipe,
  key,
  expect = DESCRIPTION,
  on = '',
  without = '',
  query = {},
  ...rest
}) {
  return playerCase({
    id,
    label: `Player app — Crafting item details, ${label}`,
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: state, ...query },
    steps: [...openRecipe(recipe[0], recipe[1]), press(key)],
    expectTab: 'crafting',
    expectSelector: `${dialog(key)}${on}${without && `:not(:has(${without}))`}:has(${expect})`,
    expectCenterHit: `${dialog(key)} ${expect}`,
    kinds: ['player', 'crafting'],
    sourceMatches: BY_MODE[recipe[2] ?? 'simple'],
    ...rest,
  });
}

const RUNEBLADE = ['rw-r-blade', 'Runeblade', 'routedByCheck'];
const HORSESHOE = ['sm-r-horseshoe', 'Bend Horseshoe'];

/** Case `id`: a choice group in the Journal's yield preview of run `lab-v1-<state>`, `claim` in `region`. */
function yieldGroupCase({ id, shape, state, rows, region, claim }) {
  const detail = `[data-journal-detail] ${region}`;
  return playerCase({
    id,
    label: `Player Journal — a choice group in a stage's ${shape} yield preview`,
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'journal', journalCaseState: state, resultRowState: rows },
    steps: [{ selector: `[data-run-id="lab-v1-${state}"]` }, { selector: detail, scroll: true }],
    expectTab: 'journal',
    expectSelector: `${detail} ${claim}`,
    kinds: ['player', 'journal'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/ui\/svelte\/apps\/journal\/(?:CraftingYieldPreview\.svelte|runDetailPresentation\.js)$/,
      /^src\/ui\/presenters\/(?:RunJournalBuilder|journalYieldRows|resultOutputRows)\.js$/,
    ],
  });
}

export const CASES = Object.freeze([
  detailsCase({
    id: 'player-crafting-item-details-default',
    label: 'a Tool set to no description',
    state: 'disclosure-details',
    recipe: HORSESHOE,
    key: 'tool:sm-tool-hammer',
    expect: '[data-item-details-owned]',
    without: DESCRIPTION,
  }),
  detailsCase({
    id: 'player-crafting-item-details-ingredient-short',
    label: 'an ingredient the character is short of',
    state: 'disclosure-short',
    recipe: RUNEBLADE,
    key: 'ingredient:rw-set-stock:rw-set-stock-g1:0',
    expect: SHORT,
  }),
  detailsCase({
    id: 'player-crafting-item-details-find',
    label: 'an ingredient the listing names, offering its recipes',
    state: 'disclosure-details',
    recipe: RUNEBLADE,
    key: 'ingredient:rw-set-stock:rw-set-stock-g2:0',
    expect: '[data-item-details-find]',
  }),
  detailsCase({
    id: 'player-crafting-item-details-sheet',
    label: 'the line’s own text with the Item sheet permitted',
    state: 'disclosure-details',
    recipe: RUNEBLADE,
    key: 'ingredient:rw-set-stock:rw-set-stock-g2:0',
    expect: '[data-item-details-sheet]',
  }),
  detailsCase({
    id: 'player-crafting-item-details-blank',
    label: 'a component with no description',
    state: 'disclosure-details',
    recipe: HORSESHOE,
    key: 'result:sm-r-horseshoe-shoe',
    expect: '[data-item-details-description][data-item-details-empty]',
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
    expect: SHORT,
  }),
  detailsCase({
    id: 'player-crafting-item-details-choice',
    label: 'a choice member',
    state: 'disclosure-details',
    recipe: HORSESHOE,
    key: 'result:nails-iron',
    expect: '[data-item-details-context][data-context="choice"]',
  }),
  detailsCase({
    id: 'player-crafting-item-details-undiscovered',
    label: 'a result the character has not made',
    state: 'disclosure-hidden',
    recipe: RUNEBLADE,
    key: 'result:rw-res-master',
    on: '[data-item-details-veiled]',
  }),
  detailsCase({
    id: 'player-crafting-item-details-veiled-fallback',
    label: 'a veiled result whose author wrote no hint',
    state: 'disclosure-hidden',
    recipe: RUNEBLADE,
    key: 'result:rw-res-slag',
    on: '[data-item-details-veiled]',
  }),
  detailsCase({
    id: 'player-crafting-item-details-discovered',
    label: 'a result the character has made',
    state: 'disclosure-discovered',
    recipe: RUNEBLADE,
    key: 'result:rw-res-master',
    on: '[data-item-details-discovered]',
    expect: '[data-item-details-sheet]',
  }),
  detailsCase({
    id: 'player-crafting-item-details-light',
    label: 'a component with the Item sheet permitted, in the light colour scheme',
    state: 'disclosure-details',
    recipe: RUNEBLADE,
    key: 'ingredient:rw-set-stock:rw-set-stock-g2:0',
    expect: '[data-item-details-sheet]',
    query: { colorScheme: 'light' },
  }),
  detailsCase({
    id: 'player-crafting-item-details-long-narrow',
    label: 'long own text scrolling above the sheet button in a narrow window',
    state: 'disclosure-details',
    recipe: ['sm-r-tidebound', 'Tidebound'],
    key: 'result:sm-r-tidebound-edge',
    expect: '[data-item-details-sheet]',
    expectScrollable: DESCRIPTION,
    position: NARROW,
    kinds: ['player', 'crafting', 'responsive'],
  }),
  playerCase({
    id: 'player-crafting-results-hidden',
    label: 'Player app — Crafting outputs with a veiled choice member',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'disclosure-hidden' },
    steps: openRecipe(HORSESHOE[0], HORSESHOE[1]),
    expectTab: 'crafting',
    expectSelector:
      '.fabricate-app:has([data-io-output="group"] [data-details-key="result:nails-steel"] i.fa-question)',
    expectCenterHit: '[data-io-output="group"] [data-details-key="result:nails-steel"]',
    kinds: ['player', 'crafting'],
    sourceMatches: BY_MODE.simple,
  }),
  playerCase({
    id: 'player-crafting-tier-results-hidden',
    label: 'Player app — Crafting outcome tiers with a veiled yield',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'disclosure-hidden' },
    steps: openRecipe(RUNEBLADE[0], RUNEBLADE[1]),
    expectTab: 'crafting',
    expectSelector:
      '.fabricate-app:has([data-recipe-section="outcome-tiers"] [data-details-key="result:rw-res-master"] i.fa-question)',
    expectCenterHit:
      '[data-recipe-section="outcome-tiers"] [data-details-key="result:rw-res-master"]',
    kinds: ['player', 'crafting'],
    sourceMatches: BY_MODE.routedByCheck,
  }),
  playerCase({
    id: 'player-crafting-row-focus',
    label: 'Player app — Crafting openable row under keyboard focus',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'disclosure-details' },
    steps: [
      ...openRecipe(HORSESHOE[0], HORSESHOE[1]),
      { selector: '[data-details-key="tool:sm-tool-hammer"]', press: 'Tab' },
    ],
    expectTab: 'crafting',
    expectSelector: '[data-details-key]:focus-visible',
    expectCenterHit: '[data-details-key]:focus-visible',
    kinds: ['player', 'crafting'],
    sourceMatches: BY_MODE.simple,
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
      // The summary holds about 45% of the pane and scrolls, so the notice is brought into view.
      {
        selector: '[data-crafting-run-summary] [data-crafting-discovery] button',
        scroll: true,
      },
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
  yieldGroupCase({
    id: 'player-journal-yield-group-direct',
    shape: 'direct',
    state: 'ready-single',
    rows: 'reward-group-direct',
    region: '[data-stage-io="produced"]',
    // The card lists the group's caption over one row per member, as it does a choice of inputs.
    claim: '[data-stage-io-group="jp-cord-pick"] .fabricate-list-row',
  }),
  yieldGroupCase({
    id: 'player-journal-yield-group-tiers',
    shape: 'tiers',
    state: 'check-route',
    rows: 'reward-group-tiers',
    region: '[data-journal-crafting-yield="tiers"]',
    claim: '.fab-outcome-yield:has(i.fa-layer-group)',
  }),
]);
