/**
 * A gathering result set holding a choice group, in the task editor at 1280, 1000 and 640: Tend
 * the Slow Bloom's Simple Success set with the player choosing any one, the player choosing up to
 * two, with "How players see it" scrolled into view, and a rolled draw of 1d3 with replacement; the first set of Forage for Herbs under Routed;
 * and Scrape Ridge Moss's d100 Failure set with its rail's reading. Then, at 1280 and 640, a
 * Progressive task's award steps, which offer no `or…`; the Validation tab refusing an all-of
 * alternative by the one rule; and the task library's inspector, whose set row carries "Choice".
 */

import { GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  GATHERING_ROUTE_MODEL_PATTERN,
  GATHERING_TASK_EDITOR_PATTERN,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/Recipe(?:ResultGroupCard|ResultsSection)\.svelte$/,
  /^src\/systems\/gatheringResultGroups\.js$/,
]);
const BOX = '.fabricate-choice-group [data-recipe-result-member]';
const RAIL = 'aside.manager-inspector';

/** Each state: the lab seed, the task, the tab, what it scrolls to and the claim its frame makes. */
const STATES = Object.freeze({
  'simple-results-choice-anyone': {
    seed: 'choice-simple-anyone',
    claim: `[data-gathering-task-results="simple"] [data-recipe-set-role="success"] ${BOX}`,
  },
  'simple-results-choice-upto-player': {
    seed: 'choice-simple-upto-player',
    claim: `[data-gathering-task-results="simple"] [data-recipe-set-role="success"] ${BOX}`,
    // Simple's Results tab goes full width; its "How players see it" is Overview's rail.
    railTab: 'overview',
    rail: `[data-gathering-task-player-preview] [data-gathering-task-preview-card]`,
  },
  'simple-results-choice-draw-rolled-replacement': {
    seed: 'choice-simple-draw-rolled',
    claim: `[data-gathering-task-results="simple"] [data-recipe-set-role="success"] ${BOX}`,
  },
  'routed-results-choice': {
    seed: 'choice-routed',
    task: 'hb-task-forage',
    claim: `[data-gathering-task-results] ${BOX}`,
  },
  'd100-failure-choice': {
    seed: 'choice-d100-failure',
    task: 'hb-task-ridgemoss',
    tab: 'failure',
    claim: `[data-gathering-task-results="d100-failure"] ${BOX}`,
    rail: `${RAIL} [data-gathering-task-failure-fact="awards"]`,
  },
});

const POSITIONS = Object.freeze({
  1280: null,
  1000: { width: 1000, height: 720 },
  640: { width: 640, height: 720 },
});

const openTask = (task) => [
  'Gathering',
  { selector: '#manager-gathering-nav-tasks' },
  { selector: `[data-gathering-task-id="${task}"] .fabricate-icon-button[aria-label^="Edit"]` },
];

/** One editor case: `seed`, `task` on `tab`, scrolled to `scrollTo`, awaiting `claim`. */
function editorCase({
  id,
  label,
  seed,
  task = 'hb-task-slowbloom',
  tab = 'results',
  scrollTo,
  claim,
  width,
}) {
  const position = POSITIONS[width];
  return managerCase({
    id,
    label: `Manager — Gathering task editor, ${label}, at ${width}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: seed },
    ...(position && { position }),
    steps: [
      ...openTask(task),
      { selector: `[data-gathering-task-tab="${tab}"]` },
      { selector: scrollTo ?? claim, scroll: true },
    ],
    expectView: 'gathering-task-edit',
    expectSelector: `.fabricate-manager ${claim}`,
    kinds: position ? ['manager', 'environments', 'responsive'] : ['manager', 'environments'],
    sourceMatches: SOURCES,
  });
}

const groupCases = Object.entries(STATES).flatMap(([state, entry]) =>
  Object.keys(POSITIONS).flatMap((width) => [
    editorCase({
      id: `manager-gathering-task-${state}-${width}`,
      label: state.replaceAll('-', ' '),
      width,
      ...entry,
    }),
    ...(entry.rail && width !== '1000'
      ? [
          editorCase({
            id: `manager-gathering-task-${state}-rail-${width}`,
            label: `${state.replaceAll('-', ' ')}, its rail`,
            width,
            ...entry,
            tab: entry.railTab ?? entry.tab,
            claim: entry.rail,
          }),
        ]
      : []),
  ])
);

const EDGE = ['1280', '640'];

const progressiveCases = EDGE.map((width) =>
  editorCase({
    id: `manager-gathering-task-progressive-no-or-${width}`,
    label: 'a Progressive task’s award steps, which offer no or…',
    seed: 'progressive-ladder',
    task: 'hb-task-ridgemoss',
    claim:
      '[data-gathering-task-award-steps]:not(:has(.manager-recipe-or-trigger)) [data-recipe-result-row]',
    width,
  })
);

const validationCases = EDGE.map((width) =>
  editorCase({
    id: `manager-gathering-task-simple-results-choice-all-of-validation-${width}`,
    label: 'a choice holding an all-of alternative, refused on Validation',
    seed: 'choice-simple-all-of',
    tab: 'validation',
    claim:
      '[data-gathering-task-panel="validation"] [data-gathering-task-validation-check^="result-"]',
    width,
  })
);

export const CASES = Object.freeze([
  ...groupCases,
  ...progressiveCases,
  ...validationCases,
  managerCase({
    id: 'manager-gathering-composition-choice-chip',
    label: 'Manager — Gathering tasks browse, a Simple task whose Success set holds a choice',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: 'choice-simple-anyone' },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      { selector: '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-list-row-open' },
    ],
    expectView: 'environments',
    expectSelector:
      '.fabricate-manager [data-gathering-task-inspector] [data-gathering-task-choice]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/environment\/(?:(?:GatheringTaskBrowseInspector|GatheringInspectorRail)\.svelte|gatheringTaskInspectorModel\.js)$/,
    ],
  }),
]);
