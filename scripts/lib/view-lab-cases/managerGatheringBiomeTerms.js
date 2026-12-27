/**
 * A task's biome check terms in its editor's Biomes card (#3874), under the `biome-terms-*` seeds
 * of the `gatheringSystemMode` lab flag: Tend the Slow Bloom lists Mountain, Forest, Coast and an
 * id the vocabulary no longer holds, each with a Roll and a DC shift. Simple, Routed relative and
 * Progressive draw a Roll per biome, Routed relative a signed DC stepper too, at 1280, 1000 and
 * 640; Routed fixed, at 1280 and 640, keeps the shifts unused, Simple with its check off keeps the Rolls unused, and
 * d100 draws the card as before. The last frames the Rules tab's Biome modifiers card in Routed.
 */

import { GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { gatheringTab, managerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/gathering-task\/(?:GatheringTaskBiomesCard\.svelte|GatheringTaskBiomeRow\.svelte|gatheringTaskBiomeTerms\.js)$/,
  GATHERING_TASK_EDITOR_PATTERN,
]);
const RULE_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/gathering-settings\/(?:GatheringRuleCard\.svelte|gatheringRuleDefs\.js)$/,
]);
const OPEN_SLOWBLOOM = Object.freeze([
  'Gathering',
  { selector: '#manager-gathering-nav-tasks' },
  {
    selector:
      '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
  },
  { selector: '[data-gathering-task-biomes]', scroll: true },
]);
const FIRST_ROW = '[data-gathering-task-biome="mountain"]';
const FIRST_ROLL = '[data-gathering-task-biome-roll="mountain"]';
const CARD = (terms) => `.fabricate-manager [data-gathering-task-biomes-terms="${terms}"]`;
const WIDTHS = Object.freeze({
  wide: null,
  narrow: Object.freeze({ width: 1000, height: 720 }),
  least: Object.freeze({ width: 640, height: 720 }),
});

/** One frame of Slow Bloom's Biomes card under `seed`, at `width`. */
function termsCase({ id, seed, label, expectSelector, width = 'wide', scrollTo = FIRST_ROW }) {
  const position = WIDTHS[width];
  return managerCase({
    id,
    label: `Manager — Gathering task Biomes card: ${label}`,
    // Beyond the smoke: no smoke world stores a biome check term.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: seed },
    // A narrow frame brings the first biome, or `scrollTo`, into view, and checks its Roll is not
    // cut off.
    steps: position ? [...OPEN_SLOWBLOOM, { selector: scrollTo, scroll: true }] : OPEN_SLOWBLOOM,
    expectView: 'gathering-task-edit',
    expectSelector,
    expectNoHorizontalOverflow: '[data-gathering-task-biomes]',
    ...(position && {
      position,
      expectContained: [
        { container: '.manager-main', target: scrollTo === FIRST_ROW ? FIRST_ROLL : scrollTo },
      ],
    }),
    kinds: position ? ['manager', 'environments', 'responsive'] : ['manager', 'environments'],
    sourceMatches: SOURCES,
  });
}

const SIMPLE = `${CARD('rolls')}:has([data-gathering-task-biomes-combine="strongestOfEach"]) [data-gathering-task-biome-roll="mountain"]`;
const ROUTED = `${CARD('shifts')} [data-gathering-task-biome="mountain"] [data-gathering-task-biome-dc]`;

export const CASES = Object.freeze([
  termsCase({
    id: 'manager-gathering-task-biome-terms-simple',
    seed: 'biome-terms-simple',
    label: 'Simple, a Roll per biome and the rule that combines them',
    expectSelector: SIMPLE,
  }),
  termsCase({
    id: 'manager-gathering-task-biome-terms-simple-narrow',
    seed: 'biome-terms-simple',
    label: 'Simple at 1000x720, each Roll under its biome',
    expectSelector: SIMPLE,
    width: 'narrow',
  }),
  termsCase({
    id: 'manager-gathering-task-biome-terms-simple-least',
    seed: 'biome-terms-simple',
    label: 'Simple at 640x720',
    expectSelector: SIMPLE,
    width: 'least',
  }),
  termsCase({
    id: 'manager-gathering-task-biome-terms-routed',
    seed: 'biome-terms-routed',
    label: 'Routed relative, a Roll and a DC shift per biome with the DC it reaches',
    expectSelector: ROUTED,
  }),
  termsCase({
    id: 'manager-gathering-task-biome-terms-routed-narrow',
    seed: 'biome-terms-routed',
    label: 'Routed relative at 1000x720',
    expectSelector: ROUTED,
    width: 'narrow',
  }),
  termsCase({
    id: 'manager-gathering-task-biome-terms-routed-least',
    seed: 'biome-terms-routed',
    label: 'Routed relative at 640x720, the unknown biome among them',
    expectSelector: `${CARD('shifts')} [data-gathering-task-biome="sunken-grove"] [data-gathering-task-biome-unknown]`,
    width: 'least',
  }),
  termsCase({
    id: 'manager-gathering-task-biome-terms-routed-fixed',
    seed: 'biome-terms-routed-fixed',
    label: 'Routed fixed, the Rolls and the DC shifts it keeps but does not use',
    expectSelector: `${CARD('rolls')}:not(:has([data-gathering-task-biome-shift])) [data-gathering-task-biomes-kept]`,
  }),
  termsCase({
    id: 'manager-gathering-task-biome-terms-routed-fixed-least',
    seed: 'biome-terms-routed-fixed',
    label: 'Routed fixed at 640x720, the kept line under the stacked rows',
    expectSelector: `${CARD('rolls')}:not(:has([data-gathering-task-biome-shift])) [data-gathering-task-biomes-kept]`,
    width: 'least',
    scrollTo: '[data-gathering-task-biomes-kept]',
  }),
  termsCase({
    id: 'manager-gathering-task-biome-terms-progressive',
    seed: 'biome-terms-progressive',
    label: 'Progressive, a Roll per biome and no DC shift',
    expectSelector: `${CARD('rolls')}:not(:has([data-gathering-task-biome-shift])) [data-gathering-task-biome-roll="forest"]`,
  }),
  termsCase({
    id: 'manager-gathering-task-biome-terms-simple-off',
    seed: 'biome-terms-simple-off',
    label: 'Simple with its check off, the Rolls it keeps but does not use',
    expectSelector: `${CARD('none')} [data-gathering-task-biomes-kept]`,
  }),
  termsCase({
    id: 'manager-gathering-task-biome-terms-d100',
    seed: 'biome-terms-d100',
    label: 'd100, the biomes alone as before',
    expectSelector: `${CARD('none')}:not(:has([data-gathering-task-biomes-kept])) [data-gathering-task-biome="forest"]`,
  }),
  managerCase({
    id: 'manager-gathering-settings-rules-biome-modifiers-routed',
    label: 'Manager — Gathering settings rules tab: Biome modifiers in Routed, for check rolls',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: 'biome-terms-routed' },
    steps: [
      ...gatheringTab('rules'),
      { selector: '[data-gathering-rule="biomeModifierAggregation"]', scroll: true },
    ],
    expectView: 'environments',
    expectSelector:
      '.fabricate-manager [data-gathering-settings-panel="rules"] [data-gathering-rule="biomeModifierAggregation"]',
    kinds: ['manager', 'environments'],
    sourceMatches: RULE_SOURCES,
  }),
]);
