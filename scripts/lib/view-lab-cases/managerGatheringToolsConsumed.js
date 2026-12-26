/**
 * A gathering task's any-one-of Tool groups on Cut Icecap Fronds: the editor's Required tools card
 * over a single Tool and a group holding a Tool the library lost, the preview's switches by group,
 * the Validation tab's warning at 640, and the player's group row met by its second member, by both
 * or by neither. The manager at 1280, 1000 and 640, the player app at 1280 and its narrowest, 1024.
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
const GROUP = 'lab-icecap-glass-or-stone';
const CARD = '[data-gathering-task-required-tools]';
const GROUP_BOX = `${CARD} [data-recipe-group-id="${GROUP}"]`;
const SINGLE = `${CARD} [data-recipe-group-id="single:hb-tool-mortar"]`;
const PREVIEW = 'aside.manager-inspector [data-gathering-task-player-preview]';
const OPEN_ICECAP = Object.freeze([
  'Gathering',
  { selector: '#manager-gathering-nav-tasks' },
  {
    selector:
      '[data-gathering-task-id="hb-task-icecap"] .fabricate-icon-button[aria-label^="Edit"]',
  },
]);
const ICECAP_STEPS = Object.freeze([
  { selector: '.gathering-env-card[data-environment-id="hb-env-ridge"]' },
  { selector: '.gathering-task-row[data-task-id="hb-task-icecap"] .gathering-task-summary' },
]);
const EDITOR_SOURCES = Object.freeze([
  GATHERING_TASK_EDITOR_PATTERN,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/(?:RecipeToolsSection\.svelte|toolRequirementRows\.js)$/,
  /^src\/models\/toolAlternatives\.js$/,
]);
const PLAYER_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/gathering\/GatheringTaskRequirements\.svelte$/,
  /^src\/systems\/gatheringTaskTools\.js$/,
  /^src\/gatheringToolRuntime\.js$/,
  /^src\/models\/toolAlternatives\.js$/,
]);
// The preview is a part of the task editor, so the editor's own pattern selects it.
const PREVIEW_SOURCES = Object.freeze([
  GATHERING_TASK_EDITOR_PATTERN,
  /^src\/models\/toolAlternatives\.js$/,
]);
const DETAIL_TOOL = '[data-gathering-task-detail] [data-gathering-tool][data-tool-any-of]';

/** The card: Mortar & Pestle as a single row, and the alembic or a retired Tool as a group whose
 *  second row wears PickerRow's missing face. */
function editorCase({ id, size }) {
  return managerCase({
    id,
    label: `Manager — Gathering task editor, Required tools with an any-one-of group at ${size}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: 'tool-alternatives-editor' },
    position: SIZES[size],
    // Scrolled to the last requirement, the single Tool beneath the group.
    steps: [...OPEN_ICECAP, { selector: SINGLE, scroll: true }],
    expectView: 'gathering-task-edit',
    expectSelector:
      `.fabricate-manager ${GROUP_BOX}:has([data-recipe-any-one-of])` +
      ':has([data-recipe-option-missing="hb-tool-retired"])',
    expectVisible: `${GROUP_BOX} [data-recipe-option-missing="hb-tool-retired"]`,
    expectNoHorizontalOverflow: CARD,
    expectContained: [{ container: '.manager-main', target: SINGLE }],
    kinds: ['manager', 'environments', 'responsive'],
    sourceMatches: EDITOR_SOURCES,
  });
}

/** The Validation tab at the manager's narrowest, warning about the group's lost Tool. */
function validationCase({ id }) {
  const panel = '[data-gathering-task-panel="validation"]';
  return managerCase({
    id,
    label: 'Manager — Gathering task editor, Validation warning about a lost Tool at 640',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: 'tool-alternatives-editor' },
    position: SIZES[640],
    steps: [...OPEN_ICECAP, { selector: '[data-gathering-task-tab="validation"]' }],
    expectView: 'gathering-task-edit',
    expectSelector: `.fabricate-manager ${panel} [data-gathering-task-validation-check="toolStale-1"]`,
    expectNoHorizontalOverflow: panel,
    kinds: ['manager', 'environments', 'responsive'],
    sourceMatches: EDITOR_SOURCES,
  });
}

/** The preview: one switch per Tool, each naming its group, and the alembic switched off while
 *  the mortar still meets the group, so the row stays attemptable. */
function previewCase({ id, size }) {
  return managerCase({
    id,
    label: `Manager — Gathering task preview, a group met by its second member at ${size}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: 'tool-alternatives-second' },
    position: SIZES[size],
    steps: [
      ...OPEN_ICECAP,
      { selector: `${PREVIEW} [data-gathering-task-preview-tool="hb-tool-alembic"] button` },
      { selector: `${PREVIEW} [data-gathering-task-preview-tools]`, scroll: true },
    ],
    expectView: 'gathering-task-edit',
    expectSelector: `.fabricate-manager ${PREVIEW} [data-gathering-task-preview-row] [data-blocked="false"]`,
    expectVisible: `${PREVIEW} [data-gathering-task-preview-tools]`,
    expectNoHorizontalOverflow: PREVIEW,
    kinds: ['manager', 'environments', 'responsive'],
    sourceMatches: PREVIEW_SOURCES,
  });
}

