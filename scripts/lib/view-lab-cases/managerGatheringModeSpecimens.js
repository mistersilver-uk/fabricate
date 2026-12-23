/** Gathering settings' mode section, mounted by its specimen fixture until a screen hosts it. */

import { managerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/gathering-settings\//,
  /^src\/ui\/svelte\/apps\/manager\/(?:gatheringModeOptions\.js|modeCardBadges\.js|ModeChangePanel\.svelte)$/,
]);

const GROUND = (state) => `[data-lab-gathering-mode="${state}"]`;
const OPTION = (mode) => `[data-gathering-mode-option="${mode}"]`;
const PANEL = (mode) => `[data-gathering-mode-change="${mode}"]`;
const [WIDE, TALL] = [
  { width: 820, height: 760 },
  { width: 820, height: 1000 },
];

/** One specimen frame of the section in `state`, claimed by `expectSelector`. */
function modeCase({ id, state, label, position = WIDE, ...rest }) {
  return managerCase({
    id,
    label: `Specimen, not yet hosted by a screen — Gathering resolution mode: ${label}`,
    // Beyond the smoke: no settings screen mounts the section yet.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'gathering-resolution-mode', modeState: state },
    steps: [],
    position,
    kinds: ['manager', 'specimen'],
    sourceMatches: SOURCES,
    ...rest,
  });
}

export const CASES = Object.freeze([
  modeCase({
    id: 'manager-gathering-mode-cards',
    state: 'd100-current',
    label:
      'the four mode cards in two tracks, d100 roll chosen and badged Current, each with its Changes line, Simple with its check-off note, and the Shared by every mode callout beneath',
    expectSelector: `${GROUND('d100-current')} ${OPTION('d100')}.is-active [data-radio-card-badge]`,
  }),
  modeCase({
    id: 'manager-gathering-mode-simple-current',
    state: 'simple-current',
    label: 'Simple chosen and badged Current, its check-off note beneath its head',
    expectSelector: `${GROUND('simple-current')} ${OPTION('simple')}.is-active [data-gathering-mode-simple-note]`,
  }),
  modeCase({
    id: 'manager-gathering-mode-change-routed',
    state: 'to-routed',
    label:
      'Routed by check staged from d100 roll: twelve tasks kept, d100 results kept apart, ten with no Routed results named up to eight then and 2 more, one ready, two runs in progress, the twelfth switched off and able to return, Keep d100 roll and Switch to Routed by check',
    position: TALL,
    expectSelector: `${GROUND('to-routed')} ${PANEL('routed')} [data-mode-change-row="switchedOff"]`,
    expectCenterHit: ['[data-mode-change-keep]', '[data-mode-change-apply]'],
  }),
  modeCase({
    id: 'manager-gathering-mode-change-to-simple',
    state: 'to-simple',
    label:
      'Simple staged from d100 roll with the check on: four tasks, three needing results and one ready, the check row says it is turned off, one run in progress',
    position: TALL,
    expectSelector: `${GROUND('to-simple')} ${PANEL('simple')} [data-mode-change-row="check"].is-info`,
  }),
  modeCase({
    id: 'manager-gathering-mode-change-check-off-warning',
    state: 'check-off',
    label:
      'Progressive staged from Routed by check while the gathering check is off: six tasks all needing results, shared result groups, and the warning check row',
    position: TALL,
    expectSelector: `${GROUND('check-off')} ${PANEL('progressive')} [data-mode-change-row="check"].is-warning`,
  }),
  modeCase({
    id: 'manager-gathering-mode-change-narrow',
    state: 'to-routed',
    label:
      'the Routed by check change in a 560px column: the cards reflow to one track, long task names wrap and the buttons wrap under the rows',
    position: Object.freeze({ width: 560, height: 1000 }),
    scrollTo: `${GROUND('to-routed')} [data-mode-change-apply]`,
    expectSelector: `${GROUND('to-routed')} ${PANEL('routed')} [data-mode-change-apply]`,
  }),
]);
