/**
 * Two more in-app gathering outcomes, at 1280px: a Progressive attempt whose award steps take the
 * Journal's state chips, and one an event failed, which says so and brought nothing back.
 */

import { OUTCOME, outcomeCase } from './playerGatheringOutcome.js';

const COLUMN = '[data-gathering-task-detail-column]';

const STATES = Object.freeze({
  steps: {
    mode: 'progressive-steps',
    seeded: 'gathering-outcome-steps',
    scrollTo: `${COLUMN} [data-gathering-award-steps]`,
    claim:
      `${COLUMN}:has([data-gathering-outcome="succeeded"]) [data-gathering-award-steps]` +
      ':has([data-gathering-step-state="reached"]):has([data-gathering-step-state="skipped"])',
  },
  'nothing-back': {
    mode: 'progressive-steps',
    seeded: 'gathering-outcome-nothing-back',
    claim: `${OUTCOME('failed')}:has([data-gathering-outcome-events]):not(:has([data-gathering-outcome-awarded]))`,
  },
});

export const CASES = Object.freeze([
  outcomeCase({
    id: 'player-gathering-outcome-steps-1280',
    states: STATES,
  }),
  outcomeCase({
    id: 'player-gathering-outcome-nothing-back-1280',
    states: STATES,
  }),
]);
