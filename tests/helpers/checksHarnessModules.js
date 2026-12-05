/** The ONE dependency manifest every mounted CHECKS suite compiles against (issue 1095, BM9). */

/** Raw `.js` modules the checks editor tree imports directly or transitively (issue 1095). */
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';

export const CHECKS_TREE_RAW_MODULES = Object.freeze([
  // The ramp `BandedBar` reads its fills from (issue 1782).
  'src/ui/svelte/util/dropRateTier.js',
  // The range bar's pure geometry (issue 2431) and its own localized words (issue 2435).
  'src/ui/svelte/util/rangeBarGeometry.js',
  'src/ui/svelte/util/rangeBarText.js',
  // The optimistic hold the failure-result and combination-rule cards draw (issue 2601).
  'src/ui/svelte/util/latestRequestHold.js',
  ...FOUNDRY_BRIDGE_RAW_MODULES,
  ...LOCALIZE_OR_RAW_MODULES,
  'src/ui/svelte/util/listReorderAnnouncement.js',
  'src/ui/svelte/util/foundryIconVocabulary.js',
  'src/ui/svelte/util/foundryIconCatalogue.js',
  'src/ui/svelte/util/foundryIconCatalogue.json',
  'src/ui/svelte/util/iconPickerPopover.js',
  'src/ui/svelte/util/listboxNavigation.js',
  'src/ui/svelte/util/pickerOptionModel.js',
  'src/ui/svelte/util/appLocalizer.js',
  'src/ui/svelte/util/overlayHost.js',
  'src/ui/svelte/util/essenceIcons.js',
  'src/ui/labelInName.js',
  'src/ui/svelte/components/stepperLabels.js',
  'src/systems/characterModifierPrerequisiteCopy.js',
  'src/systems/characterPrerequisites.js',
  'src/ui/svelte/actions/dismissOnOutsideClick.js',
  'src/ui/svelte/actions/portal.js',
  'src/ui/svelte/actions/anchoredPopover.js',
  'src/ui/svelte/util/overlayBounds.js',
  'src/ui/svelte/apps/manager/checks/checksReadiness.js',
  // The fixed-range gap spans the readiness gap check reads (issue 2511).
  'src/ui/svelte/apps/manager/checks/checkRangeGaps.js',
  // The count rules and the free-text Convert the evaluator delegates to (issue 2006).
  'src/ui/svelte/apps/manager/checks/countReadiness.js',
  'src/ui/svelte/apps/manager/checks/countFormulaConversion.js',
  // The Validation tab's row-merging rules (issue 2083): a fault reads once, as its issue.
  'src/ui/svelte/apps/manager/checks/checksValidationRows.js',
  // `checksReadiness.js` grades a kept salvage/task override through the same rule the
  // component and task editors warn with (issue 2078).
  'src/ui/svelte/apps/manager/checks/checkOverrideReadiness.js',
  'src/ui/svelte/apps/manager/component/overridePlayerSees.js',
  // The studio's eight converted option vocabularies (issue 1510).
  'src/ui/svelte/apps/manager/checks/checksSelectOptions.js',
  // The Validation route's focus half (issue 1517).
  'src/ui/svelte/apps/manager/validationFocus.js',
  // …and the announcement half beside it (issue 1517, review r1): the panel fallback for a
  // route-only row, the control's accessible name, and the handoff to the module's shared
  // "move focus, then announce" ordering rule — which is why `util/announceAfterFocus.js` is
  // a raw module here too. It was five copies inside five hosts before it was one leaf.
  'src/ui/svelte/apps/manager/validationAnnouncement.js',
  'src/ui/svelte/util/announceAfterFocus.js',
  // The ONE copy map (issue 1096): the Validation route and the section-level Callout both
  // render an issue's sentence from it, so both halves of the checks tree import it.
  'src/ui/svelte/apps/manager/checks/checksCopy.js',
  // The per-mode explanation the roll section opens with (issue 1096). A pure data table,
  // imported by `CheckModeCallout.svelte`, which `ChecksView` imports statically.
  'src/ui/svelte/apps/manager/checks/checkModeCallout.js',
  // A trigger's own summary and the common-trigger presets (issue 1096). Both are pure
  // modules imported by `CheckTriggers.svelte`.
  'src/ui/svelte/apps/manager/checks/checkTriggerSummary.js',
  'src/ui/svelte/apps/manager/checks/checkTriggerPresets.js',
  // The attribute-name literals the rule group renders, hoisted out of Svelte markup so
  // `tests/view-lab-cases.test.js` can import rather than restate them (issue 1095).
  'src/ui/svelte/apps/manager/checks/modifierPolicyAttrs.js',
  'src/systems/characterLibraries.js',
  'src/systems/checkModifierResolver.js',
  'src/systems/checkModifierRouter.js',
  'src/systems/salvageCheckUsability.js',
  'src/utils/checkModifierPicks.js',
  'src/systems/toolCheckBonus.js',
  'src/utils/craftingCheckExpression.js',
  // Issue 1118: the resolver ranks a rolling modifier by the deterministic average this
  // import-free leaf computes, and the same walk is what tells it a modifier rolls at all.
  'src/utils/rollExpressionAverage.js',
  'src/utils/rollFormulaRollability.js',
  'src/utils/routedOutcomeKeywords.js',
  // Issue 1098: `routedOutcomeKeywords.js` now reads the failure-result policy to decide which
  // outcome tiers a result-authoring control may offer, so this leaf joins the closure with it.
  'src/utils/failureResultPolicy.js',
  // The formula field's quick-add chips are DERIVED from the active world through this
  // module rather than hard-coded (issue 1096), so the whole checks tree now imports it.
  'src/config/modifierExpressionSuggestions.js',
  'src/config/gatheringCharacterModifierPresets.js',
  // The outcome simulator and the odds enumerator (issue 1097), plus the engine modules they drive.
  'src/ui/svelte/apps/manager/checks/checkPreview.js',
  // The "No actor" id, a leaf `checkPreview.js` and the shared Preview-as picker both read.
  'src/ui/svelte/apps/manager/checks/previewActorId.js',
  'src/ui/svelte/apps/manager/checks/checkOdds.js',
  'src/ui/svelte/apps/manager/checks/checkPreviewModel.js',
  // The simulator's rolled readout the preview model re-exports (issue 2080).
  'src/ui/svelte/apps/manager/checks/checkReadoutModel.js',
  // The success-counting preview the model delegates to (issue 2004).
  'src/ui/svelte/apps/manager/checks/countPreviewModel.js',
  'src/ui/svelte/apps/manager/checks/checksDigestCountRows.js',
  // The shared die tiles' model and escaped renderer the readout draws through (issue 2006).
  'src/ui/presenters/countDiceTiles.js',
  'src/ui/presenters/htmlEscape.js',
  'src/utils/fillPlaceholders.js',
  'src/ui/svelte/apps/manager/checks/countInsetModel.js',
  'src/ui/svelte/apps/manager/checks/countPoolOptions.js',
  // The Difficulty card's count callouts, read from the readiness evaluator (issue 2006).
  'src/ui/svelte/apps/manager/checks/countDifficultyModel.js',
  // The Studio's adjustment labels and read-only band pictures (issue 2005).
  'src/ui/svelte/apps/manager/checks/checkAdjustmentLabel.js',
  'src/utils/checkAdjustmentFormat.js',
  'src/ui/svelte/apps/manager/checks/checkBandModel.js',
  'src/ui/svelte/apps/manager/checks/readonlyBandPicture.js',
  // The Checks route's per-activity words.
  'src/ui/svelte/apps/manager/checks/checksActivityCopy.js',
  'src/ui/svelte/apps/manager/checks/checkTargetStatus.js',
  // The Formula card's advantage notes (issue 2007).
  'src/ui/svelte/apps/manager/checks/checkAdvantageCopy.js',
  'src/systems/checkEvaluation.js',
  'src/systems/expressionReader.js',
  'src/systems/checkRoll.js',
  // `checkRoll.js` resolves and validates check targets (issue 2003), and localizes a refusal.
  'src/systems/checkTarget.js',
  'src/utils/localizeWithFallback.js',
  // `checkOdds.js` shares the count odds' 50,000-outcome cap (issue 2004).
  'src/systems/countOdds.js',
  'src/systems/countEvaluation.js',
  // `checkRoll.js` rolls and grades a count check through these (issue 2004).
  'src/systems/countCheck.js',
  'src/systems/countCheckRoll.js',
  'src/systems/countDisplayEvidence.js',
  'src/systems/countRoll.js',
  // Additional dice's read, spend and reach (issue 2008), and the acknowledgment the spend reuses.
  'src/systems/additionalDice.js',
  'src/systems/additionalDiceReach.js',
  'src/systems/countTriggerReach.js',
  'src/utils/MacroExecutor.js',
  'src/systems/runHistoryEvidence.js',
  'src/systems/runLifecycleState.js',
  'src/systems/normalize/checkEvaluation.js',
  'src/utils/randomId.js',
  'src/systems/normalize/checkAdvantage.js',
  'src/systems/normalize/checkName.js',
  // The additional-dice group's macro wells (issue 2008): the drop target and its macro checks.
  'src/ui/svelte/actions/dragDrop.js',
  'src/ui/svelte/util/dropUtils.js',
  'src/ui/model/macroReference.js',
  'src/systems/checkRollDecision.js',
  // `checkRollDecision.js` plans the keep transform the main roll takes (issue 2007).
  'src/systems/checkKeepTransform.js',
  // …from the check's one advantage offer, which the prepared authority also enforces.
  'src/systems/checkAdvantage.js',
  'src/systems/preparedDecisionPolicy.js',
  'src/systems/checkRouting.js',
  'src/systems/checkRollOutput.js',
  // `checkRollOutput.js` offers a public roll to its result card through this leaf.
  'src/systems/checkCardRolls.js',
  'src/systems/checkModifierRolls.js',
  'src/systems/bulkChatVisibility.js',
  'src/utils/progressiveAward.js',
  // The progressive PREVIEW SANDBOX derivation (issue 1097).
  'src/systems/progressiveCheckSandbox.js',
  // `checkRoll.js` evaluates a trigger's condition through the shared breakage evaluator, and that
  // module's own closure is the rest of this block.
  'src/toolBreakageRuntime.js',
  // Issue 1363 (epic 1357, PR 3): `toolBreakageRuntime.js` now resolves the EFFECTIVE tool-breakage
  // authority through the world scope rather than re-defaulting locally, so its closure gains the
  // resolver and the two pure scope modules underneath it.
  'src/systems/toolBreakageAuthority.js',
  'src/systems/toolScope.js',
  'src/systems/scopedDefinitions.js',
  'src/systems/SettingsBackedStore.js',
  'src/systems/scopedDefinitionStore.js',
  'src/utils/scalars.js',
  // Issue 1370 (epic 1357, PR 8a): `toolBreakageRuntime.js` now reads the system's TOOL LIBRARY
  // through the shared read seam as well, so the closure gains the seam and the two scope modules
  // its sibling exports need.
  'src/systems/scopedEntityReads.js',
  'src/systems/componentScope.js',
  'src/systems/essenceScope.js',
  'src/systems/worldScopeEntityGrouping.js',
  'src/utils/definitionIndex.js',
  'src/utils/sourceReferenceUnion.js',
  'src/config/flags.js',
  'src/config/stackQuantityPathPresets.js',
  'src/models/Ingredient.js',
  // Ingredient filters its payload through the shared omitted-when-default machinery
  // (issue 1135) — mechanical, like every other entry in this block.
  'src/models/reconstructibleDefaults.js',
  'src/models/IngredientGroup.js',
  'src/models/componentStartRules.js',
  'src/systems/normalize/iterativeStartRules.js',
  'src/systems/normalize/everySessionEffects.js',
  'src/systems/normalize/workpieceStatuses.js',
  'src/systems/iterative/counterRule.js',
  'src/systems/normalize/iterativeRecord.js',
  'src/systems/normalize/iterativeCounterRule.js',
  'src/models/Tool.js',
  'src/models/match/matchTypes.js',
  'src/systems/itemStackQuantity.js',
  'src/utils/objectPath.js',
  // The shared, GM-configurable player-character predicate (issue 1024).
  'src/config/playerCharacterTypes.js',
  // The activity glyphs, the rail's docs links, and the iterative check's sections, activation
  // and tier usage, with the landing and difficulty readers they draw on (issue 3087).
  'src/ui/svelte/apps/manager/checks/checksNav.js',
  'src/ui/svelte/apps/manager/checks/checksDocsLinks.js',
  'src/ui/svelte/apps/manager/checks/iterative/iterativeCheckSections.js',
  'src/ui/svelte/apps/manager/checks/iterative/difficultyTierUsage.js',
  'src/ui/svelte/apps/manager/iterative/iterativeFaultCopy.js',
  'src/systems/iterative/checkLanding.js',
  'src/systems/iterative/iterativeReadinessMessages.js',
  'src/systems/iterative/actionDifficulty.js',
  'src/systems/craftingCheckRefusal.js',
  'src/systems/normalize/iterativeCheck.js',
]);

