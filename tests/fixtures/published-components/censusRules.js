/**
 * The rules the published-component census in `tests/published-component-manifest.test.js` pins:
 * the sheet rules that draw a published button, and every selector that reads a shipped `aria`
 * key or an attribute a published component drives, beside what keeps it off a published control.
 */

/** The manager layout classes a sheet rule reaches a chip under; no extension target sits in one. */
export const CHIP_LAYOUT_ANCESTORS = new Set([
  'manager-tools-authority-heading',
  'manager-recipe-steps-requirements',
  'manager-recipe-name-row',
  'manager-vocabulary-row',
  'manager-component-tag-run',
  'fabricate-tree-table-name',
]);

/**
 * The published `Button`: the classes `role`, `fullWidth`, `size` and `pressed` write beside its
 * root, which `Button.svelte` is held to, and the classes under which a sheet rule redraws a button,
 * no extension target sitting in one. `disables` says a published key writes `disabled`, so
 * `:disabled` keeps no selector off the button.
 */
export const BUTTON = Object.freeze({
  root: 'fabricate-button',
  writable: new Set([
    'is-primary',
    'is-ghost',
    'is-danger',
    'is-dashed',
    'is-warning-action',
    'is-info-action',
    'is-accent-action',
    'is-urgent-action',
    'is-confirm-action',
    'is-pressed',
    'is-unavailable',
    'is-full-width',
    'is-size-24',
    'is-size-26',
    'is-size-28',
    'is-size-30',
    'is-size-38',
  ]),
  ancestors: new Set([
    'manager-tool-inspector-foot',
    'manager-knowledge-reset-actions',
    'manager-knowledge-row-actions',
    'manager-component-entry-row-actions',
    'manager-component-entry-danger-body',
    'manager-drop-inspector-stack',
    'fab-bulk-edit-dock',
    'manager-tool-edit-actions',
    'manager-environment-drop-adjustment-row',
    'manager-checks-tier-add',
    'manager-salvage-stage-add',
    'fabricate-filter-bar',
    'manager-vocabulary-confirm',
    'manager-vocabulary-form-fields',
    'manager-checks-trigger-presets',
    'manager-task-drop-controls',
    'manager-drop-editor-actions',
    'manager-setup-links',
    'fab-ic-actions',
    'fab-ic-identity-head',
    'fab-bulk-delete-card',
    'fab-im-toolbar',
    'fab-im-promote-actions',
    'manager-import-mapping-row',
    'manager-scoped-copy-head',
    'manager-scoped-shared-head',
    'manager-scoped-roster-system',
  ]),
  drawsChildren: 'caller',
  disables: true,
  // The pressed face opts out of forced colours, so its ring names CanvasText there.
  forcedRings: Object.freeze([
    'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.fabricate-button.fabricate-button.is-pressed:focus-visible',
    'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-urgent-action:focus-visible',
  ]),
});

