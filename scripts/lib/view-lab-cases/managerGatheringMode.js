/**
 * Gathering settings' resolution mode cards, hosted for a system whose gathering slice stores a
 * mode: `gatheringSystemMode` seeds Herbalism's stored mode and check switch. `gatheringNotUpgraded`
 * holds the world below the upgrade, where settings and a task's Results draw the callout instead.
 */

import { GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/gathering-settings\//,
  /^src\/ui\/svelte\/apps\/manager\/(?:gatheringModeOptions\.js|modeCardBadges\.js|ModeChangePanel\.svelte|GatheringEconomyView\.svelte)$/,
  /^src\/ui\/svelte\/stores\/adminGatheringModeActions\.js$/,
  /^src\/systems\/manager\/gatheringModeChange\.js$/,
]);

const SETTINGS = ['Gathering', { selector: '#manager-gathering-nav-settings' }];
const SECTION = '.fabricate-manager [data-gathering-mode-section]';
const OPTION = (mode) => `[data-gathering-mode-option="${mode}"]`;
// The section once no change is staged.
const CLOSED = `${SECTION}:not(:has([data-gathering-mode-change]))`;
const PANEL = (mode) => `${SECTION} [data-gathering-mode-change="${mode}"]`;

/** One frame of the hosted section; a `press`ed mode is staged and scrolled to its buttons, then
 * the `end` steps run. */
function modeCase({ id, seed, label, press = null, end = [], ...rest }) {
  const scroll = press
    ? [{ selector: `${PANEL(press)} [data-mode-change-apply]`, scroll: true }]
    : [];
  return managerCase({
    id,
    label: `Manager — Gathering settings resolution mode: ${label}`,
    // Beyond the smoke: no smoke world stores a system mode yet.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: seed },
    steps: [
      ...SETTINGS,
      ...(press ? [{ selector: `${SECTION} ${OPTION(press)}` }] : []),
      ...scroll,
      ...end,
    ],
    ...(press && { position: Object.freeze({ width: 1280, height: 1000 }) }),
    expectView: 'environments',
    kinds: ['manager', 'environments'],
    sourceMatches: SOURCES,
    ...rest,
  });
}

export const CASES = Object.freeze([
  modeCase({
    id: 'manager-gathering-mode-cards',
    seed: 'd100',
    label: 'the four cards above Limitation mode, d100 roll Current, and the shared callout',
    expectSelector: `${SECTION} ${OPTION('d100')}.is-active [data-radio-card-badge]`,
  }),
  modeCase({
    id: 'manager-gathering-mode-simple-current',
    seed: 'simple',
    label: 'Simple stored and badged Current, its check-off note beneath its head',
    expectSelector: `${SECTION} ${OPTION('simple')}.is-active [data-gathering-mode-simple-note]`,
  }),
  modeCase({
    id: 'manager-gathering-mode-change-routed',
    seed: 'd100',
    press: 'routed',
    label: 'Routed by check staged from d100 roll, tasks named and a run in progress',
    expectSelector: `${PANEL('routed')} [data-mode-change-row="runs"]`,
    expectCenterHit: ['[data-mode-change-keep]', '[data-mode-change-apply]'],
  }),
  modeCase({
    id: 'manager-gathering-mode-change-to-simple',
    seed: 'd100',
    press: 'simple',
    label: 'Simple staged from d100 roll: the check row says the check is turned off',
    expectSelector: `${PANEL('simple')} [data-mode-change-row="check"].is-info`,
  }),
  modeCase({
    id: 'manager-gathering-mode-change-check-off-warning',
    seed: 'routed-check-off',
    press: 'progressive',
    label: 'Progressive staged from Routed by check with the check off: the blocking check row',
    expectSelector: `${PANEL('progressive')} [data-mode-change-row="check"].is-warning`,
  }),
  modeCase({
    id: 'manager-gathering-mode-change-narrow',
    seed: 'd100',
    press: 'routed',
    label: 'the Routed by check change in a 1000x720 window, scrolled to its buttons',
    position: Object.freeze({ width: 1000, height: 720 }),
    expectSelector: `${PANEL('routed')} [data-mode-change-apply]`,
    expectCenterHit: ['[data-mode-change-apply]'],
  }),
  modeCase({
    id: 'manager-gathering-mode-long-system-name',
    seed: 'd100-long',
    press: 'routed',
    label: 'a long system name wrapping in the intro and the confirmation title',
    expectSelector: `${PANEL('routed')} [data-mode-change-row="needs"]`,
  }),
  modeCase({
    id: 'manager-gathering-mode-switched',
    seed: 'd100',
    press: 'routed',
    end: [{ selector: `${PANEL('routed')} [data-mode-change-apply]` }],
    label: 'Switch pressed: Routed by check saved and badged Current, the panel closed',
    expectSelector: `${CLOSED} ${OPTION('routed')}.is-active [data-radio-card-badge]`,
  }),
  modeCase({
    id: 'manager-gathering-mode-kept',
    seed: 'd100',
    press: 'routed',
    end: [{ selector: `${PANEL('routed')} [data-mode-change-keep]` }],
    label: 'Keep pressed: d100 roll still Current, the panel closed',
    expectSelector: `${CLOSED} ${OPTION('d100')}.is-active [data-radio-card-badge]`,
  }),
  managerCase({
    id: 'manager-gathering-mode-task-editor',
    label: 'Manager — Gathering task editor for a system that stores its mode: no mode picker',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: 'd100' },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
      },
    ],
    expectView: 'gathering-task-edit',
    expectSelector:
      '[data-gathering-task-panel="overview"]:not(:has([data-gathering-task-resolution])) [data-gathering-task-core-editor]',
    kinds: ['manager', 'environments'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/gathering-task\/GatheringTaskOverviewTab\.svelte$/,
    ],
  }),
  // Below the 1.38.0 upgrade no slice stores a mode: the GM sees why, never a blank place.
  managerCase({
    id: 'manager-gathering-mode-not-upgraded',
    label: 'Manager — Gathering settings in a world not yet upgraded: the callout, no mode cards',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringNotUpgraded: '1' },
    steps: SETTINGS,
    expectView: 'environments',
    expectSelector: `${SECTION}:not(:has(${OPTION('d100')})) [data-gathering-not-upgraded]`,
    kinds: ['manager', 'environments'],
    sourceMatches: SOURCES,
  }),
  managerCase({
    id: 'manager-gathering-task-results-not-upgraded',
    label: 'Manager — Gathering task Results in a world not yet upgraded: the callout, no editor',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringNotUpgraded: '1' },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      {
        selector:
          '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
      },
      { selector: '[data-gathering-task-tab="results"]' },
    ],
    expectView: 'gathering-task-edit',
    expectSelector:
      '[role="tabpanel"]:not(:has([data-gathering-task-results])) [data-gathering-not-upgraded]',
    kinds: ['manager', 'environments'],
    sourceMatches: [GATHERING_TASK_EDITOR_PATTERN],
  }),
]);
