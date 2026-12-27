/**
 * A d100 task's Failure tab: Scrape Ridge Moss under a natural 1, at 1280, 1000 and 640, at its
 * top with the callout and the Failure set, and scrolled to its events on failure, one always
 * happening and one a signed chance; with results on failure off and no set held; with a
 * chance tie's shift dragged below zero; with Add event off and its reason; on a system only events
 * fail; on one that cannot fail, its failure data held on Drops and warned in Validation; and
 * with a kept set while results on failure are off, with one paying a currency, and with a held
 * one whose currency stops every attempt. Then the d100 rail: Drops before a roll, after one that
 * grants a hit and leaves one unkept, after a failed one, and Failure's reading of a failure.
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
// ChanceSlider is a broad signal, so every render-file case already reaches it.
const SOURCES = [GATHERING_TASK_EDITOR_PATTERN];

/** Scrape Ridge Moss's Failure tab under `seed`, scrolled to `scrollTo` when given. */
function failureTab({
  id,
  label,
  seed,
  expectSelector,
  scrollTo,
  position,
  extraSteps = [],
  tab = 'failure',
  sources = SOURCES,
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
      { selector: `[data-gathering-task-tab="${tab}"]` },
      ...(scrollTo ? [{ selector: scrollTo, scroll: true }] : []),
      ...extraSteps,
    ],
    expectView: 'gathering-task-edit',
    expectSelector,
    ...(position && { position }),
    kinds: position ? ['manager', 'environments', 'responsive'] : ['manager', 'environments'],
    sourceMatches: sources,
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

const EDGE_WIDTHS = [WIDTHS[0], WIDTHS[2]];
const REASON = `${EVENTS} [data-gathering-failure-add-reason]`;

// Add event off, and why: every event tied, or none in the system.
const reasonCases = EDGE_WIDTHS.flatMap(([width, position]) =>
  [
    ['all-tied', 'd100-failure-events', 'every event already tied'],
    ['no-events', 'd100-failure-no-events', 'a system with no events'],
  ].map(([name, seed, what]) =>
    failureTab({
      id: `manager-gathering-task-editor-d100-failure-add-${name}-${width}`,
      label: `a d100 task’s Add event off over ${what} at ${width}px`,
      seed,
      expectSelector: REASON,
      scrollTo: REASON,
      position,
    })
  )
);

// A kept Failure set on the Failure tab while results on failure are off.
const setOffCases = EDGE_WIDTHS.map(([width, position]) =>
  failureTab({
    id: `manager-gathering-task-editor-d100-failure-tab-set-off-${width}`,
    label: `a d100 task’s kept Failure set on its Failure tab with results on failure off at ${width}px`,
    seed: 'd100-failure-set-off',
    expectSelector: `${PANEL} [data-gathering-task-results="d100-failure"]`,
    position,
  })
);

// A system only events fail, and one that cannot fail, at both edges.
const routeCases = EDGE_WIDTHS.flatMap(([width, position]) => [
  failureTab({
    id: `manager-gathering-task-editor-d100-failure-events-only-${width}`,
    label: `a d100 task’s Failure tab on a system only events fail at ${width}px`,
    seed: 'd100-failure-events-only',
    expectSelector: `${PANEL} [data-gathering-task-failure-events="unread"]`,
    scrollTo: EVENTS,
    position,
  }),
  failureTab({
    id: `manager-gathering-task-editor-d100-failure-held-${width}`,
    label: `a d100 task’s failure data held on Drops when nothing fails at ${width}px`,
    seed: 'd100-failure-held',
    tab: 'results',
    expectSelector:
      '[data-gathering-task-panel="results"] [data-gathering-held-failure="cannotFail"]',
    position,
  }),
  failureTab({
    id: `manager-gathering-task-editor-d100-failure-unread-validation-${width}`,
    label: `a d100 task’s never-read failure data on Validation at ${width}px`,
    seed: 'd100-failure-held',
    tab: 'validation',
    expectSelector: '[data-gathering-task-validation-check="failureUnread"]',
    position,
  }),
]);

const RAIL = 'aside.manager-inspector [data-gathering-task-results-rail="d100"]';
const RAIL_SOURCES = [
  ...SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/environment\/GatheringInspectorRail\.svelte$/,
  /^src\/systems\/gatheringSandboxAttempt\.js$/,
];
const ROLL = { selector: `${RAIL} [data-gathering-task-try-roll]` };
const SHOW_RESULT = { selector: `${RAIL} [data-gathering-task-try]`, scroll: true };
/** Each rail state: its seed, tab, steps after the tab and claim. */
const RAIL_STATES = {
  unrolled: ['d100-try', 'results', [], `${RAIL} [data-gathering-task-chances]`],
  rolled: [
    'd100-try',
    'results',
    [ROLL, SHOW_RESULT],
    `${RAIL} [data-gathering-task-try-rule="unkept"]`,
  ],
  failed: [
    'd100-try-fail',
    'results',
    [ROLL, SHOW_RESULT],
    `${RAIL} [data-gathering-task-try-chip="failed"]`,
  ],
  failure: ['d100-try', 'failure', [], `${RAIL} [data-gathering-task-failure-tie="lab-tie-storm"]`],
};
const railCases = Object.entries(RAIL_STATES).flatMap(([state, [seed, tab, extraSteps, claim]]) =>
  (state === 'failed' ? EDGE_WIDTHS : WIDTHS).map(([width, position]) =>
    failureTab({
      id: `manager-gathering-task-d100-rail-${state}-${width}`,
      label: `a d100 task’s rail, ${state}, at ${width}px`,
      seed,
      tab,
      extraSteps,
      expectSelector: claim,
      position,
      sources: RAIL_SOURCES,
    })
  )
);

// A rule's whole name in a 640px dock: it wraps beside its chance, its verdict under it.
const longNameCase = failureTab({
  id: 'manager-gathering-task-d100-rail-long-640',
  label: 'a d100 task’s rail, rolled, with a long rule name, at 640px',
  seed: 'd100-try-long',
  tab: 'results',
  extraSteps: [ROLL, SHOW_RESULT],
  expectSelector: `${RAIL} [data-gathering-task-chance="lab-ridgemoss-rare:1"] [data-gathering-task-try-verdict]`,
  position: WIDTHS.at(-1)[1],
  sources: RAIL_SOURCES,
});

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
  ...reasonCases,
  ...routeCases,
  ...setOffCases,
  failureTab({
    id: 'manager-gathering-task-editor-d100-failure-currency',
    label: 'a d100 task’s Failure set paying copper beside its herbs',
    seed: 'd100-failure-currency',
    expectSelector: `${PANEL} [data-gathering-task-results="d100-failure"] [data-recipe-currency-amount]`,
  }),
  failureTab({
    id: 'manager-gathering-task-editor-d100-failure-held-blocks',
    label: 'a d100 task’s held Failure set stopping every attempt when nothing fails',
    seed: 'd100-failure-held-blocks',
    tab: 'results',
    expectSelector: '[data-gathering-held-failure-blocks="currencyOff"]',
  }),
  ...railCases,
  longNameCase,
]);
