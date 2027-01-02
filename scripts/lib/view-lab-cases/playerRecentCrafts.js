/** The recent crafts card at the foot of a recipe's details, with history and with none. */

import { CRAFTING_ROUTED_CHECK, CRAFTING_SHARED, CRAFTING_SIMPLE } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const SOURCES = [
  CRAFTING_SHARED,
  CRAFTING_SIMPLE,
  /^src\/ui\/presenters\/recentCraftsProjection\.js$/,
];
const CARD = '[data-recipe-section="recent-crafts"]';
const STEPS = [
  { selector: '.crafting-browser-search input', fill: 'Fold Steel Ingot' },
  { selector: '.crafting-recipe-row[data-recipe-id="sm-r-steel-ingot"]' },
  { selector: CARD, scroll: true },
];
const STATES_STEPS = [
  { selector: '.crafting-browser-search input', fill: 'Runeblade' },
  { selector: '.crafting-recipe-row[data-recipe-id="rw-r-blade"]' },
  { selector: CARD, scroll: true },
];

export const CASES = Object.freeze([
  playerCase({
    id: 'player-crafting-detail-recent-crafts',
    label: 'Player app — Crafting details, recent crafts with history',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'recent-crafts' },
    steps: STEPS,
    position: { width: 1100, height: 860 },
    expectTab: 'crafting',
    expectSelector: `${CARD}:has([data-recent-crafts-journal]):has([data-recent-craft-outcome="failed"]):has([data-recent-craft-run="lab-recent-made"])`,
    kinds: ['player', 'crafting'],
    sourceMatches: SOURCES,
  }),
  playerCase({
    id: 'player-crafting-detail-recent-crafts-empty',
    label: 'Player app — Crafting details, recent crafts when never crafted',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'recent-crafts-empty' },
    steps: STEPS,
    position: { width: 1100, height: 860 },
    expectTab: 'crafting',
    expectSelector: `${CARD}:has([data-recent-crafts-empty]):not(:has([data-recent-crafts-journal]))`,
    kinds: ['player', 'crafting'],
    sourceMatches: SOURCES,
  }),
  playerCase({
    id: 'player-crafting-detail-recent-crafts-states',
    label: 'Player app — Crafting details, recent crafts under way, owing a reward and at a tier',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: 'recent-crafts-states' },
    steps: STATES_STEPS,
    position: { width: 1100, height: 860 },
    expectTab: 'crafting',
    expectSelector: `${CARD}:has([data-recent-craft-state="underWay"]):has([data-recent-craft-run="lab-recent-reward"]):has([data-recent-craft-run="lab-recent-masterwork"])`,
    kinds: ['player', 'crafting'],
    sourceMatches: [CRAFTING_SHARED, CRAFTING_ROUTED_CHECK, SOURCES.at(-1)],
  }),
]);
