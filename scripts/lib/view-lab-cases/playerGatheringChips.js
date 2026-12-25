/**
 * The player's Gathering tab in states its main case file does not seed. Every danger tone and the
 * event inspector's criteria chips: `gatheringSystemMode=event-conditions` gives Old Karrun Mine's
 * events weather, time of day and biome criteria and danger tags above Safe, and each environment
 * a stored risk. A blocked blind place: `d100-blind-blocked` empties Shadow Thicket's undiscovered tasks.
 */

import { PLAYER_DETAIL_HEADER } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

export const CASES = Object.freeze([
  playerCase({
    id: 'player-gathering-event-conditions',
    label: 'Player app — Gathering event inspector with its criteria and danger chips',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'gathering', gatheringSystemMode: 'event-conditions' },
    steps: [
      { selector: '.gathering-env-card[data-environment-id="sm-env-mine"]' },
      { selector: '[data-gathering-detail-tab="events"]' },
    ],
    expectSelector: '[data-gathering-event-detail] [data-gathering-event-match="weather"]',
    kinds: ['player', 'gathering'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/gathering\//, PLAYER_DETAIL_HEADER],
  }),
  playerCase({
    id: 'player-gathering-blind-blocked',
    label: 'Player app — Gathering blind place that cannot be attempted',
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'gathering', gatheringSystemMode: 'd100-blind-blocked' },
    // Its one generic Attempt is disabled, and the place names only the generic reason.
    steps: [{ selector: '.gathering-env-card[data-environment-id="hb-env-thicket"]' }],
    expectSelector: '[data-gathering-blind-attempt-reason]',
    kinds: ['player', 'gathering'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/gathering\//, PLAYER_DETAIL_HEADER],
  }),
]);
