/**
 * What Cut Icecap Fronds consumes on each attempt: the editor's Consumed on the attempt card empty,
 * over every row kind with an any-one-of group and a component the system lost, with its adder's
 * kind menu open, the Validation tab's warning at 640, and the player's task blocked on Missing
 * materials. The manager at 1280, 1000 and 640, the player app at 1280 and its narrowest, 1024.
 */

import { GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { managerCase, playerCase } from './caseFactories.js';

const SIZES = Object.freeze({
  1280: { width: 1280, height: 820 },
  1000: { width: 1000, height: 720 },
  640: { width: 640, height: 720 },
});
// The player app is never narrower than 1024.
const PLAYER_SIZES = Object.freeze({
  1280: { width: 1280, height: 860 },
  1024: { width: 1024, height: 760 },
});
const CARD = '[data-gathering-task-consumed]';
// The store numbers stored groups `consumed-<n>`: the any-one-of group is the fifth, the lost
// component the sixth.
const GROUP = '[data-recipe-group-id="consumed-5"]';
const RETIRED_BOX = `${CARD} [data-recipe-group-id="consumed-6"]`;
const OPEN_ICECAP = Object.freeze([
  'Gathering',
  { selector: '#manager-gathering-nav-tasks' },
  {
    selector:
      '[data-gathering-task-id="hb-task-icecap"] .fabricate-icon-button[aria-label^="Edit"]',
  },
]);
const EDITOR_SOURCES = Object.freeze([
  GATHERING_TASK_EDITOR_PATTERN,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/RecipeIngredientSetCard\.svelte$/,
  /^src\/models\/consumedRequirements\.js$/,
]);
const PLAYER_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/gathering\/(?:GatheringTaskRequirements\.svelte|gatheringBlockedReasons\.js)$/,
  /^src\/systems\/gatheringConsumedRequirements\.js$/,
  /^src\/models\/consumedRequirements\.js$/,
]);
const DETAIL = '[data-gathering-task-detail]';

/** The card with nothing consumed: its Optional chip, help and empty sentence. */
function emptyCase({ id, size }) {
  return managerCase({
    id,
    label: `Manager — Gathering task editor, nothing consumed on the attempt at ${size}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: 'consumed-empty' },
    position: SIZES[size],
    steps: [...OPEN_ICECAP, { selector: CARD, scroll: true }],
    expectView: 'gathering-task-edit',
    expectSelector: `.fabricate-manager ${CARD}:has([data-gathering-task-consumed-optional])`,
    expectVisible: `${CARD} .manager-recipe-ingredient-set-empty`,
    expectNoHorizontalOverflow: CARD,
    kinds: ['manager', 'environments', 'responsive'],
    sourceMatches: EDITOR_SOURCES,
  });
}

/** Every row kind: Empty Vials, a Fire total, tags read Any and All, a Moonleaf-or-Emberbloom
 *  group and a retired component wearing PickerRow's missing face. */
function rowsCase({ id, size }) {
  return managerCase({
    id,
    label: `Manager — Gathering task editor, consumed rows and an any-one-of group at ${size}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: 'consumed-editor' },
    position: SIZES[size],
    steps: [...OPEN_ICECAP, { selector: RETIRED_BOX, scroll: true }],
    expectView: 'gathering-task-edit',
    expectSelector:
      `.fabricate-manager ${CARD}:has(${GROUP} [data-recipe-any-one-of])` +
      ':has([data-recipe-option-missing="hb-comp-retired"])',
    expectVisible: `${RETIRED_BOX} [data-recipe-option-missing="hb-comp-retired"]`,
    expectNoHorizontalOverflow: CARD,
    expectContained: [{ container: '.manager-main', target: RETIRED_BOX }],
    kinds: ['manager', 'environments', 'responsive'],
    sourceMatches: EDITOR_SOURCES,
  });
}