/**
 * Every `.svelte` module in the checks editor tree, plus the shared primitives those components
 * render.
 */
export const CHECKS_TREE_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/components/IconPicker.svelte',
  'src/ui/svelte/components/ModifierPillSelect.svelte',
  // `SelectionCheckbox` and `StatusPill` left this closure with issue 1096's parity round: the
  // modifier row's eligibility control was a checkbox plus an inert pill, and it is now ONE
  // `aria-pressed` toggle button that the card renders itself.
  'src/ui/svelte/components/FillBar.svelte',
  // The odds histogram's rows (issue 1782).
  'src/ui/svelte/components/BandedBar.svelte',
  'src/ui/svelte/components/Medallion.svelte',
  'src/ui/svelte/components/RowDisclosure.svelte',
  // The product's ONE ordered list (issue 1512), which the difficulty-tier card renders, and the
  // icon button it draws every one of its controls through.
  'src/ui/svelte/components/SortableList.svelte',
  'src/ui/svelte/components/IconButton.svelte',
  // Each trigger is a rule row restating itself as a rule sentence (issue 1782).
  'src/ui/svelte/components/RuleRow.svelte',
  'src/ui/svelte/components/RuleSentence.svelte',
  'src/ui/svelte/components/ThresholdBandStrip.svelte',
  // The range bar's marker (issue 2431).
  'src/ui/svelte/components/RangeBarMarker.svelte',
  'src/ui/svelte/components/Stepper.svelte',
  // The shared labelled-field primitive (issue 1428).
  'src/ui/svelte/components/Field.svelte',
  // The shared button primitive. Every list in the studio is extended by the prototype's
  // full-width dashed control, which is this primitive's `dashed` role (issue 1096).
  'src/ui/svelte/components/Button.svelte',
  // The shared on/off switch (issue 1040).
  'src/ui/svelte/components/StatusToggle.svelte',
  // The shared card shell (issue 1427).
  'src/ui/svelte/components/InspectorCard.svelte',
  'src/ui/svelte/components/Callout.svelte',
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/EditorValidationSurface.svelte',
  'src/ui/svelte/components/EmptyState.svelte',
  // `Chip.svelte` travels with it since issue 1371: `IconFactRow` renders the manager's ONE chip
  // for its trailing badge, so it is now in the row's STATIC closure.
  'src/ui/svelte/apps/manager/IconFactRow.svelte',
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/RadioCardGroup.svelte',
  'src/ui/svelte/components/RollDataExpressionInput.svelte',
  // The manager's ONE searchable picker.
  'src/ui/svelte/components/SearchablePopover.svelte',
  // The shared one-of-n picker (issue 1510). The checks studio renders it at each converted select
  // site; omitting a rendered .svelte module makes the mounted harness hang rather than fail.
  'src/ui/svelte/components/Select.svelte',
  'src/ui/svelte/components/SearchablePopoverPanel.svelte',
  'src/ui/svelte/components/ToggleCard.svelte',
  // The On-failure section's failure-result policy card (issue 1098), rendered by all
  // three activity routes and by the alchemy branch through one snippet in `ChecksView`.
  'src/ui/svelte/apps/manager/checks/CheckFailurePolicy.svelte',
  // The Formula card's `In the roll prompt` group and the routed outcome row (issue 2005).
  'src/ui/svelte/apps/manager/checks/CheckPromptOptions.svelte',
  'src/ui/svelte/apps/manager/checks/CheckCharacterValueField.svelte',
  'src/ui/svelte/apps/manager/checks/CheckCountInputField.svelte',
  'src/ui/svelte/apps/manager/checks/CheckCountInset.svelte',
  'src/ui/svelte/apps/manager/checks/CheckCountPoolFields.svelte',
  // The pool's additional-dice group and the option well it shares with the roll-prompt group.
  'src/ui/svelte/apps/manager/checks/CheckAdditionalDiceFields.svelte',
  'src/ui/svelte/apps/manager/checks/CheckOptionGroup.svelte',
  'src/ui/svelte/components/Well.svelte',
  'src/ui/svelte/components/ItemDropZone.svelte',
  'src/ui/svelte/apps/manager/checks/CheckOutcomeRow.svelte',
  // The progressive editor's roll-under refusal (issue 2005).
  'src/ui/svelte/components/Notice.svelte',
  'src/ui/svelte/components/SegmentedControl.svelte',
  'src/ui/svelte/apps/manager/checks/CheckOddsPanel.svelte',
  'src/ui/svelte/apps/manager/checks/CheckOutcomePreview.svelte',
  // The rolled readout's eyebrow (issue 2080) and a count roll's shared die tiles (issue 2006).
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/DiceTiles.svelte',
  // THE manager's editor tab strip (issue 1362).
  'src/ui/svelte/components/EditorTabs.svelte',
  'src/ui/svelte/apps/manager/checks/ChecksEditorTabs.svelte',
  // The rail's Preview-as picker, shared with the salvage and task check overrides (issue 2005).
  'src/ui/svelte/apps/manager/checks/PreviewAsPicker.svelte',
  'src/ui/svelte/apps/manager/checks/ChecksRightMenu.svelte',
  // The rail's Landing Outcome picker and every activity's one off pane (issue 3087).
  'src/ui/svelte/apps/manager/checks/iterative/CheckLandingField.svelte',
  'src/ui/svelte/apps/manager/checks/ChecksOffPane.svelte',
  'src/ui/svelte/apps/manager/checks/ChecksValidationTab.svelte',
  'src/ui/svelte/apps/manager/checks/CraftingModifierCatalogueCard.svelte',
  // The catalogue's entry row, extracted so the Tool Studio's check-bonus picker draws the same one
  // (issue 1373, maintainer round 4).
  'src/ui/svelte/apps/manager/ModifierLibraryRow.svelte',
]);

/** The three check EDITORS beside the tree above, for a suite mounting one directly (issue 2005). */
export const CHECK_EDITOR_RAW_MODULES = Object.freeze([...CHECKS_TREE_RAW_MODULES]);

export const CHECK_EDITOR_COMPILED_MODULES = Object.freeze([
  ...CHECKS_TREE_COMPILED_MODULES,
  'src/ui/svelte/apps/manager/checks/CheckDcMacroCard.svelte',
  'src/ui/svelte/apps/manager/checks/CheckNameCard.svelte',
  'src/ui/svelte/apps/manager/checks/CheckDifficultyCard.svelte',
  'src/ui/svelte/apps/manager/checks/CheckFormulaFields.svelte',
  'src/ui/svelte/apps/manager/checks/CheckRecipeTiers.svelte',
  'src/ui/svelte/apps/manager/checks/CheckTriggers.svelte',
  'src/ui/svelte/apps/manager/checks/CraftingCheckEditor.svelte',
  'src/ui/svelte/apps/manager/checks/SimpleCraftingCheckEditor.svelte',
  'src/ui/svelte/apps/manager/checks/CheckAwardMode.svelte',
  'src/ui/svelte/apps/manager/checks/ProgressiveCraftingCheckEditor.svelte',
]);
