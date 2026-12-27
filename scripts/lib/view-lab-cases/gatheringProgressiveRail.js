/**
 * A Progressive task's rail on its Award steps tab: Scrape Ridge Moss's four steps rolled for the
 * lab gatherer, the ladder with each step's state and the cut, at 1280, 1000 and 640; then at 1280
 * only, the steps before a roll, the highest-only and partial award cards rolled, the rolled rail
 * scrolled to its foot (the cut, the Not reached rows and the note), and the step list scrolled to
 * its foot with its Result adder. An attempt an event failed is
 * modelled in tests only: the sandbox rolls no event.
 */

import { GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase } from './caseFactories.js';

const MOSS = 'hb-task-ridgemoss';
const RAIL = 'aside.manager-inspector [data-gathering-task-results-rail="progressive"]';
const WIDTHS = Object.freeze([
  [1280, null],
  [1000, { width: 1000, height: 820 }],
  [640, { width: 640, height: 820 }],
]);
const SOURCES = [
  GATHERING_TASK_EDITOR_PATTERN,
  /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringInspectorRail\.svelte$/,
  /^src\/systems\/gatheringSandboxAttempt\.js$/,
  /^src\/utils\/(complicationPlan|progressiveStageThresholds)\.js$/,
];
const ROLL = { selector: `${RAIL} [data-gathering-task-try-roll]` };
const SHOW_RESULT = { selector: `${RAIL} [data-gathering-task-try]`, scroll: true };

/** Scrape Ridge Moss's Award steps tab under `seed`, with `extraSteps` in its rail. */
function railCase({ id, label, seed, extraSteps, expectSelector, position = null }) {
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
      { selector: '[data-gathering-task-tab="results"]' },
      ...extraSteps,
    ],
    expectView: 'gathering-task-edit',
    expectSelector,
    ...(position && { position }),
    kinds: position ? ['manager', 'environments', 'responsive'] : ['manager', 'environments'],
    sourceMatches: SOURCES,
  });
}

const layoutCases = WIDTHS.map(([width, position]) =>
  railCase({
    id: `manager-gathering-task-progressive-rail-${width}`,
    label: `a Progressive task’s rail, rolled, at ${width}px`,
    seed: 'progressive-ladder',
    extraSteps: [ROLL, SHOW_RESULT],
    expectSelector: `${RAIL} [data-gathering-task-ladder-cut]`,
    position,
  })
);

const NOTE = '[data-gathering-task-ladder-note]';
const ADDER = '[data-gathering-task-panel="results"] .fabricate-set-card-adder';

export const CASES = Object.freeze([
  ...layoutCases,
  railCase({
    id: 'manager-gathering-task-progressive-rail-unrolled',
    label: 'a Progressive task’s rail before a roll',
    seed: 'progressive-ladder',
    extraSteps: [],
    expectSelector: `${RAIL} [data-gathering-task-ladder-threshold]`,
  }),
  railCase({
    id: 'manager-gathering-task-progressive-rail-highest',
    label: 'a Progressive task’s rail, rolled, under the highest step only',
    seed: 'progressive-ladder-highest',
    extraSteps: [ROLL, SHOW_RESULT],
    expectSelector: `${RAIL} [data-gathering-task-ladder-cut]`,
  }),
  railCase({
    id: 'manager-gathering-task-progressive-rail-partial',
    label: 'a Progressive task’s rail, rolled, under a partial award',
    seed: 'progressive-ladder-partial',
    extraSteps: [ROLL, SHOW_RESULT],
    expectSelector: `${RAIL} [data-gathering-task-ladder-cut]`,
  }),
  railCase({
    id: 'manager-gathering-task-progressive-rail-foot',
    label: 'a Progressive task’s rail, rolled, scrolled to its foot',
    seed: 'progressive-ladder',
    extraSteps: [ROLL, { selector: `${RAIL} ${NOTE}`, scroll: true }],
    expectSelector: `${RAIL} ${NOTE}`,
  }),
  railCase({
    id: 'manager-gathering-task-progressive-rail-adder',
    label: 'a Progressive task’s step list scrolled to its Result adder',
    seed: 'progressive-ladder',
    extraSteps: [{ selector: ADDER, scroll: true }],
    expectSelector: ADDER,
  }),
]);
