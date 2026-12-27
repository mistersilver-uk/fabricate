/**
 * A d100 task's Failure tab: Scrape Ridge Moss under a natural 1, at 1280, 1000 and 640, at its
 * top with the callout and the Failure set, and scrolled to its events on failure, one always
 * happening and one a signed chance; with results on failure off and no set held; and with a
 * chance tie's shift dragged below zero.
 */

import { GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase } from './caseFactories.js';

const MOSS = 'hb-task-ridgemoss';
const PANEL = '[data-gathering-task-panel="failure"]';
const EVENTS = '[data-gathering-task-failure-events]';
const WIDTHS = Object.freeze([
  [1280, null],
  [1000, { width: 1000, height: 820 }],
  [640, { width: 640, height: 820 }],
]);
const SOURCES = [
  GATHERING_TASK_EDITOR_PATTERN,
  /^src\/ui\/svelte\/components\/ChanceSlider\.svelte$/,
];

/** Scrape Ridge Moss's Failure tab under `seed`, scrolled to `scrollTo` when given. */
function failureTab({ id, label, seed, expectSelector, scrollTo, position, extraSteps = [] }) {
  return managerCase({
    id,
    label: `Manager — Gathering task editor, ${label}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: seed },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      { selector: `[data-gathering-task-id="${MOSS}"] .fabricate-icon-button[aria-label^="Edit"]` },
      { selector: '[data-gathering-task-tab="failure"]' },
      ...(scrollTo ? [{ selector: scrollTo, scroll: true }] : []),
      ...extraSteps,
    ],
    expectView: 'gathering-task-edit',
    expectSelector,
    ...(position && { position }),
    kinds: position ? ['manager', 'environments', 'responsive'] : ['manager', 'environments'],
    sourceMatches: SOURCES,
  });
}

const topCases = WIDTHS.map(([width, position]) =>
  failureTab({
    id: `manager-gathering-task-editor-d100-failure-tab-${width}`,
    label: `a d100 task’s Failure tab at its top at ${width}px`,
    seed: 'd100-failure-events',
    expectSelector: `${PANEL} [data-gathering-failure-routes="natural1"]`,
    position,
  })
);

const eventCases = WIDTHS.map(([width, position]) =>
  failureTab({
    id: `manager-gathering-task-editor-d100-failure-events-${width}`,
    label: `a d100 task’s events on failure at ${width}px`,
    seed: 'd100-failure-events',
    expectSelector: `${PANEL} ${EVENTS} [data-gathering-failure-event-value="lab-tie-storm"]`,
    scrollTo: EVENTS,
    position,
  })
);

export const CASES = Object.freeze([
  ...topCases,
  ...eventCases,
  failureTab({
    id: 'manager-gathering-task-editor-d100-failure-tab-off',
    label: 'a d100 task’s Failure tab with results on failure off and no Failure set',
    seed: 'd100-failure-none',
    expectSelector: `${PANEL} [data-gathering-task-results="d100-failure"]`,
  }),
  failureTab({
    id: 'manager-gathering-task-editor-d100-failure-events-negative',
    label: 'a d100 task’s chance tie shifted below zero',
    seed: 'd100-failure-events',
    scrollTo: EVENTS,
    extraSteps: [{ selector: '[data-gathering-failure-event-value="lab-tie-storm"]', fill: '-40' }],
    expectSelector: `${EVENTS} [data-chance-slider-signed]`,
  }),
]);
