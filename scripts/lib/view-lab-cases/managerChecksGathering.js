/**
 * Checks › Gathering in each stored gathering mode: `gatheringSystemMode` seeds Herbalism's mode.
 * d100's The roll sets its failure rule and Modifier mode, and each later d100 tab is a callout
 * with the button that opens where its subject is set; Routed
 * draws its formula and outcome tiers, with and without any; Progressive's Triggers, Modifiers
 * and On failure tabs.
 */

import { managerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/checks\/gathering\//,
  /^src\/ui\/svelte\/apps\/manager\/checks\/(?:GatheringReadOnlyCheck\.svelte|gatheringCheckActivation\.js|CheckModeCallout\.svelte|checkModeCallout\.js|ChecksRightMenu\.svelte)$/,
]);
const NARROW = Object.freeze({ width: 1000, height: 720 });
const PANEL = '.fabricate-manager [role="tabpanel"]';
const CALLOUT = (mode) => `[data-checks-mode-callout="gathering:${mode}"]`;

/** One tab of Checks › Gathering under the stored `seed`, opened through the section strip. */
function gatheringCheckCase({ id, seed, section = 'roll', label, expect, ...rest }) {
  return managerCase({
    id,
    label: `Manager — Checks gathering, ${label}`,
    // Beyond the smoke: no smoke world stores a system mode yet.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: seed },
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-gathering' },
      ...(section === 'roll' ? [] : [{ selector: `#checks-section-${section}` }]),
    ],
    expectView: 'checks-gathering',
    expectSelector: `${PANEL}:has(${CALLOUT(seed.split('-', 1)[0])}) ${expect}`,
    kinds: rest.position ? ['manager', 'checks', 'responsive'] : ['manager', 'checks'],
    sourceMatches: SOURCES,
    ...rest,
  });
}

const d100Tab = (section, target) =>
  gatheringCheckCase({
    id: `manager-checks-gathering-d100-${section}`,
    seed: 'd100',
    section,
    label: `d100 ${section}: the callout and the button that opens where it is set`,
    expect: `[data-gathering-percentile-callout="${section}"] [data-gathering-percentile-open="${target}"]`,
  });

/** d100's The roll under `seed`: its failure rule card, as `expect` names it, and Modifier mode. */
const d100Roll = (rule, seed, expect, rest = {}) =>
  gatheringCheckCase({
    id: `manager-checks-gathering-d100-roll-${rule}`,
    seed,
    label: `d100 roll: the failure rule ${rule} and Modifier mode`,
    expect: `[data-gathering-percentile-roll]:has([data-gathering-percentile-modifier-mode]) ${expect}`,
    ...rest,
  });

/** The five outcome tiers `routed-tiers` seeds, each by its row. */
const FIVE_TIERS = ['barren', 'meagre', 'steady', 'rich', 'bountiful']
  .map((tier) => `:has([data-outcome-row="hb-tier-${tier}"])`)
  .join('');

const progressiveTab = (section, expect) =>
  gatheringCheckCase({
    id: `manager-checks-gathering-progressive-${section}`,
    seed: 'progressive',
    section,
    label: `Progressive ${section}`,
    expect,
  });

export const CASES = Object.freeze([
  d100Tab('outcomes', 'tasks'),
  d100Tab('triggers', 'roll'),
  d100Tab('modifiers', 'roll'),
  d100Tab('on-failure', 'roll'),
  d100Roll('none', 'd100', '[data-gathering-percentile-failing="0"]'),
  d100Roll('natural1', 'd100-natural1', '[data-gathering-percentile-failing="1"]'),
  d100Roll('threshold', 'd100-threshold', '[data-gathering-percentile-bar="15"]'),
  // A bar typed past 99 is held at 99 once the field is left.
  d100Roll('threshold-clamped', 'd100-threshold', '[data-gathering-percentile-bar="99"]', {
    label: 'd100 roll: a bar typed outside 2 to 99, held at the nearest end',
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-gathering' },
      { selector: '[data-gathering-percentile-bar-input]', fill: '150' },
      { selector: '[data-gathering-percentile-bar-input]', press: 'Tab' },
    ],
  }),
  gatheringCheckCase({
    id: 'manager-checks-gathering-d100-roll-narrow',
    seed: 'd100-threshold',
    label: 'd100 roll at 1000x720: the failure rule and its bar in one track, with no preview',
    position: NARROW,
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-gathering' },
      { selector: '[data-gathering-percentile-bar]', scroll: true },
    ],
    expect: '[data-gathering-percentile-roll]',
    expectSelector:
      '.fabricate-manager:has([data-checks-active="gathering"]):not(:has([data-checks-preview-as]))' +
      ` [role="tabpanel"]:has(${CALLOUT('d100')}) [data-gathering-percentile-roll]`,
  }),
  gatheringCheckCase({
    id: 'manager-checks-gathering-routed-roll',
    seed: 'routed-tiers',
    label: 'Routed roll: the formula and the difficulty',
    expect: '[data-crafting-check-editor] [data-check-roll-formula]',
  }),
  gatheringCheckCase({
    id: 'manager-checks-gathering-routed-outcomes',
    seed: 'routed-tiers',
    section: 'outcomes',
    label: 'Routed outcomes: five outcome tiers',
    expect: `[data-outcome-bands]${FIVE_TIERS}`,
  }),
  gatheringCheckCase({
    id: 'manager-checks-gathering-routed-no-tiers',
    seed: 'routed-check-on',
    section: 'outcomes',
    label: 'Routed outcomes with no outcome tiers yet',
    expect: '[data-outcome-bands]:has([data-outcomes-empty]):not(:has([data-outcome-row]))',
  }),
  progressiveTab('triggers', '[data-progressive-check-editor]'),
  progressiveTab('modifiers', '[data-crafting-modifier-catalogue="gathering"]'),
  progressiveTab('on-failure', '[data-failure-result-policy="gathering"]'),
]);
