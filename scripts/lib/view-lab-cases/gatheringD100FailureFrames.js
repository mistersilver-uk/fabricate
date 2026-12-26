/**
 * The d100 Failure set where the GM edits and reads it, under the `d100-failure-set` lab seeds:
 * Scrape Ridge Moss's Results tab drawing its Failure slot below the drop rules at 1280, 1000 and
 * 640, its Validation tab at 640 and with results on failure off, and Checks › Gathering On failure
 * at 1000 and 640.
 */

import { GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase } from './caseFactories.js';

const ON = 'd100-failure-set';
const OFF = 'd100-failure-set-off';
const MOSS = 'hb-task-ridgemoss';
const SLOT = '[data-gathering-task-results="d100-failure"] [data-recipe-set-role="failure"]';
const WIDTHS = Object.freeze([
  [1280, null],
  [1000, { width: 1000, height: 820 }],
  [640, { width: 640, height: 820 }],
]);
const kindsAt = (position, kinds) => (position ? [...kinds, 'responsive'] : kinds);

/** Scrape Ridge Moss's editor under `seed`, on `tab`. */
function mossEditor({ id, label, seed, tab, expectSelector, scrollTo, position }) {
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
    ],
    expectView: 'gathering-task-edit',
    expectSelector,
    ...(position && { position }),
    kinds: kindsAt(position, ['manager', 'environments']),
    sourceMatches: [GATHERING_TASK_EDITOR_PATTERN],
  });
}

const resultsCases = WIDTHS.map(([width, position]) =>
  mossEditor({
    id: `manager-gathering-task-editor-d100-failure-slot-${width}`,
    label: `a d100 task’s Failure set below its drop rules at ${width}px`,
    seed: ON,
    tab: 'results',
    expectSelector: `[data-gathering-task-panel="results"] ${SLOT}`,
    scrollTo: SLOT,
    position,
  })
);

const onFailureCases = WIDTHS.slice(1).map(([width, position]) =>
  managerCase({
    id: `manager-checks-gathering-d100-on-failure-${width}`,
    label: `Manager — Checks gathering, On failure: d100 callout and results on failure at ${width}px`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: ON },
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-gathering' },
      { selector: '#checks-section-on-failure' },
      { selector: '[data-gathering-failure-result="d100"]', scroll: true },
    ],
    expectView: 'checks-gathering',
    expectSelector:
      '[data-gathering-percentile-callout="on-failure"] ~ [data-gathering-failure-result="d100"]',
    position,
    kinds: ['manager', 'checks', 'responsive'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/checks\/gathering\//],
  })
);

export const CASES = Object.freeze([
  ...resultsCases,
  mossEditor({
    id: 'manager-gathering-task-editor-d100-failure-set-640',
    label: 'a d100 task’s kept Failure set on Validation at 640px',
    seed: ON,
    tab: 'validation',
    expectSelector: '[data-gathering-task-validation-check="failureSet"]',
    position: { width: 640, height: 820 },
  }),
  mossEditor({
    id: 'manager-gathering-task-editor-d100-failure-set-off',
    label: 'a d100 task’s Failure set on Validation while results on failure are off',
    seed: OFF,
    tab: 'validation',
    expectSelector: '[data-gathering-task-validation-check="failureSetOff"]',
  }),
  ...onFailureCases,
]);