/** The adder's kind menu open: Component, Tag and Essence, and no currency. */
function kindMenuCase({ id, size }) {
  const adder = `${CARD} [data-recipe-add="ingredient"]`;
  return managerCase({
    id,
    label: `Manager — Gathering task editor, the consumed adder's kinds at ${size}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: 'consumed-empty' },
    position: SIZES[size],
    steps: [...OPEN_ICECAP, { selector: adder, scroll: true }, { selector: adder }],
    expectView: 'gathering-task-edit',
    expectSelector:
      '.manager-recipe-ingredient-menu:has([data-menu-item="ingredient-essence"])' +
      ':not(:has([data-menu-item="ingredient-currency"]))',
    expectVisible: '.manager-recipe-ingredient-menu [data-menu-item="ingredient-essence"]',
    kinds: ['manager', 'environments', 'responsive'],
    sourceMatches: EDITOR_SOURCES,
  });
}

/** The Validation tab at the manager's narrowest, warning about the retired component. */
function validationCase({ id }) {
  const panel = '[data-gathering-task-panel="validation"]';
  return managerCase({
    id,
    label:
      'Manager — Gathering task editor, Validation warning about a lost consumed component at 640',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: 'consumed-editor' },
    position: SIZES[640],
    steps: [...OPEN_ICECAP, { selector: '[data-gathering-task-tab="validation"]' }],
    expectView: 'gathering-task-edit',
    expectSelector: `.fabricate-manager ${panel} [data-gathering-task-validation-check="consumedStale-1"]`,
    expectNoHorizontalOverflow: panel,
    kinds: ['manager', 'environments', 'responsive'],
    sourceMatches: EDITOR_SOURCES,
  });
}

/** The player's task, short of Moonleaf or Emberbloom: the chip, the notice and the detail line. */
function playerBlockedCase({ id, size }) {
  return playerCase({
    id,
    label: `Player app — Cut Icecap Fronds blocked on Missing materials at ${size}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { tab: 'gathering', gatheringSystemMode: 'consumed-blocked' },
    position: PLAYER_SIZES[size],
    steps: [
      { selector: '.gathering-env-card[data-environment-id="hb-env-ridge"]' },
      { selector: '.gathering-task-row[data-task-id="hb-task-icecap"] .gathering-task-summary' },
      { selector: `${DETAIL} [data-gathering-blocked]`, scroll: true },
    ],
    expectSelector: `.fabricate-app ${DETAIL} [data-gathering-attempt-blocked="true"]`,
    expectVisible: `${DETAIL} [data-gathering-blocked]`,
    expectNoHorizontalOverflow: DETAIL,
    kinds: ['player', 'gathering'],
    sourceMatches: PLAYER_SOURCES,
  });
}

export const CASES = Object.freeze([
  emptyCase({
    id: 'manager-gathering-task-editor-consumed-empty-1280',
    size: '1280',
  }),
  emptyCase({
    id: 'manager-gathering-task-editor-consumed-empty-1000',
    size: '1000',
  }),
  emptyCase({
    id: 'manager-gathering-task-editor-consumed-empty-640',
    size: '640',
  }),
  rowsCase({
    id: 'manager-gathering-task-editor-consumed-rows-1280',
    size: '1280',
  }),
  rowsCase({
    id: 'manager-gathering-task-editor-consumed-rows-1000',
    size: '1000',
  }),
  rowsCase({
    id: 'manager-gathering-task-editor-consumed-rows-640',
    size: '640',
  }),
  kindMenuCase({
    id: 'manager-gathering-task-editor-consumed-kind-menu-1280',
    size: '1280',
  }),
  kindMenuCase({
    id: 'manager-gathering-task-editor-consumed-kind-menu-1000',
    size: '1000',
  }),
  kindMenuCase({
    id: 'manager-gathering-task-editor-consumed-kind-menu-640',
    size: '640',
  }),
  validationCase({
    id: 'manager-gathering-task-editor-validation-consumed-640',
  }),
  playerBlockedCase({
    id: 'player-gathering-consumed-blocked-1280',
    size: '1280',
  }),
  playerBlockedCase({
    id: 'player-gathering-consumed-blocked-1024',
    size: '1024',
  }),
]);