/** The 47 sheet rules that draw a published button, none with a compound above its root. */
export const BUTTON_FAMILY_RULES = Object.freeze([
  'styles/fabricate-manager-shell.css: .fabricate-button.fabricate-button.fabricate-button',
  'styles/fabricate-manager-shell.css: .fabricate-button.fabricate-button.fabricate-button.is-primary',
  'styles/fabricate-manager-shell.css: .fabricate-button.fabricate-button.fabricate-button.is-ghost:not(:disabled, .is-unavailable)',
  "styles/fabricate-manager-shell.css: .fabricate-button.fabricate-button.fabricate-button.is-ghost:not(:disabled, [aria-disabled='true']):hover",
  'styles/fabricate-manager-shell.css: .fabricate-button.fabricate-button.fabricate-button.is-dashed',
  'styles/fabricate-manager-shell.css: .fabricate-button.fabricate-button.fabricate-button.is-dashed:not(:disabled, .is-unavailable)',
  "styles/fabricate-manager-shell.css: .fabricate-button.fabricate-button.fabricate-button.is-dashed:not(:disabled, [aria-disabled='true']):hover",
  'styles/fabricate-manager-shell.css: .fabricate-button.fabricate-button.fabricate-button.is-full-width',
  'styles/fabricate-manager-tool-library-knowledge-components.css: .fabricate-button.fabricate-button.fabricate-button.is-size-38',
  'styles/fabricate-manager-tool-library-knowledge-components.css: .fabricate-button.fabricate-button.fabricate-button.is-size-28',
  'styles/fabricate-manager-tool-library-knowledge-components.css: .fabricate-button.fabricate-button.fabricate-button.is-size-30',
  'styles/fabricate-manager-tool-library-knowledge-components.css: .fabricate-button.fabricate-button.fabricate-button.is-size-24',
  'styles/fabricate-manager-tool-library-knowledge-components.css: .fabricate-button.fabricate-button.fabricate-button.is-size-26',
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button',
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button',
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button:disabled',
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-unavailable',
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button',
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button:focus',
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button:focus-visible',
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-primary:not(:disabled, .is-unavailable)',
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-danger:not(:disabled, .is-unavailable)',
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-warning-action:not(:disabled, .is-unavailable)',
  "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button:not(:disabled, [aria-disabled='true']):hover",
  "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-primary:not(:disabled, [aria-disabled='true']):hover",
  "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-danger:not(:disabled, [aria-disabled='true']):hover",
  "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-warning-action:not(:disabled, [aria-disabled='true']):hover",
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button i',
  "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button[aria-busy='true']:not(:disabled)",
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-info-action:not(:disabled, .is-unavailable)',
  "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-info-action:not(:disabled, [aria-disabled='true']):hover",
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-accent-action:not(:disabled, .is-unavailable)',
  "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-accent-action:not(:disabled, [aria-disabled='true']):hover",
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-urgent-action:not(:disabled, .is-unavailable)',
  "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-urgent-action:not(:disabled, [aria-disabled='true']):hover",
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-confirm-action:not(:disabled, .is-unavailable)',
  "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-confirm-action:not(:disabled, [aria-disabled='true']):hover",
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.fabricate-button.fabricate-button.is-pressed:not(:disabled, .is-unavailable)',
  "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.fabricate-button.fabricate-button.is-pressed:not(:disabled, [aria-disabled='true']):hover",
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.fabricate-button.fabricate-button.is-pressed:disabled',
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.fabricate-button.fabricate-button.is-pressed.is-unavailable',
  // The forced-colours block repaints the same three in the reader's palette, and names the ring
  // of a pressed or urgent button CanvasText.
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.fabricate-button.fabricate-button.is-pressed:not(:disabled, .is-unavailable)',
  "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.fabricate-button.fabricate-button.is-pressed:not(:disabled, [aria-disabled='true']):hover",
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.fabricate-button.fabricate-button.is-pressed:disabled',
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.fabricate-button.fabricate-button.is-pressed.is-unavailable',
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.fabricate-button.fabricate-button.is-pressed:focus-visible',
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-urgent-action:focus-visible',
]);
/** The rule no published button can match, which fails closed: an anchor's, since `tag` is unpublished. */
export const BUTTON_UNMATCHED_RULES = Object.freeze([
  'styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button:is(a)',
]);
/** The sheet rule a button matches only through a `data-*` hook Fabricate writes. */
export const BUTTON_DATA_HOOK_RULES = Object.freeze([
  'styles/fabricate-manager-library.css: .fabricate-button.fabricate-button.fabricate-button[data-essence-sort-direction]',
]);

/** The marker of a rule that draws a published `Button`'s own face, which `BUTTON_FAMILY_RULES` pins. */
export const BUTTON_FACE = 'button-face';
/** Why a rule on a `Select` trigger or option reads no attribute a companion sets. */
const SELECT_TRIGGER_REASON = Object.freeze({
  reason:
    'the published Select publishes no disabled or readonly, so its trigger takes no aria-disabled',
});
/**
 * Why a rule on a `ListRow` row reads the `aria-pressed` and `aria-disabled` its `selected` and
 * `busy` write.
 */
const LIST_ROW_FACE_REASON = Object.freeze({
  reason:
    "the rule draws the published ListRow's own selected or hover face, which `selected` and `busy` drive as its group states",
});
/** Why a rule on a `Disclosure` head reads the `aria-disabled` its `disabled` key writes. */
const DISCLOSURE_HEAD_REASON = Object.freeze({
  reason:
    "the rule draws the published Disclosure's own disabled face, which `disabled` writes as its group states, and the entry takes no aria key",
});
/** Why a rule on an `ActionMenu` item reads the `aria-disabled` an item's `disabledReason` writes. */
const ACTION_MENU_ITEM_REASON = Object.freeze({
  reason:
    "the rule draws the published ActionMenu's own unavailable item, which an item's `disabled` and `disabledReason` write as its group states",
});
const SELECT_OPTION_REASON = Object.freeze({
  reason:
    "the published Select's options are { value, label } by contract, so no in-contract row takes aria-disabled",
});

/**
 * Why a rule reads the `aria-invalid` a companion writes on the published expression field: it
 * draws the published `Field`'s own invalid face, which that pairing meets on purpose.
 */
