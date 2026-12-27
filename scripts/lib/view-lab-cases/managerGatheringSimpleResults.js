/**
 * A Simple task's Results at 1280, 1000 and 640 while it holds a Failure set: results on failure
 * on, off (the set kept, awarding nothing), the check off, and a Failure set result whose amount
 * blocks Save, with the Results tab's blocking notice.
 */

import { GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase } from './caseFactories.js';

const FAILURE = '[data-recipe-set-role="failure"]';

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
    claim:
      '[data-gathering-task-results="straight"] [data-recipe-result-set-id="lab-gathering-failure"]',
  },
  'failure-broken': {
    seed: 'simple-failure-broken',
    claim: '[data-gathering-task-results-validation]',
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
  const { seed, claim } = STATES[state];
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
      { selector: '[data-gathering-task-tab="results"]' },
      {
        selector: `[data-gathering-task-panel="results"] ${FAILURE}, [data-recipe-result-set-id="lab-gathering-failure"]`,
        scroll: true,
      },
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
]);
