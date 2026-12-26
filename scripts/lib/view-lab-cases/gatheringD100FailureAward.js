/**
 * What a failed d100 attempt awards, under the `d100-failure-set` lab seeds, where Scrape Ridge
 * Moss keeps a Failure set from Simple under a natural 1: the player's On a fail tier at the
 * window's widths, and with results on failure off; the d100 switch on Gathering settings › Rules
 * down to 640px; the switch stated on Checks › Gathering On failure; and the task's Validation row.
 */

import { GATHERING_TASK_EDITOR_PATTERN, PLAYER_DETAIL_HEADER } from './caseConstants.js';
import { gatheringTab, managerCase, playerCase } from './caseFactories.js';

const ON = 'd100-failure-set';
const OFF = 'd100-failure-set-off';
const MOSS = 'hb-task-ridgemoss';
const TIER = '[data-gathering-drops-state="ready"] [data-gathering-outcomes="d100-failure"]';
const PLAYER_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/gathering\/(?:GatheringTaskDrops|GatheringTaskDetail)\.svelte$/,
  /^src\/ui\/presenters\/(?:gatheringTaskCheckCard|gatheringTaskProjection)\.js$/,
  PLAYER_DETAIL_HEADER,
]);
const RULES_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/gathering-settings\/(?:GatheringModeRules\.svelte|GatheringModeToggleCard\.svelte|gatheringModeToggles\.js)$/,
]);
const CHECK_SOURCES = Object.freeze([/^src\/ui\/svelte\/apps\/manager\/checks\/gathering\//]);
const MODE_RULES = '.fabricate-manager [data-gathering-mode-rules="d100"]';
const SWITCH = '#manager-gathering-rule-d100-failure';

/** The player's Gathering tab under `seed`, Scrape Ridge Moss picked on Frostmark Ridge. */
function playerTier({ id, seed, label, position }) {
  return playerCase({
    id,
    label: `Player app — Gathering d100 ${label}`,
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'gathering', gatheringSystemMode: seed },
    steps: [
      { selector: '.gathering-env-card[data-environment-id="hb-env-ridge"]' },
      { selector: `.gathering-task-row[data-task-id="${MOSS}"] .gathering-task-summary` },
      { selector: TIER, scroll: true },
    ],
    expectSelector: TIER,
    ...(position && { position }),
    kinds: position ? ['player', 'gathering', 'responsive'] : ['player', 'gathering'],
    sourceMatches: PLAYER_SOURCES,
  });
}

/** Gathering settings › Rules under `seed`, scrolled to d100's own rules. */
function rulesCase({ id, seed, label, checked, position }) {
  return managerCase({
    id,
    label: `Manager — Gathering settings rules tab: ${label}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: seed },
    steps: [...gatheringTab('rules'), { selector: `${MODE_RULES} ${SWITCH}`, scroll: true }],
    expectView: 'environments',
    expectSelector: `${MODE_RULES} ${SWITCH}[aria-checked="${checked}"]`,
    ...(position && { position }),
    kinds: position ? ['manager', 'environments', 'responsive'] : ['manager', 'environments'],
    sourceMatches: RULES_SOURCES,
  });
}

export const CASES = Object.freeze([
  playerTier({ id: 'player-gathering-d100-failure-set', seed: ON, label: 'fail tier' }),
  playerTier({
    id: 'player-gathering-d100-failure-set-narrow',
    seed: ON,
    label: 'fail tier, at 1024px',
    position: { width: 1024, height: 860 },
  }),
  playerTier({
    id: 'player-gathering-d100-failure-set-off',
    seed: OFF,
    label: 'fail tier awarding nothing while results on failure are off',
  }),
  rulesCase({
    id: 'manager-gathering-settings-rules-d100-failure-off',
    seed: OFF,
    label: 'd100 roll’s results-on-failure switch off',
    checked: 'false',
  }),
  rulesCase({
    id: 'manager-gathering-settings-rules-d100-failure-1000',
    seed: ON,
    label: 'd100 roll’s results-on-failure switch at 1000px',
    checked: 'true',
    position: { width: 1000, height: 820 },
  }),
  rulesCase({
    id: 'manager-gathering-settings-rules-d100-failure-640',
    seed: ON,
    label: 'd100 roll’s results-on-failure switch at 640px',
    checked: 'true',
    position: { width: 640, height: 820 },
  }),
  ...[
    [ON, 'on'],
    [OFF, 'off'],
  ].map(([seed, state]) =>
    managerCase({
      id: `manager-checks-gathering-d100-on-failure-result-${state}`,
      label: `Manager — Checks gathering, On failure: d100 callout and results on failure ${state}`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-herbalism', gatheringSystemMode: seed },
      steps: [
        'Checks',
        { selector: '#manager-checks-nav-gathering' },
        { selector: '#checks-section-on-failure' },
      ],
      expectView: 'checks-gathering',
      expectSelector:
        '[data-gathering-percentile-callout="on-failure"] ~ [data-gathering-failure-result="d100"]',
      kinds: ['manager', 'checks'],
      sourceMatches: CHECK_SOURCES,
    })
  ),
  managerCase({
    id: 'manager-gathering-task-editor-d100-failure-set',
    label: 'Manager — Gathering task editor, a d100 task’s kept Failure set on Validation',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: ON },
    steps: [
      'Gathering',
      { selector: '#manager-gathering-nav-tasks' },
      { selector: `[data-gathering-task-id="${MOSS}"] .fabricate-icon-button[aria-label^="Edit"]` },
      { selector: '[data-gathering-task-tab="validation"]' },
    ],
    expectView: 'gathering-task-edit',
    expectSelector:
      '[data-gathering-task-panel="validation"] [data-gathering-task-validation-check="failureSet"]',
    kinds: ['manager', 'environments'],
    sourceMatches: [GATHERING_TASK_EDITOR_PATTERN],
  }),
]);
