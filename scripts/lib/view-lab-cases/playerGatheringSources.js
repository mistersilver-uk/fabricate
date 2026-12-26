/**
 * Crafting's Component Sources on the player's Gathering tab: Cut Icecap Fronds consumes a group
 * Brenna cannot pay for and Idrin, a source, can, so the top bar shows the sources, the task is
 * ready and its requirements say what each attempt spends; the sources picker opened there; and a
 * place whose tasks consume nothing, where the bar is not shown; and the fullest header, with
 * stamina, the realm, the conditions and six sources. At 1280 and the narrowest, 1024.
 */

import { playerCase } from './caseFactories.js';

const PLAYER_SIZES = Object.freeze({
  1280: { width: 1280, height: 860 },
  1024: { width: 1024, height: 760 },
});
const DETAIL = '[data-gathering-task-detail]';
const BAR = '.actor-bar-right [data-crafting-sources]';
const OPEN_ICECAP = Object.freeze([
  { selector: '.gathering-env-card[data-environment-id="hb-env-ridge"]' },
  { selector: '.gathering-task-row[data-task-id="hb-task-icecap"] .gathering-task-summary' },
]);
const SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/crafting\/ComponentSourcesBar\.svelte$/,
  /^src\/ui\/svelte\/apps\/gathering\/(?:GatheringView|GatheringTaskRequirements)\.svelte$/,
]);
// The top bar and the store whose state its fullest header draws: stamina, the realm and the sources.
const HEADER_SOURCES = Object.freeze([
  ...SOURCES,
  /^src\/ui\/svelte\/apps\/ActorSelectTopBar\.svelte$/,
  /^src\/ui\/svelte\/stores\/actorBarStore\.svelte\.js$/,
]);

function spendCase({ id, size }) {
  return playerCase({
    id,
    label: `Player app — Cut Icecap Fronds paid by a Component Source at ${size}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { tab: 'gathering', gatheringSystemMode: 'consumed-companion' },
    position: PLAYER_SIZES[size],
    steps: [...OPEN_ICECAP, { selector: `${DETAIL} [data-gathering-consumes]`, scroll: true }],
    expectSelector: `.fabricate-app ${BAR}`,
    expectVisible: `${DETAIL} [data-gathering-consumes]`,
    expectNoHorizontalOverflow: '.fabricate-app-topbar',
    kinds: ['player', 'gathering'],
    sourceMatches: SOURCES,
  });
}

function pickerCase({ id, size }) {
  return playerCase({
    id,
    label: `Player app — Gathering Component Sources picker at ${size}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { tab: 'gathering', gatheringSystemMode: 'consumed-companion' },
    position: PLAYER_SIZES[size],
    steps: [...OPEN_ICECAP, { selector: '[data-crafting-sources-add]' }],
    expectSelector:
      '.fabricate-picker-popover.fabricate-set-picker-popover ' +
      '.manager-travel-popover-options .fabricate-set-picker-option',
    kinds: ['player', 'gathering'],
    sourceMatches: SOURCES,
  });
}

function fullHeaderCase({ id, size }) {
  return playerCase({
    id,
    label: `Player app — Gathering's fullest header at ${size}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { tab: 'gathering', gatheringSystemMode: 'consumed-full-header' },
    position: PLAYER_SIZES[size],
    steps: [...OPEN_ICECAP],
    expectSelector: `.fabricate-app ${BAR}`,
    expectVisible: '.actor-bar-right [data-actor-bar-stamina]',
    expectNoHorizontalOverflow: '.fabricate-app-topbar',
    kinds: ['player', 'gathering'],
    sourceMatches: HEADER_SOURCES,
  });
}

function hiddenCase({ id, size }) {
  return playerCase({
    id,
    label: `Player app — Gathering with no task that consumes, no sources bar, at ${size}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { tab: 'gathering', gatheringSystemMode: 'consumed-empty' },
    position: PLAYER_SIZES[size],
    steps: [...OPEN_ICECAP],
    expectSelector: '.fabricate-app .actor-bar-right:not(:has([data-crafting-sources]))',
    kinds: ['player', 'gathering'],
    sourceMatches: SOURCES,
  });
}

export const CASES = Object.freeze([
  spendCase({
    id: 'player-gathering-sources-spend-1280',
    size: '1280',
  }),
  spendCase({
    id: 'player-gathering-sources-spend-1024',
    size: '1024',
  }),
  pickerCase({
    id: 'player-gathering-sources-picker-1280',
    size: '1280',
  }),
  pickerCase({
    id: 'player-gathering-sources-picker-1024',
    size: '1024',
  }),
  fullHeaderCase({
    id: 'player-gathering-sources-full-header-1280',
    size: '1280',
  }),
  fullHeaderCase({
    id: 'player-gathering-sources-full-header-1024',
    size: '1024',
  }),
  hiddenCase({
    id: 'player-gathering-sources-hidden-1280',
    size: '1280',
  }),
]);
