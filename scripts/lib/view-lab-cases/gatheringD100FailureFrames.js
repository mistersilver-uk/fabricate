/**
 * The d100 Failure set where the GM edits and reads it, under the `d100-failure-set` lab seeds:
 * Scrape Ridge Moss's Results tab drawing its Failure slot below the drop rules at 1280, 1000 and
 * 640, its Validation tab at 640 and with results on failure off, and Checks › Gathering On failure
 * at 1000 and 640; and a drop row's dice amount where the player and the GM read it.
 */

import { GATHERING_TASK_EDITOR_PATTERN, PLAYER_DETAIL_HEADER } from './caseConstants.js';
import { managerCase, playerCase } from './caseFactories.js';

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
function mossEditor({ id, label, seed, tab, expectSelector, scrollTo, position, sources = [] }) {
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
    sourceMatches: [GATHERING_TASK_EDITOR_PATTERN, ...sources],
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

// A d100 drop row's dice amount, under the `d100-dice-drop` seed, where Scrape Ridge Moss's one
// drop row rolls `1d4 + 1`: the player's drop line, and the editor's count cell and rail.
const SEED = 'd100-dice-drop';
const DROP = '[data-gathering-drops-state="ready"] [data-yield-entry]';
const CELL = '[data-gathering-drop-amount="rolled"] [data-recipe-currency-readonly-amount]';

const dicePlayerCases = [
  [1280, null],
  [1024, { width: 1024, height: 860 }],
].map(([width, position]) =>
  playerCase({
    id: `player-gathering-d100-dice-amount-${width}`,
    label: `Player app — Gathering d100 drop with a dice amount at ${width}px`,
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'gathering', gatheringSystemMode: SEED },
    steps: [
      { selector: '.gathering-env-card[data-environment-id="hb-env-ridge"]' },
      { selector: `.gathering-task-row[data-task-id="${MOSS}"] .gathering-task-summary` },
      { selector: DROP, scroll: true },
    ],
    expectSelector: DROP,
    ...(position && { position }),
    kinds: position ? ['player', 'gathering', 'responsive'] : ['player', 'gathering'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/gathering\/GatheringTaskDrops\.svelte$/,
      PLAYER_DETAIL_HEADER,
    ],
  })
);

const diceEditorCases = WIDTHS.map(([width, position]) =>
  mossEditor({
    id: `manager-gathering-task-editor-d100-dice-amount-${width}`,
    label: `a d100 drop’s dice amount, read-only, at ${width}px`,
    seed: SEED,
    tab: 'results',
    expectSelector: `[data-gathering-task-panel="results"] ${CELL}`,
    scrollTo: CELL,
    position,
    sources: [
      /^src\/ui\/svelte\/apps\/manager\/environment\/Gathering(?:TaskInspector|InspectorRail)\.svelte$/,
    ],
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
  ...dicePlayerCases,
  ...diceEditorCases,
]);
