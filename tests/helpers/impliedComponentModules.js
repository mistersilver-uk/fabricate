// Modules a component or a listed raw module needs that no suite's list repeats, so the harness adds
// them beside it: the one shared focus-tooltip lifecycle for its users (`ListRow`'s, with the
// tooltip context's key) and `Chip`'s root frame.
const COMPONENTS = 'src/ui/svelte/components';
const FOCUS_TOOLTIP_MODULE = 'src/ui/svelte/util/focusTooltip.svelte.js';
const CHIP_FRAME_MODULE = `${COMPONENTS}/ChipFrame.svelte`;
const RUN_DETAIL = 'src/ui/svelte/apps/journal/RunDetail.svelte';
const HEADER_META_MODULE = 'src/ui/svelte/apps/journal/journalHeaderMeta.js';
const ALL_OF_LABEL_MODULE = 'src/ui/presenters/allOfLabel.js';
const ALL_OF_LABEL_MODULES = [ALL_OF_LABEL_MODULE, 'src/utils/ingredientOptionLeaves.js'];
// The result readers that name a result All-of Alternative through the shared label; all but
// `awardChoiceRows` also test for one through the choice-group shape.
const ALL_OF_NAME_MODULES = [ALL_OF_LABEL_MODULE, 'src/ui/svelte/util/foundryLocalize.js'];
const RESULT_ALL_OF_READERS = [
  'src/ui/presenters/resultOutputRows.js',
  'src/ui/presenters/runAwardChoiceProjection.js',
  'src/ui/model/recipeBrowserModel.js',
];
const RESULT_ALL_OF_MODULES = [...ALL_OF_NAME_MODULES, 'src/utils/choiceGroupShape.js'];
// The Journal readers of `historyPresentation.js`, which names a recorded All-of option; `RunDetail`
// is one, and its entry below lists the label beside its header meta.
const HISTORY_PRESENTATION_READERS = [
  'StepDetails',
  'HistoricalRunDetail',
  'RecoveryEvidence',
  'iterative/WorkpieceView',
].map((name) => `src/ui/svelte/apps/journal/${name}.svelte`);
// The requirement row's closure localizes through the app root's context, not the host bridge.
const CONTEXT_LOCALIZED_NAMES = [
  'PickerRow',
  'PickerRowAmount',
  'PickerRowKindMenu',
  'PickerRowNameField',
  'PickerRowRangeCell',
  'PickerRowRewardBody',
  'PickerRowTagField',
  'KindAdder',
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
    // An All-of option is named by the shared label over the leaf helper wherever it is drawn.
    [`${COMPONENTS}/ChoiceGroup.svelte`, ALL_OF_LABEL_MODULES],
    ['src/ui/svelte/apps/crafting/detail/RequirementRail.svelte', [ALL_OF_LABEL_MODULE]],
    ...HISTORY_PRESENTATION_READERS.map((path) => [path, ALL_OF_LABEL_MODULES]),
    [RUN_DETAIL, [HEADER_META_MODULE, ...ALL_OF_LABEL_MODULES]],
    ...RESULT_ALL_OF_READERS.map((path) => [path, RESULT_ALL_OF_MODULES]),
    ['src/ui/presenters/awardChoiceRows.js', ALL_OF_NAME_MODULES],
    ...CONTEXT_LOCALIZED_COMPONENTS.map((path) => [path, CONTEXT_LOCALIZER_MODULES]),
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
  ])
);
