import {
  CHOICE_GROUP_COMPILED_MODULES,
  KIND_MENU_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

// The new tab + section components the editor shell composes.
export const RECIPE_COMPILED = [
  // An iterative recipe's ingredient Starting counters and their rule rows.
  'src/ui/svelte/apps/manager/recipe/iterative/IngredientStartRules.svelte',
  'src/ui/svelte/apps/manager/component/StartRuleRows.svelte',
  'src/ui/svelte/apps/manager/iterative/ActionExpressionField.svelte',
  'src/ui/svelte/apps/manager/iterative/IterativeWord.svelte',
  'src/ui/svelte/apps/manager/iterative/ActionDifficultyPick.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeActionDifficulty.svelte',
  // The Preview's shared action card draws a material choice through it.
  'src/ui/svelte/components/ChoiceOptionList.svelte',
  // The manager's one chip. A `.svelte` the tree renders but the
  // harness omits HANGS the suite (# cancelled) rather than failing it.
  'src/ui/svelte/components/Chip.svelte',
  // The shared no-state primitive. A `.svelte` the tree renders but
  // the harness omits HANGS the suite (# cancelled) rather than failing it.
  'src/ui/svelte/components/EmptyState.svelte',
  'src/ui/svelte/components/Field.svelte',
  // The manager's labelled push-button. Eight components in this tree render
  // their adds, deep-links and issue views through it, and a `.svelte` the tree renders but
  // the harness omits HANGS the suite (# cancelled) rather than failing it.
  'src/ui/svelte/components/Button.svelte',
  'src/ui/svelte/components/IconButton.svelte',
  'src/ui/svelte/components/SearchablePopover.svelte',
  'src/ui/svelte/components/SearchablePopoverPanel.svelte',
  // The shared one-of-N picker. The Overview tab's three select cells and the
  // ingredient row's kind control render it, and a `.svelte` the tree renders but this list omits
  // HANGS the suite (# cancelled) rather than failing it.
  'src/ui/svelte/components/Select.svelte',
  'src/ui/svelte/components/SegmentedControl.svelte',
  // The Results tab's progressive reorder-permission card. A component the
  // mounted tree renders but the harness does not list HANGS the suite (# cancelled)
  // rather than failing it.
  'src/ui/svelte/components/ToggleCard.svelte',
  // The switch that card composes. Omitting it hangs the suite.
  'src/ui/svelte/components/StatusToggle.svelte',
  // The resolution-mode callout heads the tabs the mode shapes.
  'src/ui/svelte/apps/manager/recipe/RecipeModeCallout.svelte',
  // The failed save's blocking notice.
  'src/ui/svelte/components/Notice.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeIngredientsSection.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeIngredientSetCard.svelte',
  'src/ui/svelte/components/ChoiceGroup.svelte',
  'src/ui/svelte/components/PickerRow.svelte',
  'src/ui/svelte/components/PickerRowAmount.svelte',
  'src/ui/svelte/components/PickerRowNameField.svelte',
  'src/ui/svelte/components/PickerRowRewardBody.svelte',
  'src/ui/svelte/components/KindAdder.svelte',
  ...KIND_MENU_COMPILED_MODULES,
  ...CHOICE_GROUP_COMPILED_MODULES,
  'src/ui/svelte/components/RollDataExpressionInput.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeResultsSection.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeResultGroupCard.svelte',
  // The set card and the routing line every result set draws.
  'src/ui/svelte/components/SetCard.svelte',
  'src/ui/svelte/components/RouteSources.svelte',
  // The ONE complication summary row.
  'src/ui/svelte/apps/manager/ComplicationSummaryRow.svelte',
  'src/ui/svelte/components/RowDisclosure.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeToolsSection.svelte',
  // The "What players see" controls on a line, their dialog and the modal chrome it draws.
  'src/ui/svelte/apps/manager/recipe/DisclosureControls.svelte',
  'src/ui/svelte/apps/manager/recipe/DisclosureDialog.svelte',
  'src/ui/svelte/components/Modal.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeEditorTabs.svelte',
  'src/ui/svelte/components/EditorTabs.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeOverviewTab.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeCraftingModifierField.svelte',
  // The Overview's routing card and the overview it draws per step scope.
  'src/ui/svelte/apps/manager/recipe/RecipeRoutingCard.svelte',
  'src/ui/svelte/components/RoutingOverview.svelte',
  // The Overview tab's recipe art.
  'src/ui/svelte/components/ArtPicker.svelte',
  // The Overview tab's eligible-modifier override renders the shared pill multi-select.
  // A `.svelte` the tree renders but the harness omits hangs the suite.
  'src/ui/svelte/components/ModifierPillSelect.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeIngredientsTab.svelte',
  // The Results tab's two standing notes became the shared strip. A `.svelte`
  // the tree renders but the harness omits does not fail this suite, it CANCELS it.
  'src/ui/svelte/components/Callout.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeResultsTab.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeToolsTab.svelte',
  // The two mode-conditional tabs, rehomed from the deleted context rail.
  'src/ui/svelte/apps/manager/recipe/RecipeAccessTab.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeBooksScrollsTab.svelte',
  // The validation surface. The Validation tab hands it the readiness and
  // renders none of the markup itself, so omitting it CANCELS this suite.
  'src/ui/svelte/components/EditorValidationSurface.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeValidationTab.svelte',
  'src/ui/svelte/components/Stepper.svelte',
  'src/ui/svelte/components/DurationField.svelte',
  // The product's one ordered list and the row disclosure it renders: the step
  // accordion, the progressive result stage list and its complication band are all built on it.
  'src/ui/svelte/components/SortableList.svelte',
  // The read-only stage complication list's muted label.
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/InspectorCard.svelte',
  'src/ui/svelte/apps/manager/StageComplicationList.svelte',
  'src/ui/svelte/apps/manager/ProgressiveStageList.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeStepAccordion.svelte',
  'src/ui/svelte/apps/manager/RecipeStepsCard.svelte',
  // The iterative Overview and its Counters table.
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeOverview.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeCountersCard.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeCounterCell.svelte',
  'src/ui/svelte/components/DataTable.svelte',
  'src/ui/svelte/components/Pagination.svelte',
  'src/ui/svelte/apps/manager/iterative/FaultLine.svelte',
  // The iterative step card, its rule lists and the per-step chip.
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepConfig.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepRest.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepActions.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepCircumstances.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepCounters.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepIssueChip.svelte',
  // The Requirements tab.
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeRequirementsTab.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/PrerequisiteGlyph.svelte',
  'src/ui/svelte/apps/manager/iterative/MissingPrerequisiteNotices.svelte',
  'src/ui/svelte/apps/manager/ModifierLibraryRow.svelte',
  'src/ui/svelte/apps/manager/iterative/CounterRuleList.svelte',
  'src/ui/svelte/components/RuleRow.svelte',
  'src/ui/svelte/components/RuleSentence.svelte',
  'src/ui/svelte/components/SetPicker.svelte',
  'src/ui/svelte/components/Avatar.svelte',
  'src/ui/svelte/components/SelectionCheckbox.svelte',
  // The iterative Results tab's sets and their Produced when lines.
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeResultsSection.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/ProducedWhenLines.svelte',
  // Each set's Result macros and the drop zone they draw.
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeResultMacros.svelte',
  'src/ui/svelte/components/ItemDropZone.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeMidRunBanner.svelte',
  // The iterative Preview tab and the primitives it draws.
  'src/ui/svelte/apps/manager/checks/PreviewAsPicker.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/IterativePreviewTab.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewSetupCard.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewActionsSection.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewEndSection.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewStepCard.svelte',
  // The step card's per-click outcome chooser and the popover it draws.
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewOutcomeChooser.svelte',
  'src/ui/svelte/components/Popover.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewLatestAttempt.svelte',
  'src/ui/svelte/apps/journal/iterative/StartedSentence.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewMacroLines.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewProducedCard.svelte',
  'src/ui/svelte/apps/journal/iterative/ActionCard.svelte',
  'src/ui/svelte/apps/journal/iterative/AttemptTable.svelte',
  'src/ui/svelte/apps/journal/iterative/AttemptLedger.svelte',
  'src/ui/svelte/apps/journal/iterative/WorkpieceStatusRow.svelte',
  'src/ui/svelte/apps/journal/JournalFactRow.svelte',
  'src/ui/svelte/apps/crafting/detail/CheckEvidenceRows.svelte',
  'src/ui/svelte/components/DiceTiles.svelte',
  'src/ui/svelte/components/ListRow.svelte',
  'src/ui/svelte/components/InfoStrip.svelte',
  'src/ui/svelte/components/Medallion.svelte',
  'src/ui/svelte/components/OutcomeLadder.svelte',
  'src/ui/svelte/components/Well.svelte',
  'src/ui/svelte/apps/manager/RecipeEditView.svelte',
];
