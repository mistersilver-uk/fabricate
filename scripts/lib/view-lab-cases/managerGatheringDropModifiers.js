/**
 * A d100 task's Drops tab beside its rail, with a drop rule opened in place to its chance
 * modifiers: the tab at 1280 and at the stacking width, where the rail docks beneath the editor,
 * the rule's condition and character cards at 1280, 1000 and 640, the character-modifier search open, and a condition and a library modifier attached.
 * A new rule's component search finds components by a tag, at the same three widths, and a long
 * name found by a long tag at 640.
 */

import {
  ANCHORED_POPOVER_SOURCES,
  GATHERING_ROUTE_MODEL_PATTERN,
  GATHERING_TASK_EDITOR_PATTERN,
  REQUIREMENT_SUGGESTION,
  TYPEAHEAD_COMBOBOX_SOURCE,
} from './caseConstants.js';
import { managerCase } from './caseFactories.js';

const RESULTS = [
  'Gathering',
  { selector: '#manager-gathering-nav-tasks' },
  {
    selector:
      '[data-gathering-task-id="hb-task-slowbloom"] .fabricate-icon-button[aria-label^="Edit"]',
  },
  { selector: '[data-gathering-task-tab="results"]' },
];
const DROP = 'hb-slowbloom-drop';
const OPEN_DROP = Object.freeze({ selector: `[data-sortable-disclosure="${DROP}"]` });
// The Drops tab keeps its rail: the manager holds the d100 rail in its inspector column.
const RAILED =
  '.fabricate-manager:has(aside.manager-inspector [data-gathering-task-results-rail="d100"])';
// The opened row's body; a closed row keeps its body hidden, so `.is-expanded` is what shows.
const BODY = `${RAILED} .is-expanded[data-gathering-task-drop-id="${DROP}"] [data-gathering-drop-modifier-body]`;
const CALLOUT =
  '[data-gathering-task-panel="results"] > [data-tab-heading] > [data-checks-mode-callout="gathering:d100"]';
const SOURCES = Object.freeze([
  GATHERING_ROUTE_MODEL_PATTERN,
  GATHERING_TASK_EDITOR_PATTERN,
  /^src\/ui\/svelte\/apps\/manager\/environment\/(?:GatheringModifierEditor|GatheringInspectorRail)\.svelte$/,
]);
const NEW_SEARCH = '[data-gathering-task-drop-rules] [data-recipe-option-search]';
const WIDTHS = [
  ['manager-gathering-task-drop-modifiers-normal', 1280, null],
  ['manager-gathering-task-drop-modifiers-1000', 1000, { width: 1000, height: 1000 }],
  ['manager-gathering-task-drop-modifiers-640', 640, { width: 640, height: 1000 }],
];

function dropCase({ id, label, steps = [], expectSelector, position = null, kinds = [], ...rest }) {
  return managerCase({
    id,
    label: `Manager — Gathering task drop rules: ${label}`,
    // Beyond the smoke: its walk opens no drop rule.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [...RESULTS, ...steps],
    expectView: 'gathering-task-edit',
    expectSelector,
    ...(position && { position }),
    kinds: ['manager', 'environments', ...kinds],
    sourceMatches: SOURCES,
    ...rest,
  });
}

