/**
 * Tasks a mode conversion switched off, and Checks › Gathering under a stored system mode:
 * `gatheringSystemMode` seeds Herbalism's stored mode and switches Cut Icecap Fronds off with a
 * Success group, which Simple can read and, under `d100-waiting`, d100 cannot.
 * `d100-waiting-long` draws the longest names and callout.
 */

import { GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  /^src\/systems\/manager\/gatheringSwitchOff\.js$/,
  /^src\/ui\/svelte\/apps\/manager\/gathering-task\/(?:GatheringTaskStatusCell\.svelte|gatheringSwitchOffCopy\.js)$/,
  /^src\/ui\/svelte\/apps\/manager\/GatheringTaskBrowserRow\.svelte$/,
]);
// Every file under `gathering-task/` selects the editor's frames, so these do too.
const EDITOR_SOURCES = Object.freeze([SOURCES[0], GATHERING_TASK_EDITOR_PATTERN]);
const CHECK_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/checks\/(?:gatheringCheckActivation\.js|CheckModeCallout\.svelte|checkModeCallout\.js)$/,
  /^src\/ui\/svelte\/apps\/manager\/checks\/gathering\//,
]);

const TASKS = ['Gathering', { selector: '#manager-gathering-nav-tasks' }];
const CHECKS = ['Checks', { selector: '#manager-checks-nav-gathering' }];
const BLOCKED = '[data-checks-off] [data-notice-tone="danger"]';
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
    kinds: ['manager', view === 'checks-gathering' ? 'checks' : 'environments'],
    sourceMatches: sources,
    ...rest,
  });
}

export const CASES = Object.freeze([
  switchedOffCase({
    id: 'manager-gathering-tasks-browse-switched-off',
    seed: 'd100-waiting',
    label: 'Gathering tasks with one switched off: the notice, its chip and unavailable switch',
    steps: [...TASKS, { selector: `${ICECAP} .fabricate-list-row-open` }],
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
    steps: [...TASKS, { selector: `${ICECAP} .fabricate-list-row-open` }],
    position: NARROW,
    expectSelector: `.fabricate-manager ${ICECAP} .fabricate-list-row-badges [data-gathering-task-switched-off]`,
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
  switchedOffCase({
    id: 'manager-checks-gathering-simple-off',
    seed: 'simple',
    label:
      'Checks gathering for a Simple system, check off: the off pane, a live switch, the mode link',
    steps: CHECKS,
    view: 'checks-gathering',
    sources: CHECK_SOURCES,
    expectSelector:
      '.fabricate-manager:has([data-checks-off] [data-checks-turn-on])' +
      ':has([data-checks-active-toggle]):not(:has([data-checks-preview-as]))' +
      ' [data-checks-mode-callout="gathering:simple"] [data-checks-mode-open]',
  }),
  switchedOffCase({
    id: 'manager-checks-gathering-off-blocking',
    seed: 'routed-check-off',
    label: 'Checks gathering for a Routed by check system with the check off: no task can start',
    steps: CHECKS,
    view: 'checks-gathering',
    sources: CHECK_SOURCES,
    expectSelector: `.fabricate-manager ${BLOCKED}`,
  }),
  switchedOffCase({
    id: 'manager-checks-gathering-d100-off-blocking',
    seed: 'd100-check-off',
    label: 'Checks gathering for a d100 system whose stored check is off: the live switch, Turn on',
    steps: CHECKS,
    view: 'checks-gathering',
    sources: CHECK_SOURCES,
    expectSelector: `.fabricate-manager:has(${BLOCKED}) [data-checks-active-toggle]`,
  }),
  switchedOffCase({
    id: 'manager-checks-gathering-d100-off-staged-on',
    seed: 'd100-check-off',
    label: 'Checks gathering for a stored-off d100 staged on before Save: the switch stays live',
    steps: [...CHECKS, { selector: '[data-checks-active-toggle]' }],
    view: 'checks-gathering',
    sources: CHECK_SOURCES,
    expectSelector:
      '.fabricate-manager:has([data-gathering-percentile])' +
      ':not(:has([data-checks-active-locked])) [data-checks-active-toggle]',
  }),
  switchedOffCase({
    id: 'manager-checks-gathering-routed-on-needed',
    seed: 'routed-check-on',
    label:
      'Checks gathering for a stored Routed by check system with the check on: the switch hint',
    steps: CHECKS,
    view: 'checks-gathering',
    sources: CHECK_SOURCES,
    expectSelector:
      '.fabricate-manager:not(:has([data-checks-off])) [data-checks-active="gathering"] [data-checks-active-toggle]',
  }),
]);