const FIELD_INVALID_REASON = Object.freeze({
  reason:
    "the rule draws the published Field's own invalid face, which a control in its slot meets with aria-invalid, as the Field and RollDataExpressionInput groups state",
});
const ROW_FORMULA_REASON = Object.freeze({
  reason:
    'the input needs data-recipe-option-formula, a reserved hook no companion passes, which only Fabricate’s own row amount and choice group selection write',
});
const STEPS_ASIDE_REASON = Object.freeze({
  reason:
    "the task editor's baseline reads aria-invalid only to stop matching, so the published Field's own invalid face applies",
});

const RANGE_CELL_REASON = Object.freeze({
  reason:
    'the input needs data-recipe-range, a reserved hook no companion passes, which only the range cell of Fabricate’s own choice group writes',
});
const SELECT_INVALID_REASON = Object.freeze({
  reason: 'the published Select publishes no invalid, so its trigger takes no aria-invalid',
});
const STEPPER_INVALID_REASON = Object.freeze({
  reason:
    'the published Stepper publishes no invalid and no aria key, so its input takes no aria-invalid',
});
const WORLD_TOOL_FORMULA_REASON = Object.freeze({
  reason:
    "the rule is a manager page's own formula field, under a class no published closure spells",
});

/**
 * Every selector that reads a shipped `aria` key or a `DRIVEN_ARIA` attribute, as written, beside
 * what keeps it off a published control: a pinned ancestor above it, which no extension target
 * sits under; a class the element holding the attribute needs, which no published closure
 * spells; `BUTTON_FACE`, for a rule `BUTTON_FAMILY_RULES` pins as drawing the button; or a stated
 * `{ reason }` where a published closure spells the class.
 */