export const CASES = Object.freeze([
  // The Drops tab beside its rail: the drop rules edit their modifiers in their own rows.
  ...[
    ['results', null],
    ['results-narrow', { width: 1000, height: 720 }],
  ].map(([suffix, position]) =>
    dropCase({
      id: `manager-gathering-task-editor-${suffix}`,
      label: `the Drops tab beside its rail${position ? ', narrow' : ''}`,
      position,
      expectSelector: `${RAILED} ${CALLOUT}`,
      expectCenterHit: '[data-gathering-task-tab="results"]',
    })
  ),
  // At the stacking width the rail docks beneath the editor, holding the d100 roll.
  dropCase({
    id: 'manager-gathering-task-editor-stacked',
    label: 'the Drops tab at the stacking width, its rail docked',
    smokeLabels: ['manager-gathering-task-editor-stacked'],
    reaches: 'exact',
    position: { width: 1000, height: 720 },
    expectSelector: `${RAILED}:not([data-gathering-task-layout]) ${CALLOUT}`,
    expectCenterHit: '[data-gathering-task-tab="results"]',
    kinds: ['responsive'],
  }),
  // The opened rule's condition cards side by side over its character card, at each width.
  ...WIDTHS.map(([id, width, position]) =>
    dropCase({
      id,
      label: `a rule opened to its chance modifiers at ${width}px`,
      position,
      steps: [OPEN_DROP, { selector: `[data-gathering-task-drop-id="${DROP}"]`, scroll: true }],
      expectSelector: `${BODY} [data-gathering-drop-condition-modifiers="biome"]`,
      expectNoHorizontalOverflow: '[data-gathering-task-drop-rules]',
      kinds: position ? ['responsive'] : [],
    })
  ),
  dropCase({
    id: 'manager-gathering-task-drop-modifier-suggestions',
    label: 'an opened rule, its character-modifier list open',
    steps: [
      OPEN_DROP,
      { selector: '[data-gathering-drop-character-modifiers]', scroll: true },
      { selector: `${BODY} [data-gathering-drop-character-modifier-search] input`, fill: 'i' },
    ],
    expectSelector:
      '.fabricate-manager > .fabricate-typeahead-list[data-gathering-drop-character-modifier-suggestions]' +
      ' [data-gathering-drop-character-modifier-suggestion]',
    sourceMatches: [...SOURCES, TYPEAHEAD_COMBOBOX_SOURCE, ...ANCHORED_POPOVER_SOURCES],
  }),
  // A condition modifier's one-line rule row, which an empty card never draws.
  dropCase({
    id: 'manager-gathering-task-drop-condition-modifier-attached',
    label: 'an opened rule with an attached condition modifier',
    steps: [
      OPEN_DROP,
      {
        selector: `${BODY} [data-gathering-drop-condition-modifier-picker="biome"] .fabricate-icon-button`,
      },
      { selector: `${BODY} [data-gathering-drop-condition-modifiers="biome"]`, scroll: true },
    ],
    expectSelector: `${BODY} [data-gathering-drop-condition-modifiers="biome"] [data-gathering-drop-modifier-id]`,
  }),
  // A library modifier's reference row, its operator select and sign tone with its bounds.
  dropCase({
    id: 'manager-gathering-task-drop-character-modifier-attached',
    label: 'an opened rule with an attached character modifier',
    steps: [
      OPEN_DROP,
      { selector: `${BODY} [data-gathering-drop-character-modifier-search] input`, fill: 'Herb' },
      {
        selector: '[data-gathering-drop-character-modifier-suggestion="hb-mod-herbalism-training"]',
      },
      { selector: `${BODY} [data-gathering-drop-character-modifier-ref]`, scroll: true },
    ],
    expectSelector:
      `${BODY} [data-gathering-drop-character-modifier-ref]` +
      ' .manager-character-modifier-operator-select.is-positive .fabricate-select-trigger',
  }),
  // A new rule's search typed with a tag: Antitoxin is found by its `potion` tag alone.
  ...WIDTHS.map(([modifiersId, width, position]) =>
    dropCase({
      id: modifiersId.replace('drop-modifiers', 'drop-tag-search'),
      label: `a new rule's component search, found by a tag, at ${width}px`,
      position,
      steps: [
        { selector: '[data-gathering-add-drop="footer"]' },
        { selector: NEW_SEARCH, fill: 'potion' },
        // The pointer off the panel, which now opens under the adder it was pressed on.
        { selector: NEW_SEARCH, hover: true },
      ],
      expectSelector: `${REQUIREMENT_SUGGESTION}[data-recipe-option-suggestion="hb-antitoxin"]`,
      sourceMatches: [...SOURCES],
      kinds: position ? ['responsive'] : [],
    })
  ),
  // Add drop rule focuses the new rule's empty search with its list shut, under the pointer.
  ...[WIDTHS[0], WIDTHS[2]].map(([modifiersId, width, position]) =>
    dropCase({
      id: modifiersId.replace('drop-modifiers', 'drop-added'),
      label: `a new rule's search just after Add drop rule, its list shut, at ${width}px`,
      position,
      steps: [{ selector: '[data-gathering-add-drop="footer"]' }],
      expectSelector: `${NEW_SEARCH}[aria-expanded="false"]:focus`,
      sourceMatches: [...SOURCES, TYPEAHEAD_COMBOBOX_SOURCE],
      kinds: position ? ['responsive'] : [],
    })
  ),
  // A click into the new rule's empty search lists every component, and ArrowUp takes the cursor
  // to the last one, scrolling the bounded panel to its end.
  ...WIDTHS.flatMap(([modifiersId, width, position]) =>
    [
      ['drop-list-open', 'open, listing every component', []],
      ['drop-list-scrolled', 'scrolled to its last component', [{ press: 'ArrowUp' }]],
    ].map(([name, what, keys]) =>
      dropCase({
        id: modifiersId.replace('drop-modifiers', name),
        label: `a new rule's empty search ${what}, at ${width}px`,
        position,
        steps: [
          { selector: '[data-gathering-add-drop="footer"]' },
          { selector: NEW_SEARCH },
          ...keys.map((key) => ({ selector: NEW_SEARCH, ...key })),
        ],
        expectSelector: REQUIREMENT_SUGGESTION,
        sourceMatches: [...SOURCES, TYPEAHEAD_COMBOBOX_SOURCE],
        kinds: position ? ['responsive'] : [],
      })
    )
  ),
  // The Drops tab at 640, with no component browser above its rules.
  dropCase({
    id: 'manager-gathering-task-editor-results-640',
    label: 'the Drops tab at 640px',
    position: WIDTHS[2][2],
    expectSelector: `${RAILED} ${CALLOUT}`,
    kinds: ['responsive'],
  }),
  // A long name and a long tag at 640: the tag is capped, so the name keeps the width.
  dropCase({
    id: 'manager-gathering-task-drop-tag-search-long-640',
    label: "a new rule's search finding a long name by a long tag at 640px",
    query: { system: 'lab-herbalism', gatheringSystemMode: 'long-component-tag' },
    position: WIDTHS[2][2],
    steps: [
      { selector: '[data-gathering-add-drop="footer"]' },
      {
        selector: '[data-gathering-task-drop-rules] [data-recipe-option-search]',
        fill: 'reagent',
      },
      // The pointer off the panel, and the keyboard cursor on the option, its tag hint highlighted.
      { selector: '[data-gathering-task-drop-rules] [data-recipe-option-search]', hover: true },
      {
        selector: '[data-gathering-task-drop-rules] [data-recipe-option-search]',
        press: 'ArrowDown',
      },
    ],
    expectSelector: `${REQUIREMENT_SUGGESTION}[data-recipe-option-suggestion="hb-antitoxin"]`,
    sourceMatches: [...SOURCES],
    kinds: ['responsive'],
  }),
]);
