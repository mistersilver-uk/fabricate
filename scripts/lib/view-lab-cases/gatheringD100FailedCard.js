/**
 * The d100 Failure rail's failed-attempt card on Scrape Ridge Moss, at 1280, 1000 and 640, under
 * the `d100-failed-card` lab seeds: its kept Failure set awarded, with half the stamina back and
 * the node kept; nothing awarded because results on failure are off, under full costs; and its
 * events on failure, the wolves certain and named and the storm a chance, only counted. The events
 * card is taller than the stacked rail at 1000 and 640, so those frames scroll on to its note.
 */

import { GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase } from './caseFactories.js';

const MOSS = 'hb-task-ridgemoss';
const RAIL = 'aside.manager-inspector [data-gathering-task-results-rail="d100"]';
const CARD = `${RAIL} [data-gathering-task-failed-card]`;
const NOTE = `${CARD} [data-gathering-task-failed-note]`;
const WIDTHS = Object.freeze([
  [1280, null],
  [1000, { width: 1000, height: 820 }],
  [640, { width: 640, height: 820 }],
]);

/** Each state: its seed and the card's claim. */
const STATES = Object.freeze({
  awarded: {
    seed: 'd100-failed-card',
    claim: `${CARD}:has([data-gathering-task-failed-chip="stamina"]) [data-gathering-task-failed-yields] [data-outcome-yield]`,
  },
  nothing: {
    seed: 'd100-failed-card-off',
    claim: `${CARD} [data-gathering-task-failed-yields] [data-outcome-empty]`,
  },
  events: {
    seed: 'd100-failed-card-events',
    claim: `${CARD}:has([data-gathering-task-failed-event="lab-tie-wolves"]) [data-gathering-task-failed-chance]`,
  },
});

/** The case `id` names it: `manager-gathering-task-d100-failed-card-<state>-<width>`. */
function failedCardCase({ id }) {
  const [, state, width] = /^manager-gathering-task-d100-failed-card-(.+)-(\d+)$/.exec(id);
  const { seed, claim } = STATES[state];
  const [, position] = WIDTHS.find(([at]) => String(at) === width);
  return managerCase({
    id,
    label: `Manager — Gathering task editor, a d100 task’s failed-attempt card, ${state}, at ${width}px`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: seed },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      { selector: `[data-gathering-task-id="${MOSS}"] .fabricate-icon-button[aria-label^="Edit"]` },
      { selector: '[data-gathering-task-tab="failure"]' },
      { selector: CARD, scroll: true },
      ...(state === 'events' && width !== '1280' ? [{ selector: NOTE, scroll: true }] : []),
    ],
    expectView: 'gathering-task-edit',
    expectSelector: claim,
    ...(position && { position }),
    kinds: position ? ['manager', 'environments', 'responsive'] : ['manager', 'environments'],
    sourceMatches: [GATHERING_TASK_EDITOR_PATTERN],
  });
}

export const CASES = Object.freeze([
  failedCardCase({
    id: 'manager-gathering-task-d100-failed-card-awarded-1280',
  }),
  failedCardCase({
    id: 'manager-gathering-task-d100-failed-card-awarded-1000',
  }),
  failedCardCase({
    id: 'manager-gathering-task-d100-failed-card-awarded-640',
  }),
  failedCardCase({
    id: 'manager-gathering-task-d100-failed-card-nothing-1280',
  }),
  failedCardCase({
    id: 'manager-gathering-task-d100-failed-card-nothing-1000',
  }),
  failedCardCase({
    id: 'manager-gathering-task-d100-failed-card-nothing-640',
  }),
  failedCardCase({
    id: 'manager-gathering-task-d100-failed-card-events-1280',
  }),
  failedCardCase({
    id: 'manager-gathering-task-d100-failed-card-events-1000',
  }),
  failedCardCase({
    id: 'manager-gathering-task-d100-failed-card-events-640',
  }),
]);