/** The player's row for the group with the mortar held, both held (the alembic is used), or none. */
function playerDetailCase({ id, held, size }) {
  const state = held === 'none' ? 'missing' : 'present';
  return playerCase({
    id,
    label: `Player app — Cut Icecap Fronds needing the alembic or the mortar, ${held} held, at ${size}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { tab: 'gathering', gatheringSystemMode: `tool-alternatives-${held}` },
    position: PLAYER_SIZES[size],
    steps: [...ICECAP_STEPS, { selector: DETAIL_TOOL, scroll: true }],
    expectSelector: `.fabricate-app ${DETAIL_TOOL}[data-tool-state="${state}"]`,
    expectVisible: DETAIL_TOOL,
    expectNoHorizontalOverflow: '[data-gathering-task-detail]',
    kinds: ['player', 'gathering'],
    sourceMatches: PLAYER_SOURCES,
  });
}

export const CASES = Object.freeze([
  editorCase({
    id: 'manager-gathering-task-editor-tools-alternatives-1280',
    size: '1280',
  }),
  editorCase({
    id: 'manager-gathering-task-editor-tools-alternatives-1000',
    size: '1000',
  }),
  editorCase({
    id: 'manager-gathering-task-editor-tools-alternatives-640',
    size: '640',
  }),
  validationCase({
    id: 'manager-gathering-task-editor-tools-validation-640',
  }),
  previewCase({
    id: 'manager-gathering-task-preview-tools-alternatives-1280',
    size: '1280',
  }),
  previewCase({
    id: 'manager-gathering-task-preview-tools-alternatives-1000',
    size: '1000',
  }),
  previewCase({
    id: 'manager-gathering-task-preview-tools-alternatives-640',
    size: '640',
  }),
  playerDetailCase({
    id: 'player-gathering-tool-alternatives-detail-second-1280',
    held: 'second',
    size: '1280',
  }),
  playerDetailCase({
    id: 'player-gathering-tool-alternatives-detail-second-1024',
    held: 'second',
    size: '1024',
  }),
  playerDetailCase({
    id: 'player-gathering-tool-alternatives-detail-both-1280',
    held: 'both',
    size: '1280',
  }),
  playerDetailCase({
    id: 'player-gathering-tool-alternatives-detail-both-1024',
    held: 'both',
    size: '1024',
  }),
  playerDetailCase({
    id: 'player-gathering-tool-alternatives-detail-none-1280',
    held: 'none',
    size: '1280',
  }),
  playerDetailCase({
    id: 'player-gathering-tool-alternatives-detail-none-1024',
    held: 'none',
    size: '1024',
  }),
]);