export const ARIA_KEY_SELECTORS = Object.freeze([
  [
    "src/ui/svelte/apps/interactables/InteractablesManagerRoot.svelte: .fab-im-toolbar :global(.fabricate-button[aria-expanded='true'])",
    'fab-im-toolbar',
  ],
  [
    "styles/fabricate-manager-library.css: .fabricate-field.fabricate-field.is-invalid input:not(.fab-stepper-input, [data-recipe-option-formula]):not([type='radio'], [type='checkbox'], [type='search']):not([type='range'])[aria-invalid='true']",
    FIELD_INVALID_REASON,
  ],
  [
    "styles/fabricate-manager-library.css: .fabricate-field.fabricate-field.is-invalid textarea[aria-invalid='true']",
    FIELD_INVALID_REASON,
  ],
  [
    'styles/fabricate-manager-recipe-editor.css: .fabricate-picker-row input[data-recipe-option-formula][aria-invalid="true"]',
    ROW_FORMULA_REASON,
  ],
  [
    'styles/fabricate-manager-recipe-editor.css: .fabricate-choice-group input[data-recipe-option-formula][aria-invalid="true"]',
    ROW_FORMULA_REASON,
  ],
  [
    'styles/fabricate-manager-recipe-editor.css: .fabricate-manager input[data-recipe-option-formula][aria-invalid="true"]',
    ROW_FORMULA_REASON,
  ],
  [
    'styles/fabricate-manager-recipe-editor.css: .fabricate-choice-group .manager-recipe-range-cell .fabricate-field.fabricate-field input[data-recipe-range][aria-invalid="true"]',
    RANGE_CELL_REASON,
  ],
  [
    'styles/fabricate-manager-rail-gathering.css: .fabricate-manager\n' +
      '  .manager-gathering-task-edit-view\n' +
      '  :is(\n' +
      '    input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([data-recipe-option-formula]):not([data-recipe-option-search]):not([aria-invalid="true"]):not(.fab-stepper-input),\n' +
      '    textarea:not([aria-invalid="true"])\n' +
      '  )',
    STEPS_ASIDE_REASON,
  ],
  [
    "styles/fabricate-select.css: .fabricate-select-trigger[aria-invalid='true']",
    SELECT_INVALID_REASON,
  ],
  [
    "styles/fabricate-select.css: .fabricate-select-trigger[aria-invalid='true'] .fabricate-select-value-placeholder",
    SELECT_INVALID_REASON,
  ],
  [
    "src/ui/svelte/apps/manager/checks/CheckCharacterValueField.svelte: .manager-checks-value-field :global(.manager-checks-value-path.is-danger[aria-invalid='true'])",
    'manager-checks-value-path',
  ],
  [
    "src/ui/svelte/apps/manager/checks/CheckCharacterValueField.svelte: .manager-checks-value-field :global(.manager-checks-value-path.is-warning[aria-invalid='true'])",
    'manager-checks-value-path',
  ],
  [
    "src/ui/svelte/apps/manager/checks/CheckPromptOptions.svelte: .manager-checks-prompt-options-expression[aria-invalid='true']",
    'manager-checks-prompt-options-expression',
  ],
  [
    "src/ui/svelte/apps/manager/scoped/WorldToolEntryPage.svelte: :global(.manager-world-tool-entry-formula) input[aria-invalid='true']",
    WORLD_TOOL_FORMULA_REASON,
  ],
  [
    "src/ui/svelte/components/Stepper.svelte: .fab-stepper:not(.is-vertical):has(> .fab-stepper-input[aria-invalid='true'])",
    STEPPER_INVALID_REASON,
  ],
  [
    "src/ui/svelte/components/Stepper.svelte: .fab-stepper:not(.is-vertical):has(> .fab-stepper-input[aria-invalid='true'])\n    .fab-stepper-adjunct:not(:disabled, :hover)",
    STEPPER_INVALID_REASON,
  ],
  [
    "src/ui/svelte/components/Stepper.svelte: .fab-stepper.is-vertical .fab-stepper-input[aria-invalid='true']",
    STEPPER_INVALID_REASON,
  ],
  [
    "src/ui/svelte/components/Stepper.svelte: .fab-stepper-input[aria-invalid='true'][data-stepper-endpoint]:not(:focus-visible)",
    STEPPER_INVALID_REASON,
  ],
  [
    "src/ui/svelte/components/Stepper.svelte: .fab-stepper-input[aria-invalid='true']:not(:focus-visible)::placeholder",
    STEPPER_INVALID_REASON,
  ],
  [
    "styles/fabricate-list-primitives.css: .fabricate-list-row:has(> .fabricate-list-row-open[aria-pressed='true'])",
    LIST_ROW_FACE_REASON,
  ],
  [
    "styles/fabricate-list-primitives.css: .fabricate-list-row.is-danger:has(> .fabricate-list-row-open[aria-pressed='true'])",
    LIST_ROW_FACE_REASON,
  ],
  [
    "styles/fabricate-list-primitives.css: .fabricate-list-row:not(.is-danger):has(> .fabricate-list-row-open[aria-pressed='true'])",
    LIST_ROW_FACE_REASON,
  ],
  [
    "styles/fabricate-list-primitives.css: .fabricate-list-row:not(.is-danger):has(> .fabricate-list-row-open:enabled:hover:not([aria-pressed='true'], [aria-disabled='true']))",
    LIST_ROW_FACE_REASON,
  ],
  [
    "src/ui/svelte/apps/InteractableConfigRoot.svelte: .fab-ic-actions :global(.fabricate-button[aria-pressed='true'])",
    'fab-ic-actions',
  ],
  [
    "src/ui/svelte/apps/InteractableConfigRoot.svelte: .fab-ic-actions :global(.fabricate-button[aria-pressed='false'] .fab-ic-state-glyph)",
    'fab-ic-actions',
  ],
  [
    "src/ui/svelte/apps/manager/BulkStagingInset.svelte: :global(.fab-bulk-inset button.fab-bulk-inset-row:not([aria-pressed='true']):enabled:hover)",
    'fab-bulk-inset-row',
  ],
  [
    "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button[aria-busy='true']:not(:disabled)",
    BUTTON_FACE,
  ],
  [
    "styles/fabricate-manager-shell.css: .fabricate-button.fabricate-button.fabricate-button.is-ghost:not(:disabled, [aria-disabled='true']):hover",
    BUTTON_FACE,
  ],
  [
    "styles/fabricate-manager-shell.css: .fabricate-button.fabricate-button.fabricate-button.is-dashed:not(:disabled, [aria-disabled='true']):hover",
    BUTTON_FACE,
  ],
  [
    "styles/fabricate-list-primitives.css: .fabricate-list-row:not(.is-danger):has(> .fabricate-list-row-open:enabled:hover:not([aria-pressed='true'], [aria-disabled='true']))",
    LIST_ROW_FACE_REASON,
  ],
  [
    "styles/fabricate-manager-recipe-editor.css: .fabricate-select .fabricate-select-trigger[data-routing-overview-tone='success']:not([aria-disabled='true']):not(:disabled)",
    SELECT_TRIGGER_REASON,
  ],
  [
    "styles/fabricate-manager-recipe-editor.css: .fabricate-select .fabricate-select-trigger[data-routing-overview-tone='warning']:not([aria-disabled='true']):not(:disabled)",
    SELECT_TRIGGER_REASON,
  ],
  [
    "styles/fabricate-manager-recipe-editor.css: .fabricate-select .fabricate-select-trigger[data-routing-overview-tone]:not([aria-disabled='true']):not(:disabled):focus-visible",
    SELECT_TRIGGER_REASON,
  ],
  [
    "styles/fabricate-manager-rail-gathering.css: .fabricate-disclosure.fabricate-disclosure .fabricate-disclosure-head:not([aria-disabled='true']):hover",
    DISCLOSURE_HEAD_REASON,
  ],
  [
    "styles/fabricate-manager-rail-gathering.css: .fabricate-disclosure.fabricate-disclosure .fabricate-disclosure-head[aria-disabled='true']",
    DISCLOSURE_HEAD_REASON,
  ],
  [
    "styles/fabricate-manager-rail-gathering.css: .fabricate-disclosure.fabricate-disclosure .fabricate-disclosure-head[aria-disabled='true'] > .fabricate-disclosure-chevron",
    DISCLOSURE_HEAD_REASON,
  ],
  [
    "styles/fabricate-manager-rail-gathering.css: .fabricate-disclosure.fabricate-disclosure .fabricate-disclosure-head[aria-disabled='true']",
    DISCLOSURE_HEAD_REASON,
  ],
  [
    "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button:not(:disabled, [aria-disabled='true']):hover",
    BUTTON_FACE,
  ],
  [
    "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-primary:not(:disabled, [aria-disabled='true']):hover",
    BUTTON_FACE,
  ],
  [
    "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-danger:not(:disabled, [aria-disabled='true']):hover",
    BUTTON_FACE,
  ],
  [
    "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-warning-action:not(:disabled, [aria-disabled='true']):hover",
    BUTTON_FACE,
  ],
  [
    "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-info-action:not(:disabled, [aria-disabled='true']):hover",
    BUTTON_FACE,
  ],
  [
    "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-accent-action:not(:disabled, [aria-disabled='true']):hover",
    BUTTON_FACE,
  ],
  [
    "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-urgent-action:not(:disabled, [aria-disabled='true']):hover",
    BUTTON_FACE,
  ],
  [
    "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.is-confirm-action:not(:disabled, [aria-disabled='true']):hover",
    BUTTON_FACE,
  ],
  [
    "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.fabricate-button.fabricate-button.is-pressed:not(:disabled, [aria-disabled='true']):hover",
    BUTTON_FACE,
  ],
  [
    "styles/fabricate-manager-rail-gathering.css: .fabricate-button.fabricate-button.fabricate-button.fabricate-button.is-pressed:not(:disabled, [aria-disabled='true']):hover",
    BUTTON_FACE,
  ],
  [
    "styles/fabricate-manager-tool-editor-environments.css: .fabricate-action-menu-panel button.manager-action-menu-item:hover:not(:disabled, [aria-disabled='true'])",
    ACTION_MENU_ITEM_REASON,
  ],
  [
    "styles/fabricate-manager-tool-editor-environments.css: .fabricate-action-menu-panel button.manager-action-menu-item[aria-disabled='true']",
    ACTION_MENU_ITEM_REASON,
  ],
  [
    "styles/fabricate-manager-tool-editor-environments.css: .fabricate-action-menu-panel button.manager-action-menu-item[aria-disabled='true'] > :not(.manager-action-menu-item-reason)",
    ACTION_MENU_ITEM_REASON,
  ],
  [
    "styles/fabricate-manager-tool-editor-environments.css: .fabricate-action-menu-panel button.manager-action-menu-item[aria-disabled='true'] > :not(.manager-action-menu-item-reason)",
    ACTION_MENU_ITEM_REASON,
  ],
  [
    "styles/fabricate-select.css: .fabricate-select-trigger[aria-disabled='true']",
    SELECT_TRIGGER_REASON,
  ],
  [
    "styles/fabricate-select.css: .fabricate-select-option[aria-disabled='true']",
    SELECT_OPTION_REASON,
  ],
  [
    "src/ui/svelte/components/ModifierPillSelect.svelte: :global(.manager-availability-multi .manager-availability-menu-button[aria-disabled='true'])",
    'manager-availability-menu-button',
  ],
  [
    "src/ui/svelte/components/ModifierPillSelect.svelte: :global(\n    .manager-availability-multi .manager-availability-menu-button[aria-disabled='true']:hover\n  )",
    'manager-availability-menu-button',
  ],
  [
    "src/ui/svelte/components/RangeBarMarker.svelte: .fab-band-strip-marker[aria-disabled='true']",
    'fab-band-strip-marker',
  ],
]);
