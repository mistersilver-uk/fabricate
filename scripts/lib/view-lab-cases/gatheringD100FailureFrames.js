/**
 * The d100 Failure set where the GM edits and reads it, under the `d100-failure-set` lab seeds:
 * Scrape Ridge Moss's Failure tab drawing its Failure slot at 1280, 1000 and 640, its Validation tab at 640 and with results on failure off, and Checks › Gathering On failure
 * at 1000 and 640; a drop row's dice amount where the player and the GM read it; and the Drops
 * tab's top, its notes on how the rules are read, a never-granted rule and a long dice amount.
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

/** Scrape Ridge Moss's editor under `seed`, on `tab`; `checks` adds a case's own assertions. */
function mossEditor({
  id,
  label,
  seed,
  tab,
  expectSelector,
  scrollTo,
  position,
  sources = [],
  checks = {},
}) {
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
    ...checks,
    ...(position && { position }),
    kinds: kindsAt(position, ['manager', 'environments']),
    sourceMatches: [GATHERING_TASK_EDITOR_PATTERN, ...sources],
  });
}

const resultsCases = WIDTHS.map(([width, position]) =>
  mossEditor({
    id: `manager-gathering-task-editor-d100-failure-slot-${width}`,
    label: `a d100 task’s Failure set on its Failure tab at ${width}px`,
    seed: ON,
    tab: 'failure',
    expectSelector: `[data-gathering-task-panel="failure"] ${SLOT}`,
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
// drop row rolls `1d4 + 1`: the player's drop line, and the editor's row, open on Rolled.
const SEED = 'd100-dice-drop';
const DROP = '[data-gathering-drops-state="ready"] [data-yield-entry]';
const CELL = '[data-gathering-task-drop-rules] [data-recipe-option-formula]';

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
    label: `a d100 drop’s dice amount, on Rolled in its row, at ${width}px`,
    seed: SEED,
    tab: 'results',
    expectSelector: `[data-gathering-task-panel="results"] ${CELL}`,
    scrollTo: CELL,
    position,
    sources: [/^src\/ui\/svelte\/apps\/manager\/environment\/GatheringInspectorRail\.svelte$/],
  })
);

// The d100 Drops tab: its top at 1280, with the mode banner and Components card; its notes over a
// never-granted rule at each width, and at 1280 with the Drop rules header in view too; that rule
// on Validation; and a long dice amount at 640, Add drop rule still whole inside its card.
const NEVER = 'd100-never-granted';
const NOTES = '[data-gathering-task-drop-notes]';
const RULES = '[data-gathering-task-drop-rules]';
const notesCases = WIDTHS.map(([width, position]) =>
  mossEditor({
    id: `manager-gathering-task-editor-d100-drop-notes-${width}`,
    label: `the d100 Drops tab’s notes over a never-granted rule at ${width}px`,
    seed: NEVER,
    tab: 'results',
    expectSelector: `${NOTES} [data-gathering-task-drop-note="dropModifierMode"]`,
    scrollTo: NOTES,
    position,
    // The notes read the Rules tab's own definitions, which select the widest frame.
    sources: position
      ? []
      : [/^src\/ui\/svelte\/apps\/manager\/gathering-settings\/gatheringRuleDefs\.js$/],
    checks: { expectNoHorizontalOverflow: NOTES },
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
  mossEditor({
    id: 'manager-gathering-task-editor-d100-failure-set-off-640',
    label: 'a d100 task’s Failure set on Validation while results on failure are off at 640px',
    seed: OFF,
    tab: 'validation',
    expectSelector: '[data-gathering-task-validation-check="failureSetOff"]',
    position: { width: 640, height: 820 },
  }),
  ...onFailureCases,
  ...dicePlayerCases,
  ...diceEditorCases,
  ...notesCases,
  mossEditor({
    id: 'manager-gathering-task-editor-d100-drops-top-1280',
    label: 'the d100 Drops tab at its top, with its mode banner and Components card',
    seed: NEVER,
    tab: 'results',
    expectSelector:
      '[data-gathering-task-panel="results"] [data-tab-heading] [data-checks-mode-callout]',
  }),
  mossEditor({
    id: 'manager-gathering-task-editor-d100-notes-header-1280',
    label: 'the d100 Drops tab’s notes with the Drop rules header below them, both in view',
    seed: NEVER,
    tab: 'results',
    expectSelector: `${NOTES} + ${RULES}`,
    scrollTo: `${RULES} .fab-card-title`,
    position: { width: 1280, height: 1000 },
    checks: {
      expectContained: [NOTES, `${RULES} .fab-card-title`].map((target) => ({
        container: '.manager-gathering-task-edit-view',
        target,
      })),
    },
  }),
  mossEditor({
    id: 'manager-gathering-task-editor-d100-never-granted-validation',
    label: 'a never-granted d100 drop rule on Validation at 1000px',
    seed: NEVER,
    tab: 'validation',
    expectSelector: '[data-gathering-task-validation-check="neverGranted"]',
    position: { width: 1000, height: 820 },
  }),
  mossEditor({
    id: 'manager-gathering-task-editor-d100-dice-long-640',
    label: 'a long d100 dice amount on one line at 640px',
    seed: 'd100-dice-long',
    tab: 'results',
    expectSelector: `[data-gathering-task-panel="results"] ${CELL}`,
    scrollTo: CELL,
    position: { width: 640, height: 820 },
    checks: {
      expectContained: [{ container: RULES, target: '[data-gathering-add-drop="footer"]' }],
      // At 640 each part of the two lines takes a line of its own, from one left edge, and the
      // whole expression reads in its field.
      expectLayout: {
        containerSelector: RULES,
        wrappedRows: {
          rows: `${RULES} [data-recipe-option]`,
          lines: [
            ['.manager-recipe-option-lead', '.manager-recipe-option-kind'],
            ['.manager-recipe-option-name-field'],
            ['[data-gathering-drop-rarity]'],
            ['.manager-gathering-drop-chance'],
            ['[data-recipe-option-amount-mode]'],
            ['[data-recipe-option-formula]'],
          ],
        },
        unclipped: CELL,
      },
    },
  }),
]);
