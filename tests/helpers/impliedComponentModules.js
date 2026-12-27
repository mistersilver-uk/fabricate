// Modules a component or a listed raw module needs that no suite's list repeats, so the harness adds
// them beside it: the one shared focus-tooltip lifecycle for its users (`ListRow`'s, with the
// tooltip context's key) and `Chip`'s root frame.
const COMPONENTS = 'src/ui/svelte/components';
const FOCUS_TOOLTIP_MODULE = 'src/ui/svelte/util/focusTooltip.svelte.js';
const CHIP_FRAME_MODULE = `${COMPONENTS}/ChipFrame.svelte`;
const RUN_DETAIL = 'src/ui/svelte/apps/journal/RunDetail.svelte';
const HEADER_META_MODULE = 'src/ui/svelte/apps/journal/journalHeaderMeta.js';
// The host-localized All-of label and the host-free join it binds, which a published closure reads.
const ALL_OF_JOIN_MODULE = 'src/ui/presenters/allOfJoin.js';
const ALL_OF_LABEL = ['src/ui/presenters/allOfLabel.js', ALL_OF_JOIN_MODULE];
const LEAF_MODULE = 'src/utils/ingredientOptionLeaves.js';
const ALL_OF_LABEL_MODULES = [...ALL_OF_LABEL, LEAF_MODULE];
// The result readers that name a result All-of Alternative through the shared label; all but
// `awardChoiceRows` also test for one through the choice-group shape.
const ALL_OF_NAME_MODULES = [...ALL_OF_LABEL, 'src/ui/svelte/util/foundryLocalize.js'];
const RESULT_ALL_OF_READERS = [
  'src/ui/presenters/resultOutputRows.js',
  'src/ui/presenters/runAwardChoiceProjection.js',
  'src/ui/model/recipeBrowserModel.js',
];
// The viewer's veiled-result reader, which every result reader masks a hidden result through.
const RESULT_IDENTITY_MODULES = [
  'src/ui/presenters/resultIdentity.js',
  'src/systems/discoveredResults.js',
  'src/models/disclosure.js',
];
const RESULT_ALL_OF_MODULES = [
  ...ALL_OF_NAME_MODULES,
  'src/utils/choiceGroupShape.js',
  ...RESULT_IDENTITY_MODULES,
];
// The Crafting detail's item details and the Journal's yield rows, read through the same reader.
const ITEM_DETAILS_MODULES = [
  ...RESULT_IDENTITY_MODULES,
  'src/ui/presenters/craftingDetailReaders.js',
  'src/ui/presenters/itemDetailsProjection.js',
  'src/ui/presenters/itemDetailsKeys.js',
  'src/models/recipeToolDisclosures.js',
  'src/models/toolDisplay.js',
  'src/utils/plainTextDescription.js',
];
const JOURNAL_YIELD_MODULES = [
  ...RESULT_IDENTITY_MODULES,
  'src/ui/presenters/journalYieldRows.js',
  'src/ui/presenters/gatheringRunYield.js',
];
// Gathering's target rule and what it reads: the task's placed biome check term and its rule.
const GATHERING_CHECK_TARGET_MODULES = [
  'src/systems/gatheringCheckTarget.js',
  'src/systems/gatheringBiomeCheckTerm.js',
  'src/systems/gatheringResolutionMode.js',
  'src/systems/gatheringRules.js',
  'src/systems/gatheringEventVisibility.js',
  'src/utils/rollExpressionAverage.js',
  'src/utils/rollFormulaRollability.js',
];
// The manual radio keys a radio group of frames or cards roams by.
const RADIO_ROAM_MODULE = 'src/ui/svelte/util/manualRadioRoam.js';
// What Gathering settings' tab view draws: the economy, the mode cards, the Readiness
// findings over the system validation report's sentences, and the shared snapshot headline.
const GATHERING_SETTINGS_DIR = 'src/ui/svelte/apps/manager/gathering-settings';
const GATHERING_SETTINGS_MODULES = Object.freeze([
  ...['localizeOr.js', 'localizeOrWith.js', 'tabCountMark.js'].map(
    (name) => `src/ui/svelte/util/${name}`
  ),
  ...['fillPlaceholders', 'localizeWithFallback', 'exportVersion', 'scalars'].map(
    (name) => `src/utils/${name}.js`
  ),
  'src/systems/gatheringModeChoice.js',
  'src/systems/gatheringResolutionMode.js',
  // Simple's check flag reads whether its own check is active.
  'src/systems/salvageCheckUsability.js',
  'src/utils/craftingCheckExpression.js',
  'src/systems/gatheringTaskModes.js',
  ...['gatheringModeOptions.js', 'modeCardBadges.js', 'ModeChangePanel.svelte'].map(
    (name) => `src/ui/svelte/apps/manager/${name}`
  ),
  ...[
    'gatheringModeChangeWarning.js',
    'gatheringModeRoute.svelte.js',
    'GatheringResolutionModeSection.svelte',
  ].map((name) => `src/ui/svelte/apps/manager/gathering-settings/${name}`),
  ...'Button Callout Caption Field Notice RadioCardGroup SelectionCheckbox'
    .split(' ')
    .map((name) => `${COMPONENTS}/${name}.svelte`),
  FOCUS_TOOLTIP_MODULE,
  RADIO_ROAM_MODULE,
  'src/ui/svelte/apps/manager/GatheringEconomyView.svelte',
  ...[
    'GatheringReadinessFindings.svelte',
    'GatheringSnapshotHeadline.svelte',
    'gatheringReadinessFindings.js',
    'gatheringSystemSnapshot.js',
    'gatheringSystemCounts.js',
    'gatheringSettingsTab.svelte.js',
    'GatheringRulesTab.svelte',
    'GatheringRuleCard.svelte',
    'GatheringRuleLimitStepper.svelte',
    'gatheringRuleDefs.js',
    'GatheringModeRules.svelte',
    'GatheringModeToggleCard.svelte',
    'gatheringModeToggles.js',
    'nodeEconomyCopy.js',
    'GatheringNodeEconomyCard.svelte',
  ].map((name) => `${GATHERING_SETTINGS_DIR}/${name}`),
  // The Resource nodes card's defaults: the task card's shared pool fields and their closure.
  'src/systems/gatheringNodeConfig.js',
  'src/systems/gatheringPoolWriteKey.js',
  'src/utils/scalars.js',
  'src/utils/rollFormulaRollability.js',
  'src/ui/svelte/util/announceAfterFocus.js',
  'src/ui/svelte/apps/manager/gatheringTaskSelectOptions.js',
  `${COMPONENTS}/RollDataExpressionInput.svelte`,
  'src/ui/svelte/apps/manager/gathering-task/NodePoolFields.svelte',
  'src/utils/failureResultPolicy.js',
  `${COMPONENTS}/StatusToggle.svelte`,
  'src/systems/gatheringRules.js',
  'src/systems/gatheringEventVisibility.js',
  `${COMPONENTS}/KickerHeading.svelte`,
  `${COMPONENTS}/EditorTabs.svelte`,
  `${COMPONENTS}/Kicker.svelte`,
  `${COMPONENTS}/Chip.svelte`,
  'src/systems/gatheringSwitchOffMarker.js',
  'src/ui/presenters/worldTimeLabel.js',
  'src/ui/svelte/apps/manager/environment/recordNodePool.js',
  'src/ui/svelte/apps/manager/gatheringDisplay.js',
  'src/ui/svelte/apps/manager/systemOverviewDeepLinks.js',
  'src/ui/svelte/apps/manager/systemValidationGroups.js',
  'src/gatheringImageDefaults.js',
  'src/systems/gatheringComposition.js',
  'src/ui/presenters/iterative/iterativeRest.js',
  'src/ui/svelte/apps/manager/iterative/counterRuleSources.js',
  'src/ui/svelte/apps/manager/iterative/everySessionName.js',
  'src/ui/svelte/apps/manager/iterative/iterativeFaultCopy.js',
  'src/ui/svelte/util/dropRateTier.js',
  'src/models/iterativeStepConfig.js',
  'src/systems/gatheringMatch.js',
  'src/ui/svelte/apps/manager/checks/checksCopy.js',
  'src/ui/svelte/apps/manager/iterative/iterativeEffectCopy.js',
  'src/systems/normalize/iterativeAdjustments.js',
  'src/systems/normalize/iterativeCheck.js',
  'src/systems/normalize/iterativeCounterRule.js',
  'src/systems/normalize/iterativeRecord.js',
  'src/ui/presenters/iterative/iterativeRuleText.js',
  'src/systems/iterative/actionCategory.js',
  'src/systems/normalize/checkEvaluation.js',
]);
// A Choose one band's presenter and frame, drawn wherever a requirement rail is.
const CHOICE_BAND_PRESENTER_MODULES = [...ALL_OF_LABEL, 'src/ui/presenters/choiceBandFrames.js'];
// The kicker-and-hint heading row the band, the rail, the slot row and the stage receipt draw.
const KICKER_HEADING_MODULE = `${COMPONENTS}/KickerHeading.svelte`;
const CHOICE_BAND_MODULES = [
  ...CHOICE_BAND_PRESENTER_MODULES,
  `${COMPONENTS}/ChoiceBand.svelte`,
  RADIO_ROAM_MODULE,
  KICKER_HEADING_MODULE,
];
// The stage's requirement derivation and its Choose one bands, drawn by every tree drawing a stage.
const STAGE_BAND_MODULES = [
  'src/ui/svelte/apps/journal/stageRequirements.js',
  'src/ui/svelte/apps/journal/StageChoiceBands.svelte',
  ...CHOICE_BAND_MODULES.slice(ALL_OF_LABEL.length),
];
// The Journal readers of `historyPresentation.js`, which names a recorded All-of option; `RunDetail`
// is one, and its entry below lists the label beside its header meta.
const HISTORY_PRESENTATION_READERS = [
  'StepDetails',
  'HistoricalRunDetail',
  'RecoveryEvidence',
  'iterative/WorkpieceView',
].map((name) => `src/ui/svelte/apps/journal/${name}.svelte`);
// The requirement row's, the choice group's, the validation surface's, the table's, the set
// picker's, the ordered list's and the link field's closures localize through the app root's
// context, not the host bridge.
const CONTEXT_LOCALIZED_NAMES = [
  'ChoiceGroup',
  'ChoiceGroupIngredient',
  'ChoiceGroupAllOf',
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
  'SortableList',
  'ItemDropZone',
  'LogList',
  'TreeTable',
  'PageHeader',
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
const DROP_LISTENER_MODULE = 'src/ui/svelte/actions/dropListener.js';
const REORDER_SENTENCE_MODULE = 'src/ui/svelte/util/listReorderSentence.js';
const REORDER_SENTENCE_MODULES = [
  REORDER_SENTENCE_MODULE,
  'src/ui/svelte/util/localizeOrWith.js',
  'src/utils/fillPlaceholders.js',
  'src/utils/localizeWithFallback.js',
];
// The one empty-part reading an All-of's editor edge and its readiness share, over the match model.
const ALL_OF_PART_MODULES = [
  'src/utils/allOfParts.js',
  'src/models/match/matchTypes.js',
  'src/config/flags.js',
  'src/utils/scalars.js',
];
// The ingredient side's sub-part, each side's All-of edits, and the recipe editor's All-of box the
// side is handed, a `<Well>` headed by a `<Kicker>` over the match model, which every suite
// mounting the group may hand it; one level only, so each is listed.
const CHOICE_GROUP_INGREDIENT_MODULES = [
  `${COMPONENTS}/ChoiceGroupIngredient.svelte`,
  `${COMPONENTS}/ChoiceGroupAllOf.svelte`,
  `${COMPONENTS}/allOfEdits.js`,
  `${COMPONENTS}/resultAllOfActions.js`,
  'src/ui/svelte/util/announceAfterFocus.js',
  ...ALL_OF_PART_MODULES,
  `${COMPONENTS}/Well.svelte`,
  `${COMPONENTS}/Kicker.svelte`,
];
// What a Crafting row that opens its item's details reads: the button and the tab's details host.
const ITEM_OPENING_MODULES = [
  `${COMPONENTS}/DetailsButton.svelte`,
  'src/ui/svelte/apps/crafting/itemDetailsContext.js',
  'src/ui/presenters/itemDetailsKeys.js',
];
const REVEAL_ROW_MODULE = 'src/ui/svelte/util/revealRow.js';

// The table's cells and the modules they read, which a tree that draws a table compiles too.
const DATA_TABLE_MODULES = [
  ...CONTEXT_LOCALIZER_MODULES,
  'src/ui/svelte/util/dataTableCells.js',
  'src/utils/scalars.js',
  'src/ui/svelte/actions/watchOverflow.js',
  ...[
    'DataTableActions',
    'DataTableChips',
    'DataTableStatus',
    'EmptyState',
    'Button',
    'Chip',
    'DataTableIdentity',
    'Avatar',
    'Medallion',
    'DataTableProgress',
    'FillBar',
    'IconButton',
  ].map((name) => `${COMPONENTS}/${name}.svelte`),
];
const CHECKS_GATHERING_DIR = 'src/ui/svelte/apps/manager/checks/gathering';
// d100's Outcomes: the odds table, its haul bar and spread, read through the engine's rules.
// On failure's cards, the task's failure feedback, and the stored policy they read.
const ON_FAILURE_MODULES = [
  ...['GatheringFailureCosts', 'GatheringFailureFeedback'].map(
    (name) => `${CHECKS_GATHERING_DIR}/${name}.svelte`
  ),
  'src/systems/gatheringFailureCosts.js',
  ...['SegmentedControl', 'StatusToggle', 'Caption'].map((name) => `${COMPONENTS}/${name}.svelte`),
];
const D100_ODDS_MODULES = [
  ...['DataTable', 'Pagination', 'BandedBar', 'Kicker'].map(
    (name) => `${COMPONENTS}/${name}.svelte`
  ),
  ...DATA_TABLE_MODULES,
  ...[
    'gatheringD100Odds',
    'gatheringD100Rule',
    'gatheringD100Settle',
    'gatheringRichStateInternals',
    'gatheringRules',
    'gatheringEventVisibility',
  ].map((name) => `src/systems/${name}.js`),
];
// A gathering task browser row: its row model, the one environments reader and its composition
// closure, the duration reader, and the primitives the row draws.
const MANAGER_DIR = 'src/ui/svelte/apps/manager';
const GATHERING_TASK_ROW_MODULES = Object.freeze([
  ...['Chip', 'IconButton', 'Kicker', 'ListRow', 'Medallion', 'StatusToggle'].map(
    (name) => `${COMPONENTS}/${name}.svelte`
  ),
  CHIP_FRAME_MODULE,
  FOCUS_TOOLTIP_MODULE,
  `${MANAGER_DIR}/gathering-task/GatheringTaskStatusCell.svelte`,
  `${MANAGER_DIR}/gatheringTasksBrowserModel.js`,
  `${MANAGER_DIR}/gatheringTaskCounts.js`,
  'src/utils/failureResultPolicy.js',
  `${MANAGER_DIR}/gatheringModeOptions.js`,
  `${MANAGER_DIR}/gathering-settings/gatheringModeChangeWarning.js`,
  ...['gatheringSwitchOffCopy', 'gatheringTaskDurationModel'].map(
    (name) => `${MANAGER_DIR}/gathering-task/${name}.js`
  ),
  ...['environmentComposition', 'environmentValidation', 'gatheringTaskEnvironments'].map(
    (name) => `src/ui/model/${name}.js`
  ),
  ...['flags', 'stackQuantityPathPresets'].map((name) => `src/config/${name}.js`),
  'src/models/toolAlternatives.js',
  ...[
    'gatheringComposition',
    'gatheringEffectRunner',
    'gatheringEngineInternals',
    'gatheringFailureCosts',
    'gatheringFailureSettlement',
    'gatheringMatch',
    'gatheringPoolWriteKey',
    'gatheringRichStateInternals',
    'gatheringTaskModes',
    'itemStackQuantity',
    'journalEffectSequence',
    'runExecutionJournal',
    'runHistoryEvidence',
    'runLifecycleState',
  ].map((name) => `src/systems/${name}.js`),
  ...[
    'dropRowAmount',
    'fillPlaceholders',
    'objectPath',
    'rollFormulaRollability',
    'scalars',
    'timeRequirement',
  ].map((name) => `src/utils/${name}.js`),
  ...['gatheringFormat', 'localizeOr', 'localizeOrWith', 'recipeDuration'].map(
    (name) => `src/ui/svelte/util/${name}.js`
  ),
  'src/gatheringImageDefaults.js',
]);
// The browsed task's inspector: the row's model and primitives, and its own.
const GATHERING_TASK_INSPECTOR_MODULES = Object.freeze([
  'src/ui/svelte/util/modalFocus.js',
  ...GATHERING_TASK_ROW_MODULES,
  ...['Button', 'EmptyState', 'StatBox'].map((name) => `${COMPONENTS}/${name}.svelte`),
  `${MANAGER_DIR}/InspectorPanel.svelte`,
  ...[
    'CompositionStatePill.svelte',
    'GatheringTaskEnvironmentList.svelte',
    'compositionStateMeta.js',
    'gatheringTaskInspectorModel.js',
  ].map((name) => `${MANAGER_DIR}/environment/${name}`),
  `${MANAGER_DIR}/gatheringDisplay.js`,
  ...['dropRateTier', 'statusChipTone'].map((name) => `src/ui/svelte/util/${name}.js`),
  ...['routedOutcomeKeywords', 'failureResultPolicy'].map((name) => `src/utils/${name}.js`),
  'src/systems/gatheringRoutedGroups.js',
]);
// Gathering's list stages through the slot clones, d100's through its rule's normalizer.
const TRIGGER_STAGING_MODULES = [
  'src/ui/svelte/apps/manager/checks/checkDraftClone.js',
  'src/systems/gatheringD100Rule.js',
];
// Gathering's Triggers list: its components, its presets and its staging.
const GATHERING_TRIGGER_LIST_MODULES = Object.freeze([
  ...TRIGGER_STAGING_MODULES,
  ...['GatheringCheckTriggers', 'GatheringTriggerEffects', 'GatheringD100TriggerOutcome'].map(
    (name) => `src/ui/svelte/apps/manager/checks/gathering/${name}.svelte`
  ),
  'src/ui/svelte/apps/manager/checks/gathering/gatheringTriggerPresets.js',
]);

// The Routed router every reader of a tier's sets shares, and its closure.
const ROUTED_ROUTER_MODULES = Object.freeze([
  'src/systems/gatheringRoutedGroups.js',
  ...['routedOutcomeKeywords', 'failureResultPolicy'].map((name) => `src/utils/${name}.js`),
]);

// A Progressive task's award steps in the player's task inspector: crafting's stage list, its
// stacked row and the order store, which every tree that draws the inspector compiles.
const TASK_STEP_MODULES = Object.freeze([
  'src/ui/svelte/apps/gathering/GatheringTaskSteps.svelte',
  `${COMPONENTS}/Caption.svelte`,
  `${COMPONENTS}/SortableList.svelte`,
  `${COMPONENTS}/IconButton.svelte`,
  `${COMPONENTS}/RowDisclosure.svelte`,
  `${COMPONENTS}/Kicker.svelte`,
  `${COMPONENTS}/Medallion.svelte`,
  `${COMPONENTS}/Chip.svelte`,
  CHIP_FRAME_MODULE,
  'src/ui/svelte/apps/crafting/detail/ProgressiveStageRow.svelte',
  'src/ui/svelte/apps/crafting/detail/ProgressiveStageBand.svelte',
  'src/ui/svelte/apps/manager/ComplicationSummaryRow.svelte',
  ...ITEM_OPENING_MODULES,
  ...CONTEXT_LOCALIZER_MODULES,
  REORDER_SENTENCE_MODULE,
  FOCUS_TOOLTIP_MODULE,
  'src/ui/svelte/util/localizeOr.js',
  'src/ui/svelte/stores/gatheringStepOrder.svelte.js',
  'src/ui/svelte/stores/playerResultOrder.svelte.js',
  'src/utils/progressiveResultOrder.js',
  'src/utils/progressiveStageThresholds.js',
  // A clear row's biome fact lines.
  'src/ui/svelte/util/biomeTermFacts.js',
  `${COMPONENTS}/InfoStrip.svelte`,
]);

export const IMPLIED_MODULES = Object.freeze(
  new Map([
    ['src/ui/svelte/apps/gathering/GatheringTaskDetail.svelte', TASK_STEP_MODULES],
    // The roll prompt states a gathering check's biome fact lines.
    [
      'src/ui/svelte/apps/crafting/rollPrompt.js',
      [
        'src/ui/svelte/util/biomeTermFacts.js',
        'src/ui/svelte/util/localizeOr.js',
        'src/ui/svelte/util/localizeOrWith.js',
      ],
    ],
    // A Routed row's tiers in the ladder's shape, which the GM's Results rail reads too.
    [
      'src/ui/svelte/apps/gathering/GatheringTaskDrops.svelte',
      ['src/ui/svelte/apps/gathering/gatheringRoutedLadder.js'],
    ],
    // A clear Progressive row's award steps and static refusal, and a Routed row's outcome
    // tiers, which every reader of the projection reads.
    [
      'src/ui/presenters/gatheringTaskProjection.js',
      [
        'src/systems/gatheringProgressiveRefusal.js',
        'src/systems/countCheck.js',
        'src/systems/countEvaluation.js',
        'src/ui/presenters/gatheringRoutedTiers.js',
        'src/systems/runJournalOutcomeBands.js',
        'src/systems/checkRouting.js',
        'src/utils/checkAdjustmentFormat.js',
        'src/utils/routedOutcomeKeywords.js',
        'src/ui/presenters/gatheringProgressiveSteps.js',
        'src/systems/gatheringProgressiveAward.js',
        'src/systems/gatheringProgressiveStages.js',
        'src/systems/gatheringStageDifficulty.js',
        'src/systems/scopedEntityReads.js',
        'src/utils/progressiveAward.js',
        'src/utils/progressiveResultOrder.js',
        'src/utils/progressiveStageThresholds.js',
        'src/systems/gatheringRules.js',
        'src/systems/gatheringUnspendableSteps.js',
        'src/systems/gatheringEventVisibility.js',
        'src/utils/progressiveStageComplications.js',
        'src/utils/complicationPlan.js',
        'src/utils/componentComplications.js',
      ],
    ],
    // Each reader of a Routed tier's sets routes through the one router.
    ...[
      `${MANAGER_DIR}/gathering-task/GatheringTaskRoutedResults.svelte`,
      `${MANAGER_DIR}/gatheringRouteModel.svelte.js`,
    ].map((module) => [module, ROUTED_ROUTER_MODULES]),
    [
      'src/ui/svelte/apps/manager/checks/gathering/GatheringCheckTriggers.svelte',
      TRIGGER_STAGING_MODULES,
    ],
    // The rail's Preview as card body, and the fired trigger's sentence in the Outcome preview.
    [
      `${MANAGER_DIR}/checks/ChecksRightMenu.svelte`,
      [`${MANAGER_DIR}/checks/ChecksPreviewSubject.svelte`],
    ],
    [`${MANAGER_DIR}/checks/CheckOutcomePreview.svelte`, [`${COMPONENTS}/RuleSentence.svelte`]],
    // The trigger list's condition and tier-step steps, drawn by every tree that draws the list.
    [
      'src/ui/svelte/apps/manager/checks/CheckTriggers.svelte',
      ['CheckTriggerCondition', 'CheckTriggerTierStep'].map(
        (name) => `src/ui/svelte/apps/manager/checks/${name}.svelte`
      ),
    ],
    [
      `${MANAGER_DIR}/environment/GatheringTaskBrowseInspector.svelte`,
      GATHERING_TASK_INSPECTOR_MODULES,
    ],
    [
      `${MANAGER_DIR}/GatheringTasksBrowserView.svelte`,
      [`${MANAGER_DIR}/GatheringTaskBrowserRow.svelte`, ...GATHERING_TASK_ROW_MODULES],
    ],
    [`${MANAGER_DIR}/GatheringTaskBrowserRow.svelte`, GATHERING_TASK_ROW_MODULES],
    [
      `${MANAGER_DIR}/gatheringDraftHandlers.svelte.js`,
      [`${MANAGER_DIR}/gathering-task/taskStudioSource.js`],
    ],
    ...['Button', 'IconButton', 'Notice', 'Stepper'].map((name) => [
      `${COMPONENTS}/${name}.svelte`,
      [FOCUS_TOOLTIP_MODULE],
    ]),
    [`${COMPONENTS}/ListRow.svelte`, [FOCUS_TOOLTIP_MODULE, 'src/ui/svelte/util/appLocalizer.js']],
    [`${COMPONENTS}/Chip.svelte`, [CHIP_FRAME_MODULE]],
    [
      'src/ui/svelte/apps/crafting/CraftingView.svelte',
      ['src/ui/svelte/apps/crafting/startingRecipe.js', REVEAL_ROW_MODULE],
    ],
    // A starting task's row and its environment's card, turned to and scrolled into view.
    ...['GatheringTasksPanel', 'GatheringEnvironmentList'].map((name) => [
      `src/ui/svelte/apps/gathering/${name}.svelte`,
      [REVEAL_ROW_MODULE],
    ]),
    ...['AwardPill', 'ProgressiveStageRow'].map((name) => [
      `src/ui/svelte/apps/crafting/detail/${name}.svelte`,
      ITEM_OPENING_MODULES,
    ]),
    // An openable yield's button, and its yield mark's art resolution and glyph tint.
    [
      `${COMPONENTS}/OutcomeLadder.svelte`,
      [
        `${COMPONENTS}/DetailsButton.svelte`,
        'src/ui/svelte/util/craftingArtResolution.js',
        'src/ui/svelte/util/craftingImageDefaults.js',
        'src/ui/svelte/util/essenceTint.js',
      ],
    ],
    [`${COMPONENTS}/ChoiceBand.svelte`, [RADIO_ROAM_MODULE, KICKER_HEADING_MODULE]],
    [`${COMPONENTS}/SlotRow.svelte`, [KICKER_HEADING_MODULE]],
    // The `multiple` group's box and count template, and the manual radio keys, in every tree that
    // draws the group.
    [
      `${COMPONENTS}/RadioCardGroup.svelte`,
      [
        `${COMPONENTS}/SelectionCheckbox.svelte`,
        'src/utils/fillPlaceholders.js',
        RADIO_ROAM_MODULE,
      ],
    ],
    ['src/ui/svelte/apps/crafting/detail/RequirementRail.svelte', CHOICE_BAND_MODULES],
    // The header's Craft reason for a chosen short band frame.
    ['src/ui/svelte/apps/crafting/RecipeDetail.svelte', CHOICE_BAND_PRESENTER_MODULES],
    ...HISTORY_PRESENTATION_READERS.map((path) => [
      path,
      path.endsWith('/StepDetails.svelte')
        ? [...ALL_OF_LABEL_MODULES, ...STAGE_BAND_MODULES]
        : ALL_OF_LABEL_MODULES,
    ]),
    [RUN_DETAIL, [HEADER_META_MODULE, ...ALL_OF_LABEL_MODULES]],
    ...RESULT_ALL_OF_READERS.map((path) => [path, RESULT_ALL_OF_MODULES]),
    ['src/ui/presenters/CraftingListingBuilder.js', ITEM_DETAILS_MODULES],
    ['src/ui/presenters/RunJournalBuilder.js', JOURNAL_YIELD_MODULES],
    ['src/ui/presenters/InventoryListingBuilder.js', RESULT_IDENTITY_MODULES],
    ['src/ui/presenters/awardChoiceRows.js', ALL_OF_NAME_MODULES],
    ...CONTEXT_LOCALIZED_COMPONENTS.map((path) => [path, CONTEXT_LOCALIZER_MODULES]),
    // The ordered list's reorder sentence, which the list and the host-bridge announcement share,
    // the listener every drop target's action wraps, and the link field's own payload reader.
    [`${COMPONENTS}/SortableList.svelte`, [...CONTEXT_LOCALIZER_MODULES, REORDER_SENTENCE_MODULE]],
    ['src/ui/svelte/util/listReorderAnnouncement.js', REORDER_SENTENCE_MODULES],
    ['src/ui/svelte/actions/dragDrop.js', [DROP_LISTENER_MODULE]],
    [
      `${COMPONENTS}/ItemDropZone.svelte`,
      [...CONTEXT_LOCALIZER_MODULES, DROP_LISTENER_MODULE, 'src/ui/svelte/util/dragPayload.js'],
    ],
    // The choice group names an All-of through the host-free join over the leaf helper, and draws
    // its ingredient side through its own sub-part.
    [
      `${COMPONENTS}/ChoiceGroup.svelte`,
      [
        ...CONTEXT_LOCALIZER_MODULES,
        ALL_OF_JOIN_MODULE,
        LEAF_MODULE,
        ...CHOICE_GROUP_INGREDIENT_MODULES,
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
    // The readiness of an All-of, which the recipe's readiness reads once, naming a set by its draft name.
    [
      'src/ui/svelte/apps/manager/recipe/recipeReadiness.js',
      [
        'src/ui/svelte/apps/manager/recipe/recipeAllOfReadiness.js',
        'src/ui/svelte/apps/manager/recipe/setDrafts.js',
        'src/ui/svelte/util/localizeOr.js',
        ...CONTEXT_LOCALIZER_MODULES.slice(1),
        'src/ui/svelte/util/draftId.js',
        'src/utils/randomId.js',
        'src/utils/ingredientOptionLeaves.js',
        ...ALL_OF_PART_MODULES,
      ],
    ],
    // The modes under which the section and the result card offer `and`, the set the validator
    // accepts.
    ...['RecipeIngredientsSection', 'RecipeResultGroupCard'].map((name) => [
      `src/ui/svelte/apps/manager/recipe/${name}.svelte`,
      ['src/systems/allOfModes.js'],
    ]),
    [
      `${COMPONENTS}/SearchablePopoverPanel.svelte`,
      [`${COMPONENTS}/SearchablePopoverFooterOffer.svelte`],
    ],
    // The filled card's overflow watch, which makes its scrolling body a Tab stop.
    [`${COMPONENTS}/InspectorCard.svelte`, ['src/ui/svelte/actions/watchOverflow.js']],
    // The page header's context localizer.
    [`${COMPONENTS}/PageHeader.svelte`, CONTEXT_LOCALIZER_MODULES],
    // The table's declarative cells: their model, the chip, the identity cell with its tiles, the progress cell with its bar, the actions cell with both buttons, the status cell and the overflow watch.
    [`${COMPONENTS}/DataTable.svelte`, DATA_TABLE_MODULES],
    // The log list's entry readers and row actions, read through the table's action model, its chip runs and kickers.
    [
      `${COMPONENTS}/LogList.svelte`,
      [
        ...CONTEXT_LOCALIZER_MODULES,
        'src/ui/svelte/util/dataTableCells.js',
        'src/ui/svelte/util/logListEntries.js',
        'src/utils/scalars.js',
        FOCUS_TOOLTIP_MODULE,
        `${COMPONENTS}/Button.svelte`,
        `${COMPONENTS}/Chip.svelte`,
        CHIP_FRAME_MODULE,
        `${COMPONENTS}/IconButton.svelte`,
        `${COMPONENTS}/Kicker.svelte`,
      ],
    ],
    // The tree table's row model, the table's cell readers and the primitives each row draws.
    [
      `${COMPONENTS}/TreeTable.svelte`,
      [
        ...CONTEXT_LOCALIZER_MODULES,
        'src/ui/svelte/util/dataTableCells.js',
        'src/ui/svelte/util/treeTableRows.js',
        'src/ui/svelte/util/treeTableWords.js',
        'src/ui/svelte/util/treeTableIds.js',
        'src/ui/svelte/util/treeTableMoves.js',
        'src/ui/svelte/util/treeTableMover.svelte.js',
        REORDER_SENTENCE_MODULE,
        'src/utils/scalars.js',
        `${COMPONENTS}/Button.svelte`,
        `${COMPONENTS}/Chip.svelte`,
        `${COMPONENTS}/DataTableChips.svelte`,
        `${COMPONENTS}/EmptyState.svelte`,
        `${COMPONENTS}/IconButton.svelte`,
        `${COMPONENTS}/Medallion.svelte`,
        `${COMPONENTS}/SelectionCheckbox.svelte`,
      ],
    ],
    // Gathering settings' tabs: the economy, the mode cards and the Readiness findings.
    [
      'src/ui/svelte/apps/manager/EnvironmentsBrowserView.svelte',
      [`${GATHERING_SETTINGS_DIR}/GatheringSettingsView.svelte`, ...GATHERING_SETTINGS_MODULES],
    ],
    [
      'src/ui/svelte/apps/manager/gathering-settings/GatheringSettingsView.svelte',
      GATHERING_SETTINGS_MODULES,
    ],
    // The economy's own buttons and labelled fields.
    [
      'src/ui/svelte/apps/manager/GatheringEconomyView.svelte',
      ['Button', 'Field', 'Caption', 'StatusToggle'].map((name) => `${COMPONENTS}/${name}.svelte`),
    ],
    // The title bar's mode words and its gathering counts.
    [
      'src/ui/svelte/apps/manager/ManagerTitleBar.svelte',
      [
        'src/ui/svelte/apps/manager/resolutionModeOptions.js',
        `${GATHERING_SETTINGS_DIR}/gatheringSystemCounts.js`,
      ],
    ],
    // The headline the snapshot rail shares with the Readiness tab.
    [
      'src/ui/svelte/apps/manager/gathering-settings/GatheringSystemSnapshot.svelte',
      [
        `${GATHERING_SETTINGS_DIR}/GatheringSnapshotHeadline.svelte`,
        `${COMPONENTS}/Button.svelte`,
        FOCUS_TOOLTIP_MODULE,
      ],
    ],
    // The gathering check's editor and its two cards, drawn by every tree that draws the route.
    [
      'src/ui/svelte/apps/manager/checks/ChecksView.svelte',
      [
        ...[
          'GatheringCheckEditor',
          'GatheringD100Callout',
          'GatheringD100Roll',
          'GatheringD100Odds',
          'GatheringAwardMode',
          'GatheringAwardComparison',
          'GatheringDcScope',
        ].map((name) => `${CHECKS_GATHERING_DIR}/${name}.svelte`),
        ...GATHERING_TRIGGER_LIST_MODULES,
        // Progressive's award cards: the worked example's model, its rows and its kicker.
        'src/ui/svelte/apps/manager/checks/gathering/gatheringAwardExample.js',
        // The tier list's copy, which a task's tier picker reads.
        `${CHECKS_GATHERING_DIR}/gatheringTierListCopy.js`,
        'src/utils/progressiveStageThresholds.js',
        `${COMPONENTS}/ListRow.svelte`,
        KICKER_HEADING_MODULE,
        ...ON_FAILURE_MODULES,
        // d100's The roll: its failure rule's stepper and the Rules tab's Modifier mode copy.
        ...['Stepper.svelte', 'stepperLabels.js', 'Caption.svelte'].map(
          (name) => `${COMPONENTS}/${name}`
        ),
        `${GATHERING_SETTINGS_DIR}/gatheringRuleDefs.js`,
        ...D100_ODDS_MODULES,
      ],
    ],
    [`${CHECKS_GATHERING_DIR}/GatheringD100Odds.svelte`, D100_ODDS_MODULES],
    // A suite mounting the gathering editor alone draws d100's Outcomes too.
    [
      `${CHECKS_GATHERING_DIR}/GatheringCheckEditor.svelte`,
      [
        `${CHECKS_GATHERING_DIR}/GatheringD100Odds.svelte`,
        ...D100_ODDS_MODULES,
        // The Difficulty card's source cards, and the engine's own reader of the choice.
        `${CHECKS_GATHERING_DIR}/GatheringDcScope.svelte`,
        ...GATHERING_CHECK_TARGET_MODULES,
        `${CHECKS_GATHERING_DIR}/gatheringTierListCopy.js`,
        ...ON_FAILURE_MODULES,
        ...GATHERING_TRIGGER_LIST_MODULES,
      ],
    ],
    // The task override card asks the engine's own target rule whether the check reads it, and
    // draws the tier select, labelled as a recipe's, whose View target the readiness names.
    [
      'src/ui/svelte/apps/manager/gathering-task/GatheringTaskCheckOverrideCard.svelte',
      [
        ...GATHERING_CHECK_TARGET_MODULES,
        'src/ui/svelte/apps/manager/gathering-task/GatheringTaskCheckTier.svelte',
        'src/ui/svelte/apps/manager/recipe/recipeOverviewSelectOptions.js',
        'src/utils/checkAdjustmentFormat.js',
        'src/utils/fillPlaceholders.js',
        'src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js',
      ],
    ],
    // The selected system's projection reads the failure costs through the engine's own reader.
    [
      'src/ui/svelte/stores/adminSystemInspectorProjection.js',
      ['src/systems/gatheringFailureCosts.js'],
    ],
    // The task readiness reads a deleted difficulty tier through the engine's own target rule,
    // groups its rows under the editor's own tabs, and settles each d100 face as the engine does.
    [
      'src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js',
      [
        ...GATHERING_CHECK_TARGET_MODULES,
        'src/ui/svelte/apps/manager/gathering-task/gatheringTaskTabs.js',
        // A Failure-set error's row lands on the set its words name.
        'src/ui/svelte/stores/gatheringResultSetLabel.js',
        'src/ui/svelte/apps/manager/gathering-task/taskEditorLookups.js',
        ...['gatheringD100Odds', 'gatheringD100Rule', 'gatheringD100Settle'].map(
          (name) => `src/systems/${name}.js`
        ),
        'src/systems/gatheringRichStateInternals.js',
        // Its biome Roll rows, read as the Biomes card reads them.
        'src/ui/svelte/apps/manager/gathering-task/gatheringTaskBiomeTerms.js',
      ],
    ],
    // Its Results tab counts as the task rows count.
    [
      'src/ui/svelte/apps/manager/gathering-task/gatheringTaskTabs.js',
      [
        `${MANAGER_DIR}/gatheringTaskCounts.js`,
        'src/utils/failureResultPolicy.js',
        `${MANAGER_DIR}/gatheringModeOptions.js`,
      ],
    ],
    // The gathering callouts show their mode's own icon.
    [
      `${MANAGER_DIR}/checks/checkModeCallout.js`,
      [`${MANAGER_DIR}/gatheringModeOptions.js`, 'src/systems/gatheringTaskModes.js'],
    ],
    // The task editor's tab strip draws the same tabs.
    [
      'src/ui/svelte/apps/manager/gathering-task/GatheringTaskEditorTabs.svelte',
      ['src/ui/svelte/apps/manager/gathering-task/gatheringTaskTabs.js'],
    ],
    // The gathering slots and props the route model stages.
    [
      'src/ui/svelte/apps/manager/checks/checksRouteModel.svelte.js',
      [
        'src/ui/svelte/apps/manager/checks/gathering/gatheringDraftSlots.js',
        // The d100 slot reads its rule block through the engine's own normalizer.
        'src/systems/gatheringD100Rule.js',
        // The Progressive slot keeps `awardStages` through the engine's own award rule.
        'src/systems/gatheringProgressiveStages.js',
        // Simple and Routed keep `dcScope` through the engine's own target rule.
        ...GATHERING_CHECK_TARGET_MODULES,
        // On failure's stored policy and economy limits, through the engine's own readers.
        'src/systems/gatheringFailureCosts.js',
        ...['gatheringEconomyConfig', 'gatheringNodeConfig', 'gatheringPoolWriteKey'].map(
          (name) => `src/systems/${name}.js`
        ),
        // The rail's sandbox route and the words its held attempt becomes.
        'src/ui/svelte/apps/manager/checks/gathering/gatheringSandboxRoute.svelte.js',
        'src/ui/svelte/apps/manager/checks/gathering/gatheringSandboxModel.js',
        'src/systems/iterative/actionCategory.js',
        'src/systems/normalize/iterativeAdjustments.js',
        'src/models/iterativeStepConfig.js',
        'src/ui/presenters/iterative/iterativeRest.js',
      ],
    ],
    // Readiness and Convert read a gathering task's override through the engine's own target rule.
    ...['countFormulaConversion.js', 'checkOverrideReadiness.js'].map((name) => [
      `src/ui/svelte/apps/manager/checks/${name}`,
      GATHERING_CHECK_TARGET_MODULES,
    ]),
    // The select's tree level, drawn in every row of every tree that draws the select.
    [`${COMPONENTS}/Select.svelte`, [`${COMPONENTS}/SelectOptionLevel.svelte`]],
  ])
);
