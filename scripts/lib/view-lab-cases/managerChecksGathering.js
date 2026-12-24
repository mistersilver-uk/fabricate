/**
 * Checks › Gathering in each stored gathering mode: `gatheringSystemMode` seeds Herbalism's mode.
 * A d100 tab past The roll is a callout, with a button where its subject is set elsewhere; Routed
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
    label: target
      ? `d100 ${section}: the callout and the button that opens where it is set`
      : `d100 ${section}: the callout, with no button`,
    expect: target
      ? `[data-gathering-percentile-callout="${section}"] [data-gathering-percentile-open="${target}"]`
      : `[data-gathering-percentile-callout="${section}"]:not(:has([data-gathering-percentile-open]))`,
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
  d100Tab('triggers', null),
  d100Tab('modifiers', 'settings'),
  d100Tab('on-failure', 'settings'),
  gatheringCheckCase({
    id: 'manager-checks-gathering-d100-narrow',
    seed: 'd100',
    label: 'd100 roll at 1000x720, the rail stacked below with no preview',
    position: NARROW,
    expect: '[data-gathering-readonly="d100"]',
    expectSelector:
      '.fabricate-manager:has([data-checks-active="gathering"]):not(:has([data-checks-preview-as]))' +
      ` [role="tabpanel"]:has(${CALLOUT('d100')}) [data-gathering-readonly="d100"]`,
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
