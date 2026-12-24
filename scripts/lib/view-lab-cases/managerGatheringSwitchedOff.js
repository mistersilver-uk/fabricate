/**
 * Tasks a mode conversion switched off: `gatheringSystemMode` seeds Herbalism's stored mode and
 * switches Cut Icecap Fronds off with a Success group, which Simple can read and, under
 * `d100-waiting`, d100 cannot. `d100-waiting-long` draws the longest names and callout.
 */

import { GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  /^src\/systems\/manager\/gatheringSwitchOff\.js$/,
  /^src\/ui\/svelte\/apps\/manager\/gathering-task\/(?:GatheringTaskStatusCell\.svelte|gatheringSwitchOffCopy\.js)$/,
]);
// Every file under `gathering-task/` selects the editor's frames, so these do too.
const EDITOR_SOURCES = Object.freeze([SOURCES[0], GATHERING_TASK_EDITOR_PATTERN]);

const TASKS = ['Gathering', { selector: '#manager-gathering-nav-tasks' }];
const ICECAP = '[data-gathering-task-id="hb-task-icecap"]';
const EDIT_ICECAP = [
  ...TASKS,
  { selector: `${ICECAP} .fabricate-icon-button[aria-label^="Edit"]` },
];
const SWITCH = '[data-gathering-task-core-editor] [data-gathering-task-field="enabled"]';
const CALLOUT = '[data-gathering-task-switched-off-callout="otherMode"]';
const LONG_CALLOUT = '[data-gathering-task-switched-off-callout="limitedRewards"]';
const NARROW = Object.freeze({ width: 1000, height: 720 });

function switchedOffCase({ id, seed, label, view = 'environments', sources = SOURCES, ...rest }) {
  return managerCase({
    id,
    label: `Manager — ${label}`,
    // Beyond the smoke: no smoke world stores a system mode or a switch-off marker yet.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: seed },
    expectView: view,
    kinds: ['manager', 'environments'],
    sourceMatches: sources,
    ...rest,
  });
}

export const CASES = Object.freeze([
  switchedOffCase({
    id: 'manager-gathering-tasks-browse-switched-off',
    seed: 'd100-waiting',
    label: 'Gathering tasks with one switched off: the notice, its chip and unavailable switch',
    steps: [...TASKS, { selector: `${ICECAP} .manager-gathering-task-identity` }],
    expectSelector:
      '.fabricate-manager:has([data-gathering-tasks-switched-off-notice])' +
      `:has(${ICECAP} [data-gathering-task-switch-waiting])` +
      ' [data-gathering-task-inspector] [data-gathering-task-switched-off]',
  }),
  switchedOffCase({
    id: 'manager-gathering-tasks-browse-switched-off-filtered',
    seed: 'd100-waiting',
    label: 'Gathering tasks after "Show it": only the switched-off task is listed',
    steps: [
      ...TASKS,
      { selector: '[data-gathering-tasks-switched-off-notice] [data-notice-action]' },
    ],
    expectSelector:
      `[data-gathering-tasks-browser]:has(${ICECAP})` +
      ':not(:has([data-gathering-task-id]:not([data-gathering-task-id="hb-task-icecap"])))',
  }),
  switchedOffCase({
    id: 'manager-gathering-tasks-browse-switched-off-narrow',
    seed: 'd100-waiting-long',
    label: 'Gathering tasks at 1000x720 with a long switched-off task name beside its chip',
    steps: [...TASKS, { selector: `${ICECAP} .manager-gathering-task-identity` }],
    position: NARROW,
    expectSelector: `.fabricate-manager ${ICECAP} .manager-recipe-name-row [data-gathering-task-switched-off]`,
  }),
  switchedOffCase({
    id: 'manager-gathering-task-editor-switched-off',
    seed: 'd100-waiting',
    label: 'Gathering task editor for a switched-off task: the callout and the unavailable switch',
    steps: EDIT_ICECAP,
    view: 'gathering-task-edit',
    sources: EDITOR_SOURCES,
    expectSelector: `.fabricate-manager:has(${CALLOUT}) ${SWITCH}.is-disabled`,
  }),
  switchedOffCase({
    id: 'manager-gathering-task-editor-switched-off-ready',
    seed: 'simple',
    label:
      'Gathering task editor for a switched-off task that fits Simple: the switch is available',
    steps: EDIT_ICECAP,
    view: 'gathering-task-edit',
    sources: EDITOR_SOURCES,
    expectSelector: `.fabricate-manager:has(${CALLOUT}) ${SWITCH}:not(.is-disabled)`,
  }),
  switchedOffCase({
    id: 'manager-gathering-task-editor-switched-off-narrow',
    seed: 'd100-waiting-long',
    label: 'Gathering task editor at 1000x720: long names and the longest switched-off callout',
    steps: EDIT_ICECAP,
    view: 'gathering-task-edit',
    sources: EDITOR_SOURCES,
    position: NARROW,
    expectSelector: `.fabricate-manager ${LONG_CALLOUT}`,
  }),
]);
