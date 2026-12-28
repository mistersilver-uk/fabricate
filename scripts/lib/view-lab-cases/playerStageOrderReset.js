/**
 * "Use GM's order" under each player list a player may re-order: a progressive recipe's stages
 * (Reduce a Stillroom), a Progressive gathering task's award steps (Scrape Ridge Moss, under the
 * `progressive-steps` seed) and a progressive salvage (Cracked Alembic). Each list is drawn in the
 * GM's order, where the button reads as unavailable, and after one move down, where it is offered,
 * at 1280px, 1064px (the narrowest width that keeps three columns) and 1024px (the window's least
 * width). Every frame scrolls to the note under the list.
 */

import { CRAFTING_PROGRESSIVE, CRAFTING_SHARED, PROGRESSIVE_STAGE_PARTS } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const NOTE = '[data-progressive-order-note]';
const RESET = `${NOTE} [data-progressive-order-reset]`;
const WIDTHS = Object.freeze({
  1280: null,
  1064: { width: 1064, height: 860 },
  1024: { width: 1024, height: 860 },
});
const SHARED_SOURCES = [
  PROGRESSIVE_STAGE_PARTS,
  /^src\/ui\/svelte\/apps\/crafting\/detail\/ProgressiveOrderNote\.svelte$/,
  /^src\/ui\/svelte\/stores\/playerResultOrder/,
  /^src\/utils\/progressiveResultOrder\.js$/,
];

/** Each list: how to reach it, its move-down control, and the sources it draws. */
const LISTS = Object.freeze({
  crafting: {
    query: { tab: 'crafting' },
    reach: [
      { selector: '.crafting-browser-search input', fill: 'Reduce a Stillroom' },
      { selector: '.crafting-recipe-row[data-recipe-id="hb-r-stillroom"]' },
    ],
    move: '[data-recipe-mode="progressive"] [data-progressive-stage] [data-sortable-move="down"]',
    sources: [CRAFTING_SHARED, CRAFTING_PROGRESSIVE, /^src\/ui\/svelte\/stores\/craftingStore/],
  },
  gathering: {
    query: { tab: 'gathering', gatheringSystemMode: 'progressive-steps' },
    reach: [
      { selector: '.gathering-env-card[data-environment-id="hb-env-ridge"]' },
      { selector: '.gathering-task-row[data-task-id="hb-task-ridgemoss"] .gathering-task-summary' },
    ],
    move: '[data-gathering-award-steps] [data-progressive-stage="lab-hb-task-ridgemoss-hb-moonleaf"] [data-sortable-move="down"]',
    sources: [
      /^src\/ui\/svelte\/apps\/gathering\/GatheringTask(Steps|Detail)\.svelte$/,
      /^src\/ui\/svelte\/stores\/gatheringStepOrder/,
    ],
  },
  salvage: {
    query: { tab: 'inventory' },
    reach: [
      { selector: '[data-inventory-search]', fill: 'Cracked Alembic' },
      {
        selector:
          '.inventory-card[data-inventory-card="lab-herbalism:hb-cracked-alembic"] .inventory-card-button',
      },
      { selector: '[data-inventory-detail-tab="salvage"]' },
    ],
    move: '[data-inventory-salvage-body="progressive"] [data-progressive-stage] [data-sortable-move="down"]',
    sources: [/^src\/ui\/svelte\/apps\/inventory\//, /^src\/ui\/svelte\/stores\/inventory/],
  },
});

/** The case `id` names it: `player-stage-order-<list>-<gms|custom>-<width>`. */
function orderCase({ id }) {
  const [, list, state, width] = /^player-stage-order-(\w+)-(gms|custom)-(\d+)$/.exec(id);
  const { query, reach, move, sources } = LISTS[list];
  const position = WIDTHS[width];
  const moved = state === 'custom';
  return playerCase({
    id,
    label: `Player app — ${list} stage list ${moved ? 'after one move' : "in the GM's order"}, with Use GM's order, at ${width}px`,
    smokeLabels: [],
    reaches: 'beyond',
    query,
    steps: [...reach, ...(moved ? [{ selector: move }] : []), { selector: NOTE, scroll: true }],
    // In the GM's order the button reads as unavailable; after a move it is offered.
    expectSelector: moved
      ? `${RESET}:not([aria-disabled="true"])`
      : `${RESET}[aria-disabled="true"]`,
    ...(position && { position }),
    kinds: ['player', list === 'salvage' ? 'inventory' : list, ...(position ? ['responsive'] : [])],
    sourceMatches: [...SHARED_SOURCES, ...sources],
  });
}

export const CASES = Object.freeze([
  orderCase({
    id: 'player-stage-order-crafting-gms-1280',
  }),
  orderCase({
    id: 'player-stage-order-crafting-gms-1064',
  }),
  orderCase({
    id: 'player-stage-order-crafting-gms-1024',
  }),
  orderCase({
    id: 'player-stage-order-crafting-custom-1280',
  }),
  orderCase({
    id: 'player-stage-order-crafting-custom-1064',
  }),
  orderCase({
    id: 'player-stage-order-crafting-custom-1024',
  }),
  orderCase({
    id: 'player-stage-order-gathering-gms-1280',
  }),
  orderCase({
    id: 'player-stage-order-gathering-gms-1064',
  }),
  orderCase({
    id: 'player-stage-order-gathering-gms-1024',
  }),
  orderCase({
    id: 'player-stage-order-gathering-custom-1280',
  }),
  orderCase({
    id: 'player-stage-order-gathering-custom-1064',
  }),
  orderCase({
    id: 'player-stage-order-gathering-custom-1024',
  }),
  orderCase({
    id: 'player-stage-order-salvage-gms-1280',
  }),
  orderCase({
    id: 'player-stage-order-salvage-gms-1064',
  }),
  orderCase({
    id: 'player-stage-order-salvage-gms-1024',
  }),
  orderCase({
    id: 'player-stage-order-salvage-custom-1280',
  }),
  orderCase({
    id: 'player-stage-order-salvage-custom-1064',
  }),
  orderCase({
    id: 'player-stage-order-salvage-custom-1024',
  }),
]);
