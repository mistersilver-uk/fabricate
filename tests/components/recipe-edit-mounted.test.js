import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { describe, it, before, after, beforeEach } from 'node:test';
import { fileURLToPath } from 'node:url';

import { tick } from 'svelte';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { Recipe } from '../../src/models/Recipe.js';
import { buildRoutingModel } from '../../src/ui/svelte/apps/manager/recipe/recipeRoutingModel.js';
import { ANNOUNCE_AFTER_FOCUS_MS } from '../../src/ui/svelte/util/announceAfterFocus.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { assertOneCard } from '../helpers/inspectorCardShell.js';
import { installLangBackedI18n } from '../helpers/langBackedI18n.js';
import { settle } from '../helpers/listboxKeyboardDriver.js';
import { missingCensusHooks } from '../helpers/resultRowCensus.js';
// The Overview cells and the ingredient row's kind control are the shared `<Select>` since issue
// 1510, so choosing a value is an open-then-click on a panel portaled onto the mount target.
import {
  assertSelectHasResolvedName,
  chooseSelectOption,
  closeSelectPanel,
  selectOptionLabels,
  selectOptionValues,
  selectTriggerText,
} from '../helpers/select-control.js';
import { chooseSetCardAction } from '../helpers/setCardActions.js';
import {
  CHOICE_GROUP_RAW_MODULES,
  CHOICE_GROUP_COMPILED_MODULES,
  createMountedComponentHarness,
  KIND_MENU_COMPILED_MODULES,
  KIND_MENU_RAW_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  TYPEAHEAD_RUNE_MODULES,
} from '../helpers/svelte-component-harness.js';
import {
  TOOL_DISPLAY_PRECEDENCE_CASES,
  flattenToolForRecipeLibrary,
} from '../helpers/toolDisplayPrecedenceCases.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');

const RAW_MODULES = [
  ...FOUNDRY_BRIDGE_RAW_MODULES,
  ...LOCALIZE_OR_RAW_MODULES,
  'src/ui/svelte/apps/manager/component/startRuleEdits.js',
  'src/ui/svelte/util/listReorderAnnouncement.js',
  // `Popover`'s placement, focus and anchor modules, under the Preview's tier chooser (issue 3144).
  'src/ui/svelte/actions/followAnchor.js',
  'src/ui/svelte/actions/popoverFocus.js',
  'src/ui/svelte/actions/watchFocusable.js',
  'src/ui/svelte/util/popoverLayout.js',
  // The add-new essence offer projection (issue 1036). The three ingredient components
  // below import it to withhold a DISABLED essence from their add controls.
  'src/ui/model/essenceValidation.js',
  'src/ui/svelte/util/dropUtils.js',
  'src/ui/svelte/actions/dragDrop.js',
  // recipeImageIcons re-exports DEFAULT_RECIPE_IMAGE from the Recipe model
  // (the single low-layer source of truth), so the harness must copy that
  // module and its transitive model dependencies.
  'src/ui/svelte/util/recipeImageIcons.js',
  // The Overview tab resolves the recipe image (bag → blueprint) through this
  // standalone (dependency-free) resolver; a missing raw module HANGS the suite.
  'src/ui/svelte/util/craftingImageDefaults.js',
  // Shared duration formatter consumed by the step accordion + duration editor.
  'src/ui/svelte/util/recipeDuration.js',
  // Shared currency label/icon helpers consumed by the ingredient option editor.
  'src/ui/presenters/recipeCurrency.js',
  'src/models/Recipe.js',
  'src/models/Ingredient.js',
  // Recipe, Ingredient and IngredientSet all filter their payloads through the shared
  // omitted-when-default machinery (issue 1135).
  'src/models/reconstructibleDefaults.js',
  'src/models/iterativeStepConfig.js',
  'src/systems/normalize/iterativeCheck.js',
  'src/systems/iterative/counterRule.js',
  'src/systems/normalize/iterativeRecord.js',
  'src/systems/normalize/iterativeCounterRule.js',
  'src/models/IngredientSet.js',
  'src/models/ingredientAssignment.js',
  'src/models/ingredientEssenceBlock.js',
  'src/models/ingredientLedger.js',
  // The essence block imports the shared essence allocator (issue 917).
  'src/utils/essenceAllocation.js',
  // …and the ledger, since issue 1024, the canonical stack-quantity accessor plus its own
  // two dependencies (the shared path walker and the per-system preset table).
  'src/systems/itemStackQuantity.js',
  'src/config/stackQuantityPathPresets.js',
  'src/utils/objectPath.js',
  'src/models/IngredientGroup.js',
  'src/models/Result.js',
  'src/utils/choiceGroupShape.js',
  'src/utils/rollFormulaRollability.js', // `Result.validate` proves a rolled amount through it.
  'src/utils/recipeCategories.js',
  // #1663: the ONE implementation behind both category shims; imports nothing.
  'src/utils/categoryNormalization.js',
  'src/utils/routedOutcomeKeywords.js',
  // Issue 1098: `routedOutcomeKeywords.js` reads the failure-result policy to decide
  // which outcome tiers a result-authoring control may offer.
  'src/utils/failureResultPolicy.js',
  'src/config/flags.js',
  // Ingredient + recipeReadiness dispatch through the match-type registry.
  'src/models/match/matchTypes.js',
  // The ONE ingredient-kind table (issue 1373, round 8).
  'src/ui/svelte/components/pickerRowKinds.js',
  // The result rows' catalogue, amount error and add rule (issue 1516).
  'src/ui/svelte/components/resultRows.js',
  // Surplus: nothing this tree renders imports the copy module (issue 2465).
  'src/systems/characterModifierPrerequisiteCopy.js',
  // The validation tab consumes the pure readiness evaluator.
  'src/ui/svelte/apps/manager/recipe/recipeReadiness.js',
  // Issue 2511: the set drafts and routing edits the sections write through, and the routing model.
  'src/ui/svelte/apps/manager/recipe/setDrafts.js',
  'src/ui/svelte/apps/manager/recipe/recipeRoutingModel.js',
  'src/ui/svelte/apps/manager/recipe/recipeRoutingEdits.js',
  'src/ui/svelte/apps/manager/recipe/resultSetSources.js',
  // Issue 2513: the Overview routing card's scopes and rows.
  'src/ui/svelte/apps/manager/recipe/routingOverviewRows.js',
  // RecipeEditView resolves, focuses and marks the control a validation row addresses
  // through this pure leaf (issue 1517). This harness DOES validate its dependency graph,
  // so omitting it throws a named "add it to rawModules" error rather than hanging.
  'src/ui/svelte/apps/manager/validationFocus.js',
  // …and the announcement half beside it (issue 1517, review r1).
  'src/ui/svelte/apps/manager/validationAnnouncement.js',
  'src/ui/svelte/util/announceAfterFocus.js',
  // The validation tab localizes a signature-collision blocker row via this pure
  // leaf (issue 549).
  'src/utils/recipeActivationMessages.js',
  // The resolution-mode banner reuses the CANONICAL option list (value/icon/label/
  // desc) rather than re-authoring a MODE_INFO table. It was not in this allowlist
  // before, and a missing raw module HANGS the suite (`# cancelled`) instead of
  // failing it.
  'src/ui/svelte/apps/manager/resolutionModeOptions.js',
  // The Overview tab asks the resolver what an absent `maxModifierPicks` means before
  // deciding whether to state a pick cap at all (issue 1055), and RecipeEditView imports
  // the same module. This harness DOES validate its dependency graph, so omitting it
  // throws a named "add it to rawModules" error rather than hanging — unlike the manager
  // harness, whose inline list has no validator.
  'src/systems/characterLibraries.js',
  'src/systems/checkModifierResolver.js',
  'src/systems/checkModifierRouter.js',
  // …and issue 1094 gave that resolver its first two imports.
  'src/systems/toolCheckBonus.js',
  'src/utils/craftingCheckExpression.js',
  // …and issue 1118 a FOURTH: the resolver ranks a rolling modifier by the deterministic
  // average this import-free leaf computes.
  'src/utils/rollExpressionAverage.js',
  'src/utils/rollFormulaRollability.js',
  // …and issue 1095 a third: `resolveActiveSalvageCheckFormula` delegates to the ONE
  // salvage `(mode, checkUsable)` derivation rather than re-deriving the pair.
  'src/systems/salvageCheckUsability.js',
  'src/utils/checkModifierPicks.js',
  // The Overview tab resolves the recipe's category label for its Category select, and maps its
  // four converted cells' option lists beside itself (issue 1510).
  'src/ui/svelte/apps/manager/recipe/recipeOverviewSelectOptions.js',
  // …which names a character-value tier by its adjustment through the shared formatter.
  'src/utils/checkAdjustmentFormat.js',
  // …and a count tier by its successes needed, the default's from the pool (issue 2006).
  'src/systems/normalize/checkEvaluation.js',
  'src/utils/fillPlaceholders.js',
  ...SEARCHABLE_POPOVER_RAW_MODULES,
  ...KIND_MENU_RAW_MODULES,
  ...CHOICE_GROUP_RAW_MODULES,
  // A progressive stage row draws its component's complications read-only (issue 1286).
  'src/ui/model/complicationSummary.js',
  // The system's macro and trigger names a stage's complication sentence reads (issue 2446).
  'src/ui/svelte/apps/manager/complicationVocabularies.js',
  'src/systems/characterPrerequisites.js',
  'src/utils/scalars.js',
  // The tag adder's exact component counts (issue 2430).
  'src/ui/model/vocabularyUsage.js',
  // The editor's tab counts and modifier disposition, each a leaf beside its host (issue 3010).
  'src/ui/svelte/apps/manager/recipe/recipeModifierDisposition.js',
  'src/ui/svelte/apps/manager/recipe/recipeTabCounts.js',
  // The Result macros' rows and the macro checks a drop goes through (issue 3020).
  'src/ui/svelte/apps/manager/recipe/iterative/resultMacroRows.js',
  'src/ui/model/macroReference.js',
  // The iterative Counters table's rows and copy, and the judges they read (issue 3010).
  'src/ui/svelte/apps/manager/recipe/iterative/iterativeCounterRows.js',
  'src/ui/svelte/apps/manager/recipe/iterative/iterativeRecipePatch.js',
  'src/ui/svelte/apps/manager/recipe/iterative/counterInstanceCopy.js',
  'src/ui/svelte/apps/manager/iterative/iterativeDifficultyModel.js',
  'src/ui/svelte/apps/manager/checks/readonlyBandPicture.js',
  'src/ui/svelte/apps/manager/iterative/iterativeFieldFaults.js',
  'src/systems/iterative/attemptLibrary.js',
  'src/systems/iterative/expression.js',
  'src/systems/expressionReader.js',
  'src/systems/normalize/iterativeLibrary.js',
  'src/systems/normalize/iterativeRuleLists.js',
  'src/systems/normalize/iterativeSessionSupply.js',
  'src/systems/normalize/iterativeCircumstances.js',
  'src/systems/iterative/actionCategory.js',
  'src/systems/normalize/iterativeAdjustments.js',
  'src/systems/normalize/iterativeStartRules.js',
  'src/systems/normalize/everySessionEffects.js',
  'src/systems/normalize/workpieceStatuses.js',
  'src/models/componentStartRules.js',
  'src/ui/svelte/components/stepperLabels.js',
  // The iterative step card's config reading, its rule copy, and the issues its chips count.
  'src/ui/svelte/apps/manager/recipe/iterative/iterativeStepConfig.js',
  'src/ui/svelte/apps/manager/iterative/iterativeLibraryModel.js',
  'src/ui/model/iterativeLibraryNames.js',
  'src/ui/model/iterativeRecipeIssues.js',
  'src/ui/presenters/iterative/sessionCheckKind.js',
  // The iterative Validation rows' mapper and their words (issue 3010).
  'src/ui/svelte/apps/manager/recipe/iterative/iterativeRecipeReadiness.js',
  'src/ui/svelte/apps/manager/iterative/iterativeIssueCopy.js',
  'src/ui/svelte/apps/manager/iterative/iterativeFaultCopy.js',
  'src/ui/svelte/apps/manager/iterative/iterativeEffectCopy.js',
  'src/ui/svelte/apps/manager/iterative/counterRuleSources.js',
  'src/ui/svelte/apps/manager/checks/checksCopy.js',
  'src/systems/iterative/iterativeReadiness.js',
  'src/systems/iterative/materialBasis.js',
  'src/systems/iterative/worldMaterialBasis.js',
  'src/systems/iterative/iterativeStartBlockers.js',
  'src/systems/iterative/iterativeCraftGate.js',
  'src/systems/iterative/workpieceStatusReadiness.js',
  'src/systems/iterative/circumstanceReadiness.js',
  'src/systems/iterative/iterativeReadinessMessages.js',
  'src/systems/iterative/circumstanceAdvance.js',
  'src/systems/iterative/circumstanceCheckBonus.js',
  'src/systems/iterative/actionDifficulty.js',
  'src/systems/iterative/checkLanding.js',
  'src/systems/iterative/sessionSupply.js',
  'src/systems/iterative/iterativeRefusals.js',
  'src/systems/iterative/iterativeTerms.js',
  'src/systems/iterative/expressionReadiness.js',
  'src/systems/iterative/adjustmentReadiness.js',
  'src/systems/iterative/startRuleReadiness.js',
  // The iterative Preview's dry run, check, model and tab ids, and what they import (issue 3013).
  'src/bootstrap/iterativeRollDie.js',
  'src/config/currencyPresets.js',
  'src/config/playerCharacterTypes.js',
  'src/models/Tool.js',
  'src/systems/CraftingLifecycleExecutor.js',
  'src/systems/SettingsBackedStore.js',
  'src/systems/additionalDice.js',
  'src/systems/additionalDiceReach.js',
  'src/systems/bulkChatVisibility.js',
  'src/systems/checkAdvantage.js',
  'src/systems/checkCardRolls.js',
  'src/systems/checkEvaluation.js',
  'src/systems/checkKeepTransform.js',
  'src/systems/checkModifierRolls.js',
  'src/systems/checkRoll.js',
  'src/systems/checkRollDecision.js',
  'src/systems/checkRollOutput.js',
  'src/systems/checkRouting.js',
  'src/systems/checkTarget.js',
  'src/systems/componentScope.js',
  'src/systems/countCheck.js',
  'src/systems/countCheckRoll.js',
  'src/systems/countDisplayEvidence.js',
  'src/systems/countEvaluation.js',
  'src/systems/countRoll.js',
  'src/systems/countTriggerReach.js',
  'src/systems/craftingCheckRefusal.js',
  'src/systems/currencyProfile.js',
  'src/systems/essenceScope.js',
  'src/systems/iterative/attemptMaterialEffects.js',
  'src/systems/iterative/attemptMaterials.js',
  'src/systems/companionCheckEvaluation.js',
  'src/systems/CoinSpenders.js',
  'src/systems/companionContract.js',
  'src/systems/currencyAffordance.js',
  'src/systems/iterative/iterativeAttemptCheck.js',
  'src/systems/iterative/iterativeStepStart.js',
  'src/systems/iterative/startContributions.js',
  'src/systems/iterative/iterativeStartInputs.js',
  'src/systems/iterative/iterativeStepState.js',
  'src/systems/iterative/everySessionPhase.js',
  'src/systems/iterative/preflightAttempt.js',
  'src/systems/iterative/actionAdjustments.js',
  'src/systems/iterative/attemptPrerequisites.js',
  'src/systems/iterative/workpieceStatusPhase.js',
  'src/systems/iterative/resolveAttempt.js',
  'src/systems/iterative/routing.js',
  'src/systems/journalEffectSequence.js',
  'src/systems/normalize/checkAdvantage.js',
  'src/systems/preparedDecisionPolicy.js',
  'src/systems/runExecutionJournal.js',
  'src/systems/runHistoryEvidence.js',
  'src/systems/runLifecycleState.js',
  'src/systems/runTerms.js',
  'src/systems/resultMacroTrust.js',
  'src/systems/scopedDefinitionStore.js',
  'src/systems/scopedDefinitions.js',
  'src/systems/scopedEntityReads.js',
  'src/systems/toolBreakageAuthority.js',
  'src/systems/toolScope.js',
  'src/systems/worldScopeEntityGrouping.js',
  'src/toolBreakageRuntime.js',
  'src/ui/presenters/additionalDicePrompt.js',
  'src/ui/presenters/iterative/iterativeCards.js',
  'src/ui/presenters/iterative/iterativeCounters.js',
  'src/ui/presenters/iterative/iterativeMaterialStock.js',
  'src/ui/presenters/iterative/iterativeMaterials.js',
  // Issue 3070: the material choice's roving focus.
  'src/ui/svelte/util/focusWhenEnabled.js',
  'src/ui/presenters/iterative/iterativeRefusalCopy.js',
  'src/ui/presenters/iterative/iterativeRest.js',
  'src/ui/presenters/iterative/iterativeRoutes.js',
  'src/ui/presenters/iterative/iterativeRuleText.js',
  'src/ui/presenters/iterative/iterativeRunPresentation.js',
  'src/ui/presenters/iterative/iterativeRunContext.js',
  'src/ui/presenters/iterative/iterativeStages.js',
  'src/ui/presenters/iterative/iterativeCircumstance.js',
  'src/ui/presenters/iterative/iterativeRunRead.js',
  'src/ui/presenters/iterative/iterativeSessions.js',
  // Issue 3088: a step start's contributions, named in "Started with".
  'src/ui/presenters/iterative/iterativeStartParts.js',
  'src/ui/presenters/iterative/iterativeSupply.js',
  'src/ui/presenters/iterative/workpieceStatuses.js',
  'src/ui/presenters/iterative/iterativeLabels.js',
  'src/ui/presenters/iterative/iterativeVerdict.js',
  'src/ui/presenters/runJournalActions.js',
  'src/ui/presenters/resultKindGlyphs.js',
  'src/ui/presenters/resultOutputRows.js',
  'src/ui/svelte/apps/crafting/rollPrompt.js',
  'src/ui/svelte/apps/crafting/rollPromptHost.js',
  'src/ui/svelte/apps/crafting/rollPromptTarget.js',
  'src/ui/svelte/apps/manager/checks/checkAdjustmentLabel.js',
  'src/ui/svelte/apps/manager/checks/checkBandModel.js',
  'src/ui/svelte/apps/manager/checks/checkPreview.js',
  'src/ui/svelte/apps/manager/checks/checkTargetStatus.js',
  'src/ui/svelte/apps/manager/checks/countInsetModel.js',
  'src/ui/svelte/apps/manager/checks/previewActorId.js',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/iterativePreviewModel.js',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/previewCardModel.js',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/previewGoalModel.js',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/previewReads.js',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/previewResultsModel.js',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/previewStartModel.js',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/previewMacroLines.js',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/previewStarted.js',
  'src/ui/model/macroReference.js',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/previewDice.js',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/previewFocus.js',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/previewSetupModel.js',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/previewRunModel.js',
  'src/ui/presenters/checkDisplay.js',
  'src/ui/presenters/checkEvidenceRows.js',
  'src/ui/presenters/countEvidenceRows.js',
  'src/ui/presenters/countDiceTiles.js',
  'src/ui/presenters/htmlEscape.js',
  'src/ui/presenters/worldTimeLabel.js',
  'src/ui/svelte/apps/manager/recipe/recipeEditTabs.js',
  // The Access and Requirements tabs' shared sub-line, and the prerequisite picks (issue 3088).
  'src/ui/svelte/apps/manager/recipe/controllerSubline.js',
  'src/ui/svelte/apps/manager/iterative/prerequisitePicks.js',
  'src/ui/svelte/util/craftingArtResolution.js',
  'src/ui/svelte/util/essenceTint.js',
  'src/ui/presenters/journalRunReasons.js',
  'src/ui/svelte/util/rollPromptOrigin.js',
  'src/ui/theme.js',
  'src/utils/MacroExecutor.js',
  'src/utils/definitionIndex.js',
  'src/utils/sourceReferenceUnion.js',
];

// The new tab + section components the editor shell composes.
const RECIPE_COMPILED = [
  // Issue 3088: an iterative recipe's ingredient Starting counters and their rule rows.
  'src/ui/svelte/apps/manager/recipe/iterative/IngredientStartRules.svelte',
  'src/ui/svelte/apps/manager/component/StartRuleRows.svelte',
  'src/ui/svelte/apps/manager/iterative/ActionExpressionField.svelte',
  'src/ui/svelte/apps/manager/iterative/IterativeWord.svelte',
  'src/ui/svelte/apps/manager/iterative/ActionDifficultyPick.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeActionDifficulty.svelte',
  // Issue 3070: the Preview's shared action card draws a material choice through it.
  'src/ui/svelte/components/ChoiceOptionList.svelte',
  // The manager's ONE chip (issue 883). A `.svelte` the tree renders but the
  // harness omits HANGS the suite (# cancelled) rather than failing it.
  'src/ui/svelte/components/Chip.svelte',
  // The shared no-state primitive (issue 785). A `.svelte` the tree renders but
  // the harness omits HANGS the suite (# cancelled) rather than failing it.
  'src/ui/svelte/components/EmptyState.svelte',
  'src/ui/svelte/components/Field.svelte',
  // The manager's labelled push-button (issue 1118). Eight components in this tree render
  // their adds, deep-links and issue views through it, and a `.svelte` the tree renders but
  // the harness omits HANGS the suite (# cancelled) rather than failing it.
  'src/ui/svelte/components/Button.svelte',
  'src/ui/svelte/components/IconButton.svelte',
  'src/ui/svelte/components/SearchablePopover.svelte',
  'src/ui/svelte/components/SearchablePopoverPanel.svelte',
  // The shared one-of-N picker (issue 1510). The Overview tab's three select cells and the
  // ingredient row's kind control render it, and a `.svelte` the tree renders but this list omits
  // HANGS the suite (# cancelled) rather than failing it.
  'src/ui/svelte/components/Select.svelte',
  'src/ui/svelte/components/SegmentedControl.svelte',
  // The Results tab's progressive reorder-permission card (issue 651). A component the
  // mounted tree renders but the harness does not list HANGS the suite (# cancelled)
  // rather than failing it.
  'src/ui/svelte/components/ToggleCard.svelte',
  // The switch that card composes (issue 1040). Omitting it HANGS the suite.
  'src/ui/svelte/components/StatusToggle.svelte',
  // The resolution-mode callout heads the tabs the mode shapes (issue 1522).
  'src/ui/svelte/apps/manager/recipe/RecipeModeCallout.svelte',
  // The failed save's blocking notice (issue 1522).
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
  // Issue 2512: the set card and the routing line every result set draws.
  'src/ui/svelte/components/SetCard.svelte',
  'src/ui/svelte/components/RouteSources.svelte',
  // The ONE complication summary row.
  'src/ui/svelte/apps/manager/ComplicationSummaryRow.svelte',
  'src/ui/svelte/components/RowDisclosure.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeToolsSection.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeEditorTabs.svelte',
  'src/ui/svelte/components/EditorTabs.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeOverviewTab.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeCraftingModifierField.svelte',
  // Issue 2513: the Overview's routing card and the overview it draws per step scope.
  'src/ui/svelte/apps/manager/recipe/RecipeRoutingCard.svelte',
  'src/ui/svelte/components/RoutingOverview.svelte',
  // The Overview tab's recipe art (issue 1522).
  'src/ui/svelte/components/ArtPicker.svelte',
  // The Overview tab's eligible-modifier override renders the shared pill multi-select
  // (issue 770). A `.svelte` the tree renders but the harness omits HANGS the suite.
  'src/ui/svelte/components/ModifierPillSelect.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeIngredientsTab.svelte',
  // The Results tab's two standing notes became the shared strip (issue 1505). A `.svelte`
  // the tree renders but the harness omits does not fail this suite, it CANCELS it.
  'src/ui/svelte/components/Callout.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeResultsTab.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeToolsTab.svelte',
  // The two mode-conditional tabs (issue 676), rehomed from the deleted context rail.
  'src/ui/svelte/apps/manager/recipe/RecipeAccessTab.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeBooksScrollsTab.svelte',
  // THE validation surface (issue 1444). The Validation tab hands it the readiness and
  // renders none of the markup itself, so omitting it CANCELS this suite.
  'src/ui/svelte/components/EditorValidationSurface.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeValidationTab.svelte',
  'src/ui/svelte/components/Stepper.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeDurationEditor.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeDurationSteppers.svelte',
  // The product's ONE ordered list and the row disclosure it renders (issue 1512): the step
  // accordion, the progressive result stage list and its complication band are all built on it.
  'src/ui/svelte/components/RowDisclosure.svelte',
  'src/ui/svelte/components/SortableList.svelte',
  // The read-only stage complication list's muted label (issue 2445).
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/InspectorCard.svelte',
  'src/ui/svelte/apps/manager/StageComplicationList.svelte',
  'src/ui/svelte/apps/manager/ProgressiveStageList.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeStepAccordion.svelte',
  'src/ui/svelte/apps/manager/RecipeStepsCard.svelte',
  // The iterative Overview and its Counters table (issue 3010).
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeOverview.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeCountersCard.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeCounterCell.svelte',
  'src/ui/svelte/components/DataTable.svelte',
  'src/ui/svelte/components/Pagination.svelte',
  'src/ui/svelte/apps/manager/iterative/FaultLine.svelte',
  // The iterative step card, its rule lists and the per-step chip (issue 3010).
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepConfig.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepRest.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepActions.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepCircumstances.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepCounters.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepIssueChip.svelte',
  // The step card's Recipe values and the Requirements tab (issue 3088).
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepValues.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeRequirementsTab.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/RequirementGlyph.svelte',
  'src/ui/svelte/apps/manager/iterative/MissingPrerequisiteNotices.svelte',
  'src/ui/svelte/apps/manager/ModifierLibraryRow.svelte',
  'src/ui/svelte/apps/manager/iterative/CounterRuleList.svelte',
  'src/ui/svelte/components/RuleRow.svelte',
  'src/ui/svelte/components/RuleSentence.svelte',
  'src/ui/svelte/components/SetPicker.svelte',
  'src/ui/svelte/components/Avatar.svelte',
  'src/ui/svelte/components/SelectionCheckbox.svelte',
  // The iterative Results tab's sets and their Produced when lines (issue 3010).
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeResultsSection.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/ProducedWhenLines.svelte',
  // Each set's Result macros and the drop zone they draw (issue 3020).
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeResultMacros.svelte',
  'src/ui/svelte/components/ItemDropZone.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeMidRunBanner.svelte',
  // The iterative Preview tab and the primitives it draws (issue 3013).
  'src/ui/svelte/apps/manager/checks/PreviewAsPicker.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/IterativePreviewTab.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewSetupCard.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewActionsSection.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewEndSection.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewStepCard.svelte',
  // The step card's per-click tier chooser and the popover it draws (issue 3144).
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewTierChooser.svelte',
  'src/ui/svelte/components/Popover.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewLatestAttempt.svelte',
  'src/ui/svelte/apps/journal/iterative/StartedSentence.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewMacroLines.svelte',
  'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewProducedCard.svelte',
  'src/ui/svelte/apps/journal/iterative/ActionCard.svelte',
  'src/ui/svelte/apps/journal/iterative/SessionsTable.svelte',
  'src/ui/svelte/apps/journal/iterative/AttemptLedger.svelte',
  'src/ui/svelte/apps/journal/iterative/WorkpieceStatusRow.svelte',
  'src/ui/svelte/apps/journal/JournalFactRow.svelte',
  'src/ui/svelte/apps/crafting/detail/CheckEvidenceRows.svelte',
  'src/ui/svelte/components/DiceTiles.svelte',
  'src/ui/svelte/components/ListRow.svelte',
  'src/ui/svelte/components/InfoStrip.svelte',
  'src/ui/svelte/components/Medallion.svelte',
  'src/ui/svelte/components/OutcomeLadder.svelte',
  'src/ui/svelte/apps/manager/RecipeEditView.svelte',
];

const editHarness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-recipe-edit-',
  rawModules: RAW_MODULES,
  runeModules: [
    ...TYPEAHEAD_RUNE_MODULES,
    'src/ui/svelte/apps/manager/recipe/iterative/preview/previewController.svelte.js',
  ],
  compiledModules: RECIPE_COMPILED,
  componentPath: 'src/ui/svelte/apps/manager/RecipeEditView.svelte',
});

const stepsHarness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-recipe-steps-',
  rawModules: RAW_MODULES,
  compiledModules: [
    // The manager's ONE chip (issue 883). A `.svelte` the tree renders but the
    // harness omits HANGS the suite (# cancelled) rather than failing it.
    'src/ui/svelte/components/Chip.svelte',
    // The card's two step fields render through the labelled-field primitive (issue 1428).
    'src/ui/svelte/components/Field.svelte',
    // The card's "Add a step" footer renders through the primitive (issue 1118).
    'src/ui/svelte/components/Button.svelte',
    // `RecipeStepAccordion`'s per-step delete is an `<IconButton>` (issue 1422). This is the
    // SECOND module list in this file, and the first one already names the primitive — a
    // `.svelte` the tree renders but a harness omits HANGS that harness's suite
    // (# cancelled) rather than failing it, so both lists need it independently.
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/Stepper.svelte',
    'src/ui/svelte/apps/manager/recipe/RecipeDurationEditor.svelte',
    'src/ui/svelte/apps/manager/recipe/RecipeDurationSteppers.svelte',
    // The product's ONE ordered list and the row disclosure it renders (issue 1512). Both lists in
    // this file need them independently, for the reason stated above.
    'src/ui/svelte/components/RowDisclosure.svelte',
    'src/ui/svelte/components/SortableList.svelte',
    'src/ui/svelte/apps/manager/recipe/RecipeStepAccordion.svelte',
    // The iterative step card, its rule lists and the per-step chip (issue 3010).
    'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepConfig.svelte',
    'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepRest.svelte',
    'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepActions.svelte',
    'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepCircumstances.svelte',
    'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepCounters.svelte',
    'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepIssueChip.svelte',
    'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepValues.svelte',
    'src/ui/svelte/apps/manager/iterative/CounterRuleList.svelte',
    'src/ui/svelte/apps/manager/iterative/FaultLine.svelte',
    'src/ui/svelte/components/RuleRow.svelte',
    'src/ui/svelte/components/RuleSentence.svelte',
    'src/ui/svelte/components/SetPicker.svelte',
    'src/ui/svelte/components/Avatar.svelte',
    'src/ui/svelte/components/SelectionCheckbox.svelte',
    'src/ui/svelte/components/DataTable.svelte',
    'src/ui/svelte/components/Pagination.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/Callout.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/Select.svelte',
    'src/ui/svelte/components/SegmentedControl.svelte',
    'src/ui/svelte/components/SearchablePopover.svelte',
    'src/ui/svelte/components/SearchablePopoverPanel.svelte',
    'src/ui/svelte/apps/manager/RecipeStepsCard.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/RecipeStepsCard.svelte',
});

const RECIPE = Object.freeze({
  id: 'r1',
  name: 'Healing Draught',
  description: 'A restorative brew.',
  img: 'icons/consumables/potions/potion-tube-corked-red.webp',
  enabled: true,
  recipeItemId: '',
});

function identityProps(overrides = {}) {
  return {
    recipe: RECIPE,
    saving: false,
    onPickImagePath: null,
    onUpdateRecipe: () => {},
    onToggleEnabled: () => {},
    ...overrides,
  };
}

// The rail's default effect is the `knowledge` row of the craftingVisibility matrix
// (showBooksScrolls), which is also the manager's default visibility mode.
function contextProps(overrides = {}) {
  return {
    recipe: RECIPE,
    visibilityEffect: { showAccess: false, showBooksScrolls: true },
    accessPlayers: [],
    accessCharacters: [],
    recipeItemDefinitions: [],
    onOpenItem: () => {},
    ...overrides,
  };
}

// Click through to a tab. The gated tabs only exist under the matching visibility mode,
// so a missing button is a real failure rather than a selector typo.
async function openTab(target, tabId) {
  const button = target.querySelector(`[data-recipe-tab-button="${tabId}"]`);
  assert.ok(button, `the ${tabId} tab button renders`);
  button.click();
  await flushRender();
  return button;
}

const TOOLS_LIBRARY = Object.freeze([
  Object.freeze({ id: 'tool-hammer', label: 'Hammer', componentId: 'cmp-hammer' }),
  Object.freeze({ id: 'tool-anvil', label: 'Anvil', componentId: 'cmp-anvil' }),
]);

const COMPONENT_OPTIONS = Object.freeze([
  Object.freeze({ id: 'cmp-herb', name: 'Mountain Herb', img: 'icons/herb.webp' }),
  Object.freeze({ id: 'cmp-water', name: 'Pure Water', img: 'icons/water.webp' }),
]);

const ESSENCE_OPTIONS = Object.freeze([
  Object.freeze({ id: 'ess-life', name: 'Life', icon: 'fas fa-heart' }),
  Object.freeze({ id: 'ess-water', name: 'Water', icon: 'fas fa-droplet' }),
]);

const ITEM_TAGS = Object.freeze(['herbal', 'liquid', 'rare']);

const CURRENCY_UNITS = Object.freeze([
  Object.freeze({ id: 'gp', label: 'Gold', abbreviation: 'gp', icon: 'fa-solid fa-coins' }),
  Object.freeze({ id: 'sp', label: 'Silver', abbreviation: 'sp', icon: 'fa-solid fa-coins' }),
]);

// A fully populated single-set recipe.
const POPULATED_SET = Object.freeze({
  id: 'set-1',
  name: 'Primary',
  ingredientGroups: [
    Object.freeze({
      id: 'grp-1',
      options: [
        Object.freeze({ quantity: 2, match: { type: 'component', componentId: 'cmp-herb' } }),
        Object.freeze({ quantity: 1, match: { type: 'component', componentId: 'cmp-water' } }),
      ],
    }),
    Object.freeze({
      id: 'grp-2',
      options: [
        Object.freeze({ quantity: 1, match: { type: 'tags', tags: ['liquid'], tagMatch: 'any' } }),
      ],
    }),
    Object.freeze({
      id: 'grp-3',
      options: [
        Object.freeze({
          quantity: 1,
          match: { type: 'essence', essenceId: 'ess-life', amount: 3 },
        }),
      ],
    }),
  ],
});

const STEPS = Object.freeze([
  Object.freeze({
    id: 'step-1',
    name: 'Gather reagents',
    description: 'Collect the base herbs.',
    timeRequirement: { minutes: 30, hours: 2, days: 0, months: 0, years: 0 },
  }),
  Object.freeze({ id: 'step-2', name: 'Distil', description: '', timeRequirement: null }),
]);

// Let Svelte's scheduler flush DOM updates triggered by an event handler.
function flushRender() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function stepsProps(overrides = {}) {
  return {
    steps: STEPS,
    onAddStep: () => {},
    onReorderSteps: () => {},
    onUpdateStep: () => {},
    onDeleteStep: () => {},
    ...overrides,
  };
}

const FAILURE_TOGGLE = '[data-recipe-field="failureResults"]';
const FAILURE_CARD = '[data-recipe-set-role="failure"]';

function clickTab(target, tab) {
  target.querySelector(`[data-recipe-tab-button="${tab}"]`).click();
}

// Mount the editor on a single-set recipe whose only set holds the given
// ingredient groups, wired to a fresh patch collector, then switch to the
// Ingredients tab and flush the first render. `props` merges extra editor props
// (e.g. componentOptions, itemTags, currencyUnits) and `set` merges extra fields
// onto the single 'set-1' set (e.g. name). Returns the mounted target plus the
// collector so callers assert on emitted onUpdateRecipe patches.
// `controlled` feeds each patch back synchronously inside the change callback, as the parent does.
async function mountIngredientGroups(groups, { props = {}, set = {}, controlled = false } = {}) {
  const patches = [];
  let recipe = { ...RECIPE, ingredientSets: [{ id: 'set-1', ...set, ingredientGroups: groups }] };
  const target = await editHarness.mount(
    identityProps({
      recipe,
      onUpdateRecipe: (patch) => {
        patches.push(patch);
        if (!controlled) return;
        recipe = { ...recipe, ...patch };
        editHarness.setProps({ recipe });
      },
      ...props,
    })
  );
  clickTab(target, 'ingredients');
  await flushRender();
  return { target, patches };
}

// Convenience for the common single-group case.
function mountSingleGroup(options, opts = {}) {
  return mountIngredientGroups([{ id: 'grp-1', options }], opts);
}

/** The suggestion list a name field controls. It is portalled out of the row, so it is reached
 *  through the field's own `aria-controls` rather than by a row-scoped query. */
function suggestionListOf(field) {
  const id = field.getAttribute('aria-controls');
  return id ? field.ownerDocument.querySelector(`[id="${id}"]`) : null;
}

async function typeInto(field, value) {
  field.value = value;
  field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
  await flushRender();
}

async function pressKey(field, key, init = {}) {
  const event = new globalThis.window.KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  field.dispatchEvent(event);
  await flushRender();
  return event;
}

const UNNAMED_COMPONENT_ROW = Object.freeze({
  quantity: 1,
  match: Object.freeze({ type: 'component', componentId: null }),
});

// Mount the editor on a recipe carrying the given result groups, wired to a fresh
// patch collector, then switch to the Results tab and flush the first render.
async function mountResultGroups(resultGroups, { props = {}, recipe = {} } = {}) {
  const patches = [];
  const target = await editHarness.mount(
    identityProps({
      complex: true,
      componentOptions: COMPONENT_OPTIONS,
      recipe: { ...RECIPE, complex: true, resultGroups, ...recipe },
      onUpdateRecipe: (patch) => patches.push(patch),
      ...props,
    })
  );
  clickTab(target, 'results');
  await flushRender();
  return { target, patches };
}

// Open the searchable popover under `trigger` (a node or a selector resolved on
// `target`) and click the rendered option whose text matches `optionPattern`,
// flushing render after each step.
async function pickPopoverOption(target, trigger, optionPattern) {
  const triggerNode = typeof trigger === 'string' ? target.querySelector(trigger) : trigger;
  triggerNode.click();
  await flushRender();
  [...document.querySelectorAll('.manager-travel-option')]
    .find((option) => optionPattern.test(option.textContent))
    .click();
  await flushRender();
}

// Press a result set's `Result` adder; with one kind offered it appends an empty row directly.
async function addResultRow(target, scope = '') {
  target.querySelector(`${scope} [data-recipe-add="result-item"]`.trim()).click();
  await flushRender();
}

// The portaled kind menu's items: a requirement's alternatives menu, and an ingredient set's.
const OR_MENU_ITEMS = '.manager-recipe-or-menu [role="menuitem"]';
const INGREDIENT_MENU_ITEMS = '.manager-recipe-ingredient-menu [role="menuitem"]';

/** The open menu's item hooks, in order. */
const menuHooks = (items = OR_MENU_ITEMS) =>
  [...document.querySelectorAll(items)].map((item) => item.getAttribute('data-recipe-add'));

// Press `trigger`, a node or a selector on `root`, as a pointer does: its mousedown dismisses any
// other open menu, and its click opens this one. Awaits the render.
async function openKindMenu(root, trigger) {
  const node = typeof trigger === 'string' ? root.querySelector(trigger) : trigger;
  node.dispatchEvent(new globalThis.window.MouseEvent('mousedown', { bubbles: true }));
  node.click();
  await flushRender();
}

// Open a kind menu from `trigger`, await its render, and choose the item hooked `itemHook`.
async function pickKind(root, trigger, itemHook) {
  await openKindMenu(root, trigger);
  document.querySelector(`.fabricate-action-menu-panel [data-recipe-add="${itemHook}"]`).click();
  await flushRender();
}

// A requirement's alternatives trigger: the bare row's `or…`, else the box's `Alternative` adder.
function alternativeTrigger(target, groupId) {
  const group = target.querySelector(`[data-recipe-group-id="${groupId}"]`);
  return (
    group.querySelector('.manager-recipe-or-trigger') ??
    group.querySelector('[data-recipe-add="alternative"]')
  );
}

// Open a BARE row's single "or..." menu.
async function openOrMenu(target, groupId) {
  await openKindMenu(target, `[data-recipe-group-id="${groupId}"] .manager-recipe-or-trigger`);
}

// Choose `alternative-<tone>` from the requirement's alternatives trigger.
async function pickOrOption(target, groupId, itemHook) {
  await pickKind(target, alternativeTrigger(target, groupId), itemHook);
}

// Choose `ingredient-<tone>` from a set's `Ingredient` adder.
async function addRequirement(target, tone, scope = '[data-recipe-set-id="set-1"]') {
  await pickKind(target, `${scope} [data-recipe-add="ingredient"]`, `ingredient-${tone}`);
}

// The four converted Overview cells and the ingredient row's kind picker, each by its own hook on
// the trigger (issue 1510).
const CATEGORY_TRIGGER = '[data-recipe-category-select]';
const TIER_TRIGGER = '[data-recipe-field="checkTierId"]';
const MIN_SUCCESS_TRIGGER = '[data-recipe-field="minSuccessOutcomeId"]';
const MODIFIER_SET_TRIGGER = '[data-recipe-field="craftingModifierSet"]';
const KIND_TRIGGER = '[data-recipe-option] [data-recipe-option-kind]';

// The three eligible-set labels, keyed by the mode each one publishes.
const MODIFIER_SET_MODE_BY_LABEL = Object.freeze({
  'Inherit system default': 'inherit',
  'Custom set': 'custom',
  'No modifiers': 'none',
});

/**
 * The tri-state's CURRENT MODE, read the way it is now readable (issue 1510): `.value` is inside the
 * primitive and the trigger publishes the chosen option's LABEL. Mapping the three labels back is
 * not a weakening — they are the exact pre-conversion `<option>` text, so an assertion reds for the
 * same reason it did and also catches a copy change `.value` never saw.
 *
 * @param {HTMLElement} target The harness mount target.
 * @returns {string} `inherit`, `custom`, `none`, or the raw trigger text when it is none of them.
 */
function modifierSetMode(target) {
  const shown = selectTriggerText(target, MODIFIER_SET_TRIGGER);
  return MODIFIER_SET_MODE_BY_LABEL[shown] ?? shown;
}

describe('RecipeEditView (mounted)', () => {
  before(async () => {
    await editHarness.setup();
  });

  after(() => {
    editHarness.teardown();
  });

  // The strip is MODE-CONDITIONAL since issue 676.
  it('renders the always-present editor tabs with Overview active by default', async () => {
    const target = await editHarness.mount(
      identityProps({ visibilityEffect: { showAccess: false, showBooksScrolls: false } })
    );
    const tabs = [...target.querySelectorAll('[data-recipe-tab-button]')].map(
      (btn) => btn.dataset.recipeTabButton
    );
    assert.deepEqual(
      tabs,
      ['overview', 'ingredients', 'results', 'tools', 'validation'],
      'a globally-visible system renders only the five unconditional tabs, in order'
    );
    assert.equal(
      target.querySelector('[role="tabpanel"]').getAttribute('id'),
      'recipe-panel-overview',
      'overview panel is shown first'
    );
    assert.ok(target.querySelector('[data-recipe-tab="overview"]'), 'overview tab content renders');
    editHarness.remount();
  });

  it('inserts the gated Access / Books & Scrolls tabs before Validation, per visibility mode', async () => {
    const knowledge = await editHarness.mount(
      identityProps({ visibilityEffect: { showAccess: false, showBooksScrolls: true } })
    );
    assert.deepEqual(
      [...knowledge.querySelectorAll('[data-recipe-tab-button]')].map(
        (b) => b.dataset.recipeTabButton
      ),
      ['overview', 'ingredients', 'results', 'tools', 'books-scrolls', 'validation'],
      'an item/knowledge system teaches through books, so Books & Scrolls joins the strip'
    );
    editHarness.remount();

    const restricted = await editHarness.mount(
      identityProps({ visibilityEffect: { showAccess: true, showBooksScrolls: false } })
    );
    assert.deepEqual(
      [...restricted.querySelectorAll('[data-recipe-tab-button]')].map(
        (b) => b.dataset.recipeTabButton
      ),
      ['overview', 'ingredients', 'results', 'tools', 'access', 'validation'],
      'a restricted system grants per recipe, so Access joins the strip'
    );
    editHarness.remount();
  });

  it('offers the recipe "Check tier" (DC-tier) dropdown to a routedByIngredients recipe (simple tiers)', async () => {
    // A routedByIngredients system now uses the shared simple pass/fail check.
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        onUpdateRecipe: (patch) => patches.push(patch),
        checkTierOptions: [
          { id: 'tier-easy', name: 'Easy', dc: 8 },
          { id: 'tier-hard', name: 'Hard', dc: 20 },
        ],
      })
    );
    const tierField = target.querySelector('[data-recipe-check-tier]');
    assert.ok(tierField, 'the Check tier dropdown renders for a RI recipe with simple tiers');
    assert.ok(
      tierField.querySelector(TIER_TRIGGER),
      'the tier trigger carries the row\u2019s own hook'
    );
    // THE NAME IS PINNED AGAINST ITS PRE-CONVERSION VALUE (issue 1510).
    assert.equal(
      assertSelectHasResolvedName(target, TIER_TRIGGER),
      'Check tier',
      'the demoted wrapper still names its trigger, through `aria-labelledby`'
    );
    // Default option + the two simple tiers, the blank row on the primitive's own sentinel.
    assert.deepEqual(selectOptionValues(target, TIER_TRIGGER), [
      '__unchanged__',
      'tier-easy',
      'tier-hard',
    ]);
    assert.deepEqual(
      selectOptionLabels(target, TIER_TRIGGER),
      ['Default DC', 'Easy (DC 8)', 'Hard (DC 20)'],
      'every option label is carried verbatim from the `<option>` text it replaced'
    );
    closeSelectPanel(target, TIER_TRIGGER);
    // It is the DC-tier control, NOT the routedByCheck-only "Minimum success tier"
    // (minSuccessOutcomeId) control.
    assert.ok(
      !target.querySelector('[data-recipe-field="minSuccessOutcomeId"]'),
      'routedByIngredients gets no minimum-success-tier control'
    );
    chooseSelectOption(target, TIER_TRIGGER, 'tier-hard');
    await flushRender();
    assert.deepEqual(
      patches.at(-1),
      { checkTierId: 'tier-hard' },
      'selecting a tier stages checkTierId'
    );
    editHarness.remount();
  });

  it('names a roll-under Target and a character-value adjustment in the Check tier options (issue 2005)', async () => {
    const tiers = [
      { id: 'tier-easy', name: 'Easy', dc: 12, adjustment: -2 },
      { id: 'tier-hard', name: 'Hard', dc: 8, adjustment: 0.5 },
    ];
    const evaluation = (direction, source, adjustmentKind = 'add') => ({
      product: 'sum',
      direction,
      target: { source, expression: '@skills.smith.value', adjustmentKind },
    });
    const cases = [
      [evaluation('under', 'fixed'), ['Default target', 'Easy (Target 12)', 'Hard (Target 8)']],
      [evaluation('over', 'attribute'), ['Default · base adjustment', 'Easy (−2)', 'Hard (+0.5)']],
      [
        evaluation('under', 'attribute', 'multiply'),
        ['Default · base adjustment', 'Easy (×−2)', 'Hard (×½)'],
      ],
    ];
    for (const [checkEvaluation, labels] of cases) {
      const target = await editHarness.mount(
        identityProps({ checkTierOptions: tiers, checkEvaluation })
      );
      assert.deepEqual(selectOptionLabels(target, TIER_TRIGGER), labels);
      closeSelectPanel(target, TIER_TRIGGER);
      editHarness.remount();
    }
  });

  it('names each count tier by its successes needed, never its DC, and stages the pick (issue 2006)', async () => {
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        onUpdateRecipe: (patch) => {
          patches.push(patch);
        },
        checkTierOptions: [
          { id: 'tier-easy', name: 'Easy', dc: 12, successes: 3 },
          { id: 'tier-unset', name: 'Unset', dc: 8, successes: null },
        ],
        checkEvaluation: { product: 'count', direction: 'under', pool: { required: 1 } },
      })
    );
    assert.deepEqual(selectOptionLabels(target, TIER_TRIGGER), [
      'Default · 1 success',
      'Easy · 3 successes',
      'Unset · — successes',
    ]);
    chooseSelectOption(target, TIER_TRIGGER, 'tier-easy');
    await flushRender();
    assert.deepEqual(patches.at(-1), { checkTierId: 'tier-easy' });
    editHarness.remount();
  });

  it('threads the "Minimum success tier" dropdown through RecipeEditView to the Overview tab', async () => {
    // Regression: the root derives minSuccessTierOptions for a routedByCheck+fixed
    // system, but RecipeEditView must FORWARD them to RecipeOverviewTab. When the
    // wrapper silently dropped the prop, the control never rendered even with the
    // check saved — this mounts through the wrapper so a missing forward fails here.
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        onUpdateRecipe: (patch) => patches.push(patch),
        minSuccessTierOptions: [
          { id: 'tier-b', name: 'b', start: 2 },
          { id: 'tier-c', name: 'c', start: 3 },
        ],
      })
    );
    const field = target.querySelector('[data-recipe-min-success-tier]');
    assert.ok(
      field,
      'the Minimum success tier dropdown renders when the wrapper forwards the options'
    );
    assert.ok(field.querySelector(MIN_SUCCESS_TRIGGER), 'the trigger carries its own hook');
    assert.equal(
      assertSelectHasResolvedName(target, MIN_SUCCESS_TRIGGER),
      'Minimum success tier',
      'the demoted wrapper still names its trigger'
    );
    assert.deepEqual(
      selectOptionValues(target, MIN_SUCCESS_TRIGGER),
      ['__unchanged__', 'tier-b', 'tier-c'],
      'default option + the two success tiers'
    );
    chooseSelectOption(target, MIN_SUCCESS_TRIGGER, 'tier-c');
    await flushRender();
    assert.deepEqual(
      patches.at(-1),
      { minSuccessOutcomeId: 'tier-c' },
      'selecting a tier stages minSuccessOutcomeId'
    );
    editHarness.remount();
  });

  it('threads the per-recipe crafting-modifier PICK through RecipeEditView to the Overview tab (issues 770, 1055)', async () => {
    // The catalogue options + the system's rule are RecipeEditView wrapper props.
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, craftingModifier: { modifierIds: ['med'] } },
        onUpdateRecipe: (patch) => patches.push(patch),
        craftingModifierOptions: [
          { id: 'med', label: 'Medicine' },
          { id: 'alch', label: 'Alchemy' },
        ],
        // The check MARKS both, which is what makes them offerable at all (issue 1608):
        craftingModifierDefaultIds: ['med', 'alch'],
        craftingModifierPolicy: 'bySubject',
      })
    );
    assert.ok(
      !target.querySelector('[data-recipe-crafting-modifier]'),
      'the rejected design’s per-recipe RULE select is gone, not hidden'
    );
    assert.ok(
      !target.querySelector('[data-recipe-field="craftingModifierPolicy"]'),
      'and so is its field hook'
    );
    // The per-modifier picker shows the catalogue as cancellable pills.
    const picker = target.querySelector('[data-recipe-crafting-modifier-picker]');
    assert.ok(picker, 'the eligible-modifier picker shows under the bySubject rule');
    assert.ok(
      picker.querySelector('[data-modifier-pill="med"]'),
      'the selected modifier renders as a pill'
    );
    assert.ok(
      !picker.querySelector('[data-modifier-pill="alch"]'),
      'an unselected modifier is not a pill'
    );
    // Opening the menu and picking alch stages the combined set. The patch carries the
    // ids ALONE — no rule rides along.
    picker.querySelector('[data-modifier-pill-menu-button]').click();
    await flushRender();
    // The OPTION is in the portaled panel.
    target.querySelector('[data-modifier-pill-option="alch"]').click();
    await flushRender();
    assert.deepEqual(patches.at(-1), {
      craftingModifier: { modifierIds: ['med', 'alch'] },
    });
    // Removing the LAST pill posts an AUTHORED EMPTY set.
    picker.querySelector('[data-modifier-pill-remove="med"]').click();
    await flushRender();
    assert.deepEqual(patches.at(-1), {
      craftingModifier: { modifierIds: [] },
    });
    editHarness.remount();
  });

  // The whole point of the rule axis.
  const ruleProps = (overrides = {}) =>
    identityProps({
      recipe: { ...RECIPE, craftingModifier: { modifierIds: ['med'] } },
      craftingModifierOptions: [
        { id: 'med', label: 'Medicine' },
        { id: 'alch', label: 'Alchemy' },
      ],
      craftingModifierDefaultIds: ['med', 'alch'],
      craftingModifierPolicy: 'bySubject',
      ...overrides,
    });

  it('renders the modifier picker under bySubject ONLY, and no banner under the rest (issue 1055)', async () => {
    for (const [policy, picker] of [
      ['bySubject', true],
      ['addAll', false],
      ['highest', false],
      ['playerPicks', false],
      // The prop's own default, which is what an unforwarded wrapper prop lands on.
      [undefined, false],
    ]) {
      const target = await editHarness.mount(ruleProps({ craftingModifierPolicy: policy }));
      assert.equal(
        Boolean(target.querySelector('[data-recipe-crafting-modifier-picker]')),
        picker,
        `rule ${String(policy)}: picker cell rendered = ${picker}`
      );
      assert.ok(
        !target.querySelector('[data-recipe-crafting-modifier]'),
        `rule ${String(policy)}: a recipe never authors the combination rule`
      );
      // The rejected design put a neutral "the system decides" banner on every recipe of
      // every system that never delegated. It is gone: under a non-`bySubject` rule this
      // tab renders NOTHING about check modifiers rather than a standing notice.
      assert.ok(
        !target.querySelector('[data-recipe-modifier-banner]'),
        `rule ${String(policy)}: the read-only delegation banner is gone`
      );
      assert.ok(
        !target.querySelector('[data-recipe-modifier-banner-checks]'),
        `rule ${String(policy)}: …and so is its Checks-tab action hook`
      );
      editHarness.remount();
    }
  });

  it('replaces the modifier controls with the inert banner naming the cause (issue 1055 criterion 10)', async () => {
    for (const cause of ['noCheck', 'noFormula']) {
      const target = await editHarness.mount(
        ruleProps({
          craftingModifierInertCause: cause,
        })
      );
      const banner = target.querySelector('[data-recipe-modifier-inert]');
      assert.ok(Boolean(banner), `${cause}: the inert banner renders`);
      assert.equal(
        banner.getAttribute('data-recipe-modifier-inert'),
        cause,
        'the banner stamps WHICH cause applies — one boolean cannot say'
      );
      assert.ok(
        !target.querySelector('[data-recipe-crafting-modifier-picker]'),
        `${cause}: an inert catalogue offers no per-recipe control`
      );
      // This is the tab's ONLY check-modifier banner now, and it earns the interruption:
      assert.ok(
        !target.querySelector('[data-recipe-modifier-banner]'),
        `${cause}: the retired neutral summary banner does not co-render with it`
      );
      editHarness.remount();
    }
    // …and under a rule that does not defer, an inert catalogue says nothing at all:
    const quiet = await editHarness.mount(
      ruleProps({ craftingModifierPolicy: 'addAll', craftingModifierInertCause: 'noFormula' })
    );
    assert.ok(
      !quiet.querySelector('[data-recipe-modifier-inert]'),
      'a rule the recipe cannot author has no warning to give it'
    );
    editHarness.remount();
  });

  it('writes the tri-state eligible-set select: inherit drops the key, none authors an empty set (issue 1055)', async () => {
    const patches = [];
    const target = await editHarness.mount(
      ruleProps({
        recipe: { ...RECIPE, craftingModifier: { modifierIds: ['med'] } },
        onUpdateRecipe: (patch) => patches.push(patch),
      })
    );
    assert.ok(
      Boolean(target.querySelector(MODIFIER_SET_TRIGGER)),
      'the tri-state picker lives INSIDE the picker cell'
    );
    // The WCAG 2.5.3 name this cell keeps rather than re-pointing at its shared caption.
    assert.equal(
      assertSelectHasResolvedName(target, MODIFIER_SET_TRIGGER),
      'Eligible modifiers source',
      'the one demoted wrapper here whose control keeps its own `aria-label`'
    );
    assert.deepEqual(selectOptionValues(target, MODIFIER_SET_TRIGGER), [
      'inherit',
      'custom',
      'none',
    ]);
    assert.deepEqual(
      selectOptionLabels(target, MODIFIER_SET_TRIGGER),
      ['Inherit system default', 'Custom set', 'No modifiers'],
      'the three labels are carried verbatim from the `<option>` text they replaced'
    );
    closeSelectPanel(target, MODIFIER_SET_TRIGGER);
    assert.equal(
      modifierSetMode(target),
      'custom',
      'a non-empty authored set reads back as Custom set'
    );

    await pickModifierSetMode(target, 'none');
    assert.deepEqual(
      patches.at(-1),
      { craftingModifier: { modifierIds: [] } },
      'No modifiers authors an EMPTY array — nothing is added to the roll, not inherit'
    );

    await pickModifierSetMode(target, 'inherit');
    assert.deepEqual(
      patches.at(-1),
      { craftingModifier: null },
      'Inherit drops the key entirely, which is the only way back to the system default'
    );
    editHarness.remount();
  });

  it('reads an AUTHORED EMPTY set back as "No modifiers", never as inherit (issue 1055)', async () => {
    const target = await editHarness.mount(
      ruleProps({
        recipe: { ...RECIPE, craftingModifier: { modifierIds: [] } },
      })
    );
    assert.equal(
      modifierSetMode(target),
      'none',
      'Array.isArray, not length, discriminates the tri-state'
    );
    assert.ok(
      !target.querySelector('[data-recipe-crafting-modifier-inherited]'),
      'an authored empty set is not "inheriting the system default set"'
    );
    editHarness.remount();
  });

  // The "Custom set, nothing picked yet" pin (issue 1055).
  const emptyDefaultSetProps = (overrides = {}) =>
    ruleProps({
      craftingModifierDefaultIds: [],
      recipe: { ...RECIPE, craftingModifier: null },
      ...overrides,
    });

  /** Pick an option on the tri-state picker the way a GM does, and report the patch. */
  async function pickModifierSetMode(target, mode) {
    chooseSelectOption(target, MODIFIER_SET_TRIGGER, mode);
    await flushRender();
  }

  it('holds "Custom set" when the seeded set comes back empty (issue 1055)', async () => {
    const patches = [];
    const target = await editHarness.mount(
      emptyDefaultSetProps({ onUpdateRecipe: (patch) => patches.push(patch) })
    );
    assert.equal(
      modifierSetMode(target),
      'inherit',
      'pre-condition: a recipe with no override inherits'
    );

    await pickModifierSetMode(target, 'custom');
    assert.deepEqual(
      patches.at(-1),
      { craftingModifier: { modifierIds: [] } },
      'with nothing to seed from, Custom set writes the authored empty array'
    );

    // Feed the patch back exactly as the root's draft does. THIS is the read-back that
    // used to snap to "No modifiers": the derived mode moves off `inherit` either way,
    // so the select is rewritten and the assertion cannot pass on the typed value.
    await editHarness.setProps({ recipe: { ...RECIPE, ...patches.at(-1) } });
    assert.equal(
      modifierSetMode(target),
      'custom',
      'the control must not reject the GM’s choice by snapping back to No modifiers'
    );
    assert.ok(
      Boolean(target.querySelector('[data-modifier-pill-select="recipe-crafting-modifier"]')),
      'and the pill row is offered, so there is somewhere to pick the custom set'
    );
    editHarness.remount();
  });

  it('releases the "Custom set" pin when the GM picks another option (issue 1055)', async () => {
    for (const [released, expected] of [
      // No modifiers is the sharp one: it writes the SAME shape the pin is holding.
      ['none', { craftingModifier: { modifierIds: [] } }],
      ['inherit', { craftingModifier: null }],
    ]) {
      const patches = [];
      const target = await editHarness.mount(
        emptyDefaultSetProps({ onUpdateRecipe: (patch) => patches.push(patch) })
      );
      await pickModifierSetMode(target, 'custom');
      await editHarness.setProps({ recipe: { ...RECIPE, ...patches.at(-1) } });

      await pickModifierSetMode(target, released);
      assert.deepEqual(patches.at(-1), expected, `${released} writes its own persisted shape`);
      // Park the recipe on a NON-empty set.
      await editHarness.setProps({
        recipe: { ...RECIPE, craftingModifier: { modifierIds: ['med'] } },
      });
      assert.equal(
        modifierSetMode(target),
        'custom',
        `picking ${released} left the select stale — it was never rewritten, so the pin is still held`
      );
      await editHarness.setProps({
        recipe: { ...RECIPE, craftingModifier: { modifierIds: [] } },
      });
      assert.equal(
        modifierSetMode(target),
        'none',
        `picking ${released} drops the pin, so an empty authored set reads as No modifiers again`
      );
      editHarness.remount();
    }
  });

  it('releases the "Custom set" pin when a DIFFERENT recipe arrives (issue 1055)', async () => {
    const patches = [];
    const target = await editHarness.mount(
      emptyDefaultSetProps({ onUpdateRecipe: (patch) => patches.push(patch) })
    );
    await pickModifierSetMode(target, 'custom');
    await editHarness.setProps({ recipe: { ...RECIPE, ...patches.at(-1) } });

    // The pin survives a same-recipe patch.
    await editHarness.setProps({
      recipe: { ...RECIPE, name: 'Renamed mid-edit', craftingModifier: { modifierIds: [] } },
    });
    assert.equal(
      modifierSetMode(target),
      'custom',
      'a same-id draft patch must not clear the pin — every patch is a new object'
    );

    await editHarness.setProps({
      recipe: { ...RECIPE, id: 'r2', craftingModifier: { modifierIds: [] } },
    });
    assert.equal(
      modifierSetMode(target),
      'none',
      'a different recipe gets its own reading, not the previous one’s local intent'
    );
    editHarness.remount();
  });

  it('names the inherited default set under Inherit rather than saying "inheriting" (issue 1055)', async () => {
    const target = await editHarness.mount(
      ruleProps({
        recipe: { ...RECIPE, craftingModifier: null },
      })
    );
    const inherited = target.querySelector('[data-recipe-crafting-modifier-inherited]');
    assert.ok(Boolean(inherited), 'Inherit hides the pill row and names the set instead');
    assert.ok(
      inherited.textContent.includes('Medicine') && inherited.textContent.includes('Alchemy'),
      'the inherited names come from the system default id list'
    );
    assert.ok(
      !target.querySelector('[data-modifier-pill-select="recipe-crafting-modifier"]'),
      'there is nothing to author under Inherit, so no pill row renders'
    );
    editHarness.remount();
  });

  // ── the check's MARK bounds what the recipe may pick (issue 1608) ───────────
  // `bySubject` hands the SELECTION to the recipe, and `craftingModifierDefaultIds` is the
  // set the Checks studio marks selectable — its per-row pill reads "Selectable" / "Not
  // selectable" over exactly that list, and its intro promises "Mark which of the system's
  // modifiers the recipe may choose from". The picker was handed the whole world library
  // instead, so a recipe could pick a modifier its own check refused.
  const markProps = (overrides = {}) =>
    ruleProps({
      craftingModifierOptions: [
        { id: 'med', label: 'Medicine' },
        { id: 'alch', label: 'Alchemy' },
        { id: 'herb', label: 'Herbalism' },
      ],
      craftingModifierDefaultIds: ['med', 'alch'],
      ...overrides,
    });

  /** The ids the add menu actually offers, which is where the narrowed OFFER shows. */
  async function offeredIds(target) {
    target.querySelector('[data-modifier-pill-menu-button]').click();
    await flushRender();
    // The panel is PORTALED to the application root (issue 1466).
    return [...target.querySelectorAll('[data-modifier-pill-option]')].map((option) =>
      option.getAttribute('data-modifier-pill-option')
    );
  }

  it('offers ONLY the modifiers the check marks selectable (issue 1608)', async () => {
    const target = await editHarness.mount(
      markProps({ recipe: { ...RECIPE, craftingModifier: { modifierIds: [] } } })
    );
    assert.deepEqual(
      await offeredIds(target),
      ['med', 'alch'],
      'the catalogued-but-unmarked herb is not offered, though it is in the world library'
    );
    editHarness.remount();

    // THE NEGATIVE CONTROL. Marking herb too must put it back.
    const wide = await editHarness.mount(
      markProps({
        craftingModifierDefaultIds: ['med', 'alch', 'herb'],
        recipe: { ...RECIPE, craftingModifier: { modifierIds: [] } },
      })
    );
    assert.deepEqual(
      await offeredIds(wide),
      ['med', 'alch', 'herb'],
      'marking herb offers it, so the filter is the MARK and not some other narrowing'
    );
    editHarness.remount();
  });

  it('renders no chip for a stored pick the check no longer marks, and keeps it on disk (issue 1608)', async () => {
    const patches = [];
    const target = await editHarness.mount(
      markProps({
        // `herb` was picked while it was marked; the check has since un-marked it.
        recipe: { ...RECIPE, craftingModifier: { modifierIds: ['med', 'herb'] } },
        onUpdateRecipe: (patch) => patches.push(patch),
      })
    );
    const picker = target.querySelector('[data-recipe-crafting-modifier-picker]');
    assert.ok(picker.querySelector('[data-modifier-pill="med"]'), 'the marked pick still shows');
    assert.ok(
      !picker.querySelector('[data-modifier-pill="herb"]'),
      'the un-marked pick draws no chip — the offer is the mark, so it finds no option'
    );

    // THE POINT OF THE WHOLE DESIGN: the suppressed id is not pruned by an edit made
    // beside it. Adding `alch` must carry `herb` through untouched, or a GM who edited one
    // pick would silently destroy another they cannot see.
    picker.querySelector('[data-modifier-pill-menu-button]').click();
    await flushRender();
    target.querySelector('[data-modifier-pill-option="alch"]').click();
    await flushRender();
    assert.deepEqual(
      patches.at(-1),
      { craftingModifier: { modifierIds: ['med', 'herb', 'alch'] } },
      'the add preserves the suppressed herb in place, in its authored position'
    );

    // …and so must a REMOVE. The control is controlled, so this acts on the original prop.
    picker.querySelector('[data-modifier-pill-remove="med"]').click();
    await flushRender();
    assert.deepEqual(
      patches.at(-1),
      { craftingModifier: { modifierIds: ['herb'] } },
      'removing the visible pick leaves the invisible one, rather than emptying the set'
    );
    editHarness.remount();
  });

  it('states how many picks the check no longer marks, and says nothing when none (issue 1608)', async () => {
    const noteOf = async (overrides) => {
      const target = await editHarness.mount(markProps(overrides));
      const note = target.querySelector('[data-recipe-crafting-modifier-suppressed]');
      const result = {
        count: note?.getAttribute('data-recipe-crafting-modifier-suppressed') ?? null,
        text: note?.textContent?.trim() ?? '',
      };
      editHarness.remount();
      return result;
    };

    const quiet = await noteOf({
      recipe: { ...RECIPE, craftingModifier: { modifierIds: ['med'] } },
    });
    assert.equal(quiet.count, null, 'an ordinary recipe carries no standing warning');

    const one = await noteOf({
      recipe: { ...RECIPE, craftingModifier: { modifierIds: ['med', 'herb'] } },
    });
    assert.equal(one.count, '1', 'the COUNT rides the attribute, not only the localized sentence');
    assert.ok(
      !/\b1 chosen\b/i.test(one.text),
      'the singular reading is its own sentence, never "1 chosen modifiers"'
    );

    // Two suppressed, which needs a catalogue with two unmarked entries.
    const two = await noteOf({
      craftingModifierOptions: [
        { id: 'med', label: 'Medicine' },
        { id: 'alch', label: 'Alchemy' },
        { id: 'herb', label: 'Herbalism' },
      ],
      craftingModifierDefaultIds: ['med'],
      recipe: { ...RECIPE, craftingModifier: { modifierIds: ['med', 'herb', 'alch'] } },
    });
    assert.equal(two.count, '2', 'both un-marked picks are counted');
    assert.ok(two.text.includes('2'), 'and the number reaches the sentence a GM reads');
  });

  it('counts a stored pick naming a deleted modifier apart, and never promises it returns (issue 1617)', async () => {
    const pickerOf = async (modifierIds) => {
      const target = await editHarness.mount(
        markProps({ recipe: { ...RECIPE, craftingModifier: { modifierIds } } })
      );
      return target.querySelector('[data-recipe-crafting-modifier-picker]');
    };

    const deleted = await pickerOf(['med', 'gone']);
    const missing = deleted.querySelector('[data-recipe-crafting-modifier-missing]');
    assert.equal(missing?.getAttribute('data-recipe-crafting-modifier-missing'), '1');
    assert.match(missing.textContent, /no longer exists in the Modifiers library/);
    assert.match(missing.textContent, /Inherit system default or No modifiers/);
    assert.ok(
      !deleted.querySelector('[data-recipe-crafting-modifier-suppressed]'),
      'a deleted modifier is not an un-marked one, so the return-promising note stays away'
    );
    assert.ok(
      !/returns?\b/i.test(deleted.textContent),
      'no sentence says the deleted pick returns'
    );
    editHarness.remount();

    // the un-marked case keeps its copy and count, beside a deleted pick
    const mixed = await pickerOf(['med', 'herb', 'gone']);
    assert.equal(
      mixed
        .querySelector('[data-recipe-crafting-modifier-suppressed]')
        ?.getAttribute('data-recipe-crafting-modifier-suppressed'),
      '1'
    );
    assert.equal(
      mixed
        .querySelector('[data-recipe-crafting-modifier-missing]')
        ?.getAttribute('data-recipe-crafting-modifier-missing'),
      '1'
    );
    assert.match(
      mixed.querySelector('[data-modifier-pill-select]').getAttribute('aria-describedby'),
      new RegExp(mixed.querySelector('[data-recipe-crafting-modifier-missing]').id)
    );
    editHarness.remount();

    // only deleted picks: the placeholder must not claim they are kept and return
    const only = await pickerOf(['gone']);
    assert.ok(
      !/hidden/i.test(only.querySelector('.manager-availability-any').textContent),
      'the all-hidden placeholder promises a return, which a deleted pick cannot keep'
    );
    assert.ok(Boolean(only.querySelector('[data-recipe-crafting-modifier-missing]')));
    editHarness.remount();

    // an un-marked pick beside a deleted one, nothing eligible: both notes, no all-hidden sentence
    const both = await pickerOf(['herb', 'gone']);
    assert.equal(
      both
        .querySelector('[data-recipe-crafting-modifier-suppressed]')
        ?.getAttribute('data-recipe-crafting-modifier-suppressed'),
      '1'
    );
    assert.equal(
      both
        .querySelector('[data-recipe-crafting-modifier-missing]')
        ?.getAttribute('data-recipe-crafting-modifier-missing'),
      '1'
    );
    assert.ok(
      !/currently hidden/i.test(both.querySelector('.manager-availability-any').textContent),
      'the placeholder does not promise the deleted pick returns'
    );
    editHarness.remount();

    const plural = await pickerOf(['med', 'gone', 'gone2']);
    const pluralNote = plural.querySelector('[data-recipe-crafting-modifier-missing]');
    assert.equal(pluralNote.getAttribute('data-recipe-crafting-modifier-missing'), '2');
    // this harness's localizer echoes the key and its data rather than interpolating
    assert.match(pluralNote.textContent, /CraftingModifierMissing:\{"count":2\}/);
    editHarness.remount();
  });

  it('says the picks are HIDDEN rather than absent when the check marks NONE of them (issue 1608)', async () => {
    // THE ZERO POINT of the suppression cohort, which every case above steps around.
    const target = await editHarness.mount(
      markProps({
        craftingModifierDefaultIds: [],
        recipe: { ...RECIPE, craftingModifier: { modifierIds: ['med', 'alch'] } },
      })
    );
    const picker = target.querySelector('[data-recipe-crafting-modifier-picker]');
    const placeholder = picker.querySelector('.manager-availability-any').textContent.trim();
    const status = picker.querySelector('[data-modifier-pill-status]').textContent.trim();
    // ONE explanation, not two. The placeholder above already carries the whole sentence the
    // separate note carries — verbatim from "the check no longer marks them selectable" on —
    // and this is the one state in which both are guaranteed to render together, so the note
    // stands down here. It still renders whenever SOME pick survives; that case is pinned by
    // the counting test above.
    assert.ok(
      !picker.querySelector('[data-recipe-crafting-modifier-suppressed]'),
      'the note does not repeat, word for word, what the placeholder above it just said'
    );
    // And nothing describes the group by an element that is no longer on the page.
    const describedBy =
      picker.querySelector('[data-modifier-pill-select]')?.getAttribute('aria-describedby') ?? '';
    for (const id of describedBy.split(/\s+/).filter(Boolean)) {
      assert.ok(
        Boolean(target.querySelector(`#${id}`)),
        `aria-describedby names ${id}, which is not rendered`
      );
    }
    for (const [where, sentence] of [
      ['placeholder', placeholder],
      ['live status', status],
    ]) {
      assert.ok(
        !/nothing is added/i.test(sentence),
        `the ${where} must not tell a GM the recipe adds nothing while both picks are kept`
      );
      assert.match(sentence, /hidden/i, `the ${where} names the state the note explains`);
    }
    editHarness.remount();

    // THE OTHER ZERO IS UNTOUCHED. An authored pick of nothing against a full mark really
    // does add nothing, and must keep saying so — or this fix would have swapped one wrong
    // sentence for another.
    const authoredZero = await editHarness.mount(
      markProps({ recipe: { ...RECIPE, craftingModifier: { modifierIds: [] } } })
    );
    const zeroPicker = authoredZero.querySelector('[data-recipe-crafting-modifier-picker]');
    assert.match(
      zeroPicker.querySelector('.manager-availability-any').textContent,
      /nothing is added/i,
      'a real pick of zero still reads as a pick of zero'
    );
    assert.ok(
      !zeroPicker.querySelector('[data-recipe-crafting-modifier-suppressed]'),
      'and nothing is suppressed, which is what makes the two zeros different'
    );
    editHarness.remount();
  });

  it('counts ELIGIBLE picks against the cap, so a suppressed one frees no slot it took (issue 1608)', async () => {
    // A cap of 2 with two marked picks and one suppressed. Counting the STORED list would
    // read three and deaden the Add menu, against a chip that is not on screen to remove.
    const target = await editHarness.mount(
      markProps({
        craftingModifierDefaultIds: ['med', 'alch'],
        craftingModifierMaxPicks: 2,
        recipe: { ...RECIPE, craftingModifier: { modifierIds: ['med', 'herb'] } },
      })
    );
    assert.equal(
      target
        .querySelector('[data-recipe-crafting-modifier-cap]')
        ?.getAttribute('data-recipe-crafting-modifier-cap'),
      'available',
      'one VISIBLE pick of two is below the cap; the suppressed herb consumes no slot'
    );
    assert.equal(
      target.querySelector('[data-modifier-pill-menu-button]').getAttribute('aria-disabled'),
      null,
      'so the Add menu is live and the second slot is reachable'
    );
    editHarness.remount();

    // …and the bound still binds: two VISIBLE picks reach it.
    const full = await editHarness.mount(
      markProps({
        craftingModifierDefaultIds: ['med', 'alch'],
        craftingModifierMaxPicks: 2,
        recipe: { ...RECIPE, craftingModifier: { modifierIds: ['med', 'alch', 'herb'] } },
      })
    );
    assert.equal(
      full
        .querySelector('[data-recipe-crafting-modifier-cap]')
        ?.getAttribute('data-recipe-crafting-modifier-cap'),
      'reached',
      'two visible picks of two is AT the cap — the suppressed one neither adds nor excuses'
    );
    editHarness.remount();
  });

  it('hides the crafting-modifier picker when the system has no catalogue (issue 770)', async () => {
    const target = await editHarness.mount(
      identityProps({ craftingModifierPolicy: 'bySubject', craftingModifierOptions: [] })
    );
    assert.ok(
      !target.querySelector('[data-recipe-crafting-modifier-picker]'),
      'no catalogue → nothing to pick from, so no picker'
    );
    editHarness.remount();
  });

  // The pick cap is a SYSTEM fact this recipe cannot change.
  it('states the pick cap standing, and marks it reached at the bound (issue 1055)', async () => {
    // THREE catalogue entries, so "at the cap" is distinguishable from "everything is
    // already selected" — with a two-entry catalogue and a cap of two the pill menu is
    // dead for the other reason and the assertion would prove nothing.
    const CAP_CATALOGUE = [
      { id: 'med', label: 'Medicine' },
      { id: 'alch', label: 'Alchemy' },
      { id: 'herb', label: 'Herbalism' },
    ];
    const capOf = async (overrides) => {
      const target = await editHarness.mount(
        ruleProps({
          craftingModifierOptions: CAP_CATALOGUE,
          // MARK all three. `ruleProps` marks only two.
          craftingModifierDefaultIds: CAP_CATALOGUE.map((entry) => entry.id),
          ...overrides,
        })
      );
      const hint = target.querySelector('[data-recipe-crafting-modifier-cap]');
      const reading = hint?.getAttribute('data-recipe-crafting-modifier-cap') ?? null;
      const text = hint?.textContent ?? '';
      // `ModifierPillSelect` marks the add button with `aria-disabled`, not `disabled`:
      const addDisabled =
        target.querySelector('[data-modifier-pill-menu-button]')?.getAttribute('aria-disabled') ===
        'true';
      editHarness.remount();
      return { reading, text, addDisabled };
    };

    const below = await capOf({
      craftingModifierMaxPicks: 2,
      recipe: { ...RECIPE, craftingModifier: { modifierIds: ['med'] } },
    });
    assert.equal(below.reading, 'available', 'one pick of two is below the cap');
    assert.ok(below.text.includes('2'), 'the bound is stated as a number the GM can read');
    assert.equal(below.addDisabled, false, 'and there is still room, so Add is live');

    const at = await capOf({
      craftingModifierMaxPicks: 2,
      recipe: { ...RECIPE, craftingModifier: { modifierIds: ['med', 'alch'] } },
    });
    assert.equal(at.reading, 'reached', 'two picks of two is AT the cap');
    assert.equal(at.addDisabled, true, 'the Add menu goes dead at the bound');

    // A cap of exactly 1 gets its own sentence rather than "up to 1 modifiers".
    const one = await capOf({
      craftingModifierMaxPicks: 1,
      recipe: { ...RECIPE, craftingModifier: { modifierIds: ['med'] } },
    });
    assert.equal(one.reading, 'reached');
    assert.ok(
      !/up to 1\b/i.test(one.text),
      'the singular reading is its own sentence, not a pluralized "up to 1 modifiers"'
    );

    // UNLIMITED states nothing at all: "up to Infinity" is not a sentence.
    for (const craftingModifierMaxPicks of [null, undefined, 0, -1]) {
      const unbounded = await capOf({
        craftingModifierMaxPicks,
        recipe: { ...RECIPE, craftingModifier: { modifierIds: ['med', 'alch'] } },
      });
      assert.equal(
        unbounded.reading,
        null,
        `${String(craftingModifierMaxPicks)} is unlimited to the engine, so no cap is stated`
      );
      assert.equal(unbounded.addDisabled, false, '…and nothing is at a bound');
    }
  });

  it('renders the identity inputs in Overview and no recipe-item card', async () => {
    const target = await editHarness.mount(identityProps());
    assert.ok(target.querySelector('[data-recipe-field="name"]'), 'name input renders');
    const description = target.querySelector('[data-recipe-field="description"]');
    assert.ok(description, 'description textarea renders');
    // Named by its wrapping label. Never assert `labels.length`: happy-dom returns the
    // Overview's `<label>` twice.
    assert.match(description.labels[0].textContent.trim(), /^Flavour text/);
    assert.ok(target.querySelector('[data-recipe-field="enabled"]'), 'enabled toggle renders');
    assert.ok(
      target.querySelector('[data-recipe-section="recipe-item"]') === null,
      'no recipe-item card in the view'
    );
    assert.ok(
      target.querySelector('[data-recipe-section="steps"]') === null,
      'no steps card for a single-step recipe'
    );
    editHarness.remount();
  });

  it('disables the enable toggle when an OFF alchemy recipe carries an enable blocker (issue 549)', async () => {
    const target = await editHarness.mount(
      identityProps({
        recipe: {
          id: 'r-alch',
          name: 'Mana Potion',
          enabled: false,
          recipeItemId: '',
          ingredientSets: [{ id: 's1' }],
          resultGroups: [{ id: 'r1' }, { id: 'r2' }],
        },
        alchemy: { checkMode: 'simple' },
      })
    );
    const toggle = target.querySelector('[data-recipe-field="enabled"]');
    assert.ok(toggle, 'enable toggle renders');
    assert.equal(
      toggle.disabled,
      true,
      'enable is disabled while a blocker is present, not throwing on click'
    );
    editHarness.remount();
  });

  it('keeps the toggle usable for an already-ENABLED alchemy recipe with a blocker so it can be turned OFF (issue 549)', async () => {
    const target = await editHarness.mount(
      identityProps({
        recipe: {
          id: 'r-alch',
          name: 'Mana Potion',
          enabled: true,
          recipeItemId: '',
          ingredientSets: [{ id: 's1' }],
          resultGroups: [{ id: 'r1' }, { id: 'r2' }],
        },
        alchemy: { checkMode: 'simple' },
      })
    );
    const toggle = target.querySelector('[data-recipe-field="enabled"]');
    assert.equal(toggle.disabled, false, 'disabling stays free even while a blocker is present');
    editHarness.remount();
  });

  it('re-enables the toggle once the alchemy blockers clear (issue 549)', async () => {
    const target = await editHarness.mount(
      identityProps({
        recipe: {
          id: 'r-alch',
          name: 'Mana Potion',
          enabled: false,
          recipeItemId: '',
          ingredientSets: [{ id: 's1' }],
          resultGroups: [{ id: 'r1' }],
        },
        alchemy: { checkMode: 'simple' },
        signatureConflicts: [],
      })
    );
    const toggle = target.querySelector('[data-recipe-field="enabled"]');
    assert.equal(toggle.disabled, false, 'a ready alchemy recipe can be enabled');
    editHarness.remount();
  });

  it('swaps the visible tabpanel when a tab is clicked', async () => {
    const target = await editHarness.mount(identityProps({ toolsLibrary: TOOLS_LIBRARY }));
    // Overview hosts identity only (single-step); each requirement type has its own tab.
    assert.ok(
      target.querySelector('[data-recipe-section="identity"]'),
      'identity lives in Overview'
    );
    assert.ok(
      target.querySelector('[data-recipe-section="ingredients"]') === null,
      'ingredients not in Overview'
    );
    assert.ok(
      target.querySelector('[data-recipe-section="tools"]') === null,
      'tools not in Overview'
    );

    clickTab(target, 'ingredients');
    await flushRender();
    assert.equal(
      target.querySelector('[role="tabpanel"]').getAttribute('id'),
      'recipe-panel-ingredients',
      'panel switched to ingredients'
    );
    assert.ok(
      target.querySelector('[data-recipe-section="ingredients"]'),
      'ingredients section renders on its tab'
    );

    clickTab(target, 'results');
    await flushRender();
    assert.ok(
      target.querySelector('[data-recipe-section="results"]'),
      'results section renders on its tab'
    );

    clickTab(target, 'tools');
    await flushRender();
    assert.equal(
      target.querySelector('[role="tabpanel"]').getAttribute('id'),
      'recipe-panel-tools',
      'panel switched to tools'
    );
    assert.ok(
      target.querySelector('[data-recipe-section="tools"]'),
      'tools section renders on its tab'
    );

    clickTab(target, 'validation');
    await flushRender();
    assert.ok(target.querySelector('[data-recipe-tab="validation"]'), 'validation tab renders');
    editHarness.remount();
  });

  // ── Result routing (routed systems, issue 2512) ──────────────────────────

  const ROUTED_RESULT_GROUPS = [
    {
      id: 'grp-a',
      name: 'Group A',
      checkOutcomeIds: [],
      results: [{ componentId: 'cmp-herb', quantity: 1 }],
    },
    {
      id: 'grp-b',
      name: 'Group B',
      checkOutcomeIds: [],
      results: [{ componentId: 'cmp-water', quantity: 1 }],
    },
  ];
  const TIER_OPTIONS = [
    { id: 'tier-myth', name: 'Mythic' },
    { id: 'tier-std', name: 'Standard' },
  ];

  const resultCard = (target, index) =>
    target.querySelectorAll('[data-recipe-result-set-id]')[index];
  const chipIds = (card) =>
    [...card.querySelectorAll('[data-route-sources-chip]')].map((chip) =>
      chip.getAttribute('data-route-sources-chip')
    );
  const chipFor = (card, id) => card.querySelector(`[data-route-sources-chip="${id}"]`);
  const assignOptions = () => [
    ...document.querySelectorAll('.fabricate-route-sources-popover [role="option"]'),
  ];

  async function openAssign(target, cardIndex) {
    resultCard(target, cardIndex).querySelector('[data-route-sources-assign]').click();
    await flushRender();
    return assignOptions();
  }

  async function chooseAssign(target, cardIndex, label) {
    const options = await openAssign(target, cardIndex);
    const option = options.find((row) => row.textContent.includes(label));
    assert.ok(Boolean(option), `Assign offers ${label}`);
    option.click();
    await flushRender();
  }

  async function removeChip(card, id) {
    chipFor(card, id).querySelector('[data-chip-remove]').click();
    await flushRender();
  }

  const ingredientRouted = (ingredientSets, groups = ROUTED_RESULT_GROUPS) =>
    mountResultGroups(groups, {
      props: { routingProvider: 'ingredientSet' },
      recipe: { ingredientSets },
    });
  const checkRouted = (groups, props = {}) =>
    mountResultGroups(groups, {
      props: {
        routingProvider: 'check',
        routedOutcomeTierOptions: TIER_OPTIONS,
        routedCheck: { tiers: TIER_OPTIONS },
        ...props,
      },
    });
  const setRoutedTo = (patch, setId) =>
    patch.ingredientSets.find((set) => set.id === setId).resultGroupId;

  it('ingredient mode: a result set is a named card whose Assign routes an ingredient set to it', async () => {
    const { target, patches } = await ingredientRouted([
      { id: 'iset-1', name: 'Alpha', ingredientGroups: [] },
      { id: 'iset-2', name: '', ingredientGroups: [] },
    ]);
    const card = resultCard(target, 0);
    assert.equal(card.querySelector('.fab-kicker')?.textContent.trim(), 'Result set');
    assert.equal(card.querySelector('[data-recipe-result-set-field="name"]').value, 'Group A');
    assert.ok(Boolean(card.querySelector('[data-route-sources-line]')), 'the routing line renders');

    const labels = (await openAssign(target, 0)).map((row) => row.textContent);
    assert.ok(
      labels.some((text) => text.includes('Set 2')),
      'a blank set shows as "Set N"'
    );
    assignOptions()
      .find((row) => row.textContent.includes('Alpha'))
      .click();
    await flushRender();
    assert.equal(setRoutedTo(patches.at(-1), 'iset-1'), 'grp-a', 'Alpha routes to this set');
    editHarness.remount();
  });

  it('ingredient mode: Assign re-points a set routed elsewhere, leaving one target past its fallback', async () => {
    const sets = [
      { id: 'iset-1', name: 'Alpha', ingredientGroups: [], resultMapping: ['grp-a'] },
      { id: 'iset-2', name: 'Beta', ingredientGroups: [], resultGroupId: 'grp-a' },
    ];
    const { target, patches } = await ingredientRouted(sets);
    const options = await openAssign(target, 1);
    assert.ok(
      options.find((row) => row.textContent.includes('Beta')).textContent.includes('now → Group A'),
      'Beta names where it routes today'
    );
    options.find((row) => row.textContent.includes('Alpha')).click();
    await flushRender();
    const written = patches.at(-1).ingredientSets;
    assert.equal(setRoutedTo(patches.at(-1), 'iset-1'), 'grp-b', 'Alpha is re-pointed');
    const model = buildRoutingModel({
      provider: 'ingredientSet',
      ingredientSets: written,
      resultGroups: ROUTED_RESULT_GROUPS,
      setName: (set) => set.name,
    });
    assert.deepEqual(model.sources[0].targets, [1], 'its resultMapping fallback no longer counts');
    editHarness.remount();
  });

  it('ingredient mode: a chip’s × and a second choice in Assign each unassign, writing null', async () => {
    const sets = [{ id: 'iset-1', name: 'Alpha', ingredientGroups: [], resultGroupId: 'grp-a' }];
    let view = await ingredientRouted(sets);
    await removeChip(resultCard(view.target, 0), 'iset-1');
    assert.equal(setRoutedTo(view.patches.at(-1), 'iset-1'), null, 'the chip’s × unassigns');
    editHarness.remount();

    view = await ingredientRouted(sets);
    await chooseAssign(view.target, 0, 'Alpha');
    assert.equal(setRoutedTo(view.patches.at(-1), 'iset-1'), null, 'choosing it again unassigns');
    editHarness.remount();
  });

  it('ingredient mode: a fallback source reads “default” and is not removable, and an unreached set warns', async () => {
    const { target } = await ingredientRouted([
      { id: 'iset-1', name: 'Alpha', ingredientGroups: [] },
    ]);
    const chip = chipFor(resultCard(target, 0), 'iset-1');
    assert.equal(chip.querySelector('.fabricate-route-sources-hint').textContent, 'default');
    assert.ok(!chip.querySelector('[data-chip-remove]'), 'a fallback source cannot be removed');
    const unreached = resultCard(target, 1);
    assert.ok(
      unreached.classList.contains('is-warning'),
      'the unreached set takes the warning edge'
    );
    assert.equal(
      unreached.querySelector('[data-route-sources-unreachable]').textContent,
      'Nothing — unreachable'
    );
    editHarness.remount();
  });

  it('ingredient mode: a failure-role set nothing reaches shows the badge and the edge', async () => {
    const groups = [
      ROUTED_RESULT_GROUPS[0],
      { id: 'grp-f', name: 'Ruin', role: 'failure', results: [] },
    ];
    const { target } = await ingredientRouted(
      [{ id: 'iset-1', name: 'Alpha', ingredientGroups: [], resultGroupId: 'grp-a' }],
      groups
    );
    const failure = resultCard(target, 1);
    assert.ok(failure.classList.contains('is-warning'), 'the failure-role set takes the edge');
    assert.equal(
      failure.querySelector('[data-route-sources-unreachable]')?.textContent,
      'Nothing — unreachable'
    );
    editHarness.remount();
  });

  it('ingredient mode: a shared set says how many sets route to it', async () => {
    const { target } = await ingredientRouted([
      { id: 'iset-1', name: 'Alpha', ingredientGroups: [], resultGroupId: 'grp-a' },
      { id: 'iset-2', name: 'Beta', ingredientGroups: [], resultGroupId: 'grp-a' },
    ]);
    assert.deepEqual(chipIds(resultCard(target, 0)), ['iset-1', 'iset-2']);
    assert.equal(
      resultCard(target, 0).querySelector('.fabricate-set-card-note').textContent.trim(),
      '2 ingredient sets route here, so editing these results changes what each of them awards.'
    );
    assert.ok(
      !resultCard(target, 1).querySelector('.fabricate-set-card-note'),
      'one source, no note'
    );
    editHarness.remount();
  });

  it('ingredient mode: with no ingredient set, the line says to add one instead of offering Assign', async () => {
    const { target } = await ingredientRouted([]);
    const card = resultCard(target, 0);
    assert.ok(!card.querySelector('[data-route-sources-assign]'));
    assert.equal(
      card.querySelector('[data-route-sources-hint]').textContent,
      'Add an ingredient set first.'
    );
    editHarness.remount();
  });

  it('ingredient mode: a collapsed chain routes on the final step through onUpdateStep', async () => {
    const stepPatches = [];
    const step = (id, sets, groups) => ({
      id,
      name: id,
      ingredientSets: sets,
      resultGroups: groups,
    });
    const target = await editHarness.mount(
      identityProps({
        componentOptions: COMPONENT_OPTIONS,
        routingProvider: 'ingredientSet',
        multiStepEnabled: false,
        recipe: {
          ...RECIPE,
          steps: [
            step('step-1', [], [{ id: 'rg-1', results: [] }]),
            step(
              'step-2',
              [{ id: 'iset-f', name: 'Final', ingredientGroups: [] }],
              ROUTED_RESULT_GROUPS
            ),
          ],
        },
        onUpdateStep: (stepId, patch) => {
          stepPatches.push({ stepId, patch });
        },
      })
    );
    clickTab(target, 'results');
    await flushRender();
    await chooseAssign(target, 1, 'Final');
    assert.equal(stepPatches.at(-1).stepId, 'step-2', 'the write goes through to the final step');
    assert.equal(stepPatches.at(-1).patch.ingredientSets[0].resultGroupId, 'grp-b');
    editHarness.remount();
  });

  it('check mode: tiers read their system names, and Assign moves a tier from the set listing it', async () => {
    const groups = [
      { ...ROUTED_RESULT_GROUPS[0], checkOutcomeIds: [] },
      { ...ROUTED_RESULT_GROUPS[1], checkOutcomeIds: ['tier-myth'] },
    ];
    const { target, patches } = await checkRouted(groups);
    assert.equal(
      resultCard(target, 0).querySelector('[data-recipe-result-set-field="name"]').value,
      'Group A'
    );
    assert.ok(chipFor(resultCard(target, 1), 'tier-myth').textContent.includes('Mythic'));
    const options = await openAssign(target, 0);
    assert.ok(
      options
        .find((row) => row.textContent.includes('Mythic'))
        .textContent.includes('now → Group B')
    );
    options.find((row) => row.textContent.includes('Mythic')).click();
    await flushRender();
    assert.deepEqual(
      patches.at(-1).resultGroups.map((group) => group.checkOutcomeIds),
      [['tier-myth'], []],
      'exactly one set lists the tier after the move'
    );
    editHarness.remount();
  });

  it('check mode: choosing a tier the set already lists removes it rather than re-adding it', async () => {
    const groups = [
      { ...ROUTED_RESULT_GROUPS[0], checkOutcomeIds: ['tier-std'] },
      { ...ROUTED_RESULT_GROUPS[1], checkOutcomeIds: ['tier-myth'] },
    ];
    const { target, patches } = await checkRouted(groups);
    await chooseAssign(target, 0, 'Standard');
    assert.equal(patches.length, 1);
    assert.deepEqual(patches[0].resultGroups[0].checkOutcomeIds, []);
    assert.equal(patches[0].resultGroups[1], groups[1], 'the other set is not rewritten');
    editHarness.remount();
  });

  it('check mode: a chip’s × removes the tier from its set', async () => {
    const groups = [
      { ...ROUTED_RESULT_GROUPS[0], checkOutcomeIds: ['tier-std'] },
      { ...ROUTED_RESULT_GROUPS[1], checkOutcomeIds: ['tier-myth'] },
    ];
    const { target, patches } = await checkRouted(groups);
    await removeChip(resultCard(target, 1), 'tier-myth');
    assert.deepEqual(patches.at(-1).resultGroups[1].checkOutcomeIds, []);
    editHarness.remount();
  });

  it('check mode: a listed tier that does not route is struck, named, and removable', async () => {
    const groups = [
      { ...ROUTED_RESULT_GROUPS[0], checkOutcomeIds: ['tier-std', 'tier-botch', 'tier-gone'] },
      { ...ROUTED_RESULT_GROUPS[1], checkOutcomeIds: ['tier-myth'] },
    ];
    const { target, patches } = await checkRouted(groups, {
      routedCheck: { tiers: [...TIER_OPTIONS, { id: 'tier-botch', name: 'Botched' }] },
    });
    const card = resultCard(target, 0);
    const struck = [...card.querySelectorAll('[data-route-sources-struck]')];
    assert.deepEqual(
      struck.map((chip) => chip.getAttribute('title')),
      ['Botched, does not route', 'Deleted outcome tier, does not route'],
      'an unoffered tier keeps its system name, and an undefined one reads as deleted'
    );
    await removeChip(card, 'tier-gone');
    assert.deepEqual(patches.at(-1).resultGroups[0].checkOutcomeIds, ['tier-std', 'tier-botch']);
    editHarness.remount();
  });

  it('check mode: Assign warns that a first tier ends the default route, only while none is listed', async () => {
    const unlisted = ROUTED_RESULT_GROUPS.map((group) => ({ ...group, checkOutcomeIds: [] }));
    let view = await checkRouted(unlisted);
    await openAssign(view.target, 0);
    assert.equal(
      document.querySelector('[data-route-sources-note]')?.textContent,
      'Assigning a tier stops the other tiers reaching a result set by default.'
    );
    editHarness.remount();

    view = await checkRouted([{ ...unlisted[0], checkOutcomeIds: ['tier-std'] }, unlisted[1]]);
    await openAssign(view.target, 1);
    assert.ok(!document.querySelector('[data-route-sources-note]'), 'a listed tier: no warning');
    editHarness.remount();
  });

  it('check mode: with no tier to offer, the hint distinguishes THREE states, not two', async () => {
    const groups = [{ id: 'grp-a', name: 'Group A', checkOutcomeIds: [], results: [] }];
    const hintFor = async (props) => {
      const { target } = await checkRouted(groups, { routedOutcomeTierOptions: [], ...props });
      const text = target.querySelector('[data-route-sources-hint]').textContent;
      editHarness.remount();
      return text;
    };
    assert.match(await hintFor({ routedCheck: { tiers: [] } }), /Define outcome tiers/);
    assert.match(
      await hintFor({ routedFailureResultsAllowed: false }),
      /produces nothing on a failed check/,
      'failure-only tiers under a forbidding policy name the policy too'
    );
    assert.match(
      await hintFor({ routedFailureResultsAllowed: true }),
      /marked as a Success/,
      'under a permitting policy the success-tier hint stands'
    );
  });

  it('check mode: a shared set says how many tiers route to it', async () => {
    const { target } = await checkRouted([
      { id: 'grp-a', name: 'Blade', checkOutcomeIds: [], results: [] },
      { id: 'grp-b', name: 'Other', checkOutcomeIds: ['tier-myth', 'tier-std'], results: [] },
    ]);
    assert.equal(
      resultCard(target, 1).querySelector('.fabricate-set-card-note').textContent.trim(),
      '2 outcome tiers route here, so editing these results changes what each of them awards.'
    );
    assert.ok(!resultCard(target, 0).querySelector('.fabricate-set-card-note'));
    editHarness.remount();
  });

  it('check mode: Assign on the card with a struck tier re-points it from the set listing it first', async () => {
    const groups = [
      { ...ROUTED_RESULT_GROUPS[0], checkOutcomeIds: ['tier-myth'] },
      { ...ROUTED_RESULT_GROUPS[1], checkOutcomeIds: ['tier-std', 'tier-myth'] },
    ];
    const { target, patches } = await checkRouted(groups);
    assert.ok(
      chipFor(resultCard(target, 1), 'tier-myth').hasAttribute('data-route-sources-struck'),
      'listed first elsewhere, so struck here'
    );
    await chooseAssign(target, 1, 'Mythic');
    assert.deepEqual(
      patches.at(-1).resultGroups.map((group) => group.checkOutcomeIds),
      [[], ['tier-std', 'tier-myth']],
      'the earlier lister is stripped, and this set is the only one listing it'
    );
    editHarness.remount();
  });

  it('check mode: renaming a result set writes its name and keeps its tiers', async () => {
    const groups = [
      { ...ROUTED_RESULT_GROUPS[0], checkOutcomeIds: ['tier-myth'] },
      { ...ROUTED_RESULT_GROUPS[1], checkOutcomeIds: [] },
    ];
    const { target, patches } = await checkRouted(groups);
    const name = resultCard(target, 1).querySelector('[data-recipe-result-set-field="name"]');
    assert.equal(name.getAttribute('aria-label'), 'Result set name');
    name.value = 'Standard';
    name.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
    await flushRender();
    assert.equal(patches.at(-1).resultGroups[1].name, 'Standard');
    assert.equal(patches.at(-1).resultGroups[1].id, 'grp-b');
    assert.equal(
      resultCard(target, 1).querySelector('[data-route-sources-assign]').getAttribute('aria-label'),
      'Assign to Group B',
      'Assign is named for its set'
    );
    editHarness.remount();
  });

  it('check mode: a failure-role set nothing reaches shows neither the badge nor the edge', async () => {
    const { target } = await checkRouted([
      { ...ROUTED_RESULT_GROUPS[0], checkOutcomeIds: ['tier-myth', 'tier-std'] },
      { id: 'grp-f', name: 'Ruin', role: 'failure', checkOutcomeIds: [], results: [] },
    ]);
    const failure = resultCard(target, 1);
    assert.ok(!failure.classList.contains('is-warning'), 'no warning edge');
    assert.ok(!failure.querySelector('[data-route-sources-unreachable]'), 'so no badge either');
    editHarness.remount();
  });

  it('removes a routed result set from its kebab', async () => {
    const { target, patches } = await checkRouted(ROUTED_RESULT_GROUPS);
    await chooseSetCardAction(resultCard(target, 1), '[data-recipe-remove="result-set"]');
    assert.deepEqual(
      patches.at(-1).resultGroups.map((group) => group.id),
      ['grp-a']
    );
    editHarness.remount();
  });

  // Regression: a set first authored in Simple mode used to be materialized
  // without an id, so its routing-picker option carried id `undefined` and the
  // assign guard silently dropped it — the first ingredient set was unselectable
  // in the Results tab. The Simple-set write-back now mints a stable id.
  it('ingredient mode: the first set authored in Simple mode gets a stable id (routable)', async () => {
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, ingredientSets: [] },
        onUpdateRecipe: (patch) => patches.push(patch),
      })
    );
    clickTab(target, 'ingredients');
    await flushRender();

    // Author the (id-less placeholder) first set with any requirement.
    await pickKind(target, '[data-recipe-add="ingredient"]', 'ingredient-tag');

    const patch = patches.at(-1);
    assert.ok(patch.ingredientSets, 'the first edit materializes the ingredient sets');
    const id = patch.ingredientSets[0]?.id;
    assert.equal(typeof id, 'string', 'the materialized first set carries an id');
    assert.ok(id.length > 0, 'the id is non-empty so routing can bind it');
    editHarness.remount();
  });

  // Regression twin: a result group first authored in Simple mode used to be
  // materialized id-less, which would block ALL ingredient-set routing to it via
  // the `(assigned && !groupId)` guard. The Simple-group write-back now mints an id.
  it('a result group authored in Simple mode gets a stable id (routable target)', async () => {
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        componentOptions: COMPONENT_OPTIONS,
        recipe: { ...RECIPE, resultGroups: [] },
        onUpdateRecipe: (patch) => patches.push(patch),
      })
    );
    clickTab(target, 'results');
    await flushRender();

    // Author the (id-less placeholder) first group by adding a result row.
    await addResultRow(target);

    const patch = patches.at(-1);
    assert.ok(patch.resultGroups, 'the first edit materializes the result groups');
    const id = patch.resultGroups[0]?.id;
    assert.equal(typeof id, 'string', 'the materialized first group carries an id');
    assert.ok(id.length > 0, 'the id is non-empty so routing can target it');
    editHarness.remount();
  });

  it('alchemy Simple: two labeled result sets, no kebab on either, no Add result set (issue 554)', async () => {
    const target = await editHarness.mount(
      identityProps({
        alchemySimple: true,
        complex: false,
        componentOptions: COMPONENT_OPTIONS,
        routedFailureResultsAllowed: true,
        recipe: {
          ...RECIPE,
          resultGroups: [
            {
              id: 'rg-ok',
              name: 'On success',
              results: [{ componentId: 'cmp-herb', quantity: 1 }],
            },
            {
              id: 'rg-fail',
              name: '',
              role: 'failure',
              results: [{ componentId: 'cmp-herb', quantity: 1 }],
            },
          ],
        },
        onUpdateRecipe: () => {},
      })
    );
    clickTab(target, 'results');
    await flushRender();

    const view = target.querySelector('[data-recipe-result-alchemy-simple]');
    assert.ok(view, 'the alchemy Simple two-slot view renders');

    // Exactly two result-set cards, each with a STATIC label (no free-text name input).
    const cards = [...view.querySelectorAll('[data-recipe-set]')];
    assert.equal(cards.length, 2, 'exactly two result sets (success + reserved failure)');
    const labels = [...view.querySelectorAll('[data-recipe-result-set-static-label]')].map((node) =>
      node.textContent.trim()
    );
    assert.ok(
      labels.some((label) => label.includes('On success')),
      'the success set shows a static "On success" label'
    );
    assert.ok(
      labels.some((label) => label.includes('On a failed check')),
      'the reserved failure set shows a static "On a failed check" label'
    );
    assert.ok(
      !view.querySelector('[data-recipe-result-set-field="name"]'),
      'no free-text result-set name input in the alchemy Simple view'
    );

    // Each slot is SetCard's reserved form: a lock, the role badge and the words that produce it.
    const [success, failure] = cards;
    assert.ok(
      success.classList.contains('is-reserved') && success.classList.contains('is-success')
    );
    assert.ok(failure.classList.contains('is-danger'), 'the failure slot takes the danger edge');
    assert.equal(failure.getAttribute('data-recipe-set-role'), 'failure');
    for (const card of cards) {
      assert.ok(Boolean(card.querySelector('.fabricate-set-card-name.is-static i.fa-lock')));
      assert.equal(
        card.querySelector('[data-set-card-reserved]').textContent.trim(),
        'reserved role'
      );
    }
    // The line's label already says "Produced by", so the role's words, the line and its summary
    // each state it once.
    const lineOf = (card) => card.querySelector('[data-route-sources-line]');
    const visibleText = (line) =>
      [...line.children]
        .filter((child) => !child.classList.contains('visually-hidden'))
        .map((child) => child.textContent.trim())
        .join(' ');
    assert.deepEqual(
      cards.map((card) => card.querySelector('[data-route-sources-implicit]').textContent),
      ['a passed check — no assignment', 'a failed check — no assignment']
    );
    assert.deepEqual(
      cards.map((card) => visibleText(lineOf(card))),
      ['Produced by a passed check — no assignment', 'Produced by a failed check — no assignment']
    );
    for (const card of cards) {
      const summary = lineOf(card).querySelector('[data-route-sources-summary]').textContent;
      assert.equal(summary.match(/Produced by/g)?.length, 1, `"${summary}" says it once`);
    }
    assert.equal(
      lineOf(success).querySelector('[data-route-sources-summary]').textContent,
      'Produced by a passed check — no assignment'
    );

    // Neither set is removable, and there is no "Add result set" affordance.
    assert.ok(
      !view.querySelector('[data-set-card-actions]'),
      'the reserved failure set (and the success set) carry no kebab'
    );
    assert.ok(
      target.querySelector('[data-recipe-add="result-set"]') === null,
      'the "Add result set" button is suppressed in the alchemy Simple view'
    );
    editHarness.remount();
  });

  it('simple-with-check: the two-slot editor draws only the success set and the toggle off (issue 2514)', async () => {
    const target = await editHarness.mount(
      identityProps({
        simpleFailureSlot: true,
        complex: false,
        componentOptions: COMPONENT_OPTIONS,
        routedFailureResultsAllowed: true,
        recipe: {
          ...RECIPE,
          resultGroups: [{ id: 'rg-ok', results: [{ componentId: 'cmp-herb', quantity: 1 }] }],
        },
        onUpdateRecipe: () => {},
      })
    );
    clickTab(target, 'results');
    await flushRender();

    const view = target.querySelector('[data-recipe-result-alchemy-simple]');
    assert.ok(view, 'a simple system with a check gets the two-slot success/failure editor');
    assert.equal(view.querySelectorAll('[data-recipe-set]').length, 1, 'only the success set');
    assert.ok(!view.querySelector(FAILURE_CARD), 'no failure set is drawn or synthesized');
    const toggle = view.querySelector(FAILURE_TOGGLE);
    assert.equal(toggle.getAttribute('aria-pressed'), 'false', 'the toggle reads off');
    assert.equal(toggle.disabled, false);
    assert.ok(!toggle.hasAttribute('title'), 'an enabled switch carries no tooltip');
    assert.ok(!view.querySelector('[data-recipe-failure-results-policy]'), 'no policy callout');
    assert.ok(
      !target.querySelector('[data-recipe-add="result-set"]'),
      'no "Add result set" in the two-slot view'
    );
    editHarness.remount();
  });

  describe('the failure-results opt-in (issue 2514)', () => {
    const SUCCESS = Object.freeze({
      id: 'rg-ok',
      results: [{ id: 'res-herb', componentId: 'cmp-herb', quantity: 1 }],
    });
    const FAILURE = Object.freeze({
      id: 'rg-fail',
      name: '',
      role: 'failure',
      results: [{ id: 'res-ash', componentId: 'cmp-herb', quantity: 1 }],
    });
    const failureOf = (groups) => groups.filter((group) => group.role === 'failure');

    /** The two-slot editor over `resultGroups`, feeding each patch back as the parent does. */
    async function mountTwoSlot(resultGroups, props = {}) {
      const patches = [];
      let recipe = { ...RECIPE, resultGroups };
      const target = await editHarness.mount(
        identityProps({
          simpleFailureSlot: true,
          componentOptions: COMPONENT_OPTIONS,
          routedFailureResultsAllowed: true,
          recipe,
          onUpdateRecipe: (patch) => {
            patches.push(patch);
            recipe = { ...recipe, ...patch };
            editHarness.setProps({ recipe });
          },
          ...props,
        })
      );
      clickTab(target, 'results');
      await flushRender();
      return { target, patches };
    }

    async function toggleFailure(target) {
      target.querySelector(FAILURE_TOGGLE).click();
      await flushRender();
    }

    it('turning it on adds exactly one empty failure group and draws its reserved card', async () => {
      const { target, patches } = await mountTwoSlot([SUCCESS]);
      await toggleFailure(target);

      assert.equal(patches.length, 1);
      const [success, failure, ...rest] = patches[0].resultGroups;
      assert.deepEqual(success, SUCCESS);
      assert.equal(rest.length, 0);
      assert.deepEqual(
        { ...failure, id: 'minted' },
        { id: 'minted', name: '', role: 'failure', results: [] }
      );
      assert.ok(failure.id, 'the group is minted an id');
      const card = target.querySelector(FAILURE_CARD);
      assert.ok(card?.classList.contains('is-reserved'), 'the reserved failure card is drawn');
      assert.equal(target.querySelector(FAILURE_TOGGLE).getAttribute('aria-pressed'), 'true');
      editHarness.remount();
    });

    it('turning it off removes the failure group with its results, without a confirm', async () => {
      const { target, patches } = await mountTwoSlot([SUCCESS, FAILURE]);
      await toggleFailure(target);

      assert.deepEqual(patches.at(-1).resultGroups, [SUCCESS]);
      assert.ok(!target.querySelector(FAILURE_CARD), 'the failure card is gone');
      editHarness.remount();
    });

    it('from no groups, turning it on writes only the failure group and the success card still draws', async () => {
      const { target, patches } = await mountTwoSlot([]);
      await toggleFailure(target);

      const [group, ...rest] = patches[0].resultGroups;
      assert.equal(rest.length, 0);
      assert.deepEqual(
        { ...group, id: 'minted' },
        { id: 'minted', name: '', role: 'failure', results: [] }
      );
      assert.equal(
        target.querySelectorAll(':scope [data-recipe-result-alchemy-simple] [data-recipe-set]')
          .length,
        2
      );
      assert.ok(
        Boolean(target.querySelector('[data-recipe-set-role="success"]')),
        'the success card draws'
      );
      editHarness.remount();
    });

    it('a success edit from no groups writes one success group and no failure group', async () => {
      const { target, patches } = await mountTwoSlot([]);
      await addResultRow(target, '[data-recipe-set-role="success"]');

      const groups = patches.at(-1).resultGroups;
      assert.equal(groups.length, 1);
      assert.equal(failureOf(groups).length, 0);
      editHarness.remount();
    });

    it('a success edit after a failure-only state writes the success set first, then the failure set', async () => {
      const { target, patches } = await mountTwoSlot([FAILURE]);
      await addResultRow(target, '[data-recipe-set-role="success"]');

      const groups = patches.at(-1).resultGroups;
      assert.deepEqual(
        groups.map((group) => group.role ?? 'success'),
        ['success', 'failure']
      );
      assert.deepEqual(groups[1], FAILURE);
      editHarness.remount();
    });

    it('a success-set edit leaves no failure group in the patch', async () => {
      const { target, patches } = await mountTwoSlot([SUCCESS]);
      await addResultRow(target, '[data-recipe-set-role="success"]');

      const groups = patches.at(-1).resultGroups;
      assert.equal(groups.length, 1);
      assert.equal(groups[0].results.length, 2, 'the row lands in the success set');
      assert.equal(failureOf(groups).length, 0);
      editHarness.remount();
    });

    it('an empty failure card draws no warning and no body, only the optional note, and its adder writes into it', async () => {
      const empty = { ...FAILURE, results: [] };
      const { target, patches } = await mountTwoSlot([SUCCESS, empty]);
      const card = target.querySelector(FAILURE_CARD);

      assert.ok(!card.querySelector('[data-recipe-result-empty]'), 'no "Nothing produced" panel');
      assert.ok(!card.querySelector('.fabricate-set-card-body'), 'no empty body');
      assert.ok(Boolean(card.querySelector('[data-recipe-failure-set-note="optional"]')));
      assert.match(
        card.textContent,
        /Optional\. Leave it empty and a failed check produces nothing\./u
      );

      await addResultRow(target, FAILURE_CARD);
      const groups = patches.at(-1).resultGroups;
      assert.equal(failureOf(groups)[0].results.length, 1, 'the row lands in the failure set');
      assert.equal(groups[0].results.length, 1, 'the success set is untouched');
      editHarness.remount();
    });

    it('under a never policy the toggle cannot add the set, says why, and links to the Checks tab', async () => {
      const opened = [];
      const { target } = await mountTwoSlot([SUCCESS], {
        routedFailureResultsAllowed: false,
        onOpenChecks: () => {
          opened.push('checks');
        },
      });
      const toggle = target.querySelector(FAILURE_TOGGLE);

      assert.equal(toggle.disabled, true);
      assert.equal(
        toggle.getAttribute('title'),
        'This system produces nothing on a failed check, so there is no failure set to add.'
      );
      const callout = target.querySelector('[data-recipe-failure-results-policy]');
      assert.match(callout.textContent, /Failed checks produce nothing on this system/u);
      callout.querySelector('[data-recipe-failure-results-checks]').click();
      await flushRender();
      assert.deepEqual(opened, ['checks']);
      editHarness.remount();
    });

    it('under a never policy a present failure set stays drawn with the policy note, and the toggle removes it', async () => {
      const { target, patches } = await mountTwoSlot([SUCCESS, { ...FAILURE, results: [] }], {
        routedFailureResultsAllowed: false,
      });
      const toggle = target.querySelector(FAILURE_TOGGLE);
      assert.equal(toggle.disabled, false, 'a present set can still be removed');
      assert.equal(toggle.getAttribute('aria-pressed'), 'true');
      assert.ok(
        Boolean(target.querySelector(`${FAILURE_CARD} [data-recipe-failure-set-note="policy"]`))
      );
      assert.ok(!target.querySelector('[data-recipe-failure-set-note="optional"]'));

      await toggleFailure(target);
      assert.deepEqual(patches.at(-1).resultGroups, [SUCCESS]);
      const button = target.querySelector('[data-recipe-failure-results-checks]');
      assert.ok(
        globalThis.document.activeElement === button,
        'focus moves to the callout button, as the switch it was on is now disabled'
      );
      editHarness.remount();
    });

    it("a step section's callout opens the Checks tab too", async () => {
      const opened = [];
      const target = await editHarness.mount(
        identityProps({
          alchemySimple: true,
          multiStepEnabled: true,
          componentOptions: COMPONENT_OPTIONS,
          routedFailureResultsAllowed: false,
          onOpenChecks: () => {
            opened.push('checks');
          },
          recipe: {
            ...RECIPE,
            steps: [{ id: 'st-1', name: 'Brew', ingredientSets: [], resultGroups: [SUCCESS] }],
          },
        })
      );
      clickTab(target, 'results');
      await flushRender();

      const section = target.querySelector('[data-recipe-section="step-st-1-results"]');
      assert.ok(Boolean(section), 'PRE-CONDITION: the step section renders');
      section.querySelector('[data-recipe-failure-results-checks]').click();
      await flushRender();
      assert.deepEqual(opened, ['checks']);
      editHarness.remount();
    });
  });

  it('names every ingredient set in its card, in check mode as in ingredient mode', async () => {
    const ingredientSets = [
      { id: 'iset-1', name: 'Alpha', ingredientGroups: [] },
      { id: 'iset-2', name: 'Beta', ingredientGroups: [] },
    ];

    const checkTarget = await editHarness.mount(
      identityProps({
        complex: true,
        componentOptions: COMPONENT_OPTIONS,
        routingProvider: 'check',
        recipe: { ...RECIPE, complex: true, ingredientSets },
      })
    );
    clickTab(checkTarget, 'ingredients');
    await flushRender();
    const checkName = checkTarget.querySelector('[data-recipe-set-field="name"]');
    assert.ok(checkName, 'check mode draws an editable ingredient-set name');
    assert.equal(checkName.value, 'Alpha', 'it shows the stored name, not a default');
    assert.equal(
      checkName.closest('[data-recipe-set]').querySelector('.fab-kicker').textContent.trim(),
      'Ingredient set'
    );
    editHarness.remount();

    const ingredientTarget = await editHarness.mount(
      identityProps({
        complex: true,
        componentOptions: COMPONENT_OPTIONS,
        routingProvider: 'ingredientSet',
        recipe: { ...RECIPE, complex: true, ingredientSets },
      })
    );
    clickTab(ingredientTarget, 'ingredients');
    await flushRender();
    const nameInput = ingredientTarget.querySelector('[data-recipe-set-field="name"]');
    assert.ok(nameInput, 'ingredient-set name shown in ingredient mode');
    assert.equal(nameInput.value, 'Alpha', 'shows the explicit name');
    editHarness.remount();
  });

  it('renames an ingredient set in check mode', async () => {
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        componentOptions: COMPONENT_OPTIONS,
        routingProvider: 'check',
        recipe: {
          ...RECIPE,
          ingredientSets: [
            { id: 'iset-1', name: '', ingredientGroups: [] },
            { id: 'iset-2', name: 'Beta', ingredientGroups: [] },
          ],
        },
        onUpdateRecipe: (patch) => {
          patches.push(patch);
        },
      })
    );
    clickTab(target, 'ingredients');
    await flushRender();
    const name = target.querySelector(
      '[data-recipe-set-id="iset-1"] [data-recipe-set-field="name"]'
    );
    assert.equal(name.value, 'Set 1', 'an unnamed set shows its default');
    name.value = 'Ore';
    name.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    assert.equal(patches.length, 0, 'typing alone writes nothing');
    name.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
    await flushRender();
    assert.deepEqual(
      patches.at(-1).ingredientSets.map((set) => set.name),
      ['Ore', 'Beta']
    );
    editHarness.remount();
  });

  it('moves focus to the neighbouring set’s name when a set is removed from its kebab', async () => {
    let recipe = {
      ...RECIPE,
      ingredientSets: ['a', 'b', 'c'].map((key) => ({
        id: `iset-${key}`,
        name: key.toUpperCase(),
        ingredientGroups: [],
      })),
    };
    const target = await editHarness.mount(
      identityProps({
        componentOptions: COMPONENT_OPTIONS,
        canAddSet: true,
        recipe,
        onUpdateRecipe: async (patch) => {
          recipe = { ...recipe, ...patch };
          await editHarness.setProps({ recipe });
        },
      })
    );
    clickTab(target, 'ingredients');
    await flushRender();
    await chooseSetCardAction(
      target.querySelector('[data-recipe-set-id="iset-b"]'),
      '[data-recipe-remove="ingredient-set"]'
    );
    await flushRender();
    assert.deepEqual(
      recipe.ingredientSets.map((set) => set.id),
      ['iset-a', 'iset-c']
    );
    const focused = document.activeElement;
    assert.ok(focused?.matches('[data-recipe-set-field="name"]'), 'focus lands on a set name');
    assert.equal(focused.closest('[data-recipe-set]').getAttribute('data-recipe-set-id'), 'iset-c');
    editHarness.remount();
  });

  // Removing the second of two sets re-renders the list as one bare set, dropping every control
  // the card chose before the removal, so focus re-finds a live one in the section.
  async function mountControlled(recipe, { tab, ...props }) {
    let current = recipe;
    const target = await editHarness.mount(
      identityProps({
        componentOptions: COMPONENT_OPTIONS,
        recipe: current,
        onUpdateRecipe: async (patch) => {
          current = { ...current, ...patch };
          await editHarness.setProps({ recipe: current });
        },
        ...props,
      })
    );
    clickTab(target, tab);
    await flushRender();
    return { target, current: () => current };
  }

  it('moves focus to the bare set’s Add ingredient set when a removal leaves one set', async () => {
    const sets = ['a', 'b'].map((key) => ({ id: `iset-${key}`, name: key, ingredientGroups: [] }));
    const { target, current } = await mountControlled(
      { ...RECIPE, ingredientSets: sets },
      { tab: 'ingredients', canAddSet: true }
    );
    await chooseSetCardAction(
      target.querySelector('[data-recipe-set-id="iset-a"]'),
      '[data-recipe-remove="ingredient-set"]'
    );
    await flushRender();
    assert.deepEqual(
      current().ingredientSets.map((set) => set.id),
      ['iset-b']
    );
    assert.ok(
      document.activeElement.matches('[data-recipe-add="ingredient-set"]'),
      'focus lands on the live Add, not the body'
    );
    editHarness.remount();
  });

  it('moves focus into the bare result set when a removal leaves one unrouted set', async () => {
    const { target, current } = await mountControlled(
      { ...RECIPE, complex: true, resultGroups: ROUTED_RESULT_GROUPS },
      { tab: 'results', complex: true }
    );
    await chooseSetCardAction(resultCard(target, 1), '[data-recipe-remove="result-set"]');
    await flushRender();
    assert.deepEqual(
      current().resultGroups.map((group) => group.id),
      ['grp-a']
    );
    assert.ok(Boolean(target.querySelector('[data-recipe-result-simple]')), 'the set is bare');
    const focused = document.activeElement;
    assert.ok(focused.matches('[data-recipe-add]'), 'focus lands on the bare set’s adder');
    assert.ok(Boolean(focused.closest('[data-recipe-result-simple]')), 'inside the survivor');
    editHarness.remount();
  });

  it('moves focus to the empty state’s Add result set when a routed recipe loses its last set', async () => {
    const { target } = await mountControlled(
      { ...RECIPE, complex: true, resultGroups: [ROUTED_RESULT_GROUPS[0]] },
      {
        tab: 'results',
        complex: true,
        routingProvider: 'check',
        routedOutcomeTierOptions: TIER_OPTIONS,
        routedCheck: { tiers: TIER_OPTIONS },
      }
    );
    await chooseSetCardAction(resultCard(target, 0), '[data-recipe-remove="result-set"]');
    await flushRender();
    assert.ok(
      document.activeElement.matches('[data-recipe-add="result-set"]'),
      'focus lands on the empty state’s Add, not the body'
    );
    editHarness.remount();
  });

  it('shows the default set name in the editable field when a set is unnamed', async () => {
    const target = await editHarness.mount(
      identityProps({
        complex: true,
        componentOptions: COMPONENT_OPTIONS,
        routingProvider: 'ingredientSet',
        recipe: {
          ...RECIPE,
          complex: true,
          ingredientSets: [
            { id: 'iset-1', name: '', ingredientGroups: [] },
            { id: 'iset-2', name: '', ingredientGroups: [] },
          ],
        },
      })
    );
    clickTab(target, 'ingredients');
    await flushRender();
    const names = [...target.querySelectorAll('[data-recipe-set-field="name"]')].map(
      (i) => i.value
    );
    assert.deepEqual(
      names,
      ['Set 1', 'Set 2'],
      'unnamed sets show their default name, not a blank field'
    );
    editHarness.remount();
  });

  it('shows the steps card in Overview only when the recipe is multi-step', async () => {
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, steps: [{ id: 's1', name: 'Step 1', description: '' }] },
      })
    );
    const stepsCard = target.querySelector('[data-recipe-section="steps"]');
    assert.ok(stepsCard, 'steps card present for a multi-step recipe');
    assert.ok(
      target.querySelector('[data-recipe-tab="overview"]').contains(stepsCard),
      'steps card lives in the Overview tab'
    );
    editHarness.remount();
  });

  it('emits onUpdateRecipe with the edited name when the name changes (controlled)', async () => {
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        onUpdateRecipe: (patch) => patches.push(patch),
      })
    );
    const nameInput = target.querySelector('[data-recipe-field="name"]');
    nameInput.value = 'Greater Healing Draught';
    nameInput.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await Promise.resolve();

    assert.equal(patches.length, 1, 'editing the name emits exactly one patch');
    assert.deepEqual(
      patches[0],
      { name: 'Greater Healing Draught' },
      'the patch carries the edited name only'
    );
    editHarness.remount();
  });

  it('emits onUpdateRecipe with the edited description when the description changes (controlled)', async () => {
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        onUpdateRecipe: (patch) => patches.push(patch),
      })
    );
    const descriptionInput = target.querySelector('[data-recipe-field="description"]');
    descriptionInput.value = 'A stronger brew.';
    descriptionInput.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await Promise.resolve();

    assert.equal(patches.length, 1, 'editing the description emits exactly one patch');
    assert.deepEqual(
      patches[0],
      { description: 'A stronger brew.' },
      'the patch carries the edited description only'
    );
    editHarness.remount();
  });

  it('renders always-visible inline Duration steppers on the Overview tab whose edits emit onUpdateRecipe({ timeRequirement })', async () => {
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        onUpdateRecipe: (patch) => patches.push(patch),
      })
    );
    const durationSection = target.querySelector('[data-recipe-section="duration"]');
    assert.ok(durationSection, 'the single-step Overview shows the Duration section');
    // The steppers are ALWAYS visible now (no popover trigger).
    assert.ok(
      durationSection.querySelector('[data-recipe-duration-steppers]'),
      'inline duration steppers render'
    );
    assert.ok(
      durationSection.querySelector('[data-recipe-duration-trigger]') === null,
      'the single-step Duration card no longer routes through a popover trigger'
    );
    // Each unit is the shared Stepper: the PRIMARY control is a real.
    const daysInput = durationSection.querySelector(
      '[data-recipe-duration-unit="days"] [data-stepper-input]'
    );
    assert.ok(daysInput, 'the duration editor exposes a typeable days input');
    assert.equal(daysInput.getAttribute('type'), 'number', 'it is a real number input');
    daysInput.value = '3';
    daysInput.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    assert.equal(patches.length, 1, 'editing the duration emits exactly one patch');
    assert.deepEqual(
      patches[0],
      { timeRequirement: { minutes: 0, hours: 0, days: 3, months: 0, years: 0 } },
      'the patch carries the rebuilt recipe-level timeRequirement'
    );
    editHarness.remount();
  });

  it('re-seeds the Overview Duration steppers from the recipe on tab switch away and back (issue 845)', async () => {
    // The staging-editor re-seed contract: leaving the Overview tab UNMOUNTS it.
    const target = await editHarness.mount(
      identityProps({
        recipe: {
          ...RECIPE,
          timeRequirement: { minutes: 0, hours: 2, days: 3, months: 0, years: 0 },
        },
      })
    );

    const readUnit = (unit) =>
      target.querySelector(
        `[data-recipe-section="duration"] [data-recipe-duration-unit="${unit}"] [data-stepper-input]`
      )?.value;

    assert.equal(readUnit('days'), '3', 'the days stepper seeds from the authored duration');
    assert.equal(readUnit('hours'), '2', 'the hours stepper seeds from the authored duration');

    // Leave Overview (unmount the tab) and come back (remount it).
    clickTab(target, 'ingredients');
    await flushRender();
    assert.ok(
      target.querySelector('[data-recipe-section="duration"]') === null,
      'the Duration section is gone while another tab is active (the tab genuinely unmounts)'
    );

    clickTab(target, 'overview');
    await flushRender();

    assert.equal(
      readUnit('days'),
      '3',
      'the days stepper still shows the authored value after returning — not reset to Instant/zero'
    );
    assert.equal(
      readUnit('hours'),
      '2',
      'the hours stepper still shows the authored value after returning'
    );
    editHarness.remount();
  });

  it('clears the single-step recipe duration to null when the only unit is zeroed', async () => {
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        recipe: {
          ...RECIPE,
          timeRequirement: { minutes: 0, hours: 5, days: 0, months: 0, years: 0 },
        },
        onUpdateRecipe: (patch) => patches.push(patch),
      })
    );
    const hoursInput = target.querySelector(
      '[data-recipe-section="duration"] [data-recipe-duration-unit="hours"] [data-stepper-input]'
    );
    assert.equal(hoursInput.value, '5', 'the hours stepper reflects the set duration');
    // The Stepper ignores a partially-typed empty field mid-keystroke.
    hoursInput.value = '0';
    hoursInput.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    assert.equal(patches.length, 1, 'zeroing the only unit emits a patch');
    assert.deepEqual(patches[0], { timeRequirement: null }, 'an all-zero duration clears to null');
    editHarness.remount();
  });

  it('hides the single-step Duration card when time requirements are disabled (issue 714)', async () => {
    const target = await editHarness.mount(identityProps({ timeRequirementsEnabled: false }));
    assert.ok(
      target.querySelector('[data-recipe-section="duration"]') === null,
      'the single-step Duration card is gated off when the system time toggle is off'
    );
    editHarness.remount();
  });

  it('shows the single-step Duration card when time requirements are enabled (issue 714)', async () => {
    const target = await editHarness.mount(identityProps({ timeRequirementsEnabled: true }));
    assert.ok(
      target.querySelector('[data-recipe-section="duration"]'),
      'the single-step Duration card renders when the system time toggle is on'
    );
    editHarness.remount();
  });

  it('hides the per-step duration editor through RecipeEditView when time requirements are disabled (issue 714)', async () => {
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, steps: STEPS },
        multiStepEnabled: true,
        timeRequirementsEnabled: false,
      })
    );
    assert.ok(
      target.querySelector('[data-recipe-section="steps"]'),
      'the multi-step Steps card renders'
    );
    assert.ok(
      target.querySelector('[data-recipe-duration-trigger]') === null,
      'the inline per-step duration editor is gated off'
    );
    assert.ok(
      target.querySelector('[data-recipe-step-time]'),
      'the read-only step duration chip still surfaces the authored value'
    );
    editHarness.remount();
  });

  it('shows the per-step duration editor through RecipeEditView when time requirements are enabled (issue 714)', async () => {
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, steps: STEPS },
        multiStepEnabled: true,
        timeRequirementsEnabled: true,
      })
    );
    assert.ok(
      target.querySelector('[data-recipe-duration-trigger]'),
      'the inline per-step duration editor renders when time requirements are on'
    );
    editHarness.remount();
  });

  it('increments a duration unit via the up stepper chevron', async () => {
    const patches = [];
    const target = await editHarness.mount(
      identityProps({ onUpdateRecipe: (patch) => patches.push(patch) })
    );
    const upDays = target.querySelector(
      '[data-recipe-section="duration"] [data-recipe-duration-unit="days"] [data-stepper-increment]'
    );
    assert.ok(upDays, 'each unit exposes an increment adjunct');
    upDays.click();
    assert.deepEqual(
      patches.at(-1),
      { timeRequirement: { minutes: 0, hours: 0, days: 1, months: 0, years: 0 } },
      'the up stepper increments the unit by one'
    );
    editHarness.remount();
  });

  it('clamps a duration unit at zero and never commits a negative', async () => {
    // The decrement adjunct is disabled at the Stepper's `min`.
    const patches = [];
    const target = await editHarness.mount(
      identityProps({ onUpdateRecipe: (patch) => patches.push(patch) })
    );
    const downHours = target.querySelector(
      '[data-recipe-section="duration"] [data-recipe-duration-unit="hours"] [data-stepper-decrement]'
    );
    assert.equal(downHours.disabled, true, 'the decrement adjunct is disabled at zero');
    downHours.click();
    assert.equal(patches.length, 0, 'a zero unit cannot be decremented below zero');
    editHarness.remount();
  });

  it('shows the multi-step Steps card (not the single-step Duration section) on the Overview tab', async () => {
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, steps: [{ id: 'sa', name: 'Forge' }] },
      })
    );
    assert.ok(
      target.querySelector('[data-recipe-section="steps"]'),
      'multi-step Overview shows the Steps card'
    );
    assert.ok(
      target.querySelector('[data-recipe-section="duration"]') === null,
      'the single-step Duration section is hidden for a multi-step recipe'
    );
    editHarness.remount();
  });

  it('renders an editable image picker button when no recipe item is linked', async () => {
    const target = await editHarness.mount(identityProps({ onPickImagePath: async () => '' }));
    assert.ok(
      target.querySelector('button[data-recipe-field="img"]'),
      'editable image picker button renders'
    );
    assert.ok(
      target.querySelector('[data-recipe-item-locked-image]') === null,
      'no locked-image span when unlinked'
    );
    editHarness.remount();
  });

  it('keeps the image editable and independent of the recipe item even when recipeItemId is set', async () => {
    // A recipe can belong to many books & scrolls.
    const target = await editHarness.mount(
      identityProps({
        recipe: {
          ...RECIPE,
          recipeItemId: 'ri1',
          img: 'icons/consumables/potions/potion-tube-corked-red.webp',
        },
        onPickImagePath: async () => 'icons/should-not-be-used.webp',
      })
    );
    assert.ok(
      target.querySelector('[data-recipe-item-locked-image]') === null,
      'no locked-image span when a recipe item is linked'
    );
    const button = target.querySelector('button[data-recipe-field="img"]');
    assert.ok(button, 'the editable picker button renders even when linked');
    assert.equal(button.getAttribute('aria-label'), 'Choose recipe image');
    assert.equal(button.disabled, false, 'a host with a file picker can open it');
    assert.ok(button.querySelector('.fa-pen'), 'shows the edit (pen) affordance, not a lock');
    assert.ok(
      button.querySelector('img').getAttribute('src').includes('potion-tube-corked-red'),
      "shows the recipe's own image, not a linked recipe item image"
    );
    editHarness.remount();
  });

  it('resolves the generic item-bag icon to the alchemical blueprint default', async () => {
    // A recipe that never got a real icon carries Foundry's generic item-bag.
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, img: 'icons/svg/item-bag.svg' },
        onPickImagePath: async () => '',
      })
    );
    const src = target.querySelector('button[data-recipe-field="img"] img').getAttribute('src');
    assert.ok(
      src.includes('blueprint-recipe-alchemical'),
      'the bag resolves to the alchemical blueprint'
    );
    assert.equal(src.includes('item-bag'), false, 'the generic bag is not shown');
    editHarness.remount();
  });

  it('has no in-view save form (the header Save button owns committing)', async () => {
    const target = await editHarness.mount(identityProps());
    // The editor is fully controlled: there is no <form> to submit.
    assert.ok(
      target.querySelector('#manager-recipe-edit-form') === null,
      'no recipe-edit form wrapper in the view'
    );
    assert.ok(target.querySelector('form') === null, 'the editor renders no form element');
    editHarness.remount();
  });

  it('emits onToggleEnabled (not onUpdateRecipe) when the enabled toggle is clicked', async () => {
    const patches = [];
    const toggles = [];
    const target = await editHarness.mount(
      identityProps({
        onUpdateRecipe: (patch) => patches.push(patch),
        onToggleEnabled: () => toggles.push(true),
      })
    );
    target.querySelector('[data-recipe-field="enabled"]').click();
    await Promise.resolve();
    assert.deepEqual(toggles, [true], 'the enabled toggle emits onToggleEnabled');
    assert.equal(patches.length, 0, 'the enabled toggle does not stage an onUpdateRecipe patch');
    editHarness.remount();
  });

  it('emits onUpdateRecipe with the chosen image when the image picker resolves a path', async () => {
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        onUpdateRecipe: (patch) => patches.push(patch),
        onPickImagePath: async () => 'icons/consumables/potions/potion-tube-corked-green.webp',
      })
    );
    target.querySelector('button[data-recipe-field="img"]').click();
    await flushRender();
    assert.equal(patches.length, 1, 'choosing an image emits a single patch');
    assert.deepEqual(
      patches[0],
      { img: 'icons/consumables/potions/potion-tube-corked-green.webp' },
      'the patch carries the chosen image path'
    );
    editHarness.remount();
  });

  it('disables the recipe art while saving and when the host has no file picker', async () => {
    const pick = async () => 'icons/picked.webp';
    for (const [overrides, why] of [
      [{ onPickImagePath: pick, saving: true }, 'while a save is in flight'],
      [{ onPickImagePath: null }, 'without a file picker'],
    ]) {
      const patches = [];
      const target = await editHarness.mount(
        identityProps({
          ...overrides,
          onUpdateRecipe: (patch) => {
            patches.push(patch);
          },
        })
      );
      const button = target.querySelector('button[data-recipe-field="img"]');
      assert.equal(button.disabled, true, `the recipe art is disabled ${why}`);
      button.click();
      await flushRender();
      assert.equal(patches.length, 0, `and a click ${why} writes nothing`);
      editHarness.remount();
    }
  });

  it('renders the single-step ingredient/results/tools sections on their tabs', async () => {
    // An empty recipe in a multi-set-capable mode: complexity is emergent.
    // single (empty) ingredient set renders chromeless with the "Add ingredient set"
    // promotion affordance below it, and the single result group renders chromeless.
    const target = await editHarness.mount(
      identityProps({ canAddSet: true, toolsLibrary: TOOLS_LIBRARY })
    );

    clickTab(target, 'ingredients');
    await flushRender();
    assert.ok(
      target.querySelector('[data-recipe-section="ingredients"]'),
      'ingredients section renders'
    );
    assert.ok(
      target.querySelector('[data-recipe-set-id].fabricate-set-card.is-bare'),
      'the single set renders chromeless (no Set 1 box)'
    );
    assert.ok(
      target.querySelector('[data-recipe-add="ingredient-set"]'),
      'the Add ingredient set promotion button shows where the mode allows it'
    );

    clickTab(target, 'results');
    await flushRender();
    assert.ok(target.querySelector('[data-recipe-section="results"]'), 'results section renders');
    assert.ok(
      target.querySelector('[data-recipe-result-simple]'),
      'the single result group renders chromeless'
    );

    clickTab(target, 'tools');
    await flushRender();
    assert.ok(
      target.querySelector('[data-recipe-section="tools"]'),
      'tools section renders on the Tools tab'
    );
    assert.match(target.textContent, /No tools required/, 'tools empty panel shown');
    editHarness.remount();
  });

  it('collapses the ingredients tab to a single chromeless set in Simple mode', async () => {
    const target = await editHarness.mount(identityProps({ complex: false }));
    clickTab(target, 'ingredients');
    await flushRender();
    assert.ok(
      target.querySelector('[data-recipe-section="ingredients"]'),
      'ingredients section still renders'
    );
    assert.ok(
      target.querySelector('[data-recipe-add="ingredient-set"]') === null,
      'no Add set button in Simple mode'
    );
    assert.ok(
      target.querySelector('[data-recipe-set-field="name"]') === null,
      'no set-name input in Simple mode'
    );
    assert.ok(
      target.querySelector('.manager-recipe-ingredient-set-or') === null,
      'no OR separator in Simple mode'
    );
    assert.ok(
      target.querySelector('[data-recipe-set-id].fabricate-set-card.is-bare'),
      'the single set renders chromeless'
    );
    editHarness.remount();
  });

  it('collapses the results tab to a single result set in Simple mode', async () => {
    const target = await editHarness.mount(identityProps({ complex: false }));
    clickTab(target, 'results');
    await flushRender();
    assert.ok(
      target.querySelector('[data-recipe-section="results"]'),
      'results section still renders'
    );
    assert.ok(
      target.querySelector('[data-recipe-add="result-set"]') === null,
      'no Add result set button in Simple mode'
    );
    assert.ok(
      !target.querySelector('[data-recipe-result-set-id] [data-set-card-actions]'),
      'no remove control in Simple mode'
    );
    assert.ok(
      target.querySelector('[data-recipe-result-simple]'),
      'the simple result set placeholder renders'
    );
    editHarness.remount();
  });

  it('shows full multi-set scaffolding once a recipe holds more than one set/group', async () => {
    // Emergent complexity: chrome + add-affordances appear because the recipe already
    // holds multiple sets/groups, not because of any stored Complex flag.
    const target = await editHarness.mount(
      identityProps({
        canAddSet: true,
        recipe: {
          ...RECIPE,
          ingredientSets: [
            { id: 'set-1', name: 'Alpha', ingredientGroups: [] },
            { id: 'set-2', name: 'Beta', ingredientGroups: [] },
          ],
          resultGroups: [
            { id: 'grp-1', name: 'Primary', results: [] },
            { id: 'grp-2', name: 'Bonus', results: [] },
          ],
        },
      })
    );
    clickTab(target, 'ingredients');
    await flushRender();
    const setOr = target.querySelector('.manager-recipe-ingredient-set-or');
    assert.ok(setOr, 'multiple sets get the OR chrome');
    // The between-set OR now wraps its label in a pill span.
    assert.equal(
      setOr.querySelector('span')?.textContent.trim(),
      'OR',
      'the set OR label sits in a pill span'
    );
    assert.ok(
      target.querySelector('[data-recipe-add="ingredient-set"]'),
      'Add ingredient set button shown for a multi-set recipe'
    );

    clickTab(target, 'results');
    await flushRender();
    assert.ok(
      target.querySelector('[data-recipe-add="result-set"]'),
      'Add result set button shown for a multi-group recipe'
    );
    editHarness.remount();
  });

  // ── `fullWidth` is a statement about the CONTAINER.
  it('spans the list with the two list-foot adds, and only those', async () => {
    const target = await editHarness.mount(
      identityProps({
        canAddSet: true,
        recipe: {
          ...RECIPE,
          ingredientSets: [{ id: 'set-1' }, { id: 'set-2' }],
          resultGroups: [
            { id: 'grp-1', results: [] },
            { id: 'grp-2', results: [] },
          ],
        },
      })
    );

    clickTab(target, 'ingredients');
    await flushRender();
    const addSet = target.querySelector(
      '[data-recipe-section="ingredients"] [data-recipe-add="ingredient-set"]'
    );
    assert.ok(
      addSet?.classList.contains('is-full-width'),
      `the multi-set "Add ingredient set" spans its list, got ${addSet?.className}`
    );

    clickTab(target, 'results');
    await flushRender();
    const addGroup = target.querySelector(
      '[data-recipe-section="results"] [data-recipe-add="result-set"]'
    );
    assert.ok(
      addGroup?.classList.contains('is-full-width'),
      `the multi-group "Add result set" spans its list, got ${addGroup?.className}`
    );
    editHarness.remount();
  });

  it('spans the panel with the promotion add and the empty-results add', async () => {
    // The other two call sites of the same verb.
    const promotion = await editHarness.mount(identityProps({ canAddSet: true }));
    clickTab(promotion, 'ingredients');
    await flushRender();
    const addSet = promotion.querySelector(
      '[data-recipe-section="ingredients"] [data-recipe-add="ingredient-set"]'
    );
    assert.ok(
      addSet?.classList.contains('is-full-width'),
      `the single-set promotion add spans its panel, got ${addSet?.className}`
    );
    editHarness.remount();

    const routed = await editHarness.mount(
      identityProps({
        routingProvider: 'ingredientSet',
        recipe: { ...RECIPE, resultGroups: [] },
      })
    );
    clickTab(routed, 'results');
    await flushRender();
    const emptyAdd = routed.querySelector('.manager-empty [data-recipe-add="result-set"]');
    assert.ok(
      emptyAdd?.classList.contains('is-full-width'),
      `the empty-results add spans its panel, got ${emptyAdd?.className}`
    );
    editHarness.remount();
  });

  it('appends an ingredient set via onUpdateRecipe when + Add ingredient set is clicked', async () => {
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        canAddSet: true,
        recipe: { ...RECIPE, ingredientSets: [{ id: 'set-1' }] },
        onUpdateRecipe: (patch) => patches.push(patch),
      })
    );
    clickTab(target, 'ingredients');
    await flushRender();
    target.querySelector('[data-recipe-add="ingredient-set"]').click();
    assert.equal(patches.length, 1, 'onUpdateRecipe invoked once');
    assert.equal(patches[0].ingredientSets.length, 2, 'the ingredient set array grew by one');
    assert.ok(
      patches[0].ingredientSets[1].id,
      'the appended set carries an eager id (assigned at add time)'
    );
    editHarness.remount();
  });

  it('duplicates an ingredient set (new ids, routing stripped, inserted after the original) via onUpdateRecipe', async () => {
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        complex: true,
        recipe: {
          ...RECIPE,
          complex: true,
          // A routed-by-ingredient set already assigned to a result group.
          ingredientSets: [
            {
              id: 'set-1',
              name: 'Primary',
              resultGroupId: 'grp-out',
              resultMapping: [{ from: 'a', to: 'b' }],
              ingredientGroups: [
                {
                  id: 'grp-1',
                  options: [{ quantity: 2, match: { type: 'component', componentId: 'cmp-herb' } }],
                },
              ],
            },
            { id: 'set-2', name: 'Secondary', ingredientGroups: [] },
          ],
        },
        componentOptions: COMPONENT_OPTIONS,
        onUpdateRecipe: (patch) => patches.push(patch),
      })
    );
    clickTab(target, 'ingredients');
    await flushRender();
    // Duplicate the FIRST set (its card carries data-recipe-set-id="set-1").
    await chooseSetCardAction(
      target.querySelector('[data-recipe-set-id="set-1"]'),
      '[data-recipe-duplicate="ingredient-set"]'
    );
    assert.equal(patches.length, 1, 'onUpdateRecipe invoked once');
    const nextSets = patches[0].ingredientSets;
    assert.equal(nextSets.length, 3, 'the ingredient set array grew by one');
    // The copy is inserted right after its original, before the other set.
    assert.deepEqual(
      nextSets.map((s) => s.id !== undefined),
      [true, true, true],
      'every set carries an id'
    );
    assert.equal(nextSets[0].id, 'set-1', 'the original set is untouched at its position');
    assert.equal(nextSets[2].id, 'set-2', 'the unrelated set stays last');
    const copy = nextSets[1];
    assert.ok(copy.id && copy.id !== 'set-1', 'the copy gets a fresh set id');
    assert.equal(copy.name, 'Primary (Copy)', 'the copy name is suffixed for clarity');
    assert.equal(copy.resultGroupId, null, 'the copy drops the result-group routing assignment');
    assert.deepEqual(copy.resultMapping, [], 'the copy drops the result mapping');
    assert.ok(
      copy.ingredientGroups[0].id && copy.ingredientGroups[0].id !== 'grp-1',
      'nested group ids are re-minted'
    );
    assert.deepEqual(
      copy.ingredientGroups[0].options,
      [{ quantity: 2, match: { type: 'component', componentId: 'cmp-herb' } }],
      'the requirement content is carried verbatim'
    );
    // The deep clone shares no references with the original group.
    assert.notEqual(
      copy.ingredientGroups[0],
      nextSets[0].ingredientGroups[0],
      'the copy is a deep clone, not a shared reference'
    );
    editHarness.remount();
  });

  it('appends a result set via onUpdateRecipe({ resultGroups }) when + Add result set is clicked', async () => {
    const patches = [];
    // A routed system keeps chrome (and its Add result set button) even for a single
    // group, because routed result groups carry a per-group routing head.
    const target = await editHarness.mount(
      identityProps({
        routingProvider: 'ingredientSet',
        recipe: {
          ...RECIPE,
          resultGroups: [{ id: 'grp-1', name: 'Primary', results: [] }],
        },
        onUpdateRecipe: (patch) => patches.push(patch),
      })
    );
    clickTab(target, 'results');
    await flushRender();
    target.querySelector('[data-recipe-add="result-set"]').click();
    assert.equal(patches.length, 1, 'onUpdateRecipe invoked once');
    // The whole replacement groups array flows through onChange → onUpdateResultGroups.
    assert.equal(patches[0].resultGroups.length, 2, 'the result group array grew by one');
    assert.equal(patches[0].resultGroups[0].id, 'grp-1', 'the existing group survives with its id');
    assert.equal(
      patches[0].resultGroups[0].name,
      'Primary',
      'the existing group survives with its name'
    );
    assert.ok(
      patches[0].resultGroups[1].id,
      'the appended group carries an eager id (so it is immediately routable)'
    );
    editHarness.remount();
  });

  // Progressive systems award a recipe's results in order.
  function mountProgressiveResults(results, { progressive = true, props = {} } = {}) {
    const patches = [];
    return editHarness
      .mount(
        identityProps({
          complex: false,
          progressive,
          componentOptions: COMPONENT_OPTIONS,
          recipe: {
            ...RECIPE,
            complex: false,
            resultGroups: [{ id: 'grp-1', name: '', results }],
          },
          onUpdateRecipe: (patch) => patches.push(patch),
          ...props,
        })
      )
      .then(async (target) => {
        clickTab(target, 'results');
        await flushRender();
        return { target, patches };
      });
  }

  // Fire a native drag lifecycle event (the handlers read no dataTransfer, so a
  // plain bubbling Event suffices).
  function fireDrag(node, type) {
    node.dispatchEvent(new globalThis.window.Event(type, { bubbles: true, cancelable: true }));
  }

  // The adder is the list's own footer AND reachable at zero (issue 1512): satisfying only the
  // first ships an empty state that says "add one" with nothing to press.
  it('progressive: renders the stage adder as the list footer, and after the empty message at zero', async () => {
    const populated = await mountProgressiveResults([
      { id: 'res-1', componentId: 'cmp-herb', quantity: 1 },
    ]);
    assert.ok(
      Boolean(
        populated.target
          .querySelector('[data-recipe-add="result-item"]')
          .closest('.fabricate-sortable-list')
      ),
      'with stages, the adder is the list`s last child rather than a sibling of the list'
    );
    editHarness.remount();

    const empty = await mountProgressiveResults([]);
    assert.ok(
      Boolean(empty.target.querySelector('[data-recipe-result-empty]')),
      'the empty panel renders'
    );
    const emptyAdd = empty.target.querySelector('[data-recipe-add="result-item"]');
    assert.ok(Boolean(emptyAdd), 'and the adder is still reachable with no stages at all');
    assert.ok(
      !emptyAdd.closest('.fabricate-sortable-list'),
      'following the message it now sits under, because there is no list to be a footer of'
    );
    await addResultRow(empty.target);
    assert.equal(
      empty.patches.at(-1).resultGroups[0].results.length,
      1,
      'and using it adds the first stage, which is what presence alone would not prove'
    );
    editHarness.remount();
  });

  // Issue 676: grip and order are SIBLINGS, matching the progressive salvage stage row.
  it('progressive: result rows render a grip and a separate order badge', async () => {
    const { target } = await mountProgressiveResults([
      { id: 'res-1', componentId: 'cmp-herb', quantity: 1 },
      { id: 'res-2', componentId: 'cmp-water', quantity: 1 },
    ]);
    const rows = target.querySelectorAll('[data-recipe-result-row]');
    assert.equal(rows.length, 2, 'both result rows render reorderable wrappers');
    // Both are the shared ordered list's controls as of issue 1512, so they carry its hooks: the
    // grip is a real `<button>` rather than the aria-hidden glyph this row used to draw.
    rows.forEach((row, index) => {
      const grip = row.querySelector('[data-sortable-grip]');
      assert.ok(Boolean(grip), `row ${index} renders the grip`);
      assert.equal(grip.tagName, 'BUTTON', `row ${index} grip is a real button`);
      assert.equal(grip.getAttribute('draggable'), 'true', `row ${index} grip is the drag source`);
      assert.ok(!row.hasAttribute('draggable'), `row ${index} card is not itself draggable`);
      assert.ok(grip.querySelector('.fa-grip-vertical'), `row ${index} renders the grip icon`);
      const ordinal = row.querySelector('.fabricate-sortable-list-ordinal');
      assert.ok(Boolean(ordinal), `row ${index} renders a separate order badge`);
      assert.equal(
        ordinal.textContent.trim(),
        String(index + 1),
        `row ${index} renders its 1-based order`
      );
      assert.ok(
        !grip.querySelector('.fabricate-sortable-list-ordinal'),
        `row ${index} does not nest the order inside the grip`
      );
    });
    editHarness.remount();
  });

  it('progressive: dragging a result onto another reorders the group via onUpdateRecipe', async () => {
    const { target, patches } = await mountProgressiveResults([
      { id: 'res-1', componentId: 'cmp-herb', quantity: 1 },
      { id: 'res-2', componentId: 'cmp-water', quantity: 1 },
    ]);
    const rows = target.querySelectorAll('[data-recipe-result-row]');
    // Drag row 0 by its grip, the only drag source, and drop it onto row 1.
    fireDrag(rows[0].querySelector('[data-sortable-grip]'), 'dragstart');
    fireDrag(rows[1], 'drop');
    await flushRender();
    assert.equal(patches.length, 1, 'the reorder emits exactly one recipe patch');
    assert.deepEqual(
      patches.at(-1).resultGroups[0].results.map((r) => r.componentId),
      ['cmp-water', 'cmp-herb'],
      'the dragged result moves after its drop target'
    );
    assert.equal(patches.at(-1).resultGroups[0].id, 'grp-1', 'the group id survives the reorder');
    editHarness.remount();
  });

  it('non-progressive: result rows render no drag handle', async () => {
    const { target } = await mountProgressiveResults(
      [
        { id: 'res-1', componentId: 'cmp-herb', quantity: 1 },
        { id: 'res-2', componentId: 'cmp-water', quantity: 1 },
      ],
      { progressive: false }
    );
    assert.ok(
      target.querySelector('[data-recipe-result-row]') === null,
      'no reorderable wrapper outside progressive mode'
    );
    assert.ok(
      !target.querySelector('[data-recipe-section="results"] [data-sortable-grip]'),
      'no drag handle on result rows outside progressive mode'
    );
    // The result rows themselves still render, just without the handle chrome.
    assert.equal(
      target.querySelectorAll('[data-recipe-result-item]').length,
      2,
      'both result item rows still render'
    );
    editHarness.remount();
  });

  it('progressive: adding a stage appends an unnamed quantity-less entry (no merge)', async () => {
    const { target, patches } = await mountProgressiveResults([
      { id: 'res-1', componentId: 'cmp-herb', quantity: 1 },
    ]);
    await addResultRow(target, '[data-recipe-result-set-id="grp-1"]');
    assert.equal(patches.length, 1, 'adding a stage patches the recipe once');
    const results = patches.at(-1).resultGroups[0].results;
    assert.equal(results.length, 2, 'the stage is appended as a second entry, not merged');
    assert.deepEqual(
      results.map((r) => r.componentId),
      ['cmp-herb', null],
      'the new stage names nothing until its own field does'
    );
    assert.equal(results[0].quantity, 1, 'the existing entry is untouched (no quantity bump)');
    assert.equal(
      Object.prototype.hasOwnProperty.call(results[1], 'quantity'),
      false,
      'the appended progressive entry carries no quantity'
    );
    assert.ok(results[1].id, 'the appended entry carries an eager id');
    editHarness.remount();
  });

  it('progressive: result rows render no quantity input', async () => {
    const { target } = await mountProgressiveResults([
      { id: 'res-1', componentId: 'cmp-herb', quantity: 1 },
      { id: 'res-2', componentId: 'cmp-water', quantity: 1 },
    ]);
    assert.ok(
      target.querySelector('[data-recipe-section="results"] [data-recipe-option-quantity]') ===
        null,
      'progressive result rows hide the quantity field'
    );
    // Sanity: the same rows DO expose a quantity field outside progressive mode.
    const nonProgressive = await mountProgressiveResults(
      [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }],
      { progressive: false }
    );
    assert.ok(
      nonProgressive.target.querySelector(
        '[data-recipe-section="results"] [data-recipe-option-quantity]'
      ),
      'non-progressive result rows still render the quantity field'
    );
    editHarness.remount();
  });

  // Reorder was DRAG-ONLY here until issue 643, and the rocker is the shared list's as of issue
  // 1512, so its hooks are `[data-sortable-move]` rather than this surface's own.
  it('progressive: result rows expose keyboard move buttons, disabled at the ends', async () => {
    const { target } = await mountProgressiveResults([
      { id: 'res-1', componentId: 'cmp-herb', quantity: 1 },
      { id: 'res-2', componentId: 'cmp-water', quantity: 1 },
    ]);
    const rows = target.querySelectorAll('[data-recipe-result-row]');
    const firstUp = rows[0].querySelector('[data-sortable-move="up"]');
    const firstDown = rows[0].querySelector('[data-sortable-move="down"]');
    const lastUp = rows[1].querySelector('[data-sortable-move="up"]');
    const lastDown = rows[1].querySelector('[data-sortable-move="down"]');

    assert.ok(firstUp && firstDown && lastUp && lastDown, 'both rows expose move buttons');
    assert.equal(firstUp.disabled, true, 'the first row cannot move up');
    assert.equal(firstDown.disabled, false, 'the first row can move down');
    assert.equal(lastUp.disabled, false, 'the last row can move up');
    assert.equal(lastDown.disabled, true, 'the last row cannot move down');

    // The grip and both rocker controls name the record they move (issue 2381).
    assert.match(
      rows[0].querySelector('[data-sortable-grip]').getAttribute('aria-label'),
      /Mountain Herb/u,
      'the grip names the result it moves'
    );
    assert.match(
      firstDown.getAttribute('aria-label'),
      /SortableList\.MoveDown.*Mountain Herb/u,
      'and so does the rocker'
    );

    // The grip leads and the trailing cluster is `content · rocker · delete`, the specimen's order:
    // the delete is the list's own, so it cannot land before the rocker.
    const row = rows[0];
    const dc = row.querySelector('[data-recipe-result-difficulty]');
    const rocker = row.querySelector('.fabricate-sortable-list-rocker');
    const remove = row.querySelector('[data-recipe-remove="result-item"]');
    assert.ok(
      !rocker.closest('.manager-recipe-option-controls'),
      'the rocker is the LIST`s trailing cluster rather than a member of the row`s own controls'
    );
    assert.ok(
      dc.compareDocumentPosition(rocker) & Node.DOCUMENT_POSITION_FOLLOWING,
      'the rocker follows the difficulty badge'
    );
    assert.ok(
      !remove.closest('.manager-recipe-option-controls'),
      'the delete is the list`s own rather than one the caller draws inside its content'
    );
    assert.ok(
      rocker.compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING,
      'and the delete follows the rocker, which is the specimen`s trailing order'
    );
    editHarness.remount();
  });

  // GUARD: red when the announcement is read from the first region in the document.
  it('GUARD: progressive: a keyboard move reorders the group and announces the new position', async () => {
    // The herb authors a crafting complication, so its stage nests a list of its own.
    const { target, patches } = await mountProgressiveResults(
      [
        { id: 'res-1', componentId: 'cmp-herb', quantity: 1 },
        { id: 'res-2', componentId: 'cmp-water', quantity: 1 },
      ],
      { props: { componentOptions: COMPLICATED_COMPONENT_OPTIONS } }
    );
    const rows = target.querySelectorAll('[data-recipe-result-row]');
    rows[1].querySelector('[data-sortable-move="up"]').click();
    await flushRender();

    assert.deepEqual(
      patches.at(-1).resultGroups[0].results.map((result) => result.id),
      ['res-2', 'res-1'],
      'moving the second row up reorders the group'
    );
    // The region is the shared list's (issue 1512), and so is the sentence: the shared reorder
    // helper writes it, so this surface no longer owns a key or a region of its own.
    // The OUTER list's region: a stage's nested complication list carries a region of its own
    // that precedes this one in document order (issue 2445).
    const outerList = rows[0].closest('ul.fabricate-sortable-list');
    const status = outerList.nextElementSibling;
    assert.ok(status.matches('[data-sortable-list-status]'), 'the region follows its own list');
    assert.equal(status.getAttribute('aria-live'), 'polite', 'the change is announced politely');
    // This harness installs no `game.i18n`, so the shared helper renders the KEY with its
    // interpolations rather than the English sentence; both spellings are accepted for that reason.
    assert.match(
      status.textContent,
      /(Pure Water to position 1 of 2|"name":"Pure Water".*"position":"1".*"total":"2")/u,
      'and it names the move'
    );
    editHarness.remount();
  });

  // The name is read before the array moves (issue 1697, replacing a statement-order pin). The
  // root writes each patch straight back into the draft, so `results` changes under the card
  // inside the same click; a name read after `reorderItem` would announce the item that swapped
  // into the slot. This case round-trips the patch the way the root does, which is what makes the
  // announced name able to be wrong at all.
  // The clicked witness for this claim moved to the primitive at issue 1512: the move-up and
  // move-down buttons this case used to click are the shared list's grip now, and
  // `sortable-list-mounted.test.js` reads the announced sentence out of the live region there,
  // naming the row that MOVED rather than the one that arrived. Retired here rather than
  // repointed, because the surface it acted on no longer exists.
  it('non-progressive: result rows expose no move buttons', async () => {
    const { target } = await mountProgressiveResults(
      [
        { id: 'res-1', componentId: 'cmp-herb', quantity: 1 },
        { id: 'res-2', componentId: 'cmp-water', quantity: 1 },
      ],
      { progressive: false }
    );
    assert.ok(
      target.querySelector('[data-recipe-result-move]') === null,
      'only progressive results are ordered, so only they get move controls'
    );
    editHarness.remount();
  });

  // ── Reorder-permission toggle card (issue 651) ────────────────────────────

  const reorderCard = (target) =>
    target.querySelector('[data-recipe-section="allow-player-result-reorder"]');

  it('progressive: the Results tab renders the reorder-permission card, on by default', async () => {
    const { target } = await mountProgressiveResults([
      { id: 'res-1', componentId: 'cmp-herb', quantity: 1 },
    ]);
    const card = reorderCard(target);
    assert.ok(card, 'the card renders through the wrapper');
    assert.ok(card.classList.contains('is-info'), 'it wears the info variant');
    assert.ok(card.classList.contains('is-on'), 'an unset recipe reads default-true');
    assert.equal(
      card
        .querySelector('[data-recipe-field="allowPlayerResultReorder"]')
        .getAttribute('aria-pressed'),
      'true'
    );
    editHarness.remount();
  });

  it('progressive: the reorder card leads, and the info strip sits directly above the list', async () => {
    // Issue 1522: an info strip precedes the cards it describes, so it follows the policy card.
    const { target } = await mountProgressiveResults([
      { id: 'res-1', componentId: 'cmp-herb', quantity: 1 },
    ]);
    const strip = target.querySelector('[data-recipe-info-strip]');
    const results = target.querySelector('[data-recipe-section="results"]');
    const card = reorderCard(target);
    assert.ok(strip && results && card);
    // …and it is the one place a progressive recipe says a stage offers no choice (issue 1773).
    assert.match(strip.textContent, /so no stage offers a choice of reward/);
    const saying = [...target.querySelectorAll('.manager-callout')].filter((callout) =>
      /choice of reward/.test(callout.textContent)
    );
    assert.equal(saying.length, 1, 'said once, never again per set');
    assert.ok(
      card.compareDocumentPosition(strip) & globalThis.window.Node.DOCUMENT_POSITION_FOLLOWING,
      'the info strip follows the reorder card'
    );
    assert.ok(
      strip.compareDocumentPosition(results) & globalThis.window.Node.DOCUMENT_POSITION_FOLLOWING,
      'the result sets follow the strip that explains their order'
    );
    editHarness.remount();
  });

  it('progressive: an authored FALSE renders the card off', async () => {
    // A `false` fixture is the only one that can fail.
    const { target } = await mountProgressiveResults(
      [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }],
      {
        props: {
          recipe: {
            ...RECIPE,
            complex: false,
            allowPlayerResultReorder: false,
            resultGroups: [
              {
                id: 'grp-1',
                name: '',
                results: [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }],
              },
            ],
          },
        },
      }
    );
    const card = reorderCard(target);
    assert.ok(card.classList.contains('is-off'), 'an authored false renders off');
    assert.equal(
      card
        .querySelector('[data-recipe-field="allowPlayerResultReorder"]')
        .getAttribute('aria-pressed'),
      'false'
    );
    editHarness.remount();
  });

  it('progressive: toggling the card stages allowPlayerResultReorder through onUpdateRecipe', async () => {
    // Mutation this catches: remove `onToggleAllowPlayerResultReorder` from the
    // wrapper's forward in its `activeTab === 'results'` block.
    const { target, patches } = await mountProgressiveResults([
      { id: 'res-1', componentId: 'cmp-herb', quantity: 1 },
    ]);
    reorderCard(target).querySelector('[data-recipe-field="allowPlayerResultReorder"]').click();
    await flushRender();
    assert.deepEqual(
      patches.at(-1),
      { allowPlayerResultReorder: false },
      'the wrapper stages the toggle through the draft'
    );
    editHarness.remount();
  });

  it('non-progressive: no reorder-permission card renders', async () => {
    const { target } = await mountProgressiveResults(
      [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }],
      { progressive: false }
    );
    assert.equal(reorderCard(target), null, 'only progressive recipes spend a roll down a list');
    editHarness.remount();
  });

  // `component.difficulty` is consumed by progressive recipes.
  it('progressive: renders a READ-ONLY DC and a separate Edit link to the component editor', async () => {
    const opened = [];
    const { target } = await mountProgressiveResults(
      [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }],
      {
        props: {
          componentOptions: [
            { id: 'cmp-herb', name: 'Mountain Herb', img: 'icons/herb.webp', difficulty: 12 },
          ],
          onOpenComponent: (id) => opened.push(id),
        },
      }
    );
    const dc = target.querySelector('[data-recipe-result-difficulty]');
    assert.ok(dc, 'the DC renders');
    assert.equal(dc.getAttribute('data-recipe-result-difficulty'), '12', 'it shows the value');
    assert.match(dc.textContent, /DC 12/, 'and reads it out as a DC, like the salvage stage row');
    // The DC is a read-only FACT: not a control at all, and carrying no editor.
    assert.equal(dc.tagName, 'SPAN', 'the DC is not a button');
    assert.ok(dc.querySelector('input') === null, 'the DC carries no editable control');
    // The micro-label is gone: the DC says what it is.
    assert.ok(
      target.querySelector('.manager-recipe-difficulty-label') === null,
      'no DIFFICULTY micro-label — the salvage row has none'
    );
    // Editing is a SEPARATE link, and it is the only route to the value.
    const edit = target.querySelector('[data-recipe-result-edit]');
    assert.ok(edit, 'a separate Edit link renders beside the DC');
    assert.equal(edit.getAttribute('data-recipe-result-edit'), 'cmp-herb');
    assert.match(edit.textContent, /Edit/, 'it reads as Edit');
    edit.click();
    assert.deepEqual(opened, ['cmp-herb'], 'it routes to the component that owns the difficulty');
    editHarness.remount();
  });

  it('progressive: a stage row answers the retired row’s hooks (issue 1516)', async () => {
    const { target } = await mountProgressiveResults([{ id: 'res-1', componentId: 'cmp-herb' }], {
      props: { componentOptions: [{ ...COMPONENT_OPTIONS[0], difficulty: 12 }] },
    });
    assert.deepEqual(
      missingCensusHooks(target.querySelector('[data-recipe-result-item]'), 'stage'),
      []
    );
    editHarness.remount();
  });

  it('progressive: a component with no authored difficulty reads as unset, not as zero', async () => {
    const { target } = await mountProgressiveResults(
      [{ id: 'res-1', componentId: 'cmp-water', quantity: 1 }],
      {
        props: {
          componentOptions: [{ id: 'cmp-water', name: 'Pure Water', img: 'icons/water.webp' }],
        },
      }
    );
    const dc = target.querySelector('[data-recipe-result-difficulty]');
    assert.equal(dc.getAttribute('data-recipe-result-difficulty'), '', 'no fabricated value');
    assert.match(dc.textContent, /No difficulty/, 'it says so rather than showing a 0');
    editHarness.remount();
  });

  // ── THE READ-ONLY COMPLICATION LIST (issues 1286, 2445) ─────────────────────────────

  const CRAFTING_COMPLICATION = Object.freeze({
    id: 'cx-1',
    name: 'The spring lets go',
    severity: 'severe',
    visibility: 'gmOnly',
    activities: { crafting: true },
    when: { stageMissed: true },
    effectRoll: { enabled: true, expr: '2d6' },
  });

  // One complication for crafting, one for salvage only. Both halves matter.
  const COMPLICATED_COMPONENT_OPTIONS = Object.freeze([
    Object.freeze({
      id: 'cmp-herb',
      name: 'Mountain Herb',
      img: 'icons/herb.webp',
      difficulty: 12,
      complications: [
        CRAFTING_COMPLICATION,
        {
          id: 'cx-2',
          name: 'Metal fatigue',
          severity: 'minor',
          visibility: 'visible',
          activities: { salvage: true },
          when: { stagePartial: true },
        },
      ],
    }),
    Object.freeze({ id: 'cmp-water', name: 'Pure Water', img: 'icons/water.webp' }),
  ]);

  const stageStrips = (target) => [...target.querySelectorAll('[data-stage-complications]')];

  // RED: the nested list replaces the band, and its rows draw no severity tile (issue 2445).
  it('RED 1286: a progressive stage whose component authors crafting complications nests a list', async () => {
    const { target } = await mountProgressiveResults(
      [
        { id: 'res-1', componentId: 'cmp-herb', quantity: 1 },
        { id: 'res-2', componentId: 'cmp-water', quantity: 1 },
      ],
      { props: { componentOptions: COMPLICATED_COMPONENT_OPTIONS } }
    );
    const found = stageStrips(target);
    assert.equal(found.length, 1, 'only the stage whose component authors one gets a list');
    assert.equal(found[0].getAttribute('data-stage-complications'), 'cmp-herb');
    assert.ok(found[0].matches('ul.fabricate-sortable-list'), 'a list of the shared list’s rows');
    assert.equal(found[0].getAttribute('aria-label'), '1 complication on Mountain Herb');
    assert.ok(!found[0].querySelector('.fab-complication-severity'), 'and no severity tile');

    const rows = [...found[0].querySelectorAll('[data-stage-complication]')];
    assert.deepEqual(
      rows.map((row) => row.getAttribute('data-stage-complication')),
      ['cx-1'],
      'a complication authored for salvage alone says nothing about a recipe stage, and ' +
        'listing it would tell the GM this result carries a consequence it does not'
    );
    assert.match(rows[0].textContent, /The spring lets go/, 'the row names it');
    assert.match(rows[0].textContent, /When the award is missed/, 'and states when it fires');
    assert.match(rows[0].textContent, /rolls 2d6/, 'and what it does');
    // The severity WORD, as the chip alone (issue 2445).
    assert.match(rows[0].textContent, /Severe/, 'the severity is named, not only tinted');
    editHarness.remount();
  });

  // RED 2446: each hop from the editor to the stage list carries the system's two vocabularies.
  it('RED 2446: a stage complication’s sentence names its macro and its check trigger', async () => {
    const named = {
      ...CRAFTING_COMPLICATION,
      when: { checkTrigger: 'trig-snap' },
      macroUuid: 'Macro.burst',
    };
    const { target } = await mountProgressiveResults(
      [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }],
      {
        props: {
          componentOptions: [{ ...COMPLICATED_COMPONENT_OPTIONS[0], complications: [named] }],
          macroOptions: [{ uuid: 'Macro.burst', name: 'Shrapnel Burst' }],
          complicationTriggerOptions: [
            { id: 'trig-snap', label: 'the spring snaps', activity: 'crafting' },
          ],
        },
      }
    );
    const sentence = stageStrips(target)[0]
      .querySelector('.fab-complication-row-body')
      .getAttribute('title');
    assert.match(sentence, /the spring snaps fires/, 'the trigger is named, not "a check trigger"');
    assert.match(sentence, /runs Shrapnel Burst/, 'the macro is named, not "runs a macro"');
    editHarness.remount();
  });

  it('names a crafting trigger by its own label when a salvage trigger shares its id', async () => {
    const named = { ...CRAFTING_COMPLICATION, when: { checkTrigger: 'trig-snap' } };
    const { target } = await mountProgressiveResults(
      [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }],
      {
        props: {
          componentOptions: [{ ...COMPLICATED_COMPONENT_OPTIONS[0], complications: [named] }],
          complicationTriggerOptions: [
            { id: 'trig-snap', label: 'the spring snaps', activity: 'crafting' },
            { id: 'trig-snap', label: 'the salvage jams', activity: 'salvage' },
          ],
        },
      }
    );
    const sentence = stageStrips(target)[0]
      .querySelector('.fab-complication-row-body')
      .getAttribute('title');
    assert.match(sentence, /the spring snaps fires/, 'the crafting trigger keeps its own label');
    assert.ok(!/salvage jams/.test(sentence), 'a salvage trigger does not overwrite it');
    editHarness.remount();
  });

  // GUARD: red when the list is rendered in the `row` snippet beside the PickerRow, not in `body`.
  it('GUARD 1286: the nested list sits in the row BODY — the grip and the ordinal ride the stage line', async () => {
    // The stage row is a column whose line carries the grip, the ordinal and the padding, and
    // whose body holds the read-only complication list (issue 2445).
    const { target } = await mountProgressiveResults(
      [
        { id: 'res-1', componentId: 'cmp-herb', quantity: 1 },
        { id: 'res-2', componentId: 'cmp-water', quantity: 1 },
      ],
      { props: { componentOptions: COMPLICATED_COMPONENT_OPTIONS } }
    );
    const banded = target.querySelector('[data-recipe-result-row]:has([data-stage-complications])');
    assert.ok(Boolean(banded), 'the herb stage draws a list');

    // The line is the shared list's as of issue 1512, and so is the body the list renders into.
    const line = banded.querySelector('.fabricate-sortable-list-line');
    assert.ok(Boolean(line), 'the row has a line of its own for the list to sit beneath');
    assert.ok(line.querySelector('[data-sortable-grip]'), 'the grip rides that line');
    assert.ok(line.querySelector('.fabricate-sortable-list-ordinal'), 'so does the ordinal');
    assert.ok(
      !line.querySelector('[data-stage-complications]'),
      'the list is a sibling of the line, not part of it'
    );
    assert.equal(
      banded.querySelector('[data-stage-complications]').closest('.fabricate-sortable-list-body')
        .parentElement,
      line.parentElement,
      'the list sits in the row`s BODY, the line`s own sibling'
    );

    const plain = [...target.querySelectorAll('[data-recipe-result-row]')].find(
      (row) => !row.querySelector('[data-stage-complications]')
    );
    assert.ok(plain.querySelector('[data-sortable-grip]'), 'an unbanded row still grips');
    editHarness.remount();
  });

  // GUARD: red when `.fabricate-sortable-list-row` loses its `overflow: hidden`.
  it('GUARD 1286: the stage row clips itself and puts its padding on its line, beside its body', () => {
    // Stated in the sheet, not measurable from the mounted markup. The two `:has()` rules this read
    // are retired: the shared list's row is already a column that clips itself (issue 1512).
    const sheet = readStylesheet();
    const rowStart = sheet.indexOf('.fabricate-sortable-list-row {');
    assert.notEqual(rowStart, -1, 'the ordered row is still declared');
    const row = sheet.slice(rowStart, sheet.indexOf('}', rowStart));
    assert.match(row, /flex-direction:\s*column/u, 'the row is a column, so the body is a sibling');
    assert.match(row, /overflow:\s*hidden/u, 'so nothing in the body squares off the row radius');

    const lineStart = sheet.indexOf('.fabricate-sortable-list-line {');
    assert.notEqual(lineStart, -1, 'and the line is declared');
    assert.match(
      sheet.slice(lineStart, sheet.indexOf('}', lineStart)),
      /padding:\s*var\(--fab-space-3\)/u,
      'the LINE carries the row`s padding'
    );
  });

  // GUARD: red when fed the player forecast projection.
  it('GUARD 1286: the list is fed the UNREDACTED authored list, so a gmOnly complication still shows', async () => {
    // The trap: feeding the list `forecastComplications`.
    const { target } = await mountProgressiveResults(
      [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }],
      { props: { componentOptions: COMPLICATED_COMPONENT_OPTIONS } }
    );
    const row = stageStrips(target)[0].querySelector('[data-stage-complication="cx-1"]');
    assert.ok(row, 'the gmOnly complication renders on the GM list');
    editHarness.remount();
  });

  // GUARD: red when the nested list is left reorderable (its grip and rocker are buttons).
  it('GUARD 1286: the list edits nothing — the row is still the only route to the component', async () => {
    const { target } = await mountProgressiveResults(
      [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }],
      { props: { componentOptions: COMPLICATED_COMPONENT_OPTIONS } }
    );
    const strip = stageStrips(target)[0];
    assert.ok(
      !strip.querySelector('input, select, textarea, button'),
      'no control at all: editing here would either write across an aggregate boundary or ' +
        'make "Save recipe" persist a Component change — the same ruling the DC badge takes'
    );
    // The row's existing Edit link already targets the component that owns the list.
    const edit = target.querySelector('[data-recipe-result-edit]');
    assert.equal(edit.getAttribute('data-recipe-result-edit'), 'cmp-herb');
    editHarness.remount();
  });

  it('RED 1286: the stage row Edit names complications as well as difficulty', async () => {
    const restoreI18n = installLangBackedI18n(repoRoot);
    try {
      const { target } = await mountProgressiveResults(
        [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }],
        { props: { componentOptions: COMPLICATED_COMPONENT_OPTIONS } }
      );
      const edit = target.querySelector('[data-recipe-result-edit]');
      assert.equal(
        edit.getAttribute('aria-label'),
        'Edit difficulty and complications on the component — Mountain Herb'
      );
      assert.equal(
        edit.getAttribute('title'),
        'Edit difficulty and complications on the component'
      );
    } finally {
      restoreI18n();
      editHarness.remount();
    }
  });

  // GUARD: red when the row's has-band is decided from the unfiltered list.
  it('GUARD 1286: a stage whose component authors only salvage complications draws no body', async () => {
    const [herb, water] = COMPLICATED_COMPONENT_OPTIONS;
    const { target } = await mountProgressiveResults(
      [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }],
      { props: { componentOptions: [{ ...herb, complications: [herb.complications[1]] }, water] } }
    );
    const row = target.querySelector('[data-recipe-result-row]');
    assert.equal(stageStrips(target).length, 0, 'no list');
    assert.ok(!row.querySelector('.fab-kicker'), 'no Complications kicker');
    assert.ok(!row.classList.contains('has-band'), 'and no has-band, so the body is hidden');
    editHarness.remount();
  });

  it('1286: a row with no strip draws an empty body rather than a second anatomy', async () => {
    // The `display: contents` wrapper this asserted is retired with the hand-rolled row (issue
    // 1512): the list renders one anatomy per row and an unbanded stage renders nothing into it.
    const { target } = await mountProgressiveResults(
      [{ id: 'res-1', componentId: 'cmp-water', quantity: 1 }],
      { props: { componentOptions: COMPLICATED_COMPONENT_OPTIONS } }
    );
    assert.equal(stageStrips(target).length, 0, 'no strip for a component authoring none');
    const row = target.querySelector('[data-recipe-result-row]');
    const body = row.querySelector('.fabricate-sortable-list-body');
    assert.ok(Boolean(body), 'the body is always present, so there is ONE row anatomy');
    assert.equal(
      body.textContent.trim(),
      '',
      'and it draws nothing until there is something to draw'
    );
    assert.ok(
      !target.querySelector('.manager-recipe-stage-complications-wrap'),
      'and the `display: contents` wrapper that bought the old shape by hand is gone'
    );
    editHarness.remount();
  });

  it('1286: no strip outside progressive mode — a complication has no stage to fire from', async () => {
    const { target } = await mountProgressiveResults(
      [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }],
      { progressive: false, props: { componentOptions: COMPLICATED_COMPONENT_OPTIONS } }
    );
    assert.equal(stageStrips(target).length, 0);
    editHarness.remount();
  });

  it('non-progressive: result rows show no difficulty badge', async () => {
    const { target } = await mountProgressiveResults(
      [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }],
      {
        progressive: false,
        props: {
          componentOptions: [
            { id: 'cmp-herb', name: 'Mountain Herb', img: 'icons/herb.webp', difficulty: 12 },
          ],
        },
      }
    );
    assert.ok(
      target.querySelector('[data-recipe-result-difficulty]') === null,
      'difficulty only participates in progressive resolution'
    );
    editHarness.remount();
  });

  it('opens the recipe-level tools popover on the Tools tab, lists the library, and adds a chosen tool', async () => {
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        toolsLibrary: TOOLS_LIBRARY,
        onUpdateRecipe: (patch) => patches.push(patch),
      })
    );
    clickTab(target, 'tools');
    await flushRender();
    const trigger = target.querySelector(
      '[data-recipe-section="tools"] .manager-recipe-tools-trigger'
    );
    assert.ok(trigger, 'tools picker trigger renders on the Tools tab');
    trigger.click();
    await flushRender();
    const options = [...target.querySelectorAll('.manager-travel-option')];
    assert.equal(options.length, 2, 'the popover lists both library tools');
    options.find((option) => /Hammer/.test(option.textContent)).click();
    await flushRender();
    assert.equal(patches.length, 1, 'choosing a tool patches the recipe');
    assert.deepEqual(
      patches[0].toolIds,
      ['tool-hammer'],
      'the chosen tool id is appended to toolIds'
    );
    editHarness.remount();
  });

  it('renders a selected recipe-level tool as a removable row that calls onUpdateRecipe', async () => {
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, toolIds: ['tool-hammer'] },
        toolsLibrary: TOOLS_LIBRARY,
        onUpdateRecipe: (patch) => patches.push(patch),
      })
    );
    clickTab(target, 'tools');
    await flushRender();
    const row = target.querySelector('[data-recipe-tool-id="tool-hammer"]');
    assert.ok(row, 'a row renders for the selected tool');
    assert.match(row.textContent, /Hammer/, 'the row shows the resolved tool label');
    row.querySelector('[data-recipe-remove="tool"]').click();
    assert.equal(patches.length, 1, 'removing fires onUpdateRecipe');
    assert.deepEqual(patches[0].toolIds, [], 'the removed tool id is filtered out');
    editHarness.remount();
  });

  it('falls back to the component name (never a raw id) for an unlabelled tool row', async () => {
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, toolIds: ['tool-blank', 'tool-orphan'] },
        // tool-blank has no label but a resolved componentName.
        toolsLibrary: [
          { id: 'tool-blank', label: '', componentId: 'cmp-tongs', componentName: 'Iron Tongs' },
          { id: 'tool-orphan', label: '', componentId: 'cmp-missing', componentName: '' },
        ],
      })
    );
    clickTab(target, 'tools');
    await flushRender();

    const blankRow = target.querySelector('[data-recipe-tool-id="tool-blank"]');
    assert.ok(blankRow, 'a row renders for the unlabelled tool');
    assert.match(
      blankRow.textContent,
      /Iron Tongs/,
      'unlabelled tool falls back to the component name'
    );
    assert.equal(
      blankRow.textContent.includes('tool-blank') || blankRow.textContent.includes('cmp-tongs'),
      false,
      'an unlabelled tool never shows its tool id or component id'
    );

    const orphanRow = target.querySelector('[data-recipe-tool-id="tool-orphan"]');
    assert.match(
      orphanRow.textContent,
      /Unnamed tool/,
      'a tool with no label or component name shows a placeholder'
    );
    assert.equal(
      orphanRow.textContent.includes('tool-orphan') ||
        orphanRow.textContent.includes('cmp-missing'),
      false,
      'an orphaned tool never shows a raw id'
    );
    editHarness.remount();
  });

  // Issue 976. `RecipeToolsSection` resolved a tool's identity ONLY through its linked
  // managed component, so a first-class item-sourced tool (`componentId: null`, identity
  // in the `name`/`img` snapshot) rendered "Unnamed tool" and the item-bag sentinel in
  // BOTH the added row and the add-a-tool picker. The library entries are flattened
  // exactly as `CraftingSystemManagerRoot.recipeToolsLibrary` flattens them, so the
  // fixture is the real wire shape rather than a hand-tuned one.
  const precedenceLibrary = TOOL_DISPLAY_PRECEDENCE_CASES.map((testCase) =>
    flattenToolForRecipeLibrary(testCase.tool)
  );

  it('resolves every tool-display precedence case in the selected-tool rows', async () => {
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, toolIds: precedenceLibrary.map((tool) => tool.id) },
        toolsLibrary: precedenceLibrary,
      })
    );
    clickTab(target, 'tools');
    await flushRender();

    for (const testCase of TOOL_DISPLAY_PRECEDENCE_CASES) {
      const row = target.querySelector(`[data-recipe-tool-id="${testCase.tool.id}"]`);
      assert.ok(row, `${testCase.id}: a row renders`);
      assert.equal(
        row.querySelector('.manager-recipe-tool-name').textContent.trim(),
        testCase.expectedName === null ? 'Unnamed tool' : testCase.expectedName,
        `${testCase.id}: ${testCase.summary}`
      );
      assert.equal(
        row.querySelector('img').getAttribute('src'),
        testCase.expectedImg,
        `${testCase.id}: the row renders the expected image`
      );
    }
    editHarness.remount();
  });

  it('resolves every tool-display precedence case in the add-a-tool picker', async () => {
    // The reporter saw the placeholders "when adding them to recipes".
    const target = await editHarness.mount(
      identityProps({ recipe: { ...RECIPE, toolIds: [] }, toolsLibrary: precedenceLibrary })
    );
    clickTab(target, 'tools');
    await flushRender();
    target.querySelector('[data-recipe-section="tools"] .manager-recipe-tools-trigger').click();
    await flushRender();

    const options = [...target.querySelectorAll('.manager-travel-option')];
    assert.equal(
      options.length,
      precedenceLibrary.length,
      'the popover lists every unattached library tool'
    );
    for (const testCase of TOOL_DISPLAY_PRECEDENCE_CASES) {
      const expectedName = testCase.expectedName === null ? 'Unnamed tool' : testCase.expectedName;
      const option = options.find((node) => node.textContent.includes(expectedName));
      assert.ok(option, `${testCase.id}: the picker option shows "${expectedName}"`);
      assert.equal(
        option.querySelector('img')?.getAttribute('src'),
        testCase.expectedImg,
        `${testCase.id}: the picker option renders the expected image`
      );
    }
    editHarness.remount();
  });

  it('renders per-step ingredient groupings in a collapsible step accordion for a multi-step recipe', async () => {
    const target = await editHarness.mount(
      identityProps({
        recipe: {
          ...RECIPE,
          steps: [
            { id: 'sa', name: 'Forge' },
            { id: 'sb', name: 'Quench' },
          ],
        },
        multiStepEnabled: true,
      })
    );
    clickTab(target, 'ingredients');
    await flushRender();
    // One accordion row per step, collapsed by default (no section until expanded).
    assert.ok(
      target.querySelector('[data-recipe-step-id="sa"]'),
      'an accordion row renders per step'
    );
    assert.ok(
      target.querySelector('[data-recipe-step-id="sb"]'),
      'second step accordion row renders'
    );
    const collapsedSection = target.querySelector('[data-recipe-section="step-sa-ingredients"]');
    assert.ok(Boolean(collapsedSection), 'the collapsed body is retained rather than unmounted');
    assert.ok(
      collapsedSection.closest('.fabricate-sortable-list-body').hasAttribute('hidden'),
      'and a collapsed step shows no ingredients section'
    );
    target.querySelector('[data-sortable-disclosure="sa"]').click();
    await flushRender();
    assert.ok(
      target.querySelector('[data-recipe-section="step-sa-ingredients"]'),
      'expanding a step reveals its ingredients section (prefixed by step id)'
    );
    editHarness.remount();
  });

  it('routes a per-step ingredient add through onUpdateStep for a multi-step recipe', async () => {
    const updates = [];
    const target = await editHarness.mount(
      identityProps({
        canAddSet: true,
        recipe: {
          ...RECIPE,
          steps: [{ id: 'sa', name: 'Forge', ingredientSets: [{ id: 'pre' }] }],
        },
        onUpdateStep: (id, patch) => updates.push([id, patch]),
      })
    );
    clickTab(target, 'ingredients');
    await flushRender();
    target.querySelector('[data-sortable-disclosure="sa"]').click();
    await flushRender();
    target
      .querySelector(
        '[data-recipe-section="step-sa-ingredients"] [data-recipe-add="ingredient-set"]'
      )
      .click();
    assert.equal(updates.length, 1, 'onUpdateStep invoked once');
    assert.equal(updates[0][0], 'sa', 'patches the right step');
    assert.equal(
      updates[0][1].ingredientSets.length,
      2,
      'the step ingredient set array grew by one'
    );
    editHarness.remount();
  });

  it('renders a populated set as component + tag requirements, with images, no OR separator, and no group-name/match toggle', async () => {
    // Two sets, so this set renders with chrome (a Set-N box + editable name). A single
    // set would render chromeless (issue 643); the requirement rendering under test is
    // identical either way, so a multi-set recipe keeps the name-field coverage too.
    const target = await editHarness.mount(
      identityProps({
        canAddSet: true,
        recipe: {
          ...RECIPE,
          ingredientSets: [POPULATED_SET, { id: 'set-2', name: '', ingredientGroups: [] }],
        },
        componentOptions: COMPONENT_OPTIONS,
        essenceOptions: ESSENCE_OPTIONS,
        itemTags: ITEM_TAGS,
      })
    );
    clickTab(target, 'ingredients');
    await flushRender();
    const set = target.querySelector('[data-recipe-set-id="set-1"]');
    assert.ok(set, 'the set card renders');
    assert.equal(
      set.querySelector('[data-recipe-set-field="name"]').value,
      'Primary',
      'set name is editable and populated'
    );
    // The group-name field and the per-row match toggle are both gone.
    assert.ok(
      set.querySelector('[data-recipe-group-field="name"]') === null,
      'no group-name field on a requirement'
    );
    assert.ok(
      set.querySelector('[data-recipe-option-match]') === null,
      'no Component|Tags match toggle on an option'
    );

    // First requirement: a component requirement with two alternatives.
    const componentReq = set.querySelector('[data-recipe-group-id="grp-1"]');
    assert.ok(componentReq, 'the component requirement renders');
    const options = componentReq.querySelectorAll('[data-recipe-option]');
    assert.equal(options.length, 2, 'both component alternatives render');
    assert.ok(
      [
        ...componentReq.querySelector('.manager-recipe-ingredient-requirement-options').children,
      ].every((child) => child.hasAttribute('data-recipe-option')),
      'the alternatives sit in their box with nothing between them'
    );
    assert.match(
      options[0].textContent,
      /Mountain Herb/,
      'first alternative resolves the component name on the trigger'
    );
    // The component image renders on the CHOSEN CHIP (issue 1373, maintainer round 5).
    const herbImg = options[0].querySelector(':scope .manager-recipe-option-plate > img');
    assert.ok(herbImg, 'the component alternative shows an image');
    assert.equal(
      herbImg.getAttribute('src'),
      'icons/herb.webp',
      'the image src is the resolved component img'
    );
    assert.equal(
      options[0].querySelector('[data-recipe-option-quantity]').value,
      '2',
      'component alternative quantity shown'
    );
    assert.match(
      options[1].textContent,
      /Pure Water/,
      'second alternative resolves its component name'
    );

    // Second requirement: a tag requirement with a chip and any/all toggle.
    const tagReq = set.querySelector('[data-recipe-group-id="grp-2"]');
    assert.ok(tagReq, 'the tag requirement renders');
    assert.ok(tagReq.querySelector('[data-recipe-tag="liquid"]'), 'the tag chip renders');
    // The tag-match control is a SegmentedControl (issue 975).
    assert.ok(
      tagReq.querySelector('[data-recipe-tag-match="any"]').classList.contains('is-active'),
      'tag match defaults to Any'
    );
    assert.equal(
      tagReq.querySelector('[data-recipe-tag-match="any"] input[type="radio"]').checked,
      true,
      'and its radio is the checked one'
    );

    // §B7: the invented "AND" hairline dividers between requirements are gone.
    assert.equal(
      set.querySelectorAll('.manager-recipe-ingredient-and-separator').length,
      0,
      'no AND divider is rendered between AND’d requirements'
    );

    // NO `REQUIRED` PILL, ON ANY ROW (issue 1373, maintainer round 6). The word appears ZERO
    // times in the design's 6,236 lines — `proto:2466` and `proto:3008` head a "Required for"
    // BACK-REFERENCE panel, which is a different question entirely (what needs this essence),
    // and nothing draws a per-row badge. It is redundant as well as absent: a choice group
    // says OR in its own `ANY ONE OF` pill, so every row OUTSIDE one is required by position,
    // and the tab's own intro sentence already states the AND.
    assert.equal(
      set.querySelectorAll('[data-recipe-req-tag="required"]').length,
      0,
      'no requirement row emits a REQUIRED pill'
    );
    assert.doesNotMatch(
      set.textContent,
      /REQUIRED/i,
      'and the word is not rendered by some other element either'
    );

    // The essence requirement renders as a first-class essence OPTION row (issue 649),
    // its amount edited by the SAME end-of-row Stepper every other row type uses (676).
    const essenceReq = set.querySelector('[data-recipe-group-id="grp-3"]');
    assert.ok(essenceReq, 'the essence requirement renders as an ingredient group');
    const essenceAmount = essenceReq.querySelector('[data-recipe-essence-amount]');
    assert.equal(essenceAmount.value, '3', 'essence amount shown on the option');
    // The amount is a Stepper, in the trailing control cluster.
    assert.ok(
      essenceAmount.closest('.fab-stepper'),
      'the essence amount is the shared Stepper, not a bare input'
    );
    assert.ok(
      essenceAmount.closest('.manager-recipe-option-controls'),
      'the essence stepper sits in the row’s trailing control cluster'
    );
    // Still no `data-recipe-option-quantity`.
    assert.ok(
      essenceReq.querySelector('[data-recipe-option-quantity]') === null,
      'an essence option edits match.amount, not option.quantity'
    );
    // §676: the ESSENCE pill and the "met by any components carrying this essence"
    // sub-line are gone — the flask lead chip already says what the row is.
    assert.ok(
      essenceReq.querySelector('[data-recipe-req-tag="essence"]') === null,
      'the redundant ESSENCE pill is gone'
    );
    assert.ok(
      essenceReq.querySelector('[data-recipe-essence-subline]') === null,
      'the over-explaining met-by sub-line is gone'
    );
    editHarness.remount();
  });

  it('draws one Ingredient adder whose menu, headed "Add an ingredient", offers the row’s kinds', async () => {
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      {
        props: {
          componentOptions: COMPONENT_OPTIONS,
          itemTags: ITEM_TAGS,
          currencyUnits: CURRENCY_UNITS,
          essenceOptions: ESSENCE_OPTIONS,
        },
      }
    );
    const foot = target.querySelector('[data-recipe-set-id="set-1"] .fabricate-set-card-adder');
    const buttons = [...foot.querySelectorAll('button')];
    assert.deepEqual(
      buttons.map((button) => button.getAttribute('data-recipe-add')),
      ['ingredient'],
      'one adder'
    );
    const [adder] = buttons;
    assert.equal(adder.textContent.trim(), 'Ingredient');
    assert.equal(adder.getAttribute('aria-label'), 'Add an ingredient');
    assert.equal(adder.getAttribute('aria-haspopup'), 'menu');
    assert.ok(adder.classList.contains('is-dashed'), 'the adder is dashed');
    assert.ok(!/\bis-size-/.test(adder.className), 'at the manager button’s 34, not a group’s 28');

    await openKindMenu(target, adder);
    assert.equal(
      document
        .querySelector('.manager-recipe-ingredient-menu .manager-action-menu-heading')
        ?.textContent.trim(),
      'Add an ingredient'
    );
    const fromSet = menuHooks(INGREDIENT_MENU_ITEMS);
    await openOrMenu(target, 'grp-1');
    assert.deepEqual(
      fromSet,
      ['ingredient-component', 'ingredient-tag', 'ingredient-essence', 'ingredient-currency'],
      'the set adder offers the subset in the kind order'
    );
    assert.deepEqual(
      fromSet.map((hook) => hook.replace('ingredient-', '')),
      menuHooks().map((hook) => hook.replace('alternative-', '')),
      'the subset the row’s "or..." offers'
    );
    editHarness.remount();
  });

  it('choosing a kind from the set adder appends it and focuses its name field', async () => {
    const NAME_FIELD = {
      component: '[data-recipe-option-search]',
      tag: '[data-recipe-add-tag]',
      essence: '[data-recipe-option-search]',
      currency: '[data-recipe-option-search]',
    };
    for (const [tone, field] of Object.entries(NAME_FIELD)) {
      const { target, patches } = await mountSingleGroup(
        [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
        {
          props: {
            componentOptions: COMPONENT_OPTIONS,
            itemTags: ITEM_TAGS,
            currencyUnits: CURRENCY_UNITS,
            essenceOptions: ESSENCE_OPTIONS,
          },
          controlled: true,
        }
      );
      try {
        await addRequirement(target, tone);
        await tick();
        await settle();
        assert.equal(patches.length, 1, `${tone}: one write`);
        const groups = patches[0].ingredientSets[0].ingredientGroups;
        assert.equal(groups.length, 2, `${tone}: a requirement is appended`);
        assert.equal(groups[1].options.length, 1, `${tone}: holding one option`);
        const type = tone === 'tag' ? 'tags' : tone;
        assert.equal(groups[1].options[0].match.type, type, `${tone}: of the chosen kind`);
        const added = target.querySelectorAll(
          '[data-recipe-set-id="set-1"] [data-recipe-group]'
        )[1];
        const expected = added?.querySelector(field);
        assert.ok(Boolean(expected), `${tone}: the new row draws ${field}`);
        assert.ok(document.activeElement === expected, `${tone}: focus lands on its name field`);
      } finally {
        editHarness.remount();
      }
    }
  });

  it('an empty set adds a tag requirement from its Ingredient adder, focusing its + Tag', async () => {
    const { target, patches } = await mountIngredientGroups([], {
      set: { name: 'Primary' },
      props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS },
      controlled: true,
    });
    await openKindMenu(target, '[data-recipe-set-id="set-1"] [data-recipe-add="ingredient"]');
    assert.equal(patches.length, 0, 'opening the menu writes nothing');
    document
      .querySelector('.manager-recipe-ingredient-menu [data-recipe-add="ingredient-tag"]')
      .click();
    await tick();
    await settle();
    assert.equal(patches.length, 1, 'exactly one write');
    const groups = patches[0].ingredientSets[0].ingredientGroups;
    assert.equal(groups.length, 1, 'carrying one requirement');
    assert.deepEqual(groups[0].options, [
      { quantity: 1, match: { type: 'tags', tags: [], tagMatch: 'any' } },
    ]);
    const addTag = target.querySelector('[data-recipe-set-id="set-1"] [data-recipe-add-tag]');
    assert.ok(Boolean(addTag), 'the new row draws its + Tag');
    assert.ok(document.activeElement === addTag, 'and focus lands on it');
    editHarness.remount();
  });

  it('a refused Ingredient write never moves focus onto a requirement added later', async () => {
    const herb = {
      id: 'grp-1',
      options: [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
    };
    const { target, patches } = await mountIngredientGroups([herb], {
      set: { name: 'Primary' },
      props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS },
    });
    await addRequirement(target, 'tag');
    await tick();
    await settle();
    assert.equal(patches.length, 1, 'the adder asks once, and the parent refuses');
    const resting = document.activeElement;
    const tagged = { quantity: 1, match: { type: 'tags', tags: ['herbal'], tagMatch: 'any' } };
    await editHarness.setProps({
      recipe: {
        ...RECIPE,
        ingredientSets: [
          {
            id: 'set-1',
            name: 'Primary',
            ingredientGroups: [herb, { id: 'grp-2', options: [tagged] }],
          },
        ],
      },
    });
    await tick();
    await settle();
    const later = target.querySelector(
      ':scope [data-recipe-group-id="grp-2"] [data-recipe-add-tag]'
    );
    assert.ok(Boolean(later), 'an unrelated update grows the set by a tag requirement');
    assert.ok(document.activeElement === resting, 'and focus stays where the refusal left it');
    editHarness.remount();
  });

  // REWRITTEN at issue 1373's maintainer round 5.
  it('appends a requirement carrying an eager id and a quantity of 1', async () => {
    const { target, patches } = await mountIngredientGroups([], {
      set: { name: 'Primary' },
      props: { componentOptions: COMPONENT_OPTIONS },
    });
    await addRequirement(target, 'component');
    assert.equal(patches.length, 1, 'the adder patches the recipe');
    const groups = patches[0].ingredientSets[0].ingredientGroups;
    assert.equal(groups.length, 1, 'a requirement is appended to the set');
    assert.ok(groups[0].id, 'the appended requirement carries an eager id');
    assert.equal(groups[0].options[0].quantity, 1, 'the alternative defaults to quantity 1');
    editHarness.remount();
  });

  it('appends a tag requirement (empty tags option, id-less) via the Ingredient adder', async () => {
    const { target, patches } = await mountIngredientGroups([], {
      set: { name: 'Primary' },
      props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS },
    });
    await addRequirement(target, 'tag');
    assert.equal(patches.length, 1, 'onUpdateRecipe invoked once');
    const groups = patches[0].ingredientSets[0].ingredientGroups;
    assert.equal(groups.length, 1, 'a tag requirement is appended');
    assert.ok(groups[0].id, 'the appended requirement carries an eager id');
    assert.deepEqual(
      groups[0].options[0].match,
      { type: 'tags', tags: [], tagMatch: 'any' },
      'the tag requirement starts with an empty tags match'
    );
    editHarness.remount();
  });

  it('appends a component alternative via the "or..." Accept-instead popover', async () => {
    const { target, patches } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      { props: { componentOptions: COMPONENT_OPTIONS } }
    );
    await pickOrOption(target, 'grp-1', 'alternative-component');
    assert.equal(patches.length, 1, 'choosing an alternative kind patches the recipe');
    const options = patches[0].ingredientSets[0].ingredientGroups[0].options;
    assert.equal(options.length, 2, 'the alternative list grew by one');
    assert.deepEqual(
      options[1].match,
      { type: 'component', componentId: null },
      'the new alternative is an EMPTY component match for the row picker to fill'
    );
    assert.equal(options[1].quantity, 1, 'it defaults to quantity 1');
    editHarness.remount();
  });

  // REWRITTEN at issue 1373's maintainer round 5.
  it('appends a second requirement rather than touching the one the set already holds', async () => {
    const { target, patches } = await mountSingleGroup(
      [{ quantity: 2, match: { type: 'component', componentId: 'cmp-herb' } }],
      { set: { name: 'Primary' }, props: { componentOptions: COMPONENT_OPTIONS } }
    );
    await addRequirement(target, 'component');
    assert.equal(patches.length, 1, 'the adder patches the recipe');
    const groups = patches[0].ingredientSets[0].ingredientGroups;
    assert.equal(groups.length, 2, 'a second, empty requirement is appended');
    assert.deepEqual(
      groups[0].options[0],
      { quantity: 2, match: { type: 'component', componentId: 'cmp-herb' } },
      'and the requirement the set already held is untouched'
    );
    editHarness.remount();
  });

  it('leaves an existing alternative untouched when a new one is appended', async () => {
    // The old row-end add was itself a component PICKER.
    const { target, patches } = await mountSingleGroup(
      [{ quantity: 2, match: { type: 'component', componentId: 'cmp-herb' } }],
      { props: { componentOptions: COMPONENT_OPTIONS } }
    );
    await pickOrOption(target, 'grp-1', 'alternative-component');
    const options = patches[0].ingredientSets[0].ingredientGroups[0].options;
    assert.equal(options.length, 2, 'the existing alternative is kept and a new one appended');
    assert.deepEqual(
      options[0],
      { quantity: 2, match: { type: 'component', componentId: 'cmp-herb' } },
      'the existing alternative is untouched'
    );
    editHarness.remount();
  });

  it('appends a tag alternative via the "or..." Accept-instead popover', async () => {
    const { target, patches } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      { props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS } }
    );
    await pickOrOption(target, 'grp-1', 'alternative-tag');
    assert.equal(patches.length, 1, 'adding a tag alternative patches the recipe');
    const options = patches[0].ingredientSets[0].ingredientGroups[0].options;
    assert.equal(options.length, 2, 'the alternative list grew by one');
    assert.deepEqual(
      options[1].match,
      { type: 'tags', tags: [], tagMatch: 'any' },
      'the new alternative is an empty tags match'
    );
    editHarness.remount();
  });

  it('mixes component and tag alternatives in one requirement, rendering the box with no separator', async () => {
    const { target, patches } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      { props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS } }
    );
    // Starting from a one-component requirement, add a tag alternative from "or...".
    await pickOrOption(target, 'grp-1', 'alternative-tag');
    const options = patches.at(-1).ingredientSets[0].ingredientGroups[0].options;
    assert.equal(options.length, 2, 'the requirement now holds two alternatives');
    const matchTypes = options.map((option) => option.match.type).sort();
    assert.deepEqual(
      matchTypes,
      ['component', 'tags'],
      'the requirement mixes a component and a tags match'
    );

    // The in-component state re-renders to two alternatives once we feed the
    // patch back in (the parent owns recipe state in production); render a
    // pre-mixed requirement directly to assert the box.
    const { target: mixed } = await mountSingleGroup(
      [
        { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } },
        { quantity: 1, match: { type: 'tags', tags: [], tagMatch: 'any' } },
      ],
      { props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS } }
    );
    const req = mixed.querySelector('[data-recipe-group-id="grp-1"]');
    assert.ok(
      req.classList.contains('has-alternatives'),
      'a 2-alternative requirement renders the box'
    );
    assert.ok(
      [...req.querySelector('.manager-recipe-ingredient-requirement-options').children].every(
        (child) => child.hasAttribute('data-recipe-option')
      ),
      'nothing renders between the alternatives'
    );
    const optionRows = req.querySelectorAll('[data-recipe-option]');
    assert.ok(
      optionRows[0].querySelector('[data-recipe-option-chosen]'),
      'the first alternative is a named component row'
    );
    assert.ok(
      optionRows[1].querySelector('[data-recipe-tag-match="any"]'),
      'the second alternative is a tag editor'
    );
    editHarness.remount();
  });

  it('renders a single-alternative requirement as a bare row and a multi-alternative one as a box', async () => {
    const { target } = await mountIngredientGroups(
      [
        {
          id: 'grp-bare',
          options: [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
        },
        {
          id: 'grp-box',
          options: [
            { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } },
            { quantity: 1, match: { type: 'component', componentId: 'cmp-water' } },
          ],
        },
      ],
      { props: { componentOptions: COMPONENT_OPTIONS } }
    );
    const bare = target.querySelector('[data-recipe-group-id="grp-bare"]');
    assert.ok(bare, 'the single-alternative requirement still renders as a group');
    assert.equal(
      bare.classList.contains('has-alternatives'),
      false,
      'a single-alternative requirement has no alternatives box'
    );
    const box = target.querySelector('[data-recipe-group-id="grp-box"]');
    assert.ok(
      box.classList.contains('has-alternatives'),
      'a multi-alternative requirement renders the alternatives box'
    );
    // Scenario "A GM authors an ingredient-side choice group" (issue 1773).
    assert.ok(
      !box.querySelector('[data-recipe-group-header], [data-recipe-group-chooser]'),
      'an ingredient-side group renders neither a chooser nor an award strategy'
    );
    editHarness.remount();
  });

  it('draws no separator between a requirement’s alternatives, only the box’s rows', async () => {
    const { target } = await mountSingleGroup(
      [
        { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } },
        { quantity: 1, match: { type: 'component', componentId: 'cmp-water' } },
      ],
      { props: { componentOptions: COMPONENT_OPTIONS } }
    );
    const req = target.querySelector('[data-recipe-group-id="grp-1"]');
    assert.equal(
      req.querySelectorAll('[data-recipe-option]').length,
      2,
      'both alternatives render'
    );
    // Ruled 2026-10-18 (issue 2515): the rows stand 8px apart in the box, linked by nothing.
    const options = req.querySelector('.manager-recipe-ingredient-requirement-options');
    assert.deepEqual(
      [...options.children].map((child) => child.hasAttribute('data-recipe-option')),
      [true, true],
      'the options list holds the two rows and nothing between them'
    );
    editHarness.remount();
  });

  it('names an ingredient row’s remove for its subject, as a result row’s is (issue 1516)', async () => {
    for (const options of [
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      [
        { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } },
        { quantity: 1, match: { type: 'tags', tags: ['herbal'], tagMatch: 'any' } },
      ],
    ]) {
      const { target } = await mountSingleGroup(options, {
        props: { componentOptions: COMPONENT_OPTIONS },
      });
      const removes = [
        ...target.querySelectorAll('[data-recipe-option] [data-recipe-remove="alternative"]'),
      ];
      assert.deepEqual(
        removes.map((button) => button.getAttribute('aria-label')),
        ['Remove Mountain Herb', 'Remove Tag'].slice(0, options.length)
      );
      assert.ok(
        removes.every((button) => button.dataset.keyboardFocus === 'true'),
        'each remove paints the shared keyboard focus ring'
      );
      editHarness.remount();
    }
  });

  // REWRITTEN at issue 1373's maintainer round 5.
  it('reads a named row back as one chip carrying the image, the name and a tooltip', async () => {
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      { props: { componentOptions: COMPONENT_OPTIONS } }
    );
    const row = target.querySelector('[data-recipe-group-id="grp-1"] [data-recipe-option]');
    assert.deepEqual(
      [...row.querySelectorAll('[aria-haspopup]:not(.manager-recipe-or-trigger)')].map((node) =>
        node.hasAttribute('data-recipe-option-kind')
      ),
      [true],
      'beside its or… menu the row opens no picker but its kind select: the name is the field'
    );
    const chosen = row.querySelector('[data-recipe-option-chosen]');
    assert.ok(chosen, 'the named row reads back as a chip');
    const image = chosen.querySelector(':scope .manager-recipe-option-plate > img');
    assert.ok(image, 'the chip carries the component image');
    assert.equal(image.getAttribute('src'), 'icons/herb.webp', 'resolved from the component');
    assert.equal(
      chosen.querySelector('.manager-recipe-option-chosen-name').textContent.trim(),
      'Mountain Herb',
      'and its name'
    );
    assert.equal(chosen.getAttribute('title'), 'Mountain Herb', 'with the name as a tooltip');
    // And the field is not a search while it is named — the two faces are exclusive.
    assert.ok(
      !row.querySelector('[data-recipe-option-search]'),
      'a named row shows no search field'
    );
    editHarness.remount();
  });

  it('renders ONE "or..." control per requirement, and no per-row add cluster', async () => {
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      { props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS } }
    );
    const req = target.querySelector('[data-recipe-group-id="grp-1"]');
    const triggers = req.querySelectorAll('.manager-recipe-or-trigger');
    assert.equal(triggers.length, 1, 'exactly one "or..." trigger per requirement');
    // A menu of kinds to append, not a list of values to select (issue 1516).
    assert.equal(
      triggers[0].getAttribute('aria-haspopup'),
      'menu',
      'it is the shared ActionMenu (aria-haspopup, Escape-dismiss, focus-on-open)'
    );
    for (const row of req.querySelectorAll('[data-recipe-option]')) {
      assert.ok(
        !row.querySelector('[data-recipe-add]'),
        'option rows carry no add controls of their own'
      );
    }
    editHarness.remount();
  });

  it('draws the box footer as one dashed Alternative adder over the kind menu', async () => {
    const { target } = await mountSingleGroup(
      [
        { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } },
        { quantity: 1, match: { type: 'component', componentId: 'cmp-water' } },
      ],
      {
        props: {
          componentOptions: COMPONENT_OPTIONS,
          itemTags: ITEM_TAGS,
          currencyUnits: CURRENCY_UNITS,
          essenceOptions: ESSENCE_OPTIONS,
        },
      }
    );
    const adds = target.querySelector(
      '[data-recipe-group-id="grp-1"] .manager-recipe-requirement-adds'
    );
    assert.ok(adds, 'the box carries an add footer');
    assert.ok(
      !adds.querySelector('.manager-recipe-or-trigger'),
      'the box draws no "or..." of its own'
    );
    const buttons = [...adds.querySelectorAll('button')];
    assert.deepEqual(
      buttons.map((button) => button.getAttribute('data-recipe-add')),
      ['alternative'],
      'exactly one adder'
    );
    const [adder] = buttons;
    assert.equal(adder.textContent.trim(), 'Alternative');
    assert.equal(adder.getAttribute('aria-label'), 'Add an alternative');
    assert.equal(adder.getAttribute('aria-haspopup'), 'menu');
    assert.ok(adder.classList.contains('is-dashed'), 'the adder is dashed');
    assert.ok(adder.classList.contains('is-size-28'), 'on the 28px rung (issue 2515)');
    assert.ok(!adder.classList.contains('is-full-width'), 'and does not span its wrapping row');
    assert.doesNotMatch(target.textContent, /\balt (component|tag|essence|currency)\b/);
    editHarness.remount();
  });

  it('the "or..." menu and the box adder open one menu: heading, hooks, labels and order', async () => {
    const base = { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS };
    const allDisabled = ESSENCE_OPTIONS.map((essence) => ({ ...essence, enabled: false }));
    const cases = [
      [
        { ...base, currencyUnits: CURRENCY_UNITS, essenceOptions: ESSENCE_OPTIONS },
        ['component', 'tag', 'essence', 'currency'],
      ],
      [base, ['component', 'tag']],
      [{ ...base, currencyUnits: CURRENCY_UNITS, currencyEnabled: false }, ['component', 'tag']],
      [{ ...base, essenceOptions: allDisabled }, ['component', 'tag', 'essence']],
    ];

    // Each mount is torn down even when an assertion fails, so a stale menu never reaches the next.
    async function readMenu(options, props) {
      const { target } = await mountSingleGroup(options, { props });
      try {
        await openKindMenu(target, alternativeTrigger(target, 'grp-1'));
        const group = target.querySelector('[data-recipe-group-id="grp-1"]');
        return {
          heading: document
            .querySelector('.manager-recipe-or-menu .manager-action-menu-heading')
            ?.textContent.trim(),
          items: [...document.querySelectorAll(OR_MENU_ITEMS)].map((item) => [
            item.getAttribute('data-recipe-add'),
            item.textContent.trim(),
          ]),
          converting: [...group.querySelectorAll('[data-recipe-option]')].filter((row) =>
            row.querySelector('.manager-recipe-or-trigger')
          ).length,
        };
      } finally {
        editHarness.remount();
      }
    }

    for (const [props, tones] of cases) {
      const named = JSON.stringify(Object.keys(props));
      const fromRow = await readMenu(
        [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
        props
      );
      const fromBox = await readMenu(
        [
          { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } },
          { quantity: 1, match: { type: 'tags', tags: ['herb'], tagMatch: 'any' } },
        ],
        props
      );
      assert.deepEqual(
        fromRow.items.map(([hook]) => hook),
        tones.map((tone) => `alternative-${tone}`),
        `the "or..." menu's kinds for ${named}`
      );
      assert.equal(fromRow.heading, 'Accept instead');
      assert.deepEqual(fromBox, { ...fromRow, converting: 0 }, `one menu from both for ${named}`);
    }
  });

  it('choosing a kind from the box adder appends it and focuses its name field, not the adder', async () => {
    const NAME_FIELD = { component: '[data-recipe-option-search]', tag: '[data-recipe-add-tag]' };
    const EMPTY = {
      component: { type: 'component', componentId: null },
      tag: { type: 'tags', tags: [], tagMatch: 'any' },
    };
    for (const [tone, field] of Object.entries(NAME_FIELD)) {
      const { target, patches } = await mountSingleGroup(
        [
          { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } },
          { quantity: 1, match: { type: 'component', componentId: 'cmp-water' } },
        ],
        { props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS }, controlled: true }
      );
      try {
        const adder = alternativeTrigger(target, 'grp-1');
        await pickKind(target, adder, `alternative-${tone}`);
        await tick();
        await settle();
        assert.equal(patches.length, 1, `${tone}: one write`);
        const options = patches[0].ingredientSets[0].ingredientGroups[0].options;
        assert.deepEqual(options[2], { quantity: 1, match: EMPTY[tone] }, `${tone}: born empty`);
        const rows = target.querySelectorAll('[data-recipe-group-id="grp-1"] [data-recipe-option]');
        assert.equal(rows.length, 3, `${tone}: the box draws the new alternative`);
        const expected = rows[2].querySelector(field);
        assert.ok(Boolean(expected), `${tone}: the new row draws ${field}`);
        assert.ok(document.activeElement === expected, `${tone}: focus lands on its name field`);
        assert.ok(document.activeElement !== adder, `${tone}: and not on the adder`);
      } finally {
        editHarness.remount();
      }
    }
  });

  it('a refused Alternative write never moves focus onto an alternative added later', async () => {
    const options = [
      { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } },
      { quantity: 1, match: { type: 'component', componentId: 'cmp-water' } },
    ];
    const { target, patches } = await mountSingleGroup(options, {
      props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS },
    });
    await pickKind(target, alternativeTrigger(target, 'grp-1'), 'alternative-component');
    await tick();
    await settle();
    assert.equal(patches.length, 1, 'the adder asks once, and the parent refuses');
    const resting = document.activeElement;
    const tagged = { quantity: 1, match: { type: 'tags', tags: ['herbal'], tagMatch: 'any' } };
    await editHarness.setProps({
      recipe: {
        ...RECIPE,
        ingredientSets: [
          { id: 'set-1', ingredientGroups: [{ id: 'grp-1', options: [...options, tagged] }] },
        ],
      },
    });
    await tick();
    await settle();
    const rows = target.querySelectorAll(
      ':scope [data-recipe-group-id="grp-1"] [data-recipe-option]'
    );
    assert.equal(rows.length, 3, 'an unrelated update grows the box by a tag alternative');
    assert.ok(document.activeElement === resting, 'and focus stays where the refusal left it');
    editHarness.remount();
  });

  it('Escape closes the box adder’s menu and returns focus to the adder', async () => {
    const { target, patches } = await mountSingleGroup(
      [
        { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } },
        { quantity: 1, match: { type: 'component', componentId: 'cmp-water' } },
      ],
      { props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS } }
    );
    const adder = alternativeTrigger(target, 'grp-1');
    await openKindMenu(target, adder);
    await tick();
    await settle();
    const item = document.querySelector(OR_MENU_ITEMS);
    assert.ok(document.activeElement === item, 'opening focuses the first item');
    item.dispatchEvent(
      new globalThis.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    await tick();
    await settle();
    assert.ok(!document.querySelector(OR_MENU_ITEMS), 'the menu closes');
    assert.ok(document.activeElement === adder, 'focus returns to the adder');
    assert.equal(patches.length, 0, 'and nothing is written');
    editHarness.remount();
  });

  it('choosing a kind moves focus to the new alternative’s name field', async () => {
    // The box replaces the row whose trigger focus would return to, so the patch is fed back as the
    // parent does and focus is read off the row it creates.
    const NAME_FIELD = {
      'alternative-component': '[data-recipe-option-search]',
      'alternative-tag': '[data-recipe-add-tag]',
    };
    for (const [token, field] of Object.entries(NAME_FIELD)) {
      const { target, patches } = await mountSingleGroup(
        [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
        { props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS } }
      );
      try {
        await pickOrOption(target, 'grp-1', token);
        const { ingredientSets } = patches.at(-1);
        await editHarness.setProps({ recipe: { ...RECIPE, ingredientSets } });
        await flushRender();
        const group = target.querySelector('[data-recipe-group-id="grp-1"]');
        const rows = [...group.querySelectorAll('[data-recipe-option]')];
        assert.equal(rows.length, 2, `${token} turns the row into the box`);
        const expected = rows[1].querySelector(field);
        assert.ok(Boolean(expected), `the new row draws ${field}`);
        assert.ok(
          document.activeElement === expected,
          `focus lands on the ${token} row's name field`
        );
      } finally {
        editHarness.remount();
      }
    }
  });

  it('offers FOUR kinds in the "or..." menu, each keeping its data-recipe-add token', async () => {
    // The token family is PRESERVED on the popover's type choices rather than renamed:
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      {
        props: {
          componentOptions: COMPONENT_OPTIONS,
          itemTags: ITEM_TAGS,
          currencyUnits: CURRENCY_UNITS,
          essenceOptions: ESSENCE_OPTIONS,
        },
      }
    );
    await openOrMenu(target, 'grp-1');
    for (const token of [
      'alternative-component',
      'alternative-tag',
      'alternative-currency',
      'alternative-essence',
    ]) {
      assert.ok(
        document.querySelector(`[data-recipe-add="${token}"]`),
        `the "or..." menu offers ${token}`
      );
    }
    editHarness.remount();
  });

  it('renders the "or..." menu as a single flat "Accept instead" list (essence is a real OR alternative)', async () => {
    // Essence is now a first-class ingredient match type (issue 649).
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      {
        props: {
          componentOptions: COMPONENT_OPTIONS,
          itemTags: ITEM_TAGS,
          currencyUnits: CURRENCY_UNITS,
          essenceOptions: ESSENCE_OPTIONS,
        },
      }
    );
    await openOrMenu(target, 'grp-1');

    assert.ok(
      document.querySelector('[data-popover-group]') === null,
      'no ARIA option-group headings — the menu is a single flat list'
    );
    const menu = document.querySelector('.manager-recipe-or-menu [role="menu"]');
    assert.deepEqual(
      [...menu.querySelectorAll('[data-recipe-add]')].map((option) =>
        option.getAttribute('data-recipe-add')
      ),
      ['alternative-component', 'alternative-tag', 'alternative-essence', 'alternative-currency'],
      'all four kinds are flat OR alternatives, in the kind order the row select uses'
    );
    editHarness.remount();
  });

  it('gives the "or..." trigger and its menu a NEUTRAL accessible name', async () => {
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      {
        props: {
          componentOptions: COMPONENT_OPTIONS,
          itemTags: ITEM_TAGS,
          essenceOptions: ESSENCE_OPTIONS,
        },
      }
    );
    const NEUTRAL = 'Accept instead';

    const trigger = target.querySelector(
      '[data-recipe-group-id="grp-1"] .manager-recipe-or-trigger'
    );
    assert.equal(
      trigger.getAttribute('aria-label'),
      NEUTRAL,
      'the trigger is named for the flat Accept instead list'
    );

    await openOrMenu(target, 'grp-1');
    const panel = document.querySelector('.manager-recipe-or-menu');
    const menu = panel.querySelector('[role="menu"]');
    assert.equal(
      document.querySelector(`[id="${menu.getAttribute('aria-labelledby')}"]`)?.textContent.trim(),
      NEUTRAL,
      'the menu is named by its own heading'
    );
    // The row-level "or..." menu has no search box (issue 643).
    assert.ok(!panel.querySelector('input'), 'the menu renders no search input');
    editHarness.remount();
  });

  it('draws the "or..." menu the way the design does: a header, four one-word entries, four tints', async () => {
    // WHAT SHIPPED, AND WHY IT WAS NEVER SEEN (issue 1373, maintainer round 8). No case in the
    // View Lab registry opened this menu, so the only evidence for it was its own source. It
    // rendered as a wide list of four full sentences - `Add alternative component`, `Add
    // alternative tag requirement`, `Add essence`, `Add alternative cost` - with no header and
    // no colour. Three of those four say `alternative`, one says `cost` where the row it
    // authors says `currency`, and a fourth says neither.
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      {
        props: {
          componentOptions: COMPONENT_OPTIONS,
          itemTags: ITEM_TAGS,
          currencyUnits: CURRENCY_UNITS,
          essenceOptions: ESSENCE_OPTIONS,
        },
      }
    );
    // The four kind words the row offers, read off its OPEN panel (issue 1510): the vocabulary
    // lives in a portaled list rather than in `<option>` children of the trigger.
    const kindWords = selectOptionLabels(target, KIND_TRIGGER);
    closeSelectPanel(target, KIND_TRIGGER);

    await openOrMenu(target, 'grp-1');
    const popover = document.querySelector('.manager-recipe-or-menu');
    assert.ok(Boolean(popover), 'the "or..." menu is open');

    // THE HEADER (`proto:2293`). It is what makes a one-word entry legible.
    const heading = popover.querySelector('.manager-action-menu-heading');
    assert.ok(Boolean(heading), 'the panel carries the eyebrow that names what choosing does');
    assert.equal(heading.textContent.trim(), 'Accept instead');

    const entries = [...popover.querySelectorAll('[role="menu"] [data-recipe-add]')];
    assert.deepEqual(
      entries.map((entry) => entry.querySelector('span').textContent.trim()),
      kindWords,
      'every entry is the bare kind name the row select uses, in the same order'
    );

    // THE TINT, carried by each item's `tone`. The class is a selector of the sheet's per-kind
    // ink rule, the one that inks the row's plate and chosen chip, so the menu cannot drift from
    // them; `manager-layout.test.js` measures the four colours it resolves to in a real cascade.
    const tones = entries.map(
      (entry) => [...entry.classList].find((name) => /^is-[a-z]+$/.test(name)) || ''
    );
    assert.deepEqual(
      tones,
      ['is-component', 'is-tag', 'is-essence', 'is-currency'],
      'each entry is inked as its own kind, and the four are four different kinds'
    );
    editHarness.remount();
  });

  it('offers no essence alternative in the flat "or..." menu when the system has no essences', async () => {
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      { props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS } }
    );
    await openOrMenu(target, 'grp-1');

    // No option-group headings (flat list) and no essence choice at all.
    assert.ok(!document.querySelector('[data-popover-group]'), 'the menu is a flat list');
    assert.deepEqual(
      menuHooks(),
      ['alternative-component', 'alternative-tag'],
      'no essence alternative without system essences'
    );
    editHarness.remount();
  });

  it('omits currency and essence from the "or..." menu when the system configures neither', async () => {
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      { props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS } }
    );
    await openOrMenu(target, 'grp-1');
    assert.deepEqual(
      menuHooks(),
      ['alternative-component', 'alternative-tag'],
      'no currency choice without units, and no essence choice without essences'
    );
    editHarness.remount();
  });

  it('appends an ESSENCE OR alternative to the requirement (issue 649)', async () => {
    // Essence is a first-class ingredient match type.
    const { target, patches } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      {
        props: {
          componentOptions: COMPONENT_OPTIONS,
          itemTags: ITEM_TAGS,
          essenceOptions: ESSENCE_OPTIONS,
        },
      }
    );
    await pickOrOption(target, 'grp-1', 'alternative-essence');
    assert.equal(patches.length, 1, 'choosing Essence patches the recipe');
    const set = patches[0].ingredientSets[0];
    assert.equal(set.essences, undefined, 'no per-set essences map is written');
    assert.equal(
      set.ingredientGroups[0].options.length,
      2,
      'the requirement gains a new essence alternative'
    );
    assert.deepEqual(
      set.ingredientGroups[0].options[1].match,
      { type: 'essence', essenceId: '', amount: 1 },
      'the essence alternative is born unnamed, at amount 1, for the row to name'
    );
    editHarness.remount();
  });

  it('keeps offering the essence alternative even when the group already requires an essence (OR may repeat)', async () => {
    // The essence choice is gated only on the system HAVING essences.
    const { target, patches } = await mountSingleGroup(
      [
        { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } },
        { quantity: 1, match: { type: 'essence', essenceId: 'ess-life', amount: 2 } },
      ],
      {
        props: {
          componentOptions: COMPONENT_OPTIONS,
          itemTags: ITEM_TAGS,
          essenceOptions: ESSENCE_OPTIONS,
        },
      }
    );
    await openKindMenu(target, alternativeTrigger(target, 'grp-1'));
    assert.deepEqual(
      menuHooks(),
      ['alternative-component', 'alternative-tag', 'alternative-essence'],
      'the essence alternative stays available even with an essence already present'
    );
    assert.equal(patches.length, 0, 'opening the menu authors nothing');
    editHarness.remount();
  });

  it('appends a third alternative to an already-mixed OR group from the "or..." menu', async () => {
    const { target, patches } = await mountSingleGroup(
      [
        { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } },
        { quantity: 1, match: { type: 'tags', tags: ['liquid'], tagMatch: 'any' } },
      ],
      { props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS } }
    );
    await pickOrOption(target, 'grp-1', 'alternative-component');
    assert.equal(patches.length, 1, 'choosing from the "or..." menu patches the recipe');
    const options = patches[0].ingredientSets[0].ingredientGroups[0].options;
    assert.equal(options.length, 3, 'the alternative list grew by one');
    assert.deepEqual(
      options[2].match,
      { type: 'component', componentId: null },
      'the appended alternative is an empty component match'
    );
    editHarness.remount();
  });

  // REWRITTEN at issue 1373's maintainer round 5.
  it('re-names a component alternative by clearing it and searching again', async () => {
    const { target, patches } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      { props: { componentOptions: COMPONENT_OPTIONS } }
    );
    const row = target.querySelector('[data-recipe-option]');
    row.querySelector('[data-recipe-option-clear]').click();
    await flushRender();
    assert.equal(
      patches.at(-1).ingredientSets[0].ingredientGroups[0].options[0].match.componentId,
      null,
      'clearing empties the row'
    );

    // The parent owns recipe state in production, so mount the cleared row to search it.
    const { target: cleared, patches: next } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: null } }],
      { props: { componentOptions: COMPONENT_OPTIONS } }
    );
    const field = cleared.querySelector('[data-recipe-option] [data-recipe-option-search]');
    field.value = 'Water';
    field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await flushRender();
    cleared.querySelector('[data-recipe-option-suggestion]').click();
    await flushRender();
    assert.deepEqual(
      next.at(-1).ingredientSets[0].ingredientGroups[0].options[0].match,
      { type: 'component', componentId: 'cmp-water' },
      'the alternative records the newly chosen component id'
    );
    editHarness.remount();
  });

  it('takes its portalled suggestion list down when the editor leaves the tab', async () => {
    const { target } = await mountSingleGroup([UNNAMED_COMPONENT_ROW], {
      props: { componentOptions: COMPONENT_OPTIONS },
    });
    const page = target.ownerDocument;
    const field = target.querySelector('[data-recipe-option-search]');
    await typeInto(field, 'Water');
    const list = suggestionListOf(field);
    assert.ok(Boolean(list), 'the list opened');
    assert.ok(!field.closest('[data-recipe-option]').contains(list), 'and left its own row');

    await openTab(target, 'results');
    assert.equal(
      page.querySelectorAll('.manager-recipe-option-suggestions').length,
      0,
      'a list outside the tab panel must not outlive the row that opened it'
    );
    editHarness.remount();
  });

  it('patches the option quantity when the quantity input changes', async () => {
    const { target, patches } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      { props: { componentOptions: COMPONENT_OPTIONS } }
    );
    const qty = target.querySelector('[data-recipe-option-quantity]');
    // The visible "Quantity" label is gone; the input keeps an aria-label.
    assert.ok(
      qty.closest('.manager-recipe-option-quantity-field') === null,
      'no labelled quantity field wrapper'
    );
    assert.equal(
      qty.getAttribute('aria-label'),
      'Quantity for Mountain Herb',
      'the quantity input is named for its subject'
    );
    const row = qty.closest('[data-recipe-option]');
    assert.equal(
      [...row.querySelectorAll('span')].some((node) => node.textContent.trim() === 'Quantity'),
      false,
      'no visible Quantity text label in the row'
    );
    // §B1: the quantity is now the shared Stepper.
    qty.value = '5';
    qty.dispatchEvent(new globalThis.window.Event('blur', { bubbles: true }));
    assert.equal(patches.length, 1, 'editing the quantity patches the recipe');
    assert.equal(
      patches[0].ingredientSets[0].ingredientGroups[0].options[0].quantity,
      5,
      'the new quantity is recorded'
    );
    editHarness.remount();
  });

  it('adds a tag to a tag requirement and toggles any/all', async () => {
    const { target: tagTarget, patches: next } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'tags', tags: [], tagMatch: 'any' } }],
      { props: { itemTags: ITEM_TAGS } }
    );
    await pickPopoverOption(
      tagTarget,
      '[data-recipe-option] .manager-recipe-tag-trigger',
      /herbal/
    );
    assert.deepEqual(
      next.at(-1).ingredientSets[0].ingredientGroups[0].options[0].match,
      { type: 'tags', tags: ['herbal'], tagMatch: 'any' },
      'adding a tag records it on the tags match'
    );
    // The any/all toggle writes tagMatch. The real control is the visually hidden
    // radio — the label is only the styled surface.
    tagTarget
      .querySelector('[data-recipe-option] [data-recipe-tag-match="all"] input[type="radio"]')
      .click();
    await flushRender();
    assert.equal(
      next.at(-1).ingredientSets[0].ingredientGroups[0].options[0].match.tagMatch,
      'all',
      'toggling to All records tagMatch:all'
    );
    editHarness.remount();
  });

  // REWRITTEN at issue 1373's maintainer round 5.
  it('reads the tag row as a sentence: the tags, each after a #, then + Tag', async () => {
    const { target: tagTarget } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'tags', tags: ['herbal'], tagMatch: 'all' } }],
      { props: { itemTags: ITEM_TAGS } }
    );
    const option = tagTarget.querySelector('[data-recipe-option]');
    const tagArm = option.querySelector('[data-recipe-option-tags]');
    assert.ok(tagArm, 'the tag arm renders on the row');
    // Ordering asserted over the rendered NODES rather than an innerHTML substring scan.
    const kids = [...tagArm.children];
    const has = (node, selector) => node.matches(selector) || Boolean(node.querySelector(selector));
    const tags = ['herbal'];
    assert.equal(kids.length, tags.length + 1, 'the arm holds the chips and + Tag, nothing more');
    assert.ok(has(kids[0], '[data-recipe-tag="herbal"]'), 'the chip leads the arm');
    assert.ok(has(kids[1], '[data-recipe-add-tag]'), 'and + Tag follows it');
    assert.equal(
      tagArm.textContent.replaceAll(/\s+/gu, ' ').trim(),
      '#herbal Tag',
      'no word leads the run, and the chip reads # and the stored tag'
    );
    // And the control that writes it is the row's next sibling, not a second line's.
    assert.ok(
      option.querySelector('[data-recipe-tag-match="all"]').classList.contains('is-active'),
      'the Any of / All of control reads back the same answer'
    );
    editHarness.remount();
  });

  // REWRITTEN alongside the test above.
  it('renders chosen tags as chips on the row, and no empty state when there are none', async () => {
    const { target: tagTarget } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'tags', tags: ['herbal'], tagMatch: 'any' } }],
      { props: { itemTags: ITEM_TAGS } }
    );
    const arm = tagTarget.querySelector('[data-recipe-option] [data-recipe-option-tags]');
    assert.ok(
      arm.querySelector('[data-recipe-tag="herbal"]'),
      'the chosen tag renders as a chip on the row'
    );

    const { target: emptyTarget } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'tags', tags: [], tagMatch: 'any' } }],
      { props: { itemTags: ITEM_TAGS } }
    );
    const emptyRow = emptyTarget.querySelector('[data-recipe-option]');
    assert.ok(
      !emptyRow.querySelector('[data-recipe-tags-empty]'),
      'an empty tag row states no empty state of its own'
    );
    assert.ok(
      !emptyRow.querySelector('[data-recipe-tags-list]'),
      'and there is no bordered area for it to sit in'
    );
    editHarness.remount();
  });

  it('appends a currency requirement (one currency option, id-less) via the Ingredient adder', async () => {
    const { target, patches } = await mountIngredientGroups([], {
      set: { name: 'Primary' },
      props: { componentOptions: COMPONENT_OPTIONS, currencyUnits: CURRENCY_UNITS },
    });
    await addRequirement(target, 'currency');
    assert.equal(patches.length, 1, 'onUpdateRecipe invoked once');
    const groups = patches[0].ingredientSets[0].ingredientGroups;
    assert.equal(groups.length, 1, 'a currency requirement is appended');
    assert.ok(groups[0].id, 'the appended requirement carries an eager id');
    assert.deepEqual(
      groups[0].options[0].match,
      { type: 'currency', unit: '', amount: 1 },
      'the currency requirement is born unnamed, at amount 1, for the row to name its unit'
    );
    editHarness.remount();
  });

  it('appends a currency alternative via the "or..." Accept-instead popover', async () => {
    const { target, patches } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      { props: { componentOptions: COMPONENT_OPTIONS, currencyUnits: CURRENCY_UNITS } }
    );
    await pickOrOption(target, 'grp-1', 'alternative-currency');
    assert.equal(patches.length, 1, 'adding a cost alternative patches the recipe');
    const options = patches[0].ingredientSets[0].ingredientGroups[0].options;
    assert.equal(options.length, 2, 'the alternative list grew by one');
    assert.deepEqual(
      options[1].match,
      { type: 'currency', unit: '', amount: 1 },
      'the new alternative is an unnamed currency match'
    );
    editHarness.remount();
  });

  it('edits a currency alternative unit and amount, emitting the right match', async () => {
    const { target, patches } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'currency', unit: 'gp', amount: 100 } }],
      { props: { componentOptions: COMPONENT_OPTIONS, currencyUnits: CURRENCY_UNITS } }
    );
    // The currency option names its unit through the SAME field every other kind uses
    // (issue 1373, maintainer round 5); the amount is the shared end-of-row Stepper (676).
    const currency = target.querySelector('[data-recipe-option-currency]');
    assert.ok(currency, 'the currency option renders its name field');
    assert.ok(
      !currency.querySelector('[data-recipe-currency-amount]'),
      'the bare amount input no longer opens the currency row'
    );
    assert.match(
      currency.querySelector('[data-recipe-option-chosen]').textContent,
      /Gold/,
      'and reads its unit back on the chosen chip'
    );
    // Still no `data-recipe-option-quantity`.
    assert.ok(
      target.querySelector('[data-recipe-option] [data-recipe-option-quantity]') === null,
      'currency rows edit match.amount, not option.quantity'
    );

    const amount = target.querySelector(
      '.manager-recipe-option-controls [data-recipe-currency-amount]'
    );
    assert.ok(amount, 'the currency amount is a Stepper in the trailing control cluster');
    assert.ok(amount.closest('.fab-stepper'), 'the currency amount is the shared Stepper');
    // The unit's abbreviation stands right of the stepper (issue 2515).
    const unit = target.querySelector(':scope [data-recipe-option] [data-recipe-option-unit]');
    assert.equal(unit.textContent, 'gp', 'the unit reads its abbreviation');
    assert.ok(unit.previousElementSibling === amount.closest('.fab-stepper'), 'after the stepper');

    // Controlled component: each edit derives from the unchanged prop.
    amount.value = '250';
    amount.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    assert.deepEqual(
      patches.at(-1).ingredientSets[0].ingredientGroups[0].options[0].match,
      { type: 'currency', unit: 'gp', amount: 250 },
      'editing the amount records it on the currency match (keeping the unit)'
    );

    // Clear the unit and search for Silver. Mounted unnamed.
    const { target: unnamed, patches: next } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'currency', unit: '', amount: 100 } }],
      { props: { componentOptions: COMPONENT_OPTIONS, currencyUnits: CURRENCY_UNITS } }
    );
    const field = unnamed.querySelector('[data-recipe-option] [data-recipe-option-search]');
    field.value = 'Silver';
    field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await flushRender();
    unnamed.querySelector('[data-recipe-option-suggestion]').click();
    await flushRender();
    assert.deepEqual(
      next.at(-1).ingredientSets[0].ingredientGroups[0].options[0].match,
      { type: 'currency', unit: 'sp', amount: 100 },
      'choosing a unit records it (keeping the prop amount)'
    );
    editHarness.remount();
  });

  it('offers no Currency from any trigger when the system defines no currency units', async () => {
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      { props: { componentOptions: COMPONENT_OPTIONS, currencyUnits: [] } }
    );
    await openKindMenu(target, '[data-recipe-set-id="set-1"] [data-recipe-add="ingredient"]');
    assert.deepEqual(
      menuHooks(INGREDIENT_MENU_ITEMS),
      ['ingredient-component', 'ingredient-tag'],
      'the set adder offers no Currency'
    );
    await openOrMenu(target, 'grp-1');
    assert.deepEqual(menuHooks(), ['alternative-component', 'alternative-tag'], 'nor does the row');
    editHarness.remount();
  });

  // The normalizer seeds preset units even when currency is DISABLED.
  it('offers no Currency from any trigger when currency is disabled despite seeded units', async () => {
    const { target } = await mountSingleGroup(
      [
        { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } },
        { quantity: 1, match: { type: 'component', componentId: 'cmp-water' } },
      ],
      {
        props: {
          componentOptions: COMPONENT_OPTIONS,
          currencyUnits: CURRENCY_UNITS,
          currencyEnabled: false,
        },
      }
    );
    await openKindMenu(target, '[data-recipe-set-id="set-1"] [data-recipe-add="ingredient"]');
    assert.deepEqual(
      menuHooks(INGREDIENT_MENU_ITEMS),
      ['ingredient-component', 'ingredient-tag'],
      'the set adder offers no Currency'
    );
    await openKindMenu(target, alternativeTrigger(target, 'grp-1'));
    assert.deepEqual(
      menuHooks(),
      ['alternative-component', 'alternative-tag'],
      'nor does the box adder'
    );
    editHarness.remount();
  });

  it('omits the Currency choice from the "or..." menu when currency is disabled', async () => {
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      {
        props: {
          componentOptions: COMPONENT_OPTIONS,
          currencyUnits: CURRENCY_UNITS,
          currencyEnabled: false,
        },
      }
    );
    await openOrMenu(target, 'grp-1');
    assert.deepEqual(
      menuHooks(),
      ['alternative-component', 'alternative-tag'],
      'the "or..." Accept-instead menu offers no Currency choice'
    );
    editHarness.remount();
  });

  it('offers Currency from the set and box adders when currency is enabled with units', async () => {
    const { target } = await mountSingleGroup(
      [
        { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } },
        { quantity: 1, match: { type: 'component', componentId: 'cmp-water' } },
      ],
      {
        props: {
          componentOptions: COMPONENT_OPTIONS,
          currencyUnits: CURRENCY_UNITS,
          currencyEnabled: true,
        },
      }
    );
    await openKindMenu(target, '[data-recipe-set-id="set-1"] [data-recipe-add="ingredient"]');
    assert.deepEqual(
      menuHooks(INGREDIENT_MENU_ITEMS),
      ['ingredient-component', 'ingredient-tag', 'ingredient-currency'],
      'the set adder offers Currency'
    );
    await openKindMenu(target, alternativeTrigger(target, 'grp-1'));
    assert.deepEqual(
      menuHooks(),
      ['alternative-component', 'alternative-tag', 'alternative-currency'],
      'and so does the box adder'
    );
    editHarness.remount();
  });

  it('keeps an existing currency requirement visible but read-only when currency is disabled', async () => {
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'currency', unit: 'gp', amount: 100 } }],
      {
        props: {
          componentOptions: COMPONENT_OPTIONS,
          currencyUnits: CURRENCY_UNITS,
          currencyEnabled: false,
        },
      }
    );
    const currency = target.querySelector('[data-recipe-option-currency]');
    assert.ok(currency, 'the persisted currency requirement is still rendered (not hidden)');
    // The unit is a static read-only label, not the interactive picker.
    assert.ok(
      currency.querySelector('.manager-recipe-currency-trigger') === null,
      'the interactive unit picker is gone'
    );
    assert.ok(
      currency.querySelector('[data-recipe-currency-readonly]'),
      'the unit renders read-only'
    );
    assert.ok(
      target.querySelector('[data-recipe-currency-disabled]'),
      'a flag marks the cost inactive while currency is off'
    );
    // The amount is static text, not the editable Stepper.
    const amount = target.querySelector('[data-recipe-currency-amount]');
    assert.ok(amount, 'the persisted amount is still shown');
    assert.ok(amount.closest('.fab-stepper') === null, 'the amount is static, not a Stepper');
    assert.match(amount.textContent, /100/, 'the persisted amount value is displayed');
    editHarness.remount();
  });

  // KIND FIRST, THEN VALUE (issue 1373, maintainer round 5).
  it('creates a row with a kind and NO value from the set-level adder', async () => {
    const { target, patches } = await mountIngredientGroups([], {
      set: { name: 'Primary' },
      props: { componentOptions: COMPONENT_OPTIONS },
    });
    await addRequirement(target, 'component');
    assert.equal(patches.length, 1, 'choosing a kind patches the recipe once');
    const groups = patches[0].ingredientSets[0].ingredientGroups;
    assert.equal(groups.length, 1, 'a requirement is appended to the set');
    assert.deepEqual(
      groups[0].options[0].match,
      { type: 'component', componentId: null },
      'the row is born with its KIND and no value for the row itself to name'
    );
    editHarness.remount();
  });

  it('retypes an existing row through its kind select, clearing the old value', async () => {
    const { target, patches } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      { props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS } }
    );
    assert.ok(
      target.querySelector(KIND_TRIGGER),
      'every row carries a one-of-N picker for its kind'
    );
    // The kind word is what the trigger publishes; the value lives inside the primitive.
    assert.equal(
      selectTriggerText(target, KIND_TRIGGER),
      'Component',
      'it reads back the row current kind'
    );
    assert.equal(
      assertSelectHasResolvedName(target, KIND_TRIGGER),
      'Kind of Mountain Herb',
      'the bare call site keeps its own `aria-label` verbatim'
    );
    chooseSelectOption(target, KIND_TRIGGER, 'tags');
    await flushRender();
    assert.equal(patches.length, 1, 'changing the kind patches the recipe');
    assert.deepEqual(
      patches[0].ingredientSets[0].ingredientGroups[0].options[0].match,
      { type: 'tags', tags: [], tagMatch: 'any' },
      'the row becomes an empty row of the new kind rather than keeping a stale component id'
    );
    editHarness.remount();
  });

  // BLUR COMMITS NOTHING; ENTER COMMITS. Premium's `commitTyped` docblock records the defect
  // this is the guard for: an `onchange` fires on a text input when it LOSES FOCUS, so clicking
  // a suggestion committed the raw query and unmounted the suggestion before its own click ran.
  it('commits a typed search on Enter and never on blur', async () => {
    const { target, patches } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: null } }],
      { props: { componentOptions: COMPONENT_OPTIONS } }
    );
    const field = target.querySelector('[data-recipe-option] input[data-recipe-option-search]');
    assert.ok(field, 'an unnamed row searches inline rather than behind a popover');
    field.value = 'Pure';
    field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await flushRender();
    // BOTH EVENTS, and `change` is the load-bearing one. The DOM fires `change` on a text
    // input when it LOSES FOCUS, which is how premium's `onchange` came to commit on blur at
    // all — so dispatching `blur` alone proves nothing here: happy-dom does not synthesise the
    // follow-on `change`, and a re-added `onchange` handler passes a blur-only guard.
    field.dispatchEvent(new globalThis.window.Event('blur', { bubbles: true }));
    await flushRender();
    field.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
    await flushRender();
    assert.equal(patches.length, 0, 'losing focus commits NOTHING');
    field.dispatchEvent(
      new globalThis.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    await flushRender();
    assert.equal(patches.length, 1, 'Enter commits');
    assert.deepEqual(
      patches[0].ingredientSets[0].ingredientGroups[0].options[0].match,
      { type: 'component', componentId: 'cmp-water' },
      'and commits the catalogue entry the query names'
    );
    editHarness.remount();
  });

  it('floats the suggestions in the application root, and picking one names the row', async () => {
    const { target, patches } = await mountSingleGroup([UNNAMED_COMPONENT_ROW], {
      props: { componentOptions: COMPONENT_OPTIONS },
    });
    const row = target.querySelector('[data-recipe-option]');
    const field = row.querySelector('input[data-recipe-option-search]');
    await typeInto(field, 'Pure');
    assert.ok(
      !row.querySelector('[data-recipe-option-suggestion]'),
      'no suggestion is positioned inside the row, where its scrolling ancestor would clip it'
    );
    const list = suggestionListOf(field);
    assert.ok(list.parentElement === target, 'the list is a child of the application root');
    const suggestions = [...list.querySelectorAll('[data-recipe-option-suggestion]')];
    assert.equal(suggestions.length, 1, 'the list narrows to the query');

    const press = new globalThis.window.MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
    });
    suggestions[0].dispatchEvent(press);
    assert.equal(press.defaultPrevented, true, 'a press on the list never blurs the field');
    suggestions[0].click();
    await flushRender();
    assert.equal(
      patches.at(-1).ingredientSets[0].ingredientGroups[0].options[0].match.componentId,
      'cmp-water',
      'clicking a suggestion names the row'
    );
    assert.ok(
      !target.querySelector('.manager-recipe-option-suggestions'),
      'choosing leaves no panel behind in the root'
    );
    editHarness.remount();
  });

  it('drives the list from the field: the holder key map, and Enter on the active option', async () => {
    const { target, patches } = await mountSingleGroup([UNNAMED_COMPONENT_ROW], {
      props: { componentOptions: COMPONENT_OPTIONS },
    });
    const field = target.querySelector('input[data-recipe-option-search]');
    assert.equal(field.getAttribute('role'), 'combobox');
    assert.equal(field.getAttribute('aria-autocomplete'), 'list');
    assert.equal(field.getAttribute('aria-expanded'), 'false');
    assert.equal(field.hasAttribute('aria-controls'), false, 'nothing is controlled while closed');

    await typeInto(field, 'e');
    const options = [...suggestionListOf(field).querySelectorAll('[role="option"]')];
    assert.equal(options.length, 2, 'both catalogue entries match');
    assert.equal(field.getAttribute('aria-expanded'), 'true');
    assert.equal(suggestionListOf(field).getAttribute('role'), 'listbox');
    assert.equal(
      field.hasAttribute('aria-activedescendant'),
      false,
      'a new query starts with no active option'
    );
    for (const option of options) {
      assert.equal(option.getAttribute('tabindex'), '-1', 'no suggestion is a tab stop');
      assert.equal(option.getAttribute('data-keyboard-focus'), 'true');
      assert.equal(option.getAttribute('aria-selected'), 'false');
    }

    const held = await pressKey(field, 'ArrowDown', { shiftKey: true });
    assert.equal(held.defaultPrevented, false, "a key with a modifier held is not the list's");
    assert.equal(field.hasAttribute('aria-activedescendant'), false);
    await pressKey(field, 'ArrowDown', { isComposing: true });
    assert.equal(
      field.hasAttribute('aria-activedescendant'),
      false,
      'nothing moves mid-composition'
    );

    const down = await pressKey(field, 'ArrowDown');
    assert.equal(down.defaultPrevented, true);
    assert.equal(field.getAttribute('aria-activedescendant'), options[0].id);
    assert.equal(options[0].getAttribute('aria-selected'), 'true');
    await pressKey(field, 'ArrowDown');
    assert.equal(field.getAttribute('aria-activedescendant'), options[1].id);
    await pressKey(field, 'ArrowDown');
    assert.equal(field.getAttribute('aria-activedescendant'), options[0].id, 'the cursor wraps');
    await pressKey(field, 'ArrowUp');
    assert.equal(field.getAttribute('aria-activedescendant'), options[1].id);

    const enter = await pressKey(field, 'Enter');
    assert.equal(enter.defaultPrevented, true, 'Enter is consumed while the list is open');
    assert.equal(
      patches.at(-1).ingredientSets[0].ingredientGroups[0].options[0].match.componentId,
      'cmp-water',
      'Enter commits the active option rather than the top suggestion'
    );
    editHarness.remount();
  });

  it('starts each new query with no active option', async () => {
    const { target } = await mountSingleGroup([UNNAMED_COMPONENT_ROW], {
      props: { componentOptions: COMPONENT_OPTIONS },
    });
    const field = target.querySelector('input[data-recipe-option-search]');
    await typeInto(field, 'e');
    await pressKey(field, 'ArrowDown');
    assert.equal(field.hasAttribute('aria-activedescendant'), true);
    await typeInto(field, 'er');
    assert.equal(field.hasAttribute('aria-activedescendant'), false);
    editHarness.remount();
  });

  it('clears the query on Escape and consumes the key', async () => {
    const { target, patches } = await mountSingleGroup([UNNAMED_COMPONENT_ROW], {
      props: { componentOptions: COMPONENT_OPTIONS },
    });
    const field = target.querySelector('input[data-recipe-option-search]');
    let reachedDocument = 0;
    const count = () => (reachedDocument += 1);
    globalThis.document.addEventListener('keydown', count);
    try {
      await typeInto(field, 'Pure');
      const escape = await pressKey(field, 'Escape');
      assert.equal(escape.defaultPrevented, true);
      assert.equal(reachedDocument, 0, 'the key never reaches a dismiss handler above the field');
      assert.equal(field.value, '', 'the query is emptied');
      assert.ok(
        !target.querySelector('.manager-recipe-option-suggestions'),
        'an empty query is the closed state'
      );
      const idle = await pressKey(field, 'Escape');
      assert.equal(idle.defaultPrevented, false, "with nothing typed the key is not the field's");
      assert.equal(reachedDocument, 1);
      assert.equal(patches.length, 0, 'and neither press commits anything');
    } finally {
      globalThis.document.removeEventListener('keydown', count);
    }
    editHarness.remount();
  });

  it('closes on blur keeping the query, and reopens on focus', async () => {
    const { target } = await mountSingleGroup([UNNAMED_COMPONENT_ROW], {
      props: { componentOptions: COMPONENT_OPTIONS },
    });
    const field = target.querySelector('input[data-recipe-option-search]');
    await typeInto(field, 'Pure');
    assert.ok(Boolean(suggestionListOf(field)), 'typing opens the list');
    field.dispatchEvent(new globalThis.window.Event('blur'));
    await flushRender();
    assert.ok(!target.querySelector('.manager-recipe-option-suggestions'), 'blur closes it');
    assert.equal(field.value, 'Pure', 'and keeps the query');
    field.dispatchEvent(new globalThis.window.Event('focus'));
    await flushRender();
    assert.ok(Boolean(suggestionListOf(field)), 'refocusing reopens it');

    globalThis.document.body.dispatchEvent(
      new globalThis.window.MouseEvent('mousedown', { bubbles: true })
    );
    await flushRender();
    assert.ok(
      !target.querySelector('.manager-recipe-option-suggestions'),
      'a press outside both field and panel closes it'
    );
    await typeInto(field, 'Pur');
    assert.ok(Boolean(suggestionListOf(field)), 'and typing reopens it');
    editHarness.remount();
  });

  it('gives two open rows their own option ids', async () => {
    const { target } = await mountSingleGroup([UNNAMED_COMPONENT_ROW, UNNAMED_COMPONENT_ROW], {
      props: { componentOptions: COMPONENT_OPTIONS },
    });
    const fields = [...target.querySelectorAll('input[data-recipe-option-search]')];
    assert.equal(fields.length, 2);
    for (const field of fields) {
      await typeInto(field, 'e');
      await pressKey(field, 'ArrowDown');
    }
    const lists = fields.map(suggestionListOf);
    assert.ok(lists[0] !== lists[1], 'each field controls its own list');
    const ids = lists.flatMap((list) =>
      [...list.querySelectorAll('[role="option"]')].map((option) => option.id)
    );
    assert.equal(new Set(ids).size, 4, `the four option ids are distinct: ${ids}`);
    for (const [index, field] of fields.entries()) {
      const active = lists[index].querySelector(
        `[id="${field.getAttribute('aria-activedescendant')}"]`
      );
      assert.ok(Boolean(active), 'the active descendant resolves inside its own panel');
    }
    editHarness.remount();
  });

  it('states No matches as a status note in place of the listbox', async () => {
    const { target, patches } = await mountSingleGroup([UNNAMED_COMPONENT_ROW], {
      props: { componentOptions: COMPONENT_OPTIONS },
    });
    const row = target.querySelector('[data-recipe-option]');
    const field = row.querySelector('input[data-recipe-option-search]');
    await typeInto(field, 'zzz');
    const note = target.querySelector('[data-recipe-option-no-matches]');
    assert.ok(Boolean(note), 'the note renders');
    assert.ok(!row.contains(note), 'outside the row');
    assert.equal(note.parentElement.getAttribute('role'), 'status');
    assert.ok(note.parentElement.parentElement === target, 'in the application root');
    assert.ok(!target.querySelector('[role="listbox"]'), 'and no listbox is rendered');
    assert.equal(field.getAttribute('aria-expanded'), 'false');
    assert.equal(field.hasAttribute('aria-controls'), false);
    const enter = await pressKey(field, 'Enter');
    assert.equal(enter.defaultPrevented, true);
    assert.equal(patches.length, 0, 'Enter on a query that matches nothing commits nothing');
    editHarness.remount();
  });

  it('names a chosen row with a chip carrying a real clear button', async () => {
    const { target, patches } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      { props: { componentOptions: COMPONENT_OPTIONS } }
    );
    const row = target.querySelector('[data-recipe-option]');
    const chosen = row.querySelector('[data-recipe-option-chosen]');
    assert.ok(chosen, 'a named row reads back as a chip');
    assert.match(chosen.textContent, /Mountain Herb/);
    const clear = chosen.querySelector('button[data-recipe-option-clear]');
    assert.ok(clear, 'the clear affordance is a real button, not a clickable span');
    clear.click();
    await flushRender();
    assert.equal(
      patches.at(-1).ingredientSets[0].ingredientGroups[0].options[0].match.componentId,
      null,
      'clearing returns the row to its search face'
    );
    editHarness.remount();
  });

  // ONE LINE (`proto:2251`-`2258`). The tag row broke onto a second full-width line carrying an
  // `Any|All` segmented control, an `Add tag` dropdown and a large dashed `No tags set` box. The
  // design draws the chips, `+ Tag` and the Any of / All of control on the row.
  it('draws the tag row on ONE line, with no empty-state box below it', async () => {
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'tags', tags: [], tagMatch: 'any' } }],
      { props: { itemTags: ITEM_TAGS } }
    );
    const row = target.querySelector('[data-recipe-option]');
    // `assert.ok(!node)` rather than `assert.equal(node, null)`.
    assert.ok(!row.querySelector('[data-recipe-tags-empty]'), 'the dashed No tags set box is gone');
    assert.ok(
      !row.querySelector('.manager-recipe-option-tags-detail'),
      'and so is the full-width second line it sat on'
    );
    const arm = row.querySelector('[data-recipe-option-tags]');
    assert.equal(arm.children.length, 1, 'an unfilled arm holds + Tag alone');
    assert.ok(
      arm.children[0].querySelector('[data-recipe-add-tag]'),
      'the + Tag control is on the row'
    );
    assert.equal(arm.textContent.replaceAll(/\s+/gu, ' ').trim(), 'Tag', 'and no word leads it');
    assert.ok(
      row.querySelector('[data-recipe-tag-match="all"]'),
      'and so is the Any of / All of control'
    );
    editHarness.remount();
  });

  it('removing the last alternative drops the whole requirement from the set', async () => {
    const { target, patches } = await mountIngredientGroups(
      [
        {
          id: 'grp-1',
          options: [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
        },
        {
          id: 'grp-2',
          options: [{ quantity: 1, match: { type: 'component', componentId: 'cmp-water' } }],
        },
      ],
      { props: { componentOptions: COMPONENT_OPTIONS } }
    );
    // grp-1 has a single alternative; removing it removes the requirement.
    target
      .querySelector('[data-recipe-group-id="grp-1"] [data-recipe-remove="alternative"]')
      .click();
    assert.equal(patches.length, 1, 'onUpdateRecipe invoked once');
    const groups = patches[0].ingredientSets[0].ingredientGroups;
    assert.equal(groups.length, 1, 'the requirement was dropped from the set');
    assert.equal(groups[0].id, 'grp-2', 'the other requirement remains');
    editHarness.remount();
  });

  it('removing one of several alternatives keeps the requirement and drops just that alternative', async () => {
    const { target, patches } = await mountSingleGroup(
      [
        { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } },
        { quantity: 1, match: { type: 'component', componentId: 'cmp-water' } },
      ],
      { props: { componentOptions: COMPONENT_OPTIONS } }
    );
    target
      .querySelectorAll('[data-recipe-group-id="grp-1"] [data-recipe-remove="alternative"]')[0]
      .click();
    assert.equal(patches.length, 1, 'onUpdateRecipe invoked once');
    const options = patches[0].ingredientSets[0].ingredientGroups[0].options;
    assert.equal(options.length, 1, 'only one alternative remains');
    assert.equal(
      options[0].match.componentId,
      'cmp-water',
      'the surviving alternative is the one not removed'
    );
    editHarness.remount();
  });

  it('edits a member of a choice group in place, keeping the rest of the requirement', async () => {
    const first = {
      id: 'opt-a',
      quantity: 2,
      match: { type: 'component', componentId: 'cmp-herb' },
    };
    const second = { id: 'opt-b', quantity: 1, match: { type: 'component', componentId: null } };
    const { target, patches } = await mountSingleGroup([first, second], {
      props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS },
    });
    const rows = target
      .querySelector('[data-recipe-group-id="grp-1"]')
      .querySelectorAll('[data-recipe-option]');
    assert.equal(rows.length, 2, 'both members draw inside the box');
    // The parent owns recipe state, so each edit below is forwarded against the mounted group.
    const emitted = () => {
      assert.equal(patches.length, 1, 'one edit forwards one patch');
      return patches.pop().ingredientSets[0].ingredientGroups[0];
    };

    rows[1].querySelector('[data-stepper-increment]').click();
    await flushRender();
    assert.deepEqual(emitted(), { id: 'grp-1', options: [first, { ...second, quantity: 2 }] });

    const field = rows[1].querySelector('[data-recipe-option-search]');
    await typeInto(field, 'Water');
    suggestionListOf(field).querySelector('[data-recipe-option-suggestion="cmp-water"]').click();
    await flushRender();
    assert.deepEqual(emitted(), {
      id: 'grp-1',
      options: [first, { ...second, match: { type: 'component', componentId: 'cmp-water' } }],
    });

    // The first row in the document is the first member.
    chooseSelectOption(target, KIND_TRIGGER, 'tags');
    await flushRender();
    assert.deepEqual(emitted(), {
      id: 'grp-1',
      options: [{ ...first, match: { type: 'tags', tags: [], tagMatch: 'any' } }, second],
    });
    editHarness.remount();
  });

  it('offers a row only the kinds the system can author', async () => {
    const cases = [
      [{}, ['component', 'tags']],
      [{ essenceOptions: ESSENCE_OPTIONS }, ['component', 'tags', 'essence']],
      [
        { essenceOptions: ESSENCE_OPTIONS, currencyUnits: CURRENCY_UNITS, currencyEnabled: false },
        ['component', 'tags', 'essence'],
      ],
      [{ currencyUnits: CURRENCY_UNITS, currencyEnabled: true }, ['component', 'tags', 'currency']],
      [
        { essenceOptions: ESSENCE_OPTIONS, currencyUnits: CURRENCY_UNITS, currencyEnabled: true },
        ['component', 'tags', 'essence', 'currency'],
      ],
    ];
    for (const [props, kinds] of cases) {
      const { target } = await mountSingleGroup([UNNAMED_COMPONENT_ROW], {
        props: { componentOptions: COMPONENT_OPTIONS, itemTags: ITEM_TAGS, ...props },
      });
      assert.deepEqual(selectOptionValues(target, KIND_TRIGGER), kinds, JSON.stringify(props));
      editHarness.remount();
    }
  });

  // Issue 1036, criteria 2 and 18 — the add-new offer withholds a DISABLED essence
  // from the three recipe-side controls, while the `essenceOptions` PROP stays whole.

  // `ess-life` disabled, `ess-water` enabled. Declaration order matters.
  const MIXED_ESSENCE_OPTIONS = Object.freeze([
    Object.freeze({ id: 'ess-life', name: 'Life', icon: 'fas fa-heart', enabled: false }),
    Object.freeze({ id: 'ess-water', name: 'Water', icon: 'fas fa-droplet', enabled: true }),
  ]);

  // WHAT A ROW'S OWN NAME FIELD IS OFFERING. Since issue 1373's maintainer round 5 the essence
  // OFFER is the row's inline suggestion list rather than an adder's popover, so every 1036
  // assertion below reads it here. `e` is the query because it is in both `Life` and `Water`:
  async function offeredIn(row, query = 'e') {
    const field = row.querySelector('[data-recipe-option-search]');
    await typeInto(field, query);
    const list = suggestionListOf(field);
    return [...(list?.querySelectorAll('[data-recipe-option-suggestion]') ?? [])].map(
      (suggestion) => suggestion.textContent.trim()
    );
  }

  // REWRITTEN at issue 1373's maintainer round 5.
  // selection SKIPS a disabled essence`. The alternative adder no longer SELECTS anything, so
  // there is no default to skip; what has to withhold a disabled essence is the row's own
  // field, which is where an essence is chosen now. The end-to-end path is the assertion: add
  // an alternative from the box footer, then read what the row it created offers.
  it('1036/18: the row an essence alternative creates withholds a disabled essence', async () => {
    const { target, patches } = await mountSingleGroup(
      [
        { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } },
        { quantity: 1, match: { type: 'component', componentId: 'cmp-water' } },
      ],
      { props: { componentOptions: COMPONENT_OPTIONS, essenceOptions: MIXED_ESSENCE_OPTIONS } }
    );

    await pickOrOption(target, 'grp-1', 'alternative-essence');
    const options = patches.at(-1).ingredientSets[0].ingredientGroups[0].options;
    assert.equal(options.at(-1).match.essenceId, '', 'the alternative names no essence at all');

    // The parent owns recipe state in production, so mount the row the adder described.
    const { target: added } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'essence', essenceId: '', amount: 1 } }],
      { props: { essenceOptions: MIXED_ESSENCE_OPTIONS } }
    );
    const offered = await offeredIn(added.querySelector('[data-recipe-option]'));
    // Without the filter a GM could name a DISABLED essence here.
    assert.deepEqual(offered, ['Water'], 'only the enabled essence is offered');
    editHarness.remount();
  });

  it('1036/18 negative control: with both enabled, BOTH are offered', async () => {
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'essence', essenceId: '', amount: 1 } }],
      { props: { essenceOptions: ESSENCE_OPTIONS } }
    );
    // `ess-life` leads both rosters, so this proves the test above measured the FILTER rather
    // than an unrelated change of ordering or a query that simply matched one name.
    assert.deepEqual(
      await offeredIn(target.querySelector('[data-recipe-option]')),
      ['Life', 'Water'],
      'the filter is not simply emptying the list'
    );
    editHarness.remount();
  });

  it('968: a stored Sharp essence icon is drawn on a face Foundry 14 has, chosen and suggested', async () => {
    const sharp = [{ id: 'ess-fire', name: 'Fire', icon: 'fass fa-fire' }];
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'essence', essenceId: 'ess-fire', amount: 1 } }],
      { props: { essenceOptions: sharp } }
    );
    const row = target.querySelector('[data-recipe-option]');
    const marks = (node) =>
      [...node.querySelectorAll('.manager-recipe-option-mark')].map((m) => m.className);
    assert.ok(
      marks(row).every((name) => !/\bfass\b/.test(name)),
      'no Sharp prefix reaches the DOM'
    );
    assert.ok(
      marks(row).some((name) => /\bfas fa-fire\b/.test(name)),
      'the chosen essence draws the solid face'
    );
    editHarness.remount();
  });

  // REWRITTEN from `the set-level essence picker withholds a disabled essence, and offers an
  // enabled one`. The set-level adder is not a picker any more, so the same claim is made about
  // the row it creates — end to end, from the button the GM presses.
  it('1036/18: the set-level essence adder creates a row that withholds a disabled essence', async () => {
    const { target, patches } = await mountIngredientGroups([], {
      props: { essenceOptions: MIXED_ESSENCE_OPTIONS },
    });
    await addRequirement(target, 'essence');
    assert.equal(
      patches.at(-1).ingredientSets[0].ingredientGroups[0].options[0].match.essenceId,
      '',
      'the requirement names no essence'
    );

    const { target: added } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'essence', essenceId: '', amount: 1 } }],
      { props: { essenceOptions: MIXED_ESSENCE_OPTIONS } }
    );
    assert.deepEqual(
      await offeredIn(added.querySelector('[data-recipe-option]')),
      ['Water'],
      'and the row it created withholds the disabled one'
    );
    editHarness.remount();
  });

  it('1036/2: an ALREADY-AUTHORED disabled essence stays resolved, editable and offered back to itself', async () => {
    const { target, patches } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'essence', essenceId: 'ess-life', amount: 2 } }],
      { props: { essenceOptions: MIXED_ESSENCE_OPTIONS } }
    );

    // The PROP boundary: `PickerRow` resolves its display through the whole essence
    // catalogue the group card builds, so an authored requirement on a disabled essence reads
    // back by NAME on its chip. Filtering the prop would leave the row on its empty search
    // face, showing a GM a blank field where their own authored requirement used to be.
    const chosen = target.querySelector(
      '[data-recipe-group-id="grp-1"] [data-recipe-option-chosen]'
    );
    assert.match(chosen.textContent, /Life/, 'the authored disabled essence still names itself');
    // And the kind select still says what the row IS, though `Essence` would be offered anyway.
    assert.equal(selectTriggerText(target, KIND_TRIGGER), 'Essence');

    // And it is still CLEARABLE: the option can be removed outright.
    target
      .querySelector('[data-recipe-group-id="grp-1"] [data-recipe-remove="alternative"]')
      .click();
    await flushRender();
    assert.equal(patches.length, 1, 'removing the authored requirement still works');
    editHarness.remount();
  });

  // REWRITTEN from `the per-option picker withholds a disabled essence unless it is the CURRENT
  // choice`. Same claim, read off the inline field instead of a popover — and the retained arm
  // is now visible in one place rather than two, because clearing a row is what puts its own
  // current choice back into the list it is searching.
  it('1036/18: the row field withholds a disabled essence unless it is the CURRENT choice', async () => {
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'essence', essenceId: '', amount: 1 } }],
      { props: { essenceOptions: MIXED_ESSENCE_OPTIONS } }
    );
    assert.deepEqual(
      await offeredIn(target.querySelector('[data-recipe-option]')),
      ['Water'],
      'a disabled essence that is NOT the current choice is withheld'
    );
    editHarness.remount();
  });

  it('1036/2: the essence match TYPE survives a system whose essences are all disabled', async () => {
    const allDisabled = [
      { id: 'ess-life', name: 'Life', icon: 'fas fa-heart', enabled: false },
      { id: 'ess-water', name: 'Water', icon: 'fas fa-droplet', enabled: false },
    ];
    const { target } = await mountIngredientGroups([], { props: { essenceOptions: allDisabled } });

    // The essence gate reads the UNFILTERED prop deliberately. Gating it on the offer would
    // remove essence requirements entirely from such a system — including the ability to
    // see and clear the ones it already has.
    await openKindMenu(target, '[data-recipe-set-id="set-1"] [data-recipe-add="ingredient"]');
    assert.deepEqual(
      menuHooks(INGREDIENT_MENU_ITEMS),
      ['ingredient-component', 'ingredient-tag', 'ingredient-essence'],
      'the set adder still offers Essence'
    );
    editHarness.remount();
  });

  it('adds a set-level essence requirement as a single-option essence GROUP (issue 649)', async () => {
    // The set-level `Add essence` control appends a single-option essence GROUP.
    const { target, patches } = await mountIngredientGroups([], {
      props: { essenceOptions: ESSENCE_OPTIONS },
    });
    await addRequirement(target, 'essence');
    assert.equal(patches.length, 1, 'the adder patches the recipe');
    const set = patches[0].ingredientSets[0];
    assert.equal(set.essences, undefined, 'no per-set essences map is written');
    assert.equal(set.ingredientGroups.length, 1, 'a single essence group is appended');
    assert.ok(set.ingredientGroups[0].id, 'the appended essence group carries an eager id');
    assert.equal(set.ingredientGroups[0].options.length, 1, 'the group has one essence option');
    assert.deepEqual(
      set.ingredientGroups[0].options[0].match,
      { type: 'essence', essenceId: '', amount: 1 },
      'born unnamed, at amount 1'
    );
    editHarness.remount();
  });

  it('omits Essence from the set adder when the system has no essences', async () => {
    const { target } = await mountIngredientGroups([], { props: { essenceOptions: [] } });
    await openKindMenu(target, '[data-recipe-set-id="set-1"] [data-recipe-add="ingredient"]');
    assert.deepEqual(
      menuHooks(INGREDIENT_MENU_ITEMS),
      ['ingredient-component', 'ingredient-tag'],
      'no Essence entry without essences'
    );
    editHarness.remount();
  });

  it('routes a per-step requirement add through onUpdateStep for a multi-step recipe', async () => {
    const updates = [];
    const target = await editHarness.mount(
      identityProps({
        recipe: {
          ...RECIPE,
          steps: [
            {
              id: 'sa',
              name: 'Forge',
              ingredientSets: [{ id: 'set-1', name: 'Primary', ingredientGroups: [] }],
            },
          ],
        },
        componentOptions: COMPONENT_OPTIONS,
        itemTags: ITEM_TAGS,
        onUpdateStep: (id, patch) => updates.push([id, patch]),
      })
    );
    clickTab(target, 'ingredients');
    await flushRender();
    target.querySelector('[data-sortable-disclosure="sa"]').click();
    await flushRender();
    await addRequirement(
      target,
      'tag',
      '[data-recipe-section="step-sa-ingredients"] [data-recipe-set-id="set-1"]'
    );
    assert.equal(updates.length, 1, 'onUpdateStep invoked once');
    assert.equal(updates[0][0], 'sa', 'patches the right step');
    assert.equal(
      updates[0][1].ingredientSets[0].ingredientGroups.length,
      1,
      'the step set gains a requirement'
    );
    assert.equal(
      updates[0][1].ingredientSets[0].ingredientGroups[0].options[0].match.type,
      'tags',
      'the appended requirement is a tag requirement'
    );
    editHarness.remount();
  });

  it('does not allow step reordering on the Ingredients/Results/Tools tabs (Overview only)', async () => {
    const moves = [];
    const target = await editHarness.mount(
      identityProps({
        recipe: {
          ...RECIPE,
          steps: [
            { id: 'sa', name: 'Forge' },
            { id: 'sb', name: 'Quench' },
          ],
        },
        multiStepEnabled: true,
        toolsLibrary: TOOLS_LIBRARY,
        onReorderSteps: (from, to) => moves.push([from, to]),
      })
    );
    for (const tab of ['ingredients', 'results', 'tools']) {
      clickTab(target, tab);
      await flushRender();
      const row = target.querySelector('[data-recipe-step-id="sa"]');
      assert.ok(Boolean(row), `${tab} tab shows step rows`);
      // A list declared non-reorderable draws NEITHER affordance rather than a handle that
      // reorders nothing (issue 1512), so the row is not a drag source at all.
      assert.notEqual(row.getAttribute('draggable'), 'true', `${tab} tab step row does not drag`);
      assert.ok(!row.querySelector('[data-sortable-grip]'), `${tab} tab step row draws no grip`);
      assert.ok(
        !row.querySelector('[data-sortable-move]'),
        `${tab} tab step row draws no rocker either`
      );
    }
    assert.deepEqual(moves, [], 'no reorder fires from the requirement tabs');
    editHarness.remount();
  });

  it('shows the time chip and a delete control in every requirement tab header', async () => {
    const target = await editHarness.mount(
      identityProps({
        recipe: {
          ...RECIPE,
          steps: [{ id: 'sa', name: 'Forge', timeRequirement: { hours: 1 } }],
        },
        toolsLibrary: TOOLS_LIBRARY,
      })
    );
    for (const tab of ['ingredients', 'results', 'tools']) {
      clickTab(target, tab);
      await flushRender();
      assert.ok(
        target.querySelector('[data-recipe-step-time="sa"]'),
        `${tab} header shows the time chip`
      );
      assert.ok(
        target.querySelector('[data-recipe-step-delete="sa"]'),
        `${tab} header shows the delete control`
      );
    }
    editHarness.remount();
  });

  it('routes a step delete to onDeleteStep tagged with the originating tab context', async () => {
    const deletes = [];
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, steps: [{ id: 'sa', name: 'Forge' }] },
        toolsLibrary: TOOLS_LIBRARY,
        onDeleteStep: (id, context) => deletes.push([id, context]),
      })
    );
    clickTab(target, 'ingredients');
    await flushRender();
    target.querySelector('[data-recipe-step-delete="sa"]').click();
    assert.deepEqual(
      deletes.at(-1),
      ['sa', 'ingredients'],
      'delete from Ingredients tags the ingredients context'
    );

    clickTab(target, 'results');
    await flushRender();
    target.querySelector('[data-recipe-step-delete="sa"]').click();
    assert.deepEqual(
      deletes.at(-1),
      ['sa', 'results'],
      'delete from Results tags the results context'
    );

    clickTab(target, 'tools');
    await flushRender();
    target.querySelector('[data-recipe-step-delete="sa"]').click();
    assert.deepEqual(deletes.at(-1), ['sa', 'tools'], 'delete from Tools tags the tools context');
    editHarness.remount();
  });

  it('shows the recipe-level tools section plus per-step tool sections on the Tools tab', async () => {
    const updates = [];
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, toolIds: ['tool-anvil'], steps: [{ id: 'sa', name: 'Forge' }] },
        toolsLibrary: TOOLS_LIBRARY,
        onUpdateStep: (id, patch) => updates.push([id, patch]),
      })
    );
    clickTab(target, 'tools');
    await flushRender();
    // Recipe-level (global) tools section (idPrefix '') shows the recipe-wide tool.
    assert.ok(
      target.querySelector('[data-recipe-section="tools"] [data-recipe-tool-id="tool-anvil"]'),
      'recipe-level tools section lists the recipe-wide tool'
    );
    // Per-step tool sections render ALWAYS-OPEN on the Tools tab (issue 643 §C1).
    const stepTools = target.querySelector('[data-recipe-section="step-sa-tools"]');
    assert.ok(stepTools, 'the per-step tools section renders without expanding');
    stepTools.querySelector('.manager-recipe-tools-trigger').click();
    await flushRender();
    document.querySelectorAll('.manager-travel-option').forEach((option) => {
      if (/Hammer/.test(option.textContent)) option.click();
    });
    await flushRender();
    assert.equal(updates.at(-1)[0], 'sa', 'adding a per-step tool patches the step');
    assert.deepEqual(
      updates.at(-1)[1].toolIds,
      ['tool-hammer'],
      'the chosen tool id is appended to the step toolIds'
    );
    editHarness.remount();
  });

  it('renders Recipe Tool rows as identity and removal only', async () => {
    const target = await editHarness.mount(
      identityProps({
        recipe: {
          ...RECIPE,
          toolIds: ['tool-hammer'],
          toolBonusModes: { 'tool-hammer': 'never' },
        },
        toolsLibrary: TOOLS_LIBRARY,
      })
    );
    clickTab(target, 'tools');
    await flushRender();

    const row = target.querySelector(
      '[data-recipe-section="tools"] [data-recipe-tool-id="tool-hammer"]'
    );
    assert.ok(row, 'the required Tool identity renders');
    assert.equal(
      row.querySelectorAll('select, [data-recipe-tool-bonus-mode]').length,
      0,
      'Recipe Tool rows expose no policy control'
    );
    assert.doesNotMatch(row.textContent, /not consumed|Highest only|Never|Always/i);
    assert.ok(row.querySelector('[data-recipe-remove="tool"]'), 'the remove action remains');
    editHarness.remount();
  });

  it('shows per-set Tool authoring only for named routed-by-ingredients sets', async () => {
    const target = await editHarness.mount(
      identityProps({
        routingProvider: 'ingredientSet',
        recipe: {
          ...RECIPE,
          ingredientSets: [
            {
              id: 'set-a',
              name: 'Hot forge',
              toolIds: ['tool-hammer'],
              ingredientGroups: [],
            },
            {
              id: 'set-b',
              name: '  ',
              toolIds: ['tool-anvil'],
              ingredientGroups: [],
            },
          ],
        },
        toolsLibrary: TOOLS_LIBRARY,
      })
    );
    clickTab(target, 'tools');
    await flushRender();

    const cards = target.querySelectorAll('[data-recipe-tools-ingredient-set]');
    assert.equal(cards.length, 1, 'only the named eligible set gets Tool authoring');
    assert.equal(cards[0].dataset.recipeToolsIngredientSet, 'set-a');
    const name = cards[0].querySelector('[data-recipe-tools-set-field="name"]');
    assert.equal(name.value, 'Hot forge');
    assert.ok(
      name.closest('.fabricate-set-card-head'),
      'the Tool scope is the set card the Results tab draws'
    );
    editHarness.remount();
  });

  it('renames a set on the Tools tab, and refuses an empty name with a note', async () => {
    const patches = [];
    const target = await editHarness.mount(
      identityProps({
        routingProvider: 'ingredientSet',
        recipe: {
          ...RECIPE,
          ingredientSets: [{ id: 'set-a', name: 'Hot forge', toolIds: [], ingredientGroups: [] }],
        },
        toolsLibrary: TOOLS_LIBRARY,
        onUpdateRecipe: (patch) => {
          patches.push(patch);
        },
      })
    );
    clickTab(target, 'tools');
    await flushRender();
    const card = target.querySelector('[data-recipe-tools-ingredient-set="set-a"]');
    const name = card.querySelector('[data-recipe-tools-set-field="name"]');
    const status = target.querySelector('[data-recipe-tools-set-status]');
    assert.equal(status.getAttribute('role'), 'status', 'one live region, present before any edit');
    assert.ok(status.classList.contains('visually-hidden'));
    assert.equal(status.textContent, '', 'nothing announced yet');
    assert.ok(!card.querySelector('[data-recipe-tools-set-note]'), 'no note before a refusal');
    name.value = 'Cold forge';
    name.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
    await flushRender();
    assert.equal(patches.at(-1).ingredientSets[0].name, 'Cold forge', 'a rename writes the name');

    name.value = ' '.repeat(3);
    name.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
    await flushRender();
    assert.equal(patches.length, 1, 'an empty name writes nothing');
    assert.equal(name.value, 'Hot forge', 'the field restores the set’s name');
    const note = card.querySelector('[data-recipe-tools-set-note]');
    assert.ok(!note.hasAttribute('role'), 'the visible note is not itself live');
    assert.match(note.textContent, /needs a name to carry Tools/);
    assert.ok(
      target.querySelector('[data-recipe-tools-set-status]') === status,
      'the same region announces'
    );
    assert.match(status.textContent, /needs a name to carry Tools/);

    name.value = 'Warm forge';
    name.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
    await flushRender();
    assert.ok(!card.querySelector('[data-recipe-tools-set-note]'), 'a named set clears the note');
    assert.equal(status.textContent, '', 'and the announcement');
    editHarness.remount();
  });

  it('renames a step’s set on the Tools tab through onUpdateStep', async () => {
    const updates = [];
    const target = await editHarness.mount(
      identityProps({
        routingProvider: 'ingredientSet',
        recipe: {
          ...RECIPE,
          steps: [
            {
              id: 'sa',
              name: 'Forge',
              ingredientSets: [
                { id: 'set-a', name: 'Hot forge', toolIds: [], ingredientGroups: [] },
                { id: 'set-b', name: 'Cold forge', toolIds: [], ingredientGroups: [] },
              ],
            },
          ],
        },
        toolsLibrary: TOOLS_LIBRARY,
        onUpdateStep: (id, patch) => {
          updates.push([id, patch]);
        },
      })
    );
    clickTab(target, 'tools');
    await flushRender();
    const name = target
      .querySelector('[data-recipe-tools-ingredient-set="set-b"]')
      .querySelector('[data-recipe-tools-set-field="name"]');
    name.value = 'Quench';
    name.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
    await flushRender();
    assert.equal(updates.at(-1)[0], 'sa', 'the rename patches its step');
    assert.deepEqual(
      updates.at(-1)[1].ingredientSets.map((set) => set.name),
      ['Hot forge', 'Quench']
    );
    editHarness.remount();
  });

  it('hides all per-set Tool authoring outside routed-by-ingredients mode', async () => {
    const target = await editHarness.mount(
      identityProps({
        routingProvider: 'check',
        recipe: {
          ...RECIPE,
          toolIds: ['tool-hammer'],
          ingredientSets: [
            {
              id: 'set-a',
              name: 'Hot forge',
              toolIds: ['tool-anvil'],
              ingredientGroups: [],
            },
          ],
        },
        toolsLibrary: TOOLS_LIBRARY,
      })
    );
    clickTab(target, 'tools');
    await flushRender();

    assert.equal(target.querySelectorAll('[data-recipe-tools-ingredient-set]').length, 0);
    assert.ok(
      target.querySelector('[data-recipe-section="tools"] [data-recipe-tool-id="tool-hammer"]'),
      'recipe-wide Tool requirements remain visible'
    );
    editHarness.remount();
  });

  it('routes a per-step result add through onUpdateStep({ resultGroups }) for a multi-step recipe', async () => {
    const updates = [];
    // A routed system keeps chrome + the Add result set affordance even for an empty
    // step scope, so the GM can author the first routed result group.
    const target = await editHarness.mount(
      identityProps({
        routingProvider: 'check',
        recipe: { ...RECIPE, steps: [{ id: 'sa', name: 'Forge' }] },
        onUpdateStep: (id, patch) => updates.push([id, patch]),
      })
    );
    clickTab(target, 'results');
    await flushRender();
    // Per-step result sections render always-open on the Results tab (issue 643 §C1).
    target
      .querySelector('[data-recipe-section="step-sa-results"] [data-recipe-add="result-set"]')
      .click();
    assert.equal(updates.length, 1, 'onUpdateStep invoked once');
    assert.equal(updates[0][0], 'sa', 'patches the right step');
    // The section emits the whole replacement groups array via onChange → onUpdateResultGroups.
    assert.equal(
      updates[0][1].resultGroups.length,
      1,
      'a single group is appended to the empty step scope'
    );
    assert.ok(
      updates[0][1].resultGroups[0].id,
      'the appended group carries an eager id (assigned at add time)'
    );
    editHarness.remount();
  });

  it('removes a result group (the array shrinks; surviving groups keep id/name)', async () => {
    const { target, patches } = await mountResultGroups([
      { id: 'grp-1', name: 'Primary', results: [] },
      { id: 'grp-2', name: 'Bonus', results: [] },
    ]);
    const second = target.querySelector('[data-recipe-result-set-id="grp-2"]');
    await chooseSetCardAction(second, '[data-recipe-remove="result-set"]');
    assert.equal(patches.length, 1, 'removing a group patches the recipe once');
    assert.equal(patches[0].resultGroups.length, 1, 'the result group array shrank by one');
    assert.equal(patches[0].resultGroups[0].id, 'grp-1', 'the survivor keeps its id');
    assert.equal(patches[0].resultGroups[0].name, 'Primary', 'the survivor keeps its name');
    editHarness.remount();
  });

  it('edits a result group name, preserving its id', async () => {
    // Two groups, so the group renders with chrome (the free-text name field). A single
    // non-routed group renders chromeless (issue 643), which has no name field.
    const { target, patches } = await mountResultGroups([
      { id: 'grp-1', name: 'Primary', results: [] },
      { id: 'grp-2', name: 'Bonus', results: [] },
    ]);
    const nameInput = target.querySelector('[data-recipe-result-set-field="name"]');
    assert.equal(nameInput.value, 'Primary', 'the group name is editable and populated');
    nameInput.value = 'Renamed';
    nameInput.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
    assert.equal(patches.length, 1, 'editing the name patches the recipe');
    assert.equal(patches[0].resultGroups[0].id, 'grp-1', 'the edited group keeps its id');
    assert.equal(patches[0].resultGroups[0].name, 'Renamed', 'the new name is written');
    editHarness.remount();
  });

  it('adds an unnamed result row to a group through the Result adder (with an eager id)', async () => {
    const { target, patches } = await mountResultGroups([
      { id: 'grp-1', name: 'Primary', results: [] },
    ]);
    await addResultRow(target, '[data-recipe-result-set-id="grp-1"]');
    assert.equal(patches.length, 1, 'adding a row patches the recipe');
    const items = patches[0].resultGroups[0].results;
    assert.equal(items.length, 1, 'the group has one result item');
    assert.ok(items[0].id, 'the item carries an eager id');
    assert.equal(items[0].componentId, null, 'its own field names it');
    assert.equal(items[0].quantity, 1, 'the item defaults to quantity 1');
    editHarness.remount();
  });

  it('removes a result item (the group empties)', async () => {
    const { target, patches } = await mountResultGroups([
      { id: 'grp-1', name: 'Primary', results: [{ componentId: 'cmp-herb', quantity: 1 }] },
    ]);
    const item = target.querySelector('[data-recipe-result-item]');
    assert.ok(item, 'the result item row renders');
    item.querySelector('[data-recipe-remove="result-item"]').click();
    assert.equal(patches.length, 1, 'removing an item patches the recipe');
    assert.deepEqual(patches[0].resultGroups[0].results, [], 'the group is now empty');
    editHarness.remount();
  });

  it('never bumps an existing row: a recipe result set appends an empty one (issue 1773)', async () => {
    const { target, patches } = await mountResultGroups([
      {
        id: 'grp-1',
        name: 'Primary',
        results: [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }],
      },
    ]);
    await addResultRow(target, '[data-recipe-result-set-id="grp-1"]');
    assert.equal(patches.length, 1, 'adding patches the recipe');
    const items = patches[0].resultGroups[0].results;
    assert.deepEqual(items[0], { id: 'res-1', componentId: 'cmp-herb', quantity: 1 });
    assert.equal(items.length, 2, 'a second row is appended');
    assert.equal(items[1].componentId, null);
    editHarness.remount();
  });

  // The editor threads what a result may name besides a component (issue 1773): a prop the
  // wrapper does not forward silently leaves a result set offering component alone.
  it('offers currency and knowledge results only where the editor is told the system can award them', async () => {
    const offered = async (props) => {
      const { target } = await mountResultGroups([{ id: 'grp-1', name: 'Primary', results: [] }], {
        props,
      });
      const adder = target.querySelector(
        ':scope [data-recipe-result-set-id="grp-1"] [data-recipe-add="result-item"]'
      );
      if (adder.getAttribute('aria-haspopup') !== 'menu') {
        editHarness.remount();
        return ['component'];
      }
      adder.click();
      await flushRender();
      const kinds = [
        ...document.querySelectorAll(':scope .manager-recipe-result-menu [role="menuitem"]'),
      ].map((entry) => entry.getAttribute('data-recipe-add'));
      editHarness.remount();
      return kinds.map((hook) => hook.replace('result-', ''));
    };
    const AWARDS = {
      currencyUnits: [{ id: 'gp', label: 'Gold' }],
      currencyEnabled: true,
      recipeOptions: [{ id: 'r-sword', name: 'Forge Sword' }],
      knowledgeObservable: true,
    };
    assert.deepEqual(await offered(AWARDS), ['component', 'currency', 'knowledge']);
    assert.deepEqual(await offered({ ...AWARDS, currencyEnabled: false }), [
      'component',
      'knowledge',
    ]);
    assert.deepEqual(await offered({ ...AWARDS, knowledgeObservable: false }), [
      'component',
      'currency',
    ]);
    assert.deepEqual(await offered({ ...AWARDS, currencyUnits: [], knowledgeObservable: false }), [
      'component',
    ]);
  });

  // The system's mode reaches the Validation tab (issue 1773): a progressive set holding a group
  // is flagged there, and the editor's badge counts it.
  it('threads progressive to the Validation tab, which flags a choice group in a set', async () => {
    const choice = {
      id: 'cg',
      alternatives: [
        { id: 'a', componentId: 'cmp-herb' },
        { id: 'b', componentId: 'cmp-water' },
      ],
    };
    const { target } = await mountResultGroups([{ id: 'grp-1', results: [choice] }], {
      props: { progressive: true },
    });
    await openTab(target, 'validation');
    assert.equal(
      target.querySelector('[data-check="choiceGroupsValid"]')?.dataset.satisfied,
      'false'
    );
    assert.match(
      target.querySelector('[data-check="choiceGroupsValid"]').textContent,
      /awards every stage in order/
    );
    editHarness.remount();
  });

  // Every path the kinds reach a result set through, one each (issue 1773): a forward dropped on
  // one path leaves its sets offering component alone and its currency rows inert.
  it('threads the result kinds to a multi-step step, a routed set and the failure slot', async () => {
    const GOLD = { id: 'res-gold', kind: 'currency', unit: 'gp', quantity: 5 };
    const AWARDS = {
      currencyUnits: [{ id: 'gp', label: 'Gold' }],
      currencyEnabled: true,
      recipeOptions: [{ id: 'r-sword', name: 'Forge Sword' }],
      knowledgeObservable: true,
    };
    const PATHS = {
      'multi-step': {
        groups: [],
        recipe: {
          steps: [
            {
              id: 'st-1',
              name: 'Smelt',
              ingredientSets: [],
              resultGroups: [{ id: 'grp-gold', results: [GOLD] }],
            },
          ],
        },
        props: { multiStepEnabled: true },
      },
      routed: {
        groups: [
          { id: 'grp-gold', name: 'Rich', checkOutcomeIds: [], results: [GOLD] },
          { id: 'grp-poor', name: 'Poor', checkOutcomeIds: [], results: [] },
        ],
        props: { routingProvider: 'check' },
      },
      'failure slot': {
        groups: [
          { id: 'grp-ok', name: '', results: [] },
          { id: 'grp-gold', role: 'failure', name: '', results: [GOLD] },
        ],
        props: { simpleFailureSlot: true },
      },
      'alchemy success': {
        groups: [{ id: 'grp-gold', name: '', results: [GOLD] }],
        props: { alchemySimple: true },
      },
    };
    for (const [path, { groups, recipe = {}, props }] of Object.entries(PATHS)) {
      const { target } = await mountResultGroups(groups, {
        recipe,
        props: { ...AWARDS, ...props },
      });
      const set = target.querySelector('[data-recipe-result-set-id="grp-gold"]');
      assert.ok(set, `${path}: PRE-CONDITION, the set renders`);
      assert.ok(
        set.querySelector(':scope [data-recipe-result-item] [data-recipe-reward-body]'),
        `${path}: the currency row opens its naming body`
      );
      set.querySelector('[data-recipe-add="result-item"]').click();
      await flushRender();
      const kinds = [
        ...document.querySelectorAll(':scope .manager-recipe-result-menu [role="menuitem"]'),
      ].map((entry) => entry.getAttribute('data-recipe-add'));
      assert.deepEqual(kinds, ['result-component', 'result-currency', 'result-knowledge'], path);
      editHarness.remount();
    }
  });

  it('names a result in a pill with its image and no clear, and names an unnamed one from the search', async () => {
    const { target, patches } = await mountResultGroups([
      {
        id: 'grp-1',
        name: 'Primary',
        results: [
          { id: 'res-herb', componentId: 'cmp-herb', quantity: 1 },
          { id: 'res-open', componentId: null, quantity: 4 },
        ],
      },
    ]);
    const [named, unnamed] = target.querySelectorAll('[data-recipe-result-item]');
    const pill = named.querySelector('[data-recipe-option-chosen]');
    assert.equal(pill.textContent.trim(), 'Mountain Herb', 'the pill names the component');
    assert.equal(
      pill.querySelector(':scope .manager-recipe-option-plate > img').getAttribute('src'),
      'icons/herb.webp',
      'with its image'
    );
    assert.ok(
      !named.querySelector('[data-recipe-option-clear]'),
      'no clear: a result is re-pointed by removing it and adding another'
    );

    const field = unnamed.querySelector('[data-recipe-option-search]');
    field.focus();
    field.value = 'Pure';
    field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await flushRender();
    document.querySelector('[data-recipe-option-suggestion="cmp-water"]').click();
    await flushRender();
    assert.equal(patches.length, 1, 'naming the result patches the recipe');
    assert.deepEqual(
      patches[0].resultGroups[0].results[1],
      { id: 'res-open', componentId: 'cmp-water', quantity: 4 },
      'the component is written and the quantity is kept'
    );
    editHarness.remount();
  });

  it('a flat result row answers the retired row’s hooks (issue 1516)', async () => {
    const flat = await mountResultGroups([
      {
        id: 'grp-1',
        name: 'Primary',
        results: [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }],
      },
    ]);
    assert.deepEqual(
      missingCensusHooks(flat.target.querySelector('[data-recipe-result-item]'), 'flat'),
      []
    );
    editHarness.remount();
  });

  it('a typed rolled amount survives save and remount, Rolled and with quantity unchanged (issue 1516)', async () => {
    const start = [
      {
        id: 'grp-1',
        name: 'Primary',
        results: [{ id: 'res-1', componentId: 'cmp-herb', quantity: 3 }],
      },
    ];
    const { target, patches } = await mountResultGroups(start);
    const row = target.querySelector('[data-recipe-result-item]');
    const rolled = row.querySelector(':scope [data-recipe-option-amount-mode="rolled"] input');
    rolled.checked = true;
    rolled.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
    await flushRender();
    assert.equal(patches.length, 0, 'opening Rolled leaves the draft clean');
    const field = row.querySelector('[data-recipe-option-formula]');
    field.value = '1d4+1';
    field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await flushRender();
    // Save: the draft through the persisted model, as the recipe manager stores it.
    const saved = Recipe.fromJSON({
      ...RECIPE,
      resultGroups: patches.at(-1).resultGroups,
    }).toJSON();
    editHarness.remount();

    const reopened = await mountResultGroups(saved.resultGroups);
    const reread = reopened.target.querySelector('[data-recipe-result-item]');
    assert.ok(
      reread.querySelector(':scope [data-recipe-option-amount-mode="rolled"] input').checked
    );
    assert.equal(reread.querySelector('[data-recipe-option-formula]').value, '1d4+1');
    assert.equal(saved.resultGroups[0].results[0].quantity, 3, 'quantity is unchanged');
    editHarness.remount();
  });

  it('caps result item quantity at 9999 and floors invalid input to 1', async () => {
    const { target, patches } = await mountResultGroups([
      { id: 'grp-1', name: 'Primary', results: [{ componentId: 'cmp-herb', quantity: 2 }] },
    ]);
    const input = target.querySelector('[data-recipe-result-item] [data-recipe-option-quantity]');
    assert.equal(input.value, '2', 'the quantity input reflects the item quantity');
    // The result quantity is the shared Stepper (as in Ingredients).
    input.value = '999999';
    input.dispatchEvent(new globalThis.window.Event('blur', { bubbles: true }));
    assert.equal(
      patches.at(-1).resultGroups[0].results[0].quantity,
      9999,
      'over-cap input is capped to 9999'
    );
    input.value = '0';
    input.dispatchEvent(new globalThis.window.Event('blur', { bubbles: true }));
    assert.equal(
      patches.at(-1).resultGroups[0].results[0].quantity,
      1,
      'non-positive input floors to 1'
    );
    editHarness.remount();
  });

  it('shows a single chromeless authorable group with picker + quantity and no add/remove-set in Simple mode', async () => {
    const { target, patches } = await mountResultGroups(
      [{ id: 'grp-1', name: 'Primary', results: [{ componentId: 'cmp-herb', quantity: 3 }] }],
      { props: { complex: false }, recipe: { complex: false } }
    );
    assert.ok(
      target.querySelector('[data-recipe-result-simple]'),
      'the simple result wrapper renders'
    );
    assert.ok(
      target.querySelector('[data-recipe-result-set-id].fabricate-set-card.is-bare'),
      'the single group renders chromeless'
    );
    assert.ok(
      target.querySelector('[data-recipe-add="result-set"]') === null,
      'no Add result set button in Simple mode'
    );
    assert.ok(
      !target.querySelector('[data-recipe-result-set-id] [data-set-card-actions]'),
      'no remove-set control in Simple mode'
    );
    assert.ok(
      target.querySelector('[data-recipe-result-set-field="name"]') === null,
      'no group-name field in Simple mode'
    );
    // The single group is still fully authorable (picker + quantity).
    assert.ok(
      target.querySelector('[data-recipe-result-item] [data-recipe-option-chosen]'),
      'the component pill renders'
    );
    assert.equal(
      target.querySelector('[data-recipe-result-item] [data-recipe-option-quantity]').value,
      '3',
      'the quantity renders'
    );
    // A simple-mode edit preserves the existing group id/name.
    const input = target.querySelector('[data-recipe-result-item] [data-recipe-option-quantity]');
    input.value = '4';
    input.dispatchEvent(new globalThis.window.Event('blur', { bubbles: true }));
    assert.equal(
      patches.at(-1).resultGroups[0].id,
      'grp-1',
      'a simple-mode edit preserves the group id'
    );
    assert.equal(
      patches.at(-1).resultGroups[0].name,
      'Primary',
      'a simple-mode edit preserves the group name'
    );
    editHarness.remount();
  });

  it('materializes a real group on the first Simple-mode edit when none exists yet', async () => {
    const { target, patches } = await mountResultGroups([], {
      props: { complex: false },
      recipe: { complex: false },
    });
    assert.ok(
      target.querySelector('[data-recipe-result-simple]'),
      'the simple result wrapper renders an empty placeholder'
    );
    await addResultRow(target);
    assert.equal(patches.length, 1, 'the first edit writes the single-element groups array');
    assert.equal(patches[0].resultGroups.length, 1, 'a single group materializes');
    const addedItem = patches[0].resultGroups[0].results[0];
    assert.equal(addedItem.componentId, null, 'the group holds the added, unnamed item');
    assert.equal(addedItem.quantity, 1);
    assert.ok(addedItem.id, 'the added item carries an eager id');
    editHarness.remount();
  });

  it('shows the Add result set button for a routed system (empty scope)', async () => {
    // Routed modes need multiple result groups (one per outcome / ingredient set).
    const { target } = await mountResultGroups([], {
      props: {
        routingProvider: 'check',
        routedOutcomeTierOptions: TIER_OPTIONS,
        routedCheck: { tiers: TIER_OPTIONS },
      },
    });
    assert.ok(
      target.querySelector('[data-recipe-add="result-set"]'),
      'Add result set button shown for a routed result scope'
    );
    editHarness.remount();
  });

  it('round-trips authored resultGroups through Recipe.fromJSON().toJSON(), keeping componentId/quantity', async () => {
    const { target, patches } = await mountResultGroups([
      {
        id: 'grp-1',
        name: 'Primary',
        results: [{ id: 'res-open', componentId: null, quantity: 1 }],
      },
    ]);
    const field = target.querySelector(
      ':scope [data-recipe-result-item] [data-recipe-option-search]'
    );
    field.focus();
    await typeInto(field, 'Pure');
    document.querySelector('[data-recipe-option-suggestion="cmp-water"]').click();
    await flushRender();
    const authored = patches.at(-1).resultGroups;
    // The Recipe model assigns ids via global foundry.utils.randomID().
    const hadFoundry = 'foundry' in globalThis;
    const priorFoundry = globalThis.foundry;
    let counter = 0;
    globalThis.foundry = { utils: { randomID: () => `id-${++counter}` } };
    const roundTripped = Recipe.fromJSON({
      id: 'r1',
      name: 'Healing Draught',
      resultGroups: authored,
    }).toJSON();
    if (hadFoundry) globalThis.foundry = priorFoundry;
    else delete globalThis.foundry;
    const item = roundTripped.resultGroups[0].results[0];
    assert.equal(item.componentId, 'cmp-water', 'componentId survives the round-trip');
    assert.equal(item.quantity, 1, 'quantity survives the round-trip');
    assert.equal(
      roundTripped.resultGroups[0].name,
      'Primary',
      'group name survives the round-trip'
    );
    editHarness.remount();
  });

  it('preserves a group id AND name when editing a recipe that carries outcomeRouting/resultSelection', async () => {
    // Routing references the group by id (outcomeRouting/resultMapping) and by
    // name (check-routed resultSelection, case-insensitive), so the first edit
    // must not drop either.
    const { target, patches } = await mountResultGroups(
      [{ id: 'grp-1', name: 'Primary', results: [{ componentId: 'cmp-herb', quantity: 1 }] }],
      {
        recipe: {
          outcomeRouting: { success: 'grp-1' },
          resultSelection: { provider: 'check' },
        },
      }
    );
    // Edit the group's only item (a quantity change) — the lightest-touch edit path.
    const input = target.querySelector('[data-recipe-result-item] [data-recipe-option-quantity]');
    input.value = '5';
    input.dispatchEvent(new globalThis.window.Event('blur', { bubbles: true }));
    assert.equal(
      patches.at(-1).resultGroups[0].id,
      'grp-1',
      'the edited group keeps its routing id'
    );
    assert.equal(
      patches.at(-1).resultGroups[0].name,
      'Primary',
      'the edited group keeps its routing name'
    );
    editHarness.remount();
  });

  // Issue 1907: an empty result group on a non-terminal step is a legal authored state, so the
  // card explains it instead of flagging a gap. The terminal step's panel is untouched.
  it('tones the empty result panel neutral on an intermediate step and danger on the terminal one', async () => {
    const recipe = {
      ...RECIPE,
      steps: [
        {
          id: 'step-1',
          name: 'Fold',
          ingredientSets: [],
          resultGroups: [{ id: 'rg-1', results: [] }],
        },
        {
          id: 'step-2',
          name: 'Finish',
          ingredientSets: [],
          resultGroups: [{ id: 'rg-2', results: [] }],
        },
      ],
    };
    const target = await editHarness.mount(
      identityProps({ recipe, multiStepEnabled: true, onUpdateStep: () => {} })
    );
    clickTab(target, 'results');
    await flushRender();

    const panelFor = (stepId) =>
      target
        .querySelector(`[data-recipe-section="step-${stepId}-results"]`)
        ?.querySelector('[data-recipe-result-empty]');

    const intermediate = panelFor('step-1');
    assert.ok(Boolean(intermediate), 'the intermediate step still explains its empty group');
    assert.match(intermediate.textContent, /only advances the craft/);
    assert.ok(
      !intermediate.classList.contains('manager-recipe-result-empty'),
      'and drops the danger-bordered panel'
    );

    const terminal = panelFor('step-2');
    assert.ok(Boolean(terminal), 'the terminal step keeps its empty panel');
    assert.match(terminal.textContent, /Nothing produced on this outcome/);
    assert.ok(
      terminal.classList.contains('manager-recipe-result-empty'),
      'in the unchanged danger tone'
    );
    editHarness.remount();

    // The recipe scope passes no `isTerminalStep` at all, so it rides the prop's `true` default —
    // the same path every step-less caller of the section takes.
    const single = await mountResultGroups([{ id: 'rg-only', name: 'On success', results: [] }], {
      recipe: { steps: [] },
    });
    const recipeScope = single.target.querySelector('[data-recipe-result-empty]');
    assert.ok(Boolean(recipeScope), 'a step-less recipe still shows the empty panel');
    assert.match(recipeScope.textContent, /Nothing produced on this outcome/);
    assert.ok(
      recipeScope.classList.contains('manager-recipe-result-empty'),
      'and keeps the danger tone by default'
    );
    editHarness.remount();
  });

  // Collapsed chain editor presentation (issue 710). With the system's multi-step
  // feature OFF, a multi-step recipe presents as single-step: Overview shows the
  // preserved steps read-only (no revert control), and the Results tab edits the
  // chain's effective FINAL-step results, writing through to that step.
  it('collapses the editor to single-step when the multi-step feature is off (issue 710)', async () => {
    const recipe = {
      ...RECIPE,
      steps: [
        {
          id: 'step-1',
          name: 'Prep',
          ingredientSets: [],
          resultGroups: [{ id: 'rg-1', results: [] }],
        },
        {
          id: 'step-2',
          name: 'Finish',
          ingredientSets: [],
          resultGroups: [{ id: 'rg-2', results: [] }],
        },
      ],
    };
    const target = await editHarness.mount(
      identityProps({ recipe, multiStepEnabled: false, onUpdateStep: () => {} })
    );
    await flushRender();
    assert.ok(
      target.querySelector('[data-recipe-collapsed-note]'),
      'the collapsed steps note renders on Overview'
    );
    assert.ok(
      target.querySelector('[data-recipe-section="collapsed-steps"]'),
      'the read-only collapsed steps card renders'
    );
    assert.ok(
      target.querySelector('[data-recipe-section="recipe-step-mode"]') === null,
      'the step-mode revert control is hidden while collapsed'
    );
    assert.equal(
      target.querySelectorAll('.manager-recipe-collapsed-step').length,
      2,
      'both preserved steps are listed read-only'
    );
    editHarness.remount();
  });

  it('writes results-tab edits through to the FINAL step while collapsed (issue 710)', async () => {
    const stepPatches = [];
    const recipe = {
      ...RECIPE,
      steps: [
        {
          id: 'step-1',
          name: 'Prep',
          ingredientSets: [],
          resultGroups: [{ id: 'rg-1', name: 'A', results: [] }],
        },
        // The final step carries TWO result groups so the results section renders its
        // complex branch (with the "add result set" affordance); those are the results
        // the collapsed editor surfaces as the chain's effective output.
        {
          id: 'step-2',
          name: 'Finish',
          ingredientSets: [],
          resultGroups: [
            { id: 'rg-2a', name: 'X', results: [] },
            { id: 'rg-2b', name: 'Y', results: [] },
          ],
        },
      ],
    };
    const target = await editHarness.mount(
      identityProps({
        recipe,
        multiStepEnabled: false,
        onUpdateStep: (stepId, patch) => stepPatches.push({ stepId, patch }),
      })
    );
    clickTab(target, 'results');
    await flushRender();
    assert.ok(
      target.querySelector('[data-recipe-collapsed-results-note]'),
      'the collapsed results note renders'
    );
    const addSet = target.querySelector('[data-recipe-add="result-set"]');
    assert.ok(
      addSet,
      'the results surface renders over the final step (its two groups → complex add-set control)'
    );
    addSet.click();
    await flushRender();
    const last = stepPatches.at(-1);
    assert.ok(last, 'editing the collapsed results emits a STEP patch, not a recipe patch');
    assert.equal(last.stepId, 'step-2', 'the write goes THROUGH to the FINAL step');
    assert.equal(last.patch.resultGroups.length, 3, 'the final step gains the new result group');
    editHarness.remount();
  });
});

// The tag adder counts the system's own components by exact tag (issue 2430).
describe('RecipeEditView — the tag adder counts the system’s components (mounted)', () => {
  before(() => editHarness.setup());
  after(() => editHarness.teardown());

  // `herbal` on two components, `liquid` on one, and `rare` on none: a likely typo.
  const COMPONENT_TAG_OPTIONS = Object.freeze([
    Object.freeze({ id: 'cmp-herb', tags: ['herbal'] }),
    Object.freeze({ id: 'cmp-water', tags: ['herbal', 'liquid'] }),
  ]);
  const tagGroup = (id, tags = ['liquid']) => ({
    id,
    options: [{ quantity: 1, match: { type: 'tags', tags, tagMatch: 'any' } }],
  });
  const tagSet = (id) => ({ id, name: id, ingredientGroups: [tagGroup(`${id}-grp`)] });
  const optionText = (node) => node.textContent.replaceAll(/\s+/gu, ' ').trim();
  const openPanel = () => document.querySelector('.fabricate-picker-popover');
  const optionTitled = (tag) =>
    [...(openPanel()?.querySelectorAll('[role="option"]') ?? [])].find(
      (node) => node.title === `#${tag}`
    );

  async function openTagAdder(scope) {
    scope.querySelector('[data-recipe-add-tag]').click();
    await tick();
    await settle();
    return [...openPanel().querySelectorAll('[role="option"]')].map(optionText);
  }

  it('reads each tag’s exact component count over a flat, a multi-set and a stepped recipe', async () => {
    const shapes = {
      'one chromeless set': {
        recipe: { ingredientSets: [tagSet('set-1')] },
        scope: '[data-recipe-section="ingredients"]',
      },
      'two ingredient sets': {
        recipe: { ingredientSets: [tagSet('set-1'), tagSet('set-2')] },
        scope: '[data-recipe-set-id="set-2"]',
      },
      'a step body': {
        recipe: { steps: [{ id: 'sa', name: 'Forge', ingredientSets: [tagSet('set-1')] }] },
        scope: '[data-recipe-section="step-sa-ingredients"]',
        step: 'sa',
      },
    };
    for (const [shape, { recipe, scope, step }] of Object.entries(shapes)) {
      const target = await editHarness.mount(
        identityProps({
          recipe: { ...RECIPE, ...recipe },
          canAddSet: true,
          itemTags: ITEM_TAGS,
          componentTagOptions: COMPONENT_TAG_OPTIONS,
        })
      );
      try {
        clickTab(target, 'ingredients');
        await flushRender();
        if (step) target.querySelector(`[data-sortable-disclosure="${step}"]`).click();
        await flushRender();
        assert.deepEqual(
          await openTagAdder(target.querySelector(scope)),
          ['#herbal 2 components', '#liquid 1 component', '#rare 0 components'],
          `${shape}: every tag carries its exact count`
        );
      } finally {
        editHarness.remount();
      }
    }
  });

  it('keeps the panel open while an unheld tag is added and then a held one removed', async () => {
    const { target, patches } = await mountIngredientGroups([tagGroup('grp-1')], {
      props: { itemTags: ITEM_TAGS, componentTagOptions: COMPONENT_TAG_OPTIONS },
      controlled: true,
    });
    const chips = () =>
      [...target.querySelectorAll('[data-recipe-tag]')].map((node) => node.dataset.recipeTag);
    await openTagAdder(target);
    for (const [tag, expected] of [
      ['herbal', ['liquid', 'herbal']],
      ['liquid', ['herbal']],
    ]) {
      optionTitled(tag).click();
      await tick();
      await settle();
      assert.deepEqual(
        patches.at(-1).ingredientSets[0].ingredientGroups[0].options[0].match.tags,
        expected,
        `choosing ${tag} writes at once`
      );
      assert.deepEqual(chips(), expected, `the row's chips show the write of ${tag}`);
      assert.ok(Boolean(openPanel()), `the panel stays open after choosing ${tag}`);
      assert.equal(
        optionText(optionTitled(tag)),
        tag === 'herbal' ? '#herbal 2 components' : '#liquid 1 component'
      );
    }
    editHarness.remount();
  });
});

describe('RecipeEditView — a tag row creates an absent tag (issue 2515, mounted)', () => {
  before(() => editHarness.setup());
  after(() => editHarness.teardown());

  const tagGroup = (id) => ({
    id,
    options: [{ quantity: 1, match: { type: 'tags', tags: [], tagMatch: 'any' } }],
  });
  const tagSet = (id) => ({ id, name: id, ingredientGroups: [tagGroup(`${id}-grp`)] });

  /** The view's immediate writers, recorded, beside the tag add. */
  const IMMEDIATE_WRITERS = Object.freeze([
    'onToggleEnabled',
    'onToggleLocked',
    'onSetCategory',
    'onRemoveRecipeItem',
    'onEnterMultiStep',
    'onRevertToSingleStep',
    'onAddStep',
    'onReorderSteps',
    'onDeleteStep',
  ]);

  /**
   * RecipeEditView cannot reach `store.updateRecipe`: the header's Save owns it. The create's only
   * writes are `onCreateTag` and one draft patch, so every immediate writer stays unrecorded.
   */
  function storeProps() {
    const store = { addTag: [], persisted: [] };
    const props = {
      itemTags: ITEM_TAGS,
      onCreateTag: (tag) => {
        store.addTag.push(tag);
      },
      ...Object.fromEntries(
        IMMEDIATE_WRITERS.map((name) => [
          name,
          () => {
            store.persisted.push(name);
          },
        ])
      ),
    };
    return { store, props };
  }

  /** Open a row's tag catalogue, type `  Brine `, and press the footer. */
  async function createFrom(row) {
    row.querySelector('[data-recipe-add-tag]').click();
    await tick();
    await settle();
    const panel = document.querySelector('.fabricate-picker-popover');
    await typeInto(panel.querySelector(':scope .manager-travel-popover-search input'), '  Brine ');
    document.querySelector('[data-recipe-tag-create]').click();
    await flushRender();
  }

  it('adds the normalized tag once from a flat, a multi-set and a stepped recipe', async () => {
    const shapes = {
      'one chromeless set': {
        recipe: { ingredientSets: [tagSet('set-1')] },
        scope: '[data-recipe-section="ingredients"]',
        staged: (patch) => patch.ingredientSets[0],
      },
      'two ingredient sets': {
        recipe: { ingredientSets: [tagSet('set-1'), tagSet('set-2')] },
        scope: '[data-recipe-set-id="set-2"]',
        staged: (patch) => patch.ingredientSets[1],
      },
      'a step body': {
        recipe: { steps: [{ id: 'sa', name: 'Forge', ingredientSets: [tagSet('set-1')] }] },
        scope: '[data-recipe-section="step-sa-ingredients"]',
        step: 'sa',
        staged: (patch) => patch.ingredientSets[0],
      },
    };
    for (const [shape, { recipe, scope, step, staged }] of Object.entries(shapes)) {
      const { store, props } = storeProps();
      const drafts = [];
      const target = await editHarness.mount(
        identityProps({
          recipe: { ...RECIPE, ...recipe },
          canAddSet: true,
          multiStepEnabled: Boolean(step),
          onUpdateRecipe: (patch) => {
            drafts.push(patch);
          },
          onUpdateStep: (_stepId, patch) => {
            drafts.push(patch);
          },
          ...props,
        })
      );
      try {
        clickTab(target, 'ingredients');
        await flushRender();
        if (step) target.querySelector(`[data-sortable-disclosure="${step}"]`).click();
        await flushRender();
        await createFrom(target.querySelector(scope));
        assert.deepEqual(store.addTag, ['brine'], `${shape}: the store adds the tag once`);
        assert.deepEqual(store.persisted, [], `${shape}: and the create persists nothing`);
        assert.equal(drafts.length, 1, `${shape}: the row's tag stages into the draft`);
        assert.deepEqual(
          staged(drafts[0]).ingredientGroups[0].options[0].match.tags,
          ['brine'],
          `${shape}: as the normalized tag`
        );
      } finally {
        editHarness.remount();
      }
    }
  });

  it('adds it from an alternative added through or…', async () => {
    const { store, props } = storeProps();
    const { target } = await mountSingleGroup(
      [{ quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } }],
      { props: { ...props, componentOptions: COMPONENT_OPTIONS }, controlled: true }
    );
    await pickOrOption(target, 'grp-1', 'alternative-tag');
    const rows = target.querySelectorAll(
      ':scope [data-recipe-group-id="grp-1"] [data-recipe-option]'
    );
    assert.equal(rows.length, 2, 'the alternative is a second row');
    await createFrom(rows[1]);
    assert.deepEqual(store.addTag, ['brine']);
    assert.deepEqual(store.persisted, []);
    editHarness.remount();
  });
});

// The two mode-conditional tabs (issue 676), rehomed from the deleted RecipeContextRail.
describe('RecipeEditView — surfaces rehomed from the deleted context rail (mounted)', () => {
  before(async () => {
    await editHarness.setup();
    // The harness installs game.i18n but not fromUuid; provide a default stub.
    globalThis.foundry = {};
    globalThis.fromUuid = async () => null;
  });

  after(() => {
    delete globalThis.fromUuid;
    delete globalThis.foundry;
    editHarness.teardown();
  });

  beforeEach(() => {
    globalThis.fromUuid = async () => null;
  });

  it('renders the "Appears in" tab with no drop zone and no "link another" affordance', async () => {
    const target = await editHarness.mount(contextProps());
    await openTab(target, 'books-scrolls');
    assert.ok(
      target.querySelector('[data-recipe-section="recipe-item"]'),
      'the books & scrolls tab renders under the knowledge/item effect'
    );
    // Adding a recipe to a book is authored on Books & Scrolls. The recipe-side drop
    // zone was a SECOND authoring path for the same many-to-many and is removed.
    assert.ok(
      target.querySelector('[data-recipe-item-dropzone]') === null,
      'no drop zone: adding a recipe to a book happens on Books & Scrolls'
    );
    assert.ok(target.querySelector('[data-recipe-item-empty]'), 'shows the empty summary copy');
    editHarness.remount();
  });

  it('deep-links to Books & Scrolls', async () => {
    const opened = [];
    const target = await editHarness.mount(
      contextProps({ onOpenBooksScrolls: () => opened.push(true) })
    );
    await openTab(target, 'books-scrolls');
    target.querySelector('[data-recipe-open-books]').click();
    assert.deepEqual(opened, [true], 'the Open Books & Scrolls button routes to the owning screen');
    editHarness.remount();
  });

  // ── The deep-link's own class, and why it is asserted on the ELEMENT ──────────────────
  it('keeps the tab-action class on both deep-links, beside the primitive`s own', async () => {
    const books = await editHarness.mount(contextProps());
    await openTab(books, 'books-scrolls');
    const openBooks = books.querySelector('[data-recipe-open-books]');
    assert.equal(
      openBooks?.className,
      'fabricate-button manager-recipe-tab-action',
      'Open Books & Scrolls keeps its own class and the primitive`s'
    );
    editHarness.remount();

    const access = await editHarness.mount(
      contextProps({ visibilityEffect: { showAccess: true, showBooksScrolls: false } })
    );
    await openTab(access, 'access');
    const openAccess = access.querySelector('[data-recipe-open-access]');
    assert.equal(
      openAccess?.className,
      'fabricate-button manager-recipe-tab-action',
      'Manage access keeps its own class and the primitive`s'
    );
    editHarness.remount();
  });

  // The GATE is the tab BUTTON, not just the panel.
  it('omits both gated tabs entirely under the global visibility mode', async () => {
    const target = await editHarness.mount(
      contextProps({ visibilityEffect: { showAccess: false, showBooksScrolls: false } })
    );
    assert.ok(
      target.querySelector('[data-recipe-tab-button="books-scrolls"]') === null,
      'a globally-visible system uses no books, so the tab button is absent'
    );
    assert.ok(
      target.querySelector('[data-recipe-tab-button="access"]') === null,
      'a globally-visible system grants no per-recipe access, so the tab button is absent'
    );
    editHarness.remount();
  });

  it('enumerates every linked book (many-to-many) and unlinks one via onRemoveRecipeItem', async () => {
    globalThis.fromUuid = async () => null; // resolve to def name/img (missing → def fallback shown)
    const removed = [];
    const DEFS = [
      { id: 'ri-a', name: 'Alpha Tome', img: 'icons/a.webp', originItemUuid: 'Item.a' },
      { id: 'ri-b', name: 'Beta Scroll', img: 'icons/b.webp', originItemUuid: 'Item.b' },
    ];
    const target = await editHarness.mount(
      contextProps({
        recipe: { ...RECIPE, recipeItemId: 'ri-a', recipeItemIds: ['ri-a', 'ri-b'] },
        recipeItemDefinitions: DEFS,
        onRemoveRecipeItem: (id) => removed.push(id),
      })
    );
    await openTab(target, 'books-scrolls');
    await new Promise((r) => setTimeout(r, 10));
    const rows = target.querySelectorAll('[data-recipe-item-link]');
    assert.equal(rows.length, 2, 'both linked books are listed');
    assert.ok(target.querySelector('[data-recipe-item-link="ri-a"]'), 'lists the first book');
    assert.ok(target.querySelector('[data-recipe-item-link="ri-b"]'), 'lists the second book');

    // The per-row unlink removes only that book.
    target.querySelector('[data-recipe-item-link="ri-b"] .fabricate-icon-button.is-danger').click();
    assert.deepEqual(removed, ['ri-b'], 'unlink calls onRemoveRecipeItem with the book id');
    editHarness.remount();
  });

  it('resolves each linked book image/name from its source document', async () => {
    const DOCS = { 'Item.blue': { name: 'Blue Potion', img: 'icons/blue-potion.webp' } };
    globalThis.fromUuid = async (uuid) => DOCS[uuid] || null;
    const target = await editHarness.mount(
      contextProps({
        recipe: { ...RECIPE, recipeItemId: 'ri-blue', recipeItemIds: ['ri-blue'] },
        recipeItemDefinitions: [
          {
            id: 'ri-blue',
            name: 'Blue Def',
            img: 'icons/blue-def.webp',
            originItemUuid: 'Item.blue',
          },
        ],
      })
    );
    await openTab(target, 'books-scrolls');
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(
      target
        .querySelector('[data-recipe-item-linked] img.manager-recipe-book-thumb')
        .getAttribute('src')
        .includes('blue-potion'),
      'shows the resolved source image'
    );
    assert.ok(
      target
        .querySelector('[data-recipe-item-linked] .manager-recipe-book-name')
        .textContent.includes('Blue Potion'),
      'shows the resolved source name'
    );
    editHarness.remount();
  });

  it('renders the missing state when fromUuid resolves to null', async () => {
    globalThis.fromUuid = async () => null;
    const target = await editHarness.mount(
      contextProps({
        recipe: { ...RECIPE, recipeItemId: 'ri1', recipeItemIds: ['ri1'] },
        recipeItemDefinitions: [
          {
            id: 'ri1',
            name: 'Old Item',
            img: 'icons/svg/item-bag.svg',
            originItemUuid: 'Item.gone',
          },
        ],
      })
    );
    await openTab(target, 'books-scrolls');
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(
      target.querySelector('[data-recipe-item-missing]'),
      'missing state renders when the source item no longer resolves'
    );
    assert.ok(
      target.querySelector('[data-recipe-item-linked]'),
      'the link is retained in the missing state'
    );
    editHarness.remount();
  });

  // --- the RESTRICTED branch ----------------------------------------------------
  const RESTRICTED = { showAccess: true, showBooksScrolls: false };

  it('lists players and characters with access under the restricted mode, and no books tab', async () => {
    const target = await editHarness.mount(
      contextProps({
        visibilityEffect: RESTRICTED,
        accessPlayers: [{ id: 'u1', name: 'Ada', avatar: 'icons/ada.webp' }],
        accessCharacters: [
          {
            id: 'a1',
            name: 'Thorin',
            img: 'icons/thorin.webp',
            controlledBy: [{ id: 'u1', name: 'Ada', avatar: '', assigned: true }],
            sharedWithAllPlayers: false,
          },
        ],
      })
    );
    await openTab(target, 'access');
    assert.ok(target.querySelector('[data-recipe-section="access"]'), 'access panel renders');
    // The tab leads with the shared tab intro (an h2 + muted sub).
    assert.ok(
      target.querySelector(
        '[data-recipe-tab="access"] > .manager-recipe-tab-intro > h2.manager-recipe-tab-title'
      ),
      'the access tab is headed by the shared tab title, like Results/Tools/Validation'
    );
    assert.ok(
      target.querySelector('[data-recipe-tab-button="books-scrolls"]') === null,
      'restricted systems use no books'
    );
    assert.ok(target.querySelector('[data-recipe-access-player="u1"]'), 'lists the granted player');
    assert.ok(
      target.querySelector('[data-recipe-access-character="a1"]'),
      'lists the granted character'
    );
    assert.equal(
      target
        .querySelector('[data-recipe-access-character="a1"] [data-recipe-access-subline]')
        .textContent.trim(),
      'Played by Ada',
      'a single controller reads "Played by <name>"'
    );
    editHarness.remount();
  });

  it('says "Shared with all players" rather than naming one player when ownership.default is OWNER', async () => {
    // THE bug this field exists to prevent.
    const target = await editHarness.mount(
      contextProps({
        visibilityEffect: RESTRICTED,
        accessCharacters: [
          {
            id: 'a1',
            name: 'The Party Wagon',
            img: '',
            controlledBy: [
              { id: 'u1', name: 'Ada', avatar: '', assigned: false },
              { id: 'u2', name: 'Brin', avatar: '', assigned: false },
            ],
            sharedWithAllPlayers: true,
          },
        ],
      })
    );
    await openTab(target, 'access');
    assert.equal(
      target.querySelector('[data-recipe-access-subline]').textContent.trim(),
      'Shared with all players',
      'the whole-table grant is stated as such, never as "Played by <one name>"'
    );
    editHarness.remount();
  });

  it('renders no sub-line at all when nobody controls the granted character', async () => {
    const target = await editHarness.mount(
      contextProps({
        visibilityEffect: RESTRICTED,
        accessCharacters: [
          { id: 'a1', name: 'Orphan NPC', img: '', controlledBy: [], sharedWithAllPlayers: false },
        ],
      })
    );
    await openTab(target, 'access');
    assert.ok(
      target.querySelector('[data-recipe-access-subline]') === null,
      'an empty control set invents no attribution'
    );
    editHarness.remount();
  });

  it('collapses three or more controllers to "+N" and keeps the full list in the title', async () => {
    const target = await editHarness.mount(
      contextProps({
        visibilityEffect: RESTRICTED,
        accessCharacters: [
          {
            id: 'a1',
            name: 'Shared Hireling',
            img: '',
            controlledBy: [
              { id: 'u1', name: 'Ada', avatar: '', assigned: true },
              { id: 'u2', name: 'Brin', avatar: '', assigned: false },
              { id: 'u3', name: 'Cade', avatar: '', assigned: false },
            ],
            sharedWithAllPlayers: false,
          },
        ],
      })
    );
    await openTab(target, 'access');
    const subline = target.querySelector('[data-recipe-access-subline]');
    assert.equal(subline.textContent.trim(), 'Played by Ada +2', 'collapses to +N');
    assert.equal(
      subline.getAttribute('title'),
      'Ada, Brin, Cade',
      'the "+N" collapse never hides a name — the full list is in the title'
    );
    editHarness.remount();
  });

  it('shows an empty-grant message and still deep-links to Manage access', async () => {
    const opened = [];
    const target = await editHarness.mount(
      contextProps({ visibilityEffect: RESTRICTED, onOpenAccess: () => opened.push(true) })
    );
    await openTab(target, 'access');
    assert.ok(target.querySelector('[data-recipe-access-empty]'), 'states that nothing is granted');
    target.querySelector('[data-recipe-open-access]').click();
    assert.deepEqual(opened, [true], 'Manage access routes to the Access screen');
    editHarness.remount();
  });

  // --- category (moved to Overview, threaded through RecipeEditView) ------------
  it('disables the category selector and shows only General when no categories exist', async () => {
    const target = await editHarness.mount(identityProps({ categories: [] }));
    const trigger = target.querySelector(CATEGORY_TRIGGER);
    assert.ok(trigger, 'category selector renders on Overview');
    // The element-level `disabled` maps to the primitive's `disabled` prop, which reaches the
    // trigger BUTTON, so the state is read off the button rather than off a `<select>`.
    assert.equal(trigger.disabled, true, 'selector is disabled with no custom categories');
    // Disabled or not, the trigger shows the sole offer. `getRecipeCategoryLabel` routes the
    // General fallback through `localize` and this harness's stub returns the key, so the assertion
    // is on the key, exactly as the pre-conversion one was on the VALUE.
    assert.equal(
      selectTriggerText(target, CATEGORY_TRIGGER),
      'FABRICATE.Common.General',
      'the sole option is the General fallback'
    );
    assert.equal(
      trigger.getAttribute('title'),
      'No categories defined. Add some under Tags and Categories.',
      'the disabled trigger still tells the GM where to add one'
    );
    editHarness.remount();
  });

  it('enables the selector with custom categories and reports the current category', async () => {
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, category: 'Potions' },
        categories: ['Potions', 'Weapons'],
      })
    );
    assert.equal(
      target.querySelector(CATEGORY_TRIGGER).disabled,
      false,
      'selector is interactive with custom categories'
    );
    assert.deepEqual(
      selectOptionValues(target, CATEGORY_TRIGGER),
      ['general', 'Potions', 'Weapons'],
      'General precedes the custom categories'
    );
    closeSelectPanel(target, CATEGORY_TRIGGER);
    assert.equal(
      selectTriggerText(target, CATEGORY_TRIGGER),
      'Potions',
      'reflects the recipe category'
    );
    assert.equal(
      assertSelectHasResolvedName(target, CATEGORY_TRIGGER),
      'Category',
      'the demoted wrapper still names its trigger, through `aria-labelledby`'
    );
    // The tooltip rides `triggerTitle`: `triggerProps` cannot carry one (issue 1510).
    assert.equal(
      target.querySelector(CATEGORY_TRIGGER).getAttribute('title'),
      'Select recipe category',
      'the enabled-state tooltip survived the conversion'
    );
    editHarness.remount();
  });

  it('threads onSetCategory through RecipeEditView when a different category is chosen', async () => {
    const chosen = [];
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, category: 'general' },
        categories: ['Potions'],
        onSetCategory: (category) => chosen.push(category),
      })
    );
    chooseSelectOption(target, CATEGORY_TRIGGER, 'Potions');
    await flushRender();
    assert.deepEqual(chosen, ['Potions'], 'onSetCategory receives the selected category');
    editHarness.remount();
  });

  // --- step mode (issue 676: rehomed from the deleted rail onto Overview) ---------
  // It lives beside the surface it governs — the steps themselves are authored on this
  // tab (RecipeStepsCard), and this control decides whether that card exists at all.
  it('hides the step-mode control when multi-step is not enabled and the recipe is single-step', async () => {
    const target = await editHarness.mount(
      identityProps({ recipe: { ...RECIPE, steps: [] }, multiStepEnabled: false })
    );
    assert.ok(
      target.querySelector('[data-recipe-section="recipe-step-mode"]') === null,
      'step-mode card is hidden'
    );
    editHarness.remount();
  });

  it('shows the step-mode control for a single-step recipe when multi-step is enabled', async () => {
    const target = await editHarness.mount(
      identityProps({ recipe: { ...RECIPE, steps: [] }, multiStepEnabled: true })
    );
    assert.ok(
      target.querySelector('[data-recipe-section="recipe-step-mode"]'),
      'step-mode card renders when enabled'
    );
    editHarness.remount();
  });

  it('still shows the step-mode control for a multi-step recipe even when the feature is off (to allow revert)', async () => {
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, steps: [{ id: 's1', name: 'Step 1', description: '' }] },
        multiStepEnabled: false,
      })
    );
    assert.ok(
      target.querySelector('[data-recipe-section="recipe-step-mode"]'),
      'step-mode card stays visible so multi-step can be reverted'
    );
    editHarness.remount();
  });

  it('shows single-step selected and fires onEnterMultiStep when switching to multi', async () => {
    const entered = [];
    const reverted = [];
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, steps: [] },
        multiStepEnabled: true,
        onEnterMultiStep: () => entered.push(true),
        onRevertToSingleStep: () => reverted.push(true),
      })
    );
    const single = target.querySelector('[data-recipe-step-mode-option="single"]');
    const multi = target.querySelector('[data-recipe-step-mode-option="multi"]');
    assert.ok(single.classList.contains('is-active'), 'single is active when there are no steps');
    assert.equal(multi.classList.contains('is-active'), false, 'multi is not active');

    // The SegmentedControl's real control is the (visually hidden) radio.
    multi.querySelector('input[type="radio"]').click();
    await flushRender();
    assert.deepEqual(entered, [true], 'choosing multi fires onEnterMultiStep');
    assert.equal(reverted.length, 0, 'revert not called when entering multi');
    editHarness.remount();
  });

  it('shows multi-step selected and fires onRevertToSingleStep when switching to single', async () => {
    const entered = [];
    const reverted = [];
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, steps: [{ id: 's1', name: 'Step 1', description: '' }] },
        onEnterMultiStep: () => entered.push(true),
        onRevertToSingleStep: () => reverted.push(true),
      })
    );
    const multi = target.querySelector('[data-recipe-step-mode-option="multi"]');
    assert.ok(multi.classList.contains('is-active'), 'multi is active when steps exist');

    target.querySelector('[data-recipe-step-mode-option="single"] input[type="radio"]').click();
    await flushRender();
    assert.deepEqual(reverted, [true], 'choosing single fires onRevertToSingleStep');
    assert.equal(entered.length, 0, 'enter not called when reverting');
    editHarness.remount();
  });

  // The Simple/Complex toggle was removed (issue 643).
  it('renders NO recipe-mode control (complexity is emergent from structure)', async () => {
    const single = await editHarness.mount(identityProps({ recipe: { ...RECIPE, steps: [] } }));
    assert.ok(
      single.querySelector('[data-recipe-section="recipe-mode"]') === null,
      'no recipe-mode section for a single-set recipe'
    );
    assert.ok(
      single.querySelector('[data-recipe-mode-option]') === null,
      'no Simple/Complex segmented control'
    );
    editHarness.remount();

    // Even a multi-set / multi-step recipe gets no toggle — there is nothing to toggle.
    const multi = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, steps: [{ id: 's1', name: 'Step 1', description: '' }] },
      })
    );
    assert.ok(
      multi.querySelector('[data-recipe-section="recipe-mode"]') === null,
      'no recipe-mode section for a multi-step recipe either'
    );
    editHarness.remount();
  });

  // The per-recipe Check/Ingredient routing sub-selector was removed when the
  // routing basis became a property of the system MODE (routedByIngredients /
  // routedByCheck). The editor renders no routing toggle.
  it('does not render a per-recipe routing toggle (routing basis is the system mode)', async () => {
    const target = await editHarness.mount(identityProps());
    assert.ok(
      target.querySelector('[data-recipe-section="recipe-routing"]') === null,
      'the routing sub-selector is gone'
    );
    editHarness.remount();
  });

  // --- the Validation tab's aggregate summary (issue 676) -------------------------
  // Rehomed from the deleted rail, which only ever showed it while this tab was open.
  async function openValidation(recipe) {
    const target = await editHarness.mount(identityProps({ recipe }));
    await openTab(target, 'validation');
    return target;
  }

  function summaryStatus(target) {
    return target
      .querySelector('[data-recipe-validation-summary]')
      .getAttribute('data-recipe-validation-summary');
  }

  function counts(target) {
    const n = (sel) => Number(target.querySelector(sel).textContent.trim());
    return {
      passing: n('[data-recipe-count-passing]'),
      warnings: n('[data-recipe-count-warnings]'),
      blocking: n('[data-recipe-count-blocking]'),
    };
  }

  const COMPLETE_RECIPE = {
    ...RECIPE,
    ingredientSets: [
      {
        id: 'set-1',
        name: 'Set 1',
        ingredientGroups: [
          {
            id: 'g1',
            options: [
              { id: 'o1', match: { type: 'component', componentId: 'cmp-herb' }, quantity: 1 },
            ],
          },
        ],
      },
    ],
    resultGroups: [
      { id: 'grp-1', name: '', results: [{ id: 'res-1', componentId: 'cmp-water', quantity: 1 }] },
    ],
  };

  it('draws the Ingredients, Results and Tools counts as bare record counts, and none at zero', async () => {
    const tabMarks = (target, id) => target.querySelector(`[data-recipe-tab-button="${id}"]`);
    const target = await openValidation({ ...COMPLETE_RECIPE, toolIds: ['tool-hammer'] });
    for (const id of ['ingredients', 'results', 'tools']) {
      const tab = tabMarks(target, id);
      assert.equal(tab.querySelector('.manager-editor-tab-count')?.textContent.trim(), '1', id);
      assert.ok(!tab.querySelector('.manager-chip'), `${id}: a record count is never a chip`);
    }
    assert.deepEqual(
      ['ingredients', 'results', 'tools'].map((id) =>
        tabMarks(target, id).getAttribute('aria-label')
      ),
      ['Ingredients, 1 ingredient', 'Results, 1 result', 'Tools, 1 tool'],
      'each count tab is spoken with the unit its numeral counts'
    );
    editHarness.remount();
    const empty = await openValidation(RECIPE);
    for (const id of ['ingredients', 'results', 'tools']) {
      assert.ok(
        !tabMarks(empty, id).querySelector('.manager-editor-tab-count'),
        `${id}: a zero draws no count`
      );
    }
    editHarness.remount();
  });

  // ── THE STRIP'S BADGE AND THE TAB'S RAIL ARE ONE READING (issue 1517, docs round) ──────────
  const UNNAMED_STEP_RECIPE = {
    ...COMPLETE_RECIPE,
    steps: [
      {
        id: 'step-1',
        name: 'Crush',
        ingredientSets: COMPLETE_RECIPE.ingredientSets,
        resultGroups: COMPLETE_RECIPE.resultGroups,
      },
      {
        id: 'step-2',
        name: '',
        ingredientSets: COMPLETE_RECIPE.ingredientSets,
        resultGroups: COMPLETE_RECIPE.resultGroups,
      },
    ],
  };

  it('badges an unnamed step with the same warnings count its own rail shows', async () => {
    const target = await openValidation(UNNAMED_STEP_RECIPE);

    assert.equal(
      target.querySelectorAll('[data-issue]').length,
      0,
      'the fixture raises no issue at all, which is what made the two numbers part'
    );
    assert.equal(counts(target).warnings, 1, 'the rail counts the unnamed step');
    assert.deepEqual(
      [
        ...target.querySelectorAll(
          '[data-recipe-tab-button="validation"] .manager-editor-tab-badge'
        ),
      ].map((node) => node.textContent.trim()),
      ['1'],
      'and so does the strip badge, which showed nothing here'
    );
    editHarness.remount();
  });

  it('renders the aggregate summary + count table as a header on the Validation tab', async () => {
    const target = await openValidation(COMPLETE_RECIPE);
    assert.ok(
      target.querySelector('[data-recipe-section="validation-summary"]'),
      'the summary section renders'
    );
    assert.ok(target.querySelector('[data-recipe-validation-summary]'), 'the summary card renders');
    assert.ok(target.querySelector('[data-recipe-validation-counts]'), 'the count table renders');
    // It is a HEADER over the grouped checks, not a replacement for them.
    const summary = target.querySelector('[data-recipe-section="validation-summary"]');
    const firstGroup = target.querySelector('[data-validation-group]');
    assert.ok(firstGroup, 'the grouped checks still render below it');
    assert.ok(
      summary.compareDocumentPosition(firstGroup) &
        globalThis.window.Node.DOCUMENT_POSITION_FOLLOWING,
      'the checks follow the summary'
    );
    editHarness.remount();
  });

  it('shows the aggregate ONLY on the Validation tab', async () => {
    const target = await editHarness.mount(identityProps({ recipe: COMPLETE_RECIPE }));
    assert.ok(
      target.querySelector('[data-recipe-validation-summary]') === null,
      'no summary while another tab is active'
    );
    await openTab(target, 'validation');
    assert.ok(
      target.querySelector('[data-recipe-validation-summary]'),
      'it appears on the Validation tab'
    );
    editHarness.remount();
  });

  it('reads clear, with every satisfied check counted, when the recipe is complete', async () => {
    const target = await openValidation(COMPLETE_RECIPE);
    assert.equal(summaryStatus(target), 'clear', 'no issues reads as clear');
    const c = counts(target);
    assert.ok(c.passing > 0, 'the satisfied structural checks are counted');
    assert.equal(c.warnings, 0);
    assert.equal(c.blocking, 0);
    editHarness.remount();
  });

  it('reads blocked when a critical issue is present', async () => {
    // No name and no result group: both are critical, enable-blocking issues.
    const target = await openValidation({ ...COMPLETE_RECIPE, name: '', resultGroups: [] });
    assert.equal(summaryStatus(target), 'blocked', 'a critical issue reads as blocked');
    assert.ok(counts(target).blocking > 0, 'the blockers are counted');
    editHarness.remount();
  });

  // THE INVARIANT the rail's "same evaluator, can never disagree" comment protected.
  it('never disagrees with the check rows it heads', async () => {
    for (const recipe of [
      COMPLETE_RECIPE,
      { ...COMPLETE_RECIPE, name: '', resultGroups: [] },
      { ...COMPLETE_RECIPE, resultGroups: [] },
    ]) {
      const target = await openValidation(recipe);
      const c = counts(target);
      const rows = [...target.querySelectorAll('.manager-recipe-val-row')];
      assert.equal(
        c.passing,
        rows.filter((r) => r.classList.contains('is-pass')).length,
        'Passing equals the number of passing rows'
      );
      assert.equal(
        c.blocking,
        rows.filter((r) => r.classList.contains('is-block')).length,
        'Blocking equals the number of blocking rows'
      );
      assert.equal(
        c.warnings,
        rows.filter((r) => r.classList.contains('is-warn')).length,
        'Warnings equals the number of warning rows'
      );
      // And the headline status is the one the rows imply.
      const expected = c.blocking > 0 ? 'blocked' : c.warnings > 0 ? 'warning' : 'clear';
      assert.equal(summaryStatus(target), expected, 'the status matches the rows below it');
      editHarness.remount();
    }
  });

  // ── THE ROW ACTION MOVES FOCUS, AND SAYS SO (issue 1517) ────────────────────────────────
  const NAMELESS_RECIPE = { ...COMPLETE_RECIPE, name: '' };

  const RESULTLESS_RECIPE = { ...COMPLETE_RECIPE, resultGroups: [] };

  // Two alternatives inside ONE requirement that expand to the same component.
  const DUPLICATE_ALTERNATIVE_RECIPE = {
    ...COMPLETE_RECIPE,
    ingredientSets: [
      {
        id: 'set-1',
        name: 'Set 1',
        ingredientGroups: [
          {
            id: 'grp-dup',
            options: [
              { id: 'o1', match: { type: 'component', componentId: 'cmp-herb' }, quantity: 1 },
              { id: 'o2', match: { type: 'component', componentId: 'cmp-herb' }, quantity: 1 },
            ],
          },
        ],
      },
    ],
  };

  // Identity, asserted as a BOOLEAN. Handing a live happy-dom element to `node:assert`
  // renders its subtree, its parents and its owner document when the assertion fails, which
  // takes the process out with a heap OOM — a real failure wearing a crash's costume, at
  // exactly the moment someone is reading it.
  function assertIs(actual, expected, message) {
    assert.equal(actual === expected, true, message);
  }

  function announcement(target) {
    return target.querySelector('[data-recipe-issue-announcement]').textContent.trim();
  }

  /**
   * Wait for a sentence that is QUEUED BEHIND A FOCUS UTTERANCE (issue 1157, adopted here at
   * 1517's review round).
   */
  async function flushAnnouncement() {
    await new Promise((resolve) => setTimeout(resolve, ANNOUNCE_AFTER_FOCUS_MS + 40));
    await flushRender();
  }

  function tabPanel(target) {
    return target.querySelector('.manager-editor-tab-panel');
  }

  async function activateIssueView(target, issueId) {
    const button = target.querySelector(`[data-issue="${issueId}"] [data-recipe-issue-view]`);
    assert.ok(button, `the ${issueId} row renders a View button`);
    button.click();
    await flushRender();
    return button;
  }

  it('hosts the live region OUTSIDE the tab chain, so the route change cannot unmount it', async () => {
    // The defect this shape exists to prevent.
    const target = await editHarness.mount(identityProps({ recipe: NAMELESS_RECIPE }));
    assert.ok(
      target.querySelector('[data-recipe-issue-announcement]'),
      'the region is in the DOM on the Overview tab, before any validation row exists'
    );
    await openTab(target, 'validation');
    assert.ok(
      target.querySelector('[data-recipe-issue-announcement]'),
      'and still on the Validation tab'
    );
    assert.equal(announcement(target), '', 'with nothing to say until an action is taken');
    editHarness.remount();
  });

  it('routes to Overview and focuses the name input for the blocked-name row', async () => {
    const target = await openValidation(NAMELESS_RECIPE);

    await activateIssueView(target, 'noName');

    assert.ok(target.querySelector('[data-recipe-tab="overview"]'), 'the route changed');
    const control = target.querySelector('[data-validation-target="recipe-name"]');
    assert.ok(control, 'the Overview tab carries the addressed control');
    assertIs(document.activeElement, control, 'and it holds focus');
    // Read off the DOM: a natively focusable element, not a div wearing a tabindex.
    assert.equal(control.tagName, 'INPUT');
    assert.equal(control.getAttribute('tabindex'), null, 'natively focusable, no tabindex needed');
    assert.equal(
      control.getAttribute('data-validation-focused'),
      '',
      'and it is marked, so a POINTER activation paints a ring the :focus reset would strip'
    );
    assert.equal(
      announcement(target),
      '',
      'and the region is EMPTY while the move is in flight — it is cleared before the move and ' +
        'written after it, which is what makes a REPEAT activation of the same row a change the ' +
        'live region announces rather than an identical string reassigned in silence'
    );

    await flushAnnouncement();
    assert.equal(
      announcement(target),
      'Overview — Recipe name',
      'the region names the destination it reached, once the focus utterance has had its turn'
    );
    editHarness.remount();
  });

  it('announces AGAIN when the same row is activated a second time', async () => {
    // THE STATE A GM REACHES BY PRESSING AGAIN because they are not sure it worked. A live region
    // announces a CHANGE of text, and the second activation composes the same sentence, so
    // assigning it was a no-op and the second press was silent. The region is cleared first, so
    // the same sentence arrives as two changes rather than one assignment. Asserting the EMPTY
    // intermediate is what makes this real: "the sentence is there afterwards" passes either way.
    const target = await openValidation(NAMELESS_RECIPE);
    await activateIssueView(target, 'noName');
    await flushAnnouncement();
    assert.equal(announcement(target), 'Overview — Recipe name');

    await openTab(target, 'validation');
    await activateIssueView(target, 'noName');
    assert.equal(announcement(target), '', 'the second activation clears the region first');

    await flushAnnouncement();
    assert.equal(announcement(target), 'Overview — Recipe name', 'and writes it again');
    editHarness.remount();
  });

  it('drops the mark once focus moves elsewhere', async () => {
    // A LEAKED MARK IS THE DEFECT INVERTED.
    const target = await openValidation(NAMELESS_RECIPE);
    await activateIssueView(target, 'noName');
    const control = target.querySelector('[data-validation-target="recipe-name"]');
    assert.equal(control.getAttribute('data-validation-focused'), '');

    target.querySelector('[data-recipe-field="description"]').focus();
    await flushRender();

    assert.equal(
      control.getAttribute('data-validation-focused'),
      null,
      'the mark is gone from the control that lost focus'
    );
    editHarness.remount();
  });

  it('focuses the offending REQUIREMENT card, which declares itself focusable', async () => {
    const target = await openValidation(DUPLICATE_ALTERNATIVE_RECIPE);

    await activateIssueView(target, 'duplicateAlternative');

    assert.ok(target.querySelector('[data-recipe-tab="ingredients"]'), 'the route changed');
    const card = target.querySelector('[data-validation-target="ingredient-group-grp-dup"]');
    assert.ok(card, 'the requirement card carries its own address');
    assertIs(document.activeElement, card, 'and it holds focus');
    // Read off the DOM. A card root is NOT natively focusable, so it must declare both.
    assert.equal(card.getAttribute('tabindex'), '-1');
    assert.equal(card.getAttribute('data-keyboard-focus'), 'true');
    assert.equal(card.getAttribute('data-validation-focused'), '');
    editHarness.remount();
  });

  it('stamps every RESULT SET card with its own address, so its producer resolves', async () => {
    // The DESTINATION half of the `result-group-<id>` pair. Its producer half.
    const target = await editHarness.mount(identityProps({ recipe: COMPLETE_RECIPE }));
    await openTab(target, 'results');
    const card = target.querySelector('[data-validation-target="result-group-grp-1"]');
    assert.ok(card, 'the result set card carries the address its producer emits');
    assert.equal(card.getAttribute('tabindex'), '-1');
    assert.equal(card.getAttribute('data-keyboard-focus'), 'true');
    editHarness.remount();
  });

  it('changes route and focuses the destination PANEL for a row that carries no focusTarget', async () => {
    // ROUTE-ONLY IS A STATED OUTCOME.
    const target = await openValidation(RESULTLESS_RECIPE);

    await activateIssueView(target, 'noResultGroup');

    assert.ok(target.querySelector('[data-recipe-tab="results"]'), 'the route still changed');
    const panel = tabPanel(target);
    assert.ok(Boolean(panel), 'the editor renders its tab panel');
    assertIs(document.activeElement, panel, 'and the panel holds focus, not `<body>`');
    // Read off the DOM, never through `isFocusable`: happy-dom focuses anything.
    assert.equal(
      panel.getAttribute('tabindex'),
      '-1',
      'a programmatic destination, not a tab stop'
    );
    assert.equal(
      panel.getAttribute('data-keyboard-focus'),
      'true',
      'and it declares itself focused'
    );
    assertIs(
      target.querySelector('[data-validation-focused]')?.tagName ?? null,
      null,
      'nothing is MARKED: the accent ring names the control a row addressed, and this row ' +
        'addressed none — the panel is where focus went, not what the row was about'
    );

    await flushAnnouncement();
    assert.equal(
      announcement(target),
      'Results',
      'and the region names the destination alone, with no control — the panel is not one'
    );
    editHarness.remount();
  });

  // The mini-list is NOT coming back: the grouped rows below ARE the list.
  it('does not reintroduce the rail check mini-list', async () => {
    const target = await openValidation(COMPLETE_RECIPE);
    assert.ok(target.querySelector('[data-recipe-rail-check]') === null, 'no rail check list');
    assert.ok(
      target.querySelector('[data-recipe-validation-issues]') === null,
      'no rail issue list'
    );
    assert.ok(
      target.querySelector('[data-recipe-validation-clear]') === null,
      'no rail All-clear pill'
    );
    editHarness.remount();
  });
});

// The Overview's section shells draw `InspectorCard`'s one box (issue 3044).
describe('RecipeEditView — the Overview section shells (mounted)', () => {
  before(() => editHarness.setup());
  after(() => editHarness.teardown());

  const STEP = { id: 's1', name: 'Step 1', description: '' };

  it('draws Step mode and the single-step Duration as one card each, with their hooks', async () => {
    const target = await editHarness.mount(
      identityProps({ recipe: { ...RECIPE, steps: [] }, multiStepEnabled: true })
    );
    assertOneCard(target, 'recipe-step-mode', 'Step mode', { note: true });
    assertOneCard(target, 'duration', 'Duration', { note: true });
    const mode = target.querySelector('[data-recipe-section="recipe-step-mode"]');
    assert.ok(mode.classList.contains('manager-recipe-step-mode-card'));
    assert.ok(
      mode.querySelector(':scope .fab-card-trailing [data-recipe-step-mode-option="single"]')
    );
    const duration = target.querySelector('[data-recipe-section="duration"]');
    assert.ok(duration.querySelector(':scope .fab-card-trailing [data-recipe-duration-summary]'));
    assert.ok(duration.querySelector(':scope [data-recipe-duration-unit] [data-stepper-input]'));
    editHarness.remount();
  });

  it('draws Step mode and the Steps card as one card each for a multi-step recipe', async () => {
    const target = await editHarness.mount(
      identityProps({ recipe: { ...RECIPE, steps: [STEP] }, multiStepEnabled: true })
    );
    assertOneCard(target, 'recipe-step-mode', 'Step mode', { note: true });
    assertOneCard(target, 'steps', 'Step durations', { note: true });
    editHarness.remount();
  });

  it('draws the collapsed steps as one card whose note is a span in the card note', async () => {
    const target = await editHarness.mount(
      identityProps({
        recipe: { ...RECIPE, steps: [STEP, { ...STEP, id: 's2', name: 'Step 2' }] },
        multiStepEnabled: false,
        onUpdateStep: () => {},
      })
    );
    assertOneCard(target, 'collapsed-steps', 'Steps (multi-step disabled)', { note: true });
    const note = target.querySelector('[data-recipe-collapsed-note]');
    assert.equal(note.tagName, 'SPAN');
    assert.ok(note.parentElement.classList.contains('fab-card-note'));
    editHarness.remount();
  });
});

// The Overview's routing card through the shell (issue 2513): the draft, the scope writes, the
// minimum threaded to the Results tab, and the zero points.
describe('RecipeEditView — the Overview routing card (mounted)', () => {
  before(() => editHarness.setup());
  after(() => editHarness.teardown());

  const tier = (id, name, success, start, end) => ({ id, name, success, start, end });
  const TIERS = [
    tier('t-high', 'High', true, 15, 20),
    tier('t-low', 'Low', true, 5, 14),
    tier('t-fail', 'Fail', false, 1, 4),
  ];
  const OFFERED = TIERS.filter((entry) => entry.success).map(({ id, name, success }) => ({
    id,
    name,
    success,
  }));
  const group = (id, checkOutcomeIds = []) => ({ id, name: id, checkOutcomeIds, results: [] });
  const tierTrigger = (id) => `[data-routing-overview-row="tier:${id}"] .fabricate-select-trigger`;
  const routingRow = (target, key) =>
    target.querySelector(`[data-recipe-section="routing"] [data-routing-overview-row="${key}"]`);

  /** The shell on `recipe`, every recipe and step patch fed back in, the Overview open. */
  async function mountRouted(recipe, props = {}) {
    let current = recipe;
    const recipePatches = [];
    const stepPatches = [];
    const target = await editHarness.mount(
      identityProps({
        componentOptions: COMPONENT_OPTIONS,
        recipe: current,
        routingProvider: 'check',
        resolutionMode: 'routedByCheck',
        routedOutcomeTierOptions: OFFERED,
        routedCheck: { tiers: TIERS, evaluation: null, gaps: [] },
        onUpdateRecipe: async (patch) => {
          recipePatches.push(patch);
          current = { ...current, ...patch };
          await editHarness.setProps({ recipe: current });
        },
        onUpdateStep: async (stepId, patch) => {
          stepPatches.push({ stepId, patch });
          const steps = current.steps.map((step) =>
            step.id === stepId ? { ...step, ...patch } : step
          );
          current = { ...current, steps };
          await editHarness.setProps({ recipe: current });
        },
        ...props,
      })
    );
    await flushRender();
    return { target, recipePatches, stepPatches, current: () => current };
  }

  it('draws the Routing card as one card, holding none, on one scope and on several (issue 3044)', async () => {
    const single = await mountRouted({ ...RECIPE, resultGroups: [group('g-a', ['t-high'])] });
    assertOneCard(single.target, 'routing', 'Routing', { note: true });
    editHarness.remount();
    const steps = ['s1', 's2'].map((id) => ({
      id,
      name: id,
      ingredientSets: [],
      resultGroups: [group(`${id}-a`)],
    }));
    const several = await mountRouted({ ...RECIPE, steps }, { multiStepEnabled: true });
    assertOneCard(several.target, 'routing', 'Routing', { note: true });
    assert.equal(several.target.querySelectorAll('[data-recipe-routing-scope]').length, 2);
    editHarness.remount();
  });

  it('re-points a tier on the Overview through the draft', async () => {
    const recipe = { ...RECIPE, resultGroups: [group('g-a', ['t-high']), group('g-b', ['t-low'])] };
    const { target, recipePatches } = await mountRouted(recipe);
    chooseSelectOption(target, tierTrigger('t-low'), 'g-a');
    await flushRender();
    assert.deepEqual(
      recipePatches.at(-1).resultGroups.map((entry) => entry.checkOutcomeIds),
      [['t-high', 't-low'], []],
      'the patch reaches the draft the header Save persists'
    );
    editHarness.remount();
  });

  it('strikes a listed success tier below the minimum on the Results tab', async () => {
    const recipe = {
      ...RECIPE,
      minSuccessOutcomeId: 't-high',
      resultGroups: [group('g-a', ['t-high']), group('g-b', ['t-low'])],
    };
    const { target } = await mountRouted(recipe);
    assert.equal(routingRow(target, 'tier:t-low').dataset.routingOverviewBlocked, 'below-minimum');
    clickTab(target, 'results');
    await flushRender();
    assert.ok(
      Boolean(target.querySelector('[data-route-sources-chip="t-low"][data-route-sources-struck]')),
      'the minimum reaches the set cards'
    );
    editHarness.remount();
  });

  it('under a roll-under sum, blocks the higher-start tier and routes the lower one', async () => {
    const recipe = {
      ...RECIPE,
      minSuccessOutcomeId: 't-low',
      resultGroups: [group('g-a', ['t-high']), group('g-b', ['t-low'])],
    };
    const { target } = await mountRouted(recipe, {
      routedCheck: { tiers: TIERS, evaluation: { product: 'sum', direction: 'under' }, gaps: [] },
    });
    const high = routingRow(target, 'tier:t-high');
    assert.equal(
      high.querySelector('.fabricate-routing-overview-blocked').textContent,
      'below this recipe’s minimum success tier'
    );
    assert.equal(routingRow(target, 'tier:t-low').dataset.routingOverviewKind, 'source');
    clickTab(target, 'results');
    await flushRender();
    assert.ok(
      Boolean(target.querySelector('[data-route-sources-chip="t-high"][data-route-sources-struck]'))
    );
    assert.ok(
      !target.querySelector('[data-route-sources-chip="t-low"][data-route-sources-struck]'),
      'the lower-start tier routes'
    );
    editHarness.remount();
  });

  it('writes a multi-step tier re-point to that step through onUpdateStep', async () => {
    const step = (id) => ({
      id,
      name: id,
      ingredientSets: [],
      resultGroups: [group(`${id}-a`), group(`${id}-b`, ['t-low'])],
    });
    const { target, stepPatches, recipePatches } = await mountRouted(
      { ...RECIPE, steps: [step('s1'), step('s2')] },
      { multiStepEnabled: true }
    );
    const scope = target.querySelector('[data-recipe-routing-scope="s2"]');
    chooseSelectOption(target, `[data-recipe-routing-scope="s2"] ${tierTrigger('t-low')}`, 's2-a');
    await flushRender();
    assert.ok(Boolean(scope));
    assert.equal(stepPatches.at(-1).stepId, 's2');
    assert.deepEqual(stepPatches.at(-1).patch.resultGroups[0].checkOutcomeIds, ['t-low']);
    assert.equal(recipePatches.length, 0);
    editHarness.remount();
  });

  it('writes a collapsed chain’s re-point to its final step, not the recipe', async () => {
    const step = (id) => ({
      id,
      name: id,
      ingredientSets: [],
      resultGroups: [group(`${id}-a`), group(`${id}-b`, ['t-low'])],
    });
    const { target, stepPatches, recipePatches } = await mountRouted(
      { ...RECIPE, steps: [step('s1'), step('s2')] },
      { multiStepEnabled: false }
    );
    assert.deepEqual(
      [...target.querySelectorAll('[data-recipe-routing-scope]')].map(
        (scope) => scope.dataset.recipeRoutingScope
      ),
      ['s2']
    );
    chooseSelectOption(target, tierTrigger('t-low'), 's2-a');
    await flushRender();
    assert.equal(stepPatches.at(-1).stepId, 's2');
    assert.equal(recipePatches.length, 0);
    editHarness.remount();
  });

  it('shows no below-minimum row on an alchemy-tiered recipe carrying a minimum', async () => {
    const recipe = {
      ...RECIPE,
      minSuccessOutcomeId: 't-high',
      resultGroups: [group('g-a', ['t-high']), group('g-b', ['t-low'])],
    };
    const { target } = await mountRouted(recipe, { resolutionMode: 'alchemy' });
    assert.ok(Boolean(routingRow(target, 'tier:t-low')));
    assert.ok(!target.querySelector('[data-routing-overview-blocked="below-minimum"]'));
    editHarness.remount();
  });

  it('writes a tier’s default target, which ends the fallback for every other tier', async () => {
    const recipe = { ...RECIPE, resultGroups: [group('High'), group('g-b')] };
    const { target, recipePatches } = await mountRouted(recipe);
    assert.ok(Boolean(target.querySelector('[data-recipe-routing-fallback-note]')));
    chooseSelectOption(target, tierTrigger('t-high'), 'High');
    await flushRender();
    assert.deepEqual(recipePatches.at(-1).resultGroups[0].checkOutcomeIds, ['t-high']);
    assert.ok(!target.querySelector('[data-recipe-routing-fallback-note]'), 'the note goes');
    assert.equal(selectTriggerText(target, tierTrigger('t-low')), 'Not routed');
    editHarness.remount();
  });

  it('adds the first result set and the first ingredient set from the card', async () => {
    let view = await mountRouted({ ...RECIPE, resultGroups: [] });
    view.target.querySelector('[data-recipe-routing-add="resultGroup"]').click();
    await flushRender();
    for (const id of ['t-high', 't-low']) {
      assert.deepEqual(selectOptionLabels(view.target, tierTrigger(id)), ['Set 1'], id);
      closeSelectPanel(view.target, tierTrigger(id));
    }
    editHarness.remount();

    view = await mountRouted(
      { ...RECIPE, ingredientSets: [], resultGroups: [group('g-a')] },
      { routingProvider: 'ingredientSet', resolutionMode: 'routedByIngredients' }
    );
    assert.equal(view.target.querySelectorAll('[data-routing-overview-row]').length, 0);
    view.target.querySelector('[data-recipe-routing-add="ingredientSet"]').click();
    await flushRender();
    assert.equal(view.target.querySelectorAll('[data-routing-overview-row]').length, 1);
    editHarness.remount();
  });
});

describe('RecipeEditView — keyed lists tolerate repeated ids (issue 2713, mounted)', () => {
  before(() => editHarness.setup());
  after(() => editHarness.teardown());

  const herb = { quantity: 1, match: { type: 'component', componentId: 'cmp-herb' } };
  const water = { quantity: 1, match: { type: 'component', componentId: 'cmp-water' } };
  const sharedIdSet = () => ({
    id: 'dup',
    name: 'Set',
    ingredientGroups: [
      { id: 'dup-grp', options: [herb] },
      { id: 'dup-grp', options: [water] },
    ],
  });
  // Alternatives sharing an id are corrupt data (`Result.validate` refuses them); this fixture
  // covers that the editor still renders them rather than crashing.
  const choice = (id) => ({
    id,
    alternatives: [
      { id: 'alt', componentId: 'cmp-herb', quantity: 1 },
      { id: 'alt', componentId: 'cmp-water', quantity: 1 },
    ],
  });

  async function mountRecipe(recipe, tab) {
    const target = await editHarness.mount(
      identityProps({
        componentOptions: COMPONENT_OPTIONS,
        recipe: { ...RECIPE, ...recipe },
      })
    );
    clickTab(target, tab);
    await flushRender();
    return target;
  }

  it('draws two ingredient sets and their requirements when each repeats an id', async () => {
    const target = await mountRecipe(
      { ingredientSets: [sharedIdSet(), sharedIdSet()] },
      'ingredients'
    );
    assert.equal(target.querySelectorAll(':scope [data-recipe-set-id="dup"]').length, 2);
    assert.equal(target.querySelectorAll(':scope [data-recipe-group]').length, 4);
    editHarness.remount();
  });

  it('draws the per-set tools of two ingredient sets that repeat an id', async () => {
    const named = (name) => ({ id: 'dup', name, toolIds: [], ingredientGroups: [] });
    const target = await editHarness.mount(
      identityProps({
        routingProvider: 'ingredientSet',
        toolsLibrary: TOOLS_LIBRARY,
        recipe: { ...RECIPE, ingredientSets: [named('Hot forge'), named('Cold forge')] },
      })
    );
    clickTab(target, 'tools');
    await flushRender();
    assert.equal(
      target.querySelectorAll(':scope [data-recipe-tools-ingredient-set="dup"]').length,
      2
    );
    editHarness.remount();
  });

  it('draws the per-set tools of a step whose ingredient sets repeat an id', async () => {
    const named = (name) => ({ id: 'dup', name, toolIds: [], ingredientGroups: [] });
    const target = await editHarness.mount(
      identityProps({
        routingProvider: 'ingredientSet',
        toolsLibrary: TOOLS_LIBRARY,
        recipe: {
          ...RECIPE,
          steps: [
            {
              id: 'step-1',
              name: 'Forge',
              ingredientSets: [named('Hot forge'), named('Cold forge')],
              resultGroups: [],
              toolIds: [],
            },
          ],
        },
      })
    );
    clickTab(target, 'tools');
    await flushRender();
    assert.equal(
      target.querySelectorAll(':scope [data-recipe-tools-ingredient-set="dup"]').length,
      2
    );
    editHarness.remount();
  });

  it('draws two result sets, and the alternatives of a choice, when each repeats an id', async () => {
    const target = await mountRecipe(
      {
        resultGroups: [
          { id: 'dup', name: 'One', results: [choice('cg')] },
          { id: 'dup', name: 'Two', results: [choice('cg')] },
        ],
      },
      'results'
    );
    assert.equal(target.querySelectorAll(':scope [data-recipe-result-set-id="dup"]').length, 2);
    assert.equal(target.querySelectorAll(':scope [data-recipe-result-group]').length, 2);
    assert.equal(
      target.querySelectorAll(':scope [data-recipe-result-group] [data-recipe-option-chosen]')
        .length,
      4
    );
    editHarness.remount();
  });
});

describe('RecipeStepsCard (mounted)', () => {
  before(async () => {
    await stepsHarness.setup();
  });

  after(() => {
    stepsHarness.teardown();
  });

  it('renders a row per step with name and description, plus an add button', async () => {
    const target = await stepsHarness.mount(stepsProps());
    const rows = target.querySelectorAll('[data-recipe-step-id]');
    assert.equal(rows.length, 2, 'one row per step');
    assert.match(target.textContent, /Gather reagents/, 'first step name shown');
    assert.match(target.textContent, /Collect the base herbs\./, 'first step description shown');
    assert.ok(target.querySelector('[data-recipe-step-add]'), 'add-a-step button present');
    stepsHarness.remount();
  });

  // ── "Add a step" is a `dashed` add.
  it('paints the footer add as the dashed role, spanning its row, and nothing else in the card', async () => {
    const target = await stepsHarness.mount(stepsProps());
    const add = target.querySelector('[data-recipe-step-add]');
    assert.ok(
      add?.classList.contains('is-dashed'),
      `the footer add takes the dashed role, got ${add?.className}`
    );
    assert.ok(
      add?.classList.contains('is-full-width'),
      `and spans its full-width <li>, got ${add?.className}`
    );
    for (const other of target.querySelectorAll('button:not([data-recipe-step-add])')) {
      assert.ok(
        !other.classList.contains('is-dashed'),
        `only the append verb is dashed, not ${other.getAttribute('data-recipe-step-delete') ? 'the step delete' : other.className}`
      );
    }
    stepsHarness.remount();
  });

  it('shows a duration trigger with the formatted time, and an Add duration trigger when none is set', async () => {
    const target = await stepsHarness.mount(stepsProps());
    const triggers = target.querySelectorAll('[data-recipe-duration-trigger]');
    assert.equal(triggers.length, 2, 'one duration trigger per step');
    assert.match(
      triggers[0].textContent,
      /2 hours, 30 minutes/,
      'time formatted from non-zero units'
    );
    assert.equal(
      triggers[0].classList.contains('is-empty'),
      false,
      'a populated trigger is not muted'
    );

    assert.match(
      triggers[1].textContent,
      /Add duration/,
      'no time requirement shows the Add duration affordance'
    );
    assert.ok(triggers[1].classList.contains('is-empty'), 'an unset duration trigger is muted');
    stepsHarness.remount();
  });

  it('emits onUpdateStep with the edited timeRequirement when a duration unit changes', async () => {
    const updates = [];
    const target = await stepsHarness.mount(
      stepsProps({ onUpdateStep: (id, patch) => updates.push([id, patch]) })
    );
    // Open step-2's (empty) duration editor and set hours to 4.
    const triggers = target.querySelectorAll('[data-recipe-duration-trigger]');
    triggers[1].click();
    await flushRender();
    // Scoped to the open popover (issue 1512): a retained collapsed body carries the same inline
    // duration steppers, so an unscoped query resolves the first one rather than this editor.
    const hoursInput = document.querySelector(
      '.manager-recipe-duration-popover [data-recipe-duration-unit="hours"] [data-stepper-input]'
    );
    assert.ok(hoursInput, 'the duration editor exposes a typeable hours input');
    hoursInput.value = '4';
    hoursInput.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    assert.equal(updates.length, 1, 'editing a unit emits exactly one patch');
    assert.equal(updates[0][0], 'step-2', 'the patch targets the edited step');
    assert.deepEqual(
      updates[0][1].timeRequirement,
      { minutes: 0, hours: 4, days: 0, months: 0, years: 0 },
      'the patch carries the rebuilt timeRequirement'
    );
    stepsHarness.remount();
  });

  it('clears the duration to null when the only non-zero unit is zeroed', async () => {
    const updates = [];
    // A single-unit step so zeroing that unit collapses the whole requirement to
    // null (the controlled prop does not update between synthetic events, so a
    // multi-unit step could not reach all-zero through sequential edits).
    const target = await stepsHarness.mount(
      stepsProps({
        steps: [{ id: 'solo', name: 'Cure', description: '', timeRequirement: { days: 2 } }],
        onUpdateStep: (id, patch) => updates.push([id, patch]),
      })
    );
    target.querySelector('[data-recipe-duration-trigger]').click();
    await flushRender();
    const daysInput = document.querySelector(
      '.manager-recipe-duration-popover [data-recipe-duration-unit="days"] [data-stepper-input]'
    );
    daysInput.value = '0';
    daysInput.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    assert.equal(updates.at(-1)[0], 'solo', 'the patch targets the edited step');
    assert.equal(updates.at(-1)[1].timeRequirement, null, 'zeroing the only unit clears to null');
    stepsHarness.remount();
  });

  it('expands a row on click and edits name via onchange', async () => {
    const updates = [];
    const target = await stepsHarness.mount(
      stepsProps({ onUpdateStep: (id, patch) => updates.push([id, patch]) })
    );
    // The collapsed body STAYS in the DOM under the maintainer's ruling (issue 1512), so what is
    // asserted is that it is hidden and inert rather than that it is absent.
    const collapsed = target.querySelector('[data-recipe-step-field="name"]');
    assert.ok(Boolean(collapsed), 'the collapsed body is retained rather than unmounted');
    const collapsedBody = collapsed.closest('.fabricate-sortable-list-body');
    assert.ok(collapsedBody.hasAttribute('hidden'), 'collapsed by default');
    assert.ok(collapsedBody.hasAttribute('inert'), 'and out of the tab order with it');
    const disclosure = target.querySelector('[data-sortable-disclosure="step-1"]');
    disclosure.click();
    await flushRender();
    const nameInput = target.querySelector('[data-recipe-step-field="name"]');
    assert.ok(nameInput, 'name input visible when expanded');
    nameInput.value = 'Forage';
    nameInput.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
    assert.deepEqual(
      updates,
      [['step-1', { name: 'Forage' }]],
      'onUpdateStep called with the new name'
    );
    stepsHarness.remount();
  });

  it('fires onAddStep and onDeleteStep', async () => {
    const added = [];
    const deleted = [];
    const target = await stepsHarness.mount(
      stepsProps({
        onAddStep: () => added.push(true),
        onDeleteStep: (id) => deleted.push(id),
      })
    );
    target.querySelector('[data-recipe-step-add]').click();
    assert.deepEqual(added, [true], 'add button fires onAddStep');
    target.querySelector('[data-recipe-step-delete="step-2"]').click();
    assert.deepEqual(deleted, ['step-2'], 'delete button fires onDeleteStep with the step id');
    stepsHarness.remount();
  });

  it('reorders via dragging a step header onto another row', async () => {
    const moves = [];
    const target = await stepsHarness.mount(
      stepsProps({ onReorderSteps: (from, to) => moves.push([from, to]) })
    );
    // The GRIP is the drag source and the ROW is the drop target (issue 1512): `dragstart` bubbles
    // to the row, so a grab inside the expanded editing body starts no drag at all.
    const firstRow = target.querySelector('[data-recipe-step-id="step-1"]');
    const grip = firstRow.querySelector('[data-sortable-grip]');
    assert.ok(!firstRow.hasAttribute('draggable'), 'the row itself is not the drag source');
    assert.equal(grip.getAttribute('draggable'), 'true', 'the grip is');
    grip.dispatchEvent(new globalThis.window.Event('dragstart', { bubbles: true }));
    target
      .querySelector('[data-recipe-step-id="step-2"]')
      .dispatchEvent(new globalThis.window.Event('drop', { bubbles: true, cancelable: true }));
    assert.deepEqual(moves, [[0, 1]], 'dropping step 1 onto step 2 reorders from index 0 to 1');
    stepsHarness.remount();
  });

  it('edits only name and description inside an expanded step (no tools/ingredients/results)', async () => {
    const target = await stepsHarness.mount(stepsProps());
    target.querySelector('[data-sortable-disclosure="step-1"]').click();
    await flushRender();
    assert.ok(
      target.querySelector('[data-recipe-step-field="name"]'),
      'name input renders when expanded'
    );
    const stepDescription = target.querySelector('[data-recipe-step-field="description"]');
    assert.ok(stepDescription, 'description input renders when expanded');
    assert.match(stepDescription.labels[0].textContent.trim(), /^Description/);
    // Requirement sections live on their own tabs, never inside the Overview step card. Asserted as
    // booleans rather than against `null`: on failure `node:assert` serialises a mounted node and
    // walks its circular tree until the heap dies.
    for (const section of ['tools', 'ingredients', 'results']) {
      assert.ok(
        !target.querySelector(`[data-recipe-section="step-step-1-${section}"]`),
        `no ${section} section inside the Overview step`
      );
    }
    stepsHarness.remount();
  });
});
