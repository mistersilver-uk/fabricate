/**
 * A Simple task's Results at 1280, 1000 and 640 while it holds a Failure set: results on failure
 * on, off (the set kept, awarding nothing), the check off (a notice), a Failure set result whose
 * amount blocks Save, with the Results tab's blocking notice, and several success sets above it;
 * and the Validation tab with results on failure off and with the blocking amount, at 1280 and 640.
 */

import { GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase } from './caseFactories.js';

const FAILURE = '[data-recipe-set-role="failure"]';
const HELD = '[data-gathering-held-failure]';

/** Each state: the lab's `gatheringSystemMode` seed and the claim its frame makes. */
const STATES = Object.freeze({
  'failure-on': {
    seed: 'simple-check-on',
    claim: `[data-gathering-simple-award="failure"] ${FAILURE} [data-recipe-failure-set-note="optional"]`,
  },
  'failure-off': {
    seed: 'simple-failure-off',
    claim: `[data-gathering-simple-award="noFailure"] ${FAILURE} [data-recipe-failure-set-note="policy"]`,
  },
  'check-off': {
    seed: 'simple-check-off',
    scrollTo: HELD,
    claim: `[data-gathering-task-results="straight"] ${HELD}[data-gathering-held-failure="checkOff"]`,
  },
  'failure-broken': {
    seed: 'simple-failure-broken',
    claim: '[data-gathering-task-results-validation]',
  },
  // A Success set paying gold beside its bark, and a Failure set paying copper.
  currency: {
    seed: 'simple-currency',
    claim: `[data-gathering-simple-award="failure"] [data-recipe-set-role="success"] [data-recipe-option-currency]`,
  },
  // An older task's two success sets keep their list, with its held Failure set below.
  'several-sets': {
    seed: 'simple-several-sets',
    claim: `[data-gathering-simple-award="failure"] [data-recipe-section] ~ ${FAILURE}`,
  },
  'failure-off-validation': {
    seed: 'simple-failure-off',
    tab: 'validation',
    claim: '[data-gathering-task-validation-check="failureSetOff"]',
  },
  'failure-broken-validation': {
    seed: 'simple-failure-broken',
    tab: 'validation',
    claim: '[data-gathering-task-validation-check^="result-"]',
  },
});

const POSITIONS = Object.freeze({
  1280: null,
  1000: { width: 1000, height: 720 },
  640: { width: 640, height: 720 },
});

/** The case `id` names it: `manager-gathering-task-simple-<state>-<width>`. */
function simpleCase({ id }) {
  const [, state, width] = /^manager-gathering-task-simple-(.+)-(\d+)$/.exec(id);
  const {
    seed,
    claim,
    tab = 'results',
    scrollTo = tab === 'results' ? FAILURE : claim,
  } = STATES[state];
  const position = POSITIONS[width];
  return managerCase({
    id,
    label: `Manager — Simple gathering task, ${state.replaceAll('-', ' ')} at ${width}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: seed },
    ...(position && { position }),
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      { selector: `[data-gathering-task-tab="${tab}"]` },
      { selector: `[data-gathering-task-panel="${tab}"] ${scrollTo}`, scroll: true },
    ],
    expectView: 'gathering-task-edit',
    expectSelector: `.fabricate-manager ${claim}`,
    kinds: ['manager', 'environments'],
    sourceMatches: [GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN],
  });
}

export const CASES = Object.freeze([
  simpleCase({
    id: 'manager-gathering-task-simple-failure-on-1280',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-failure-on-1000',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-failure-on-640',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-failure-off-1280',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-failure-off-1000',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-failure-off-640',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-check-off-1280',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-check-off-1000',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-check-off-640',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-failure-broken-1280',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-failure-broken-1000',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-failure-broken-640',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-several-sets-1280',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-several-sets-1000',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-several-sets-640',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-failure-off-validation-1280',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-failure-off-validation-640',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-failure-broken-validation-1280',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-failure-broken-validation-640',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-currency-1280',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-currency-1000',
  }),
  simpleCase({
    id: 'manager-gathering-task-simple-currency-640',
  }),
]);
