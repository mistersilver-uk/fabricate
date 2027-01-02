/** The recent crafts card at the foot of a recipe's details, with history and with none. */

import { CRAFTING_SHARED, CRAFTING_SIMPLE } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const SOURCES = [
  CRAFTING_SHARED,
  CRAFTING_SIMPLE,
  /^src\/ui\/presenters\/recentCraftsProjection\.js$/,
];
const CARD = '[data-recipe-section="recent-crafts"]';

function recentCraftsCase(state, label, expectSelector) {
  return playerCase({
    id: `player-crafting-detail-${state}`,
    label,
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', resultRowState: state },
    steps: [
      { selector: '.crafting-browser-search input', fill: 'Fold Steel Ingot' },
      { selector: '.crafting-recipe-row[data-recipe-id="sm-r-steel-ingot"]' },
      { selector: CARD, scroll: true },
    ],
    position: { width: 1100, height: 860 },
    expectTab: 'crafting',
    expectSelector,
    kinds: ['player', 'crafting'],
    sourceMatches: SOURCES,
  });
}

export const CASES = Object.freeze([
  recentCraftsCase(
    'recent-crafts',
    'Player app — Crafting details, recent crafts with history',
    `${CARD}:has([data-recent-crafts-journal]):has([data-recent-craft-outcome="failed"]):has([data-recent-craft-run="lab-recent-made"])`
  ),
  recentCraftsCase(
    'recent-crafts-empty',
    'Player app — Crafting details, recent crafts when never crafted',
    `${CARD}:has([data-recent-crafts-empty]):not(:has([data-recent-crafts-journal]))`
  ),
]);
