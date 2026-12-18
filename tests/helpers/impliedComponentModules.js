// Modules a component needs that no suite's list repeats, so the harness adds them beside it: the
// one shared focus-tooltip lifecycle for its users (`ListRow`'s, with the
// tooltip context's key) and `Chip`'s root frame.
const COMPONENTS = 'src/ui/svelte/components';
const FOCUS_TOOLTIP_MODULE = 'src/ui/svelte/util/focusTooltip.svelte.js';
const CHIP_FRAME_MODULE = `${COMPONENTS}/ChipFrame.svelte`;
const RUN_DETAIL = 'src/ui/svelte/apps/journal/RunDetail.svelte';
const HEADER_META_MODULE = 'src/ui/svelte/apps/journal/journalHeaderMeta.js';
// The requirement row's, the choice group's, the validation surface's, the table's and the set
// picker's closures localize through the app root's context, not the host bridge.
const CONTEXT_LOCALIZED_NAMES = [
  'ChoiceGroup',
  'EditorValidationSurface',
  'ChoiceGroupAwardHeader',
  'PickerRow',
  'PickerRowAmount',
  'PickerRowKindMenu',
  'PickerRowNameField',
  'PickerRowRangeCell',
  'PickerRowRewardBody',
  'PickerRowTagField',
  'KindAdder',
  'DataTable',
  'SetPicker',
];
/** The components a root hands its localizer to, so a harness mounting one supplies that context. */
export const CONTEXT_LOCALIZED_COMPONENTS = Object.freeze(
  CONTEXT_LOCALIZED_NAMES.map((name) => `${COMPONENTS}/${name}.svelte`)
);
/** The module whose `APP_LOCALIZER` key a harness reads from the compiled tree it mounts. */
export const APP_LOCALIZER_MODULE = 'src/ui/svelte/util/appLocalizer.js';
const CONTEXT_LOCALIZER_MODULES = [
  APP_LOCALIZER_MODULE,
  'src/ui/svelte/util/localizeOrWith.js',
  'src/utils/fillPlaceholders.js',
  'src/utils/localizeWithFallback.js',
];
export const IMPLIED_MODULES = Object.freeze(
  new Map([
    ...['Button', 'IconButton', 'Stepper'].map((name) => [
      `${COMPONENTS}/${name}.svelte`,
      [FOCUS_TOOLTIP_MODULE],
    ]),
    [`${COMPONENTS}/ListRow.svelte`, [FOCUS_TOOLTIP_MODULE, 'src/ui/svelte/util/appLocalizer.js']],
    [`${COMPONENTS}/Chip.svelte`, [CHIP_FRAME_MODULE]],
    // The `multiple` group's box and count template, in every tree that draws the group.
    [
      `${COMPONENTS}/RadioCardGroup.svelte`,
      [`${COMPONENTS}/SelectionCheckbox.svelte`, 'src/utils/fillPlaceholders.js'],
    ],
    [RUN_DETAIL, [HEADER_META_MODULE]],
    ...CONTEXT_LOCALIZED_COMPONENTS.map((path) => [path, CONTEXT_LOCALIZER_MODULES]),
    // The interim All-of row: a read-only `ListRow` named by the shared label.
    [
      `${COMPONENTS}/ChoiceGroup.svelte`,
      [
        ...CONTEXT_LOCALIZER_MODULES,
        `${COMPONENTS}/ListRow.svelte`,
        `${COMPONENTS}/Medallion.svelte`,
        'src/ui/presenters/allOfLabel.js',
        'src/utils/ingredientOptionLeaves.js',
      ],
    ],
    // The row's tag arm and level cell, drawn by every tree that draws the row.
    [
      `${COMPONENTS}/PickerRow.svelte`,
      [...CONTEXT_LOCALIZER_MODULES, `${COMPONENTS}/PickerRowTagField.svelte`],
    ],
    [
      'src/ui/svelte/apps/manager/recipe/RecipeIngredientsTab.svelte',
      ['src/ui/svelte/apps/manager/recipe/createEntrySeam.js'],
    ],
    [
      `${COMPONENTS}/SearchablePopoverPanel.svelte`,
      [`${COMPONENTS}/SearchablePopoverFooterOffer.svelte`],
    ],
    // The table's declarative cells: their model, the chip and both action buttons.
    [
      `${COMPONENTS}/DataTable.svelte`,
      [
        ...CONTEXT_LOCALIZER_MODULES,
        'src/ui/svelte/util/dataTableCells.js',
        'src/utils/scalars.js',
        `${COMPONENTS}/Button.svelte`,
        `${COMPONENTS}/Chip.svelte`,
        `${COMPONENTS}/IconButton.svelte`,
      ],
    ],
    // The select's tree level, drawn in every row of every tree that draws the select.
    [`${COMPONENTS}/Select.svelte`, [`${COMPONENTS}/SelectOptionLevel.svelte`]],
  ])
);
