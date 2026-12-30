import { COMPANION_CONTRACT_MODULES } from '../helpers/companionContractModules.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import {
  CHOICE_GROUP_RAW_MODULES,
  KIND_MENU_RAW_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

// The raw modules the recipe editor's mounted tree copies beside its compiled components.
export const RECIPE_RAW = [
  ...FOUNDRY_BRIDGE_RAW_MODULES,
  ...LOCALIZE_OR_RAW_MODULES,
  'src/ui/svelte/apps/manager/component/startRuleEdits.js',
  'src/ui/svelte/util/listReorderAnnouncement.js',
  // `Popover`'s placement, focus and anchor modules, under the Preview's outcome chooser.
  'src/ui/svelte/actions/followAnchor.js',
  'src/ui/svelte/actions/popoverFocus.js',
  'src/ui/svelte/actions/watchFocusable.js',
  'src/ui/svelte/util/popoverLayout.js',
  // The add-new essence offer projection. The three ingredient components
  // below import it to withhold a disabled essence from their add controls.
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
  // The shared duration formatter, its Foundry binding and DurationField's value rules.
  'src/ui/svelte/util/recipeDuration.js',
  'src/ui/svelte/util/localizedRecipeDuration.js',
  'src/ui/svelte/components/durationFieldValue.js',
  // Shared currency label/icon helpers consumed by the ingredient option editor.
  'src/ui/presenters/recipeCurrency.js',
  // The line controls' pure rows, the Tool subject's description reader, the Observer service
  // the dialog defaults to and the modal chrome's focus, scrim and portal leaves.
  'src/ui/svelte/apps/manager/recipe/disclosureRows.js',
  'src/ui/svelte/apps/manager/recipe/toolDisclosureSubject.js',
  'src/utils/plainTextDescription.js',
  'src/ui/managerObserverServices.js',
  'src/ui/svelte/util/itemSheetAccess.js',
  'src/ui/svelte/actions/dismissOnOutsideClick.js',
  'src/ui/svelte/actions/portal.js',
  'src/ui/svelte/actions/scrim.js',
  'src/ui/svelte/util/modalFocus.js',
  'src/ui/svelte/util/overlayHost.js',
  'src/models/Recipe.js',
  'src/models/recipeToolDisclosures.js',
  'src/models/disclosure.js',
  'src/models/Ingredient.js',
  // Recipe, Ingredient and IngredientSet all filter their payloads through the shared
  // omitted-when-default machinery.
  'src/models/reconstructibleDefaults.js',
  'src/models/iterativeStepConfig.js',
  'src/systems/normalize/iterativeCheck.js',
  'src/systems/iterative/counterRule.js',
  'src/systems/normalize/iterativeRecord.js',
  'src/systems/normalize/iterativeCounterRule.js',
  'src/models/IngredientSet.js',
  'src/models/toolAlternatives.js',
  'src/ui/svelte/apps/manager/recipe/toolRequirementRows.js',
  'src/models/ingredientAssignment.js',
  'src/models/ingredientAllOfPlan.js',
  'src/models/ingredientPurse.js',
  'src/models/ingredientEssenceBlock.js',
  'src/models/ingredientLedger.js',
  // The essence block imports the shared essence allocator.
  'src/utils/essenceAllocation.js',
  // …and the ledger the stack-quantity accessor, the path walker and the preset table.
  'src/systems/itemStackQuantity.js',
  'src/config/stackQuantityPathPresets.js',
  'src/models/IngredientGroup.js',
  'src/models/IngredientAllOf.js',
  'src/utils/ingredientOptionLeaves.js',
  'src/models/Result.js',
  'src/utils/choiceGroupShape.js',
  'src/utils/rollFormulaRollability.js', // `Result.validate` proves a rolled amount through it.
  'src/utils/recipeCategories.js',
  // The one implementation behind both category shims; imports nothing.
  'src/utils/categoryNormalization.js',
  'src/utils/routedOutcomeKeywords.js',
  // `routedOutcomeKeywords.js` reads the failure-result policy to decide
  // which outcome tiers a result-authoring control may offer.
  'src/utils/failureResultPolicy.js',
  // Ingredient + recipeReadiness dispatch through the match-type registry.
  'src/models/match/matchTypes.js',
  // The one ingredient-kind table.
  'src/ui/svelte/components/pickerRowKinds.js',
  // The result rows' catalogue, amount error and add rule.
  'src/ui/svelte/components/resultRows.js',
  // Surplus: nothing this tree renders imports the copy module.
  'src/systems/characterModifierPrerequisiteCopy.js',
  // The validation tab consumes the pure readiness evaluator.
  'src/ui/svelte/apps/manager/recipe/recipeReadiness.js',
  // The set drafts and routing edits the sections write through, and the routing model.
  'src/ui/svelte/apps/manager/recipe/setDrafts.js',
  'src/ui/svelte/apps/manager/recipe/recipeRoutingModel.js',
  'src/ui/svelte/apps/manager/recipe/recipeRoutingEdits.js',
  'src/ui/svelte/apps/manager/recipe/resultSetSources.js',
  // The Overview routing card's scopes and rows.
  'src/ui/svelte/apps/manager/recipe/routingOverviewRows.js',
  // RecipeEditView resolves, focuses and marks the control a validation row addresses
  // through this pure leaf. This harness does validate its dependency graph,
  // so omitting it throws a named "add it to rawModules" error rather than hanging.
  'src/ui/svelte/apps/manager/validationFocus.js',
  // …and the announcement half beside it.
  'src/ui/svelte/apps/manager/validationAnnouncement.js',
  'src/ui/svelte/util/announceAfterFocus.js',
  // The validation tab localizes a signature-collision blocker row via this pure leaf.
  'src/utils/recipeActivationMessages.js',
  // The resolution-mode banner reuses the CANONICAL option list (value/icon/label/
  // desc) rather than re-authoring a MODE_INFO table. It was not in this allowlist
  // before, and a missing raw module HANGS the suite (`# cancelled`) instead of
  // failing it.
  'src/ui/svelte/apps/manager/resolutionModeOptions.js',
  // The Overview tab asks the resolver what an absent `maxModifierPicks` means before
  // deciding whether to state a pick cap at all, and RecipeEditView imports
  // the same module. This harness DOES validate its dependency graph, so omitting it
  // throws a named "add it to rawModules" error rather than hanging — unlike the manager
  // harness, whose inline list has no validator.
  'src/systems/characterLibraries.js',
  'src/systems/checkModifierResolver.js',
  'src/systems/checkModifierRouter.js',
  // …and that resolver imports these two.
  'src/systems/toolCheckBonus.js',
  'src/utils/craftingCheckExpression.js',
  // …and a fourth: the resolver ranks a rolling modifier by the deterministic
  // average this import-free leaf computes.
  'src/utils/rollExpressionAverage.js',
  'src/utils/rollFormulaRollability.js',
  // …and a third: `resolveActiveSalvageCheckFormula` delegates to the one
  // salvage `(mode, checkUsable)` derivation rather than re-deriving the pair.
  'src/systems/salvageCheckUsability.js',
  'src/utils/checkModifierPicks.js',
  // The Overview tab resolves the recipe's category label for its Category select, and maps its
  // four converted cells' option lists beside itself.
  'src/ui/svelte/apps/manager/recipe/recipeOverviewSelectOptions.js',
  'src/utils/categoryIcons.js',
  'src/utils/scalars.js',
  'src/systems/categoryTree.js',
  'src/ui/svelte/apps/manager/categoryViewOptions.js',
  'src/ui/model/categoryTreeOptions.js',
  // …which names a character-value tier by its adjustment through the shared formatter.
  'src/utils/checkAdjustmentFormat.js',
  // …and a count tier by its successes needed, the default's from the pool.
  'src/systems/normalize/checkEvaluation.js',
  'src/utils/fillPlaceholders.js',
  ...SEARCHABLE_POPOVER_RAW_MODULES,
  ...KIND_MENU_RAW_MODULES,
  ...CHOICE_GROUP_RAW_MODULES,
  // A progressive stage row draws its component's complications read-only.
  'src/ui/model/complicationSummary.js',
  // The system's macro and trigger names a stage's complication sentence reads.
  'src/ui/svelte/apps/manager/complicationVocabularies.js',
  'src/systems/characterPrerequisites.js',
  // The tag adder's exact component counts.
  'src/ui/model/vocabularyUsage.js',
  // The editor's tab counts and modifier disposition, each a leaf beside its host.
  'src/ui/svelte/apps/manager/recipe/recipeModifierDisposition.js',
  'src/ui/svelte/apps/manager/recipe/recipeTabCounts.js',
  // The Result macros' rows and the macro checks a drop goes through.
  'src/ui/svelte/apps/manager/recipe/iterative/resultMacroRows.js',
  'src/ui/model/macroReference.js',
  // The iterative Counters table's rows and copy, and the judges they read.
  'src/ui/svelte/apps/manager/recipe/iterative/iterativeCounterRows.js',
  'src/ui/svelte/apps/manager/recipe/iterative/iterativeRecipePatch.js',
  'src/ui/svelte/apps/manager/recipe/iterative/counterInstanceCopy.js',
  'src/ui/svelte/apps/manager/iterative/iterativeDifficultyModel.js',
  'src/ui/svelte/apps/manager/checks/readonlyBandPicture.js',
  'src/ui/svelte/apps/manager/iterative/iterativeFieldFaults.js',
  'src/systems/iterative/stepTerms.js',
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
  'src/ui/presenters/iterative/attemptCheckKind.js',
  // The iterative Validation rows' mapper and their words.
  'src/ui/svelte/apps/manager/recipe/iterative/iterativeRecipeReadiness.js',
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
  // The iterative Preview's dry run, check, model and tab ids, and what they import.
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
  'src/systems/appliedLibraryModifier.js',
  'src/systems/preparedCheckGrading.js',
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
  'src/systems/CoinSpenders.js',
  ...COMPANION_CONTRACT_MODULES,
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
  'src/utils/progressiveResultOrder.js',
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
  // The material choice's roving focus.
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
  'src/ui/presenters/iterative/iterativeAttempts.js',
  // A step start's contributions, named in "Started with".
  'src/ui/presenters/iterative/iterativeStartParts.js',
  'src/ui/presenters/iterative/iterativeSupply.js',
  'src/ui/presenters/iterative/workpieceStatuses.js',
  'src/ui/presenters/iterative/iterativeLabels.js',
  'src/ui/presenters/iterative/iterativeVerdict.js',
  'src/ui/presenters/runJournalActions.js',
  'src/utils/timeRequirementSeconds.js',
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
  // The Access and Requirements tabs' shared sub-line, and the prerequisite picks.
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
