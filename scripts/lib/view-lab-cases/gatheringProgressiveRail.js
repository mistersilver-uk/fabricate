/**
 * A Progressive task's rail on its Award steps tab: Scrape Ridge Moss's four steps rolled for the
 * lab gatherer, the ladder with each step's state and the cut, at 1280, 1000 and 640; then at 1280
 * only, the steps before a roll, the highest-only and partial award cards rolled, the rolled rail
 * scrolled to its foot (the cut, the Not reached rows and the note), and the step list scrolled to
 * its foot with its Result adder. An attempt an event failed is
 * modelled in tests only: the sandbox rolls no event.
 *
 * The tab's own column, Award steps, before a roll: its heading, award sentence, re-ordering
 * switch and steps with their "Reached at", at 1280, 1000 and 640; then at 1280 only, under the
 * highest-only and partial award cards, with re-ordering switched off, with no step, with a
 * step whose component has no DC, and with a second success set kept from another mode; and at
 * 640 the tab's top, its callout, heading, intro and switch.
 */

import { GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase } from './caseFactories.js';

const MOSS = 'hb-task-ridgemoss';
const RAIL = 'aside.manager-inspector [data-gathering-task-results-rail="progressive"]';
const WIDTHS = Object.freeze([
  { width: 1280, position: null },
  { width: 1000, position: { width: 1000, height: 820 } },
  { width: 640, position: { width: 640, height: 820 } },
]);
const SOURCES = [
  GATHERING_TASK_EDITOR_PATTERN,
  /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringInspectorRail\.svelte$/,
  /^src\/systems\/gatheringSandboxAttempt\.js$/,
  /^src\/utils\/(complicationPlan|progressiveStageThresholds)\.js$/,
];
const STEPS_SOURCES = [
  ...SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/ProgressiveStageList\.svelte$/,
];
const ROLL = { selector: `${RAIL} [data-gathering-task-try-roll]` };
const SHOW_RESULT = { selector: `${RAIL} [data-gathering-task-try]`, scroll: true };

/** Scrape Ridge Moss's Award steps tab under `seed`, with `extraSteps` in its rail. */
function railCase({
  id,
  label,
  seed,
  extraSteps,
  expectSelector,
  position = null,
  sourceMatches = SOURCES,
}) {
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
    sourceMatches,
  });
}

const layoutCases = WIDTHS.map(({ width, position }) =>
  railCase({
    id: `manager-gathering-task-progressive-rail-${width}`,
    label: `a Progressive task’s rail, rolled, at ${width}px`,
    seed: 'progressive-ladder',
    extraSteps: [ROLL, SHOW_RESULT],
    expectSelector: `${RAIL} [data-gathering-task-ladder-cut]`,
    position,
  })
);

const STEPS = '.fabricate-manager [data-gathering-task-award-steps]';
const REACHED = `${STEPS} [data-progressive-stage-threshold="reached"]`;

/** The Award steps column under `seed`, scrolled to `scrollTo` (its head), awaiting `expect`. */
const stepsCase = ({
  id,
  label,
  seed,
  expect = REACHED,
  position = null,
  scrollTo = `${STEPS} .manager-recipe-tab-title`,
}) =>
  railCase({
    id,
    label: `a Progressive task’s Award steps, ${label}`,
    seed,
    extraSteps: [{ selector: scrollTo, scroll: true }],
    expectSelector: expect,
    position,
    sourceMatches: STEPS_SOURCES,
  });

const stepsLayoutCases = WIDTHS.map(({ width, position }) =>
  stepsCase({
    id: `manager-gathering-task-award-steps-${width}`,
    label: `at ${width}px`,
    seed: 'progressive-ladder',
    position,
    // At 640 the stacked rail leaves the editor a short pane, so it opens on the first step.
    ...(width === 640 && { scrollTo: REACHED }),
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
  ...stepsLayoutCases,
  stepsCase({
    id: 'manager-gathering-task-award-steps-highest',
    label: 'under the highest step only, must beat',
    seed: 'progressive-ladder-highest',
  }),
  stepsCase({
    id: 'manager-gathering-task-award-steps-partial',
    label: 'under a partial award',
    seed: 'progressive-ladder-partial',
  }),
  stepsCase({
    id: 'manager-gathering-task-award-steps-reorder-off',
    label: 'with player re-ordering switched off',
    seed: 'progressive-ladder-reorder-off',
    expect: `${STEPS} [data-recipe-section="allow-player-result-reorder"].is-off`,
  }),
  stepsCase({
    id: 'manager-gathering-task-award-steps-empty',
    label: 'with no step',
    seed: 'progressive-ladder-empty',
    expect: `${STEPS} [data-gathering-task-award-empty]`,
  }),
  stepsCase({
    id: 'manager-gathering-task-award-steps-640-top',
    label: 'its top at 640px',
    seed: 'progressive-ladder',
    position: { width: 640, height: 820 },
    expect: `${STEPS} [data-recipe-section="allow-player-result-reorder"]`,
    // The stacked rail leaves a short pane, so it is scrolled to the switch under the intro.
    scrollTo: `${STEPS} [data-recipe-section="allow-player-result-reorder"]`,
  }),
  stepsCase({
    id: 'manager-gathering-task-award-steps-several',
    label: 'with a second success set kept from another mode',
    seed: 'progressive-ladder-several',
    expect: `${STEPS} [data-recipe-result-set-id]`,
  }),
  stepsCase({
    id: 'manager-gathering-task-award-steps-no-dc',
    label: 'with a step whose component has no DC',
    seed: 'progressive-ladder-no-dc',
    expect: `${STEPS} [data-progressive-stage-threshold="danger"]`,
    scrollTo: `${STEPS} [data-progressive-stage-threshold="danger"]`,
  }),
]);
