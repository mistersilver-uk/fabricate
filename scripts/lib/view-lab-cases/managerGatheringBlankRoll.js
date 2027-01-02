/**
 * A d100 task's drop rule set to Rolled with nothing typed, at 1280, 1000 and 640 (#3886): the row
 * stays on Rolled and says it needs a roll, and the Validation tab lists it as the row that blocks
 * Save, in the same words. The recipe and salvage editors' own blank-roll frames follow at 640, their
 * header Save unavailable and saying why; their row claims are the floor cases', less the geometry.
 */

import { GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase } from './caseFactories.js';
import { CASES as COMPONENT_CASES } from './managerComponents.js';
import { CASES as RECIPE_CASES } from './managerRecipeEditor.js';

const DROP = '[data-gathering-task-drop-id="hb-slowbloom-drop"]';
const OPEN_ROLLED = Object.freeze([
  'Gathering',
  { selector: '#manager-gathering-nav-tasks' },
  {
    selector:
      '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
  },
  { selector: '[data-gathering-task-tab="results"]' },
  { selector: `${DROP} [data-recipe-option-amount-mode="rolled"]` },
]);
const SAVE = '.manager-header-actions .fabricate-button.is-primary';
const SALVAGE_ROW_3 =
  '[data-salvage-group] .manager-recipe-ingredient-set-groups > [data-salvage-result]:nth-child(3)';
const SOURCES = Object.freeze([
  GATHERING_ROUTE_MODEL_PATTERN,
  GATHERING_TASK_EDITOR_PATTERN,
  /^src\/utils\/blankRoll\.js$/,
]);
const POSITIONS = Object.freeze({
  1280: null,
  1000: { width: 1000, height: 720 },
  640: { width: 640, height: 720 },
});

/** Each state: what it clicks after opening Rolled, and its claim. */
const STATES = Object.freeze({
  row: {
    // A click on the selected tab moves focus off the field without changing the screen.
    end: [
      { selector: '[data-gathering-task-tab="results"]' },
      { selector: `${DROP} [data-recipe-option-invalid]`, scroll: true },
    ],
    claim: `${DROP}:has([data-recipe-option-amount-mode="rolled"] input:checked) [data-recipe-option-invalid]`,
  },
  validation: {
    end: [{ selector: '[data-gathering-task-tab="validation"]' }],
    claim:
      '[data-gathering-task-panel="validation"] [data-gathering-task-validation-check="dropRoll"]',
  },
});

/** The case `id` names it: `manager-gathering-task-blank-roll-<state>-<width>`. */
function blankRollCase({ id }) {
  const [, state, width] = /^manager-gathering-task-blank-roll-(.+)-(\d+)$/.exec(id);
  const { end, claim } = STATES[state];
  const position = POSITIONS[width];
  return managerCase({
    id,
    label: `Manager — Gathering task, a Rolled amount with no roll, ${state} at ${width}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    ...(position && { position }),
    steps: [...OPEN_ROLLED, ...end],
    expectView: 'gathering-task-edit',
    expectSelector: `.fabricate-manager ${claim}`,
    // The task's Save is held while the roll is missing.
    expectAttributes: [{ selector: SAVE, name: 'disabled', value: '' }],
    kinds: ['manager', 'environments', ...(position ? ['responsive'] : [])],
    sourceMatches: SOURCES,
  });
}

export const CASES = Object.freeze([
  blankRollCase({
    id: 'manager-gathering-task-blank-roll-row-1280',
  }),
  blankRollCase({
    id: 'manager-gathering-task-blank-roll-row-1000',
  }),
  blankRollCase({
    id: 'manager-gathering-task-blank-roll-row-640',
  }),
  blankRollCase({
    id: 'manager-gathering-task-blank-roll-validation-1280',
  }),
  blankRollCase({
    id: 'manager-gathering-task-blank-roll-validation-1000',
  }),
  blankRollCase({
    id: 'manager-gathering-task-blank-roll-validation-640',
  }),
  ...[
    [
      RECIPE_CASES,
      'manager-recipe-edit-results-rolled-narrow',
      'manager-recipe-edit-blank-roll-640',
    ],
    [
      COMPONENT_CASES,
      'manager-component-edit-salvage-rolled-narrow',
      'manager-component-edit-blank-roll-640',
      // The salvage rows sit below the fold at 640, so the frame scrolls to the blank one.
      `${SALVAGE_ROW_3} [data-recipe-option-formula]`,
    ],
  ].map(([cases, from, id, scrollTo]) =>
    narrowCase(
      cases.find((entry) => entry.id === from),
      id,
      scrollTo
    )
  ),
]);

/** A floor case at 640, less the layout claims the floor states, scrolled to `scrollTo` if given. */
function narrowCase(floor, id, scrollTo) {
  const {
    expectLayout: _layout,
    expectContained: _contained,
    expectCenterHit: _hit,
    expectNoHorizontalOverflow: _overflow,
    ...kept
  } = floor;
  return Object.freeze({
    ...kept,
    id,
    label: `${floor.label.replace(', at the declared floor', '')}, at 640`,
    position: POSITIONS[640],
    ...(scrollTo && { steps: [...floor.steps, { selector: scrollTo, scroll: true }] }),
  });
}
