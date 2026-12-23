/**
 * Gathering settings' resolution mode cards, hosted for a system whose gathering slice stores a
 * mode: `gatheringSystemMode` seeds Herbalism's stored mode and check switch.
 */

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
const PANEL = (mode) => `${SECTION} [data-gathering-mode-change="${mode}"]`;

/** One frame of the hosted section; a `press`ed mode is staged and scrolled to its buttons. */
function modeCase({ id, seed, label, press = null, ...rest }) {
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
]);
