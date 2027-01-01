/** The player window's Back button: enabled after a tab change, and as an arrow in a narrow shell. */

import { playerCase } from './caseFactories.js';

// Out to Inventory and home again, because the harness holds a case to the tab it opened on.
const BACK_STEPS = [
  { selector: '[data-player-nav-tab="inventory"]' },
  { selector: '[data-player-nav-tab="crafting"]' },
];
const BACK_ENABLED = '.fabricate-app-actor-bar [data-actor-bar-back]:not(:disabled)';
const BACK_SOURCES = [
  /^src\/ui\/svelte\/apps\/FabricateAppRoot\.svelte$/,
  /^src\/ui\/svelte\/apps\/ActorSelectTopBar\.svelte$/,
  /^src\/ui\/svelte\/apps\/ActorBarBackButton\.svelte$/,
  /^src\/ui\/svelte\/stores\/navigationHistory\.svelte\.js$/,
  /^src\/ui\/svelte\/util\/backNavigationInput\.js$/,
];

export const CASES = Object.freeze([
  playerCase({
    id: 'player-back-enabled',
    label: 'Player app — Back enabled after a visit to Inventory',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', switchTabs: '1' },
    steps: BACK_STEPS,
    expectSelector: BACK_ENABLED,
    kinds: ['player'],
    sourceMatches: BACK_SOURCES,
  }),
  playerCase({
    id: 'player-back-narrow',
    label: 'Player app — Back as an arrow in a 700px shell after a visit to Inventory',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'crafting', switchTabs: '1', shellWidth: '700' },
    steps: BACK_STEPS,
    expectSelector: BACK_ENABLED,
    kinds: ['player', 'responsive'],
    sourceMatches: BACK_SOURCES,
  }),
]);
