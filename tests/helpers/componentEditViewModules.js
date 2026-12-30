/** The mount-harness module closure of `ComponentEditView.svelte`. */

import { resolve } from 'node:path';

import { COMPONENT_SCOPE_LEAF_MODULES } from './componentScopeMountModules.js';
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';
import {
  CHECK_TARGET_RAW_MODULES,
  createMountedComponentHarness,
  RESULT_ROW_COMPILED_MODULES,
  RESULT_ROW_RAW_MODULES,
  TYPEAHEAD_RUNE_MODULES,
} from './svelte-component-harness.js';

/**
 * The Starting counters card's own closure: its rule rows, the iterative amount field
 * and the readiness and expression modules they judge with.
 */
export const START_RULES_RAW_MODULES = Object.freeze([
  'src/config/flags.js',
  'src/config/stackQuantityPathPresets.js',
  'src/models/Ingredient.js',
  'src/models/disclosure.js',
  'src/models/IngredientGroup.js',
  'src/models/IngredientAllOf.js',
  'src/utils/ingredientOptionLeaves.js',
  'src/models/Tool.js',
  'src/models/componentStartRules.js',
  'src/models/iterativeStepConfig.js',
  'src/models/match/matchTypes.js',
  'src/systems/checkRouting.js',
  'src/systems/craftingCheckRefusal.js',
  'src/systems/itemStackQuantity.js',
  'src/systems/iterative/actionAdjustments.js',
  'src/systems/iterative/actionDifficulty.js',
  'src/systems/iterative/adjustmentReadiness.js',
  'src/systems/iterative/stepTerms.js',
  'src/systems/iterative/attemptPrerequisites.js',
  'src/systems/iterative/checkLanding.js',
  'src/systems/iterative/circumstanceAdvance.js',
  'src/systems/iterative/circumstanceReadiness.js',
  'src/systems/iterative/counterRule.js',
  'src/systems/normalize/iterativeRecord.js',
  'src/systems/normalize/iterativeCounterRule.js',
  'src/systems/iterative/everySessionPhase.js',
  'src/systems/iterative/expression.js',
  'src/systems/iterative/expressionReadiness.js',
  'src/systems/iterative/iterativeReadiness.js',
  'src/systems/iterative/iterativeReadinessMessages.js',
  'src/systems/iterative/iterativeTerms.js',
  'src/systems/iterative/materialBasis.js',
  'src/systems/iterative/worldMaterialBasis.js',
  'src/systems/iterative/preflightAttempt.js',
  'src/systems/iterative/iterativeRefusals.js',
  'src/systems/iterative/sessionSupply.js',
  'src/systems/iterative/startRuleReadiness.js',
  'src/systems/iterative/workpieceStatusPhase.js',
  'src/systems/iterative/workpieceStatusReadiness.js',
  'src/systems/normalize/everySessionEffects.js',
  'src/systems/iterative/actionCategory.js',
  'src/systems/normalize/iterativeAdjustments.js',
  'src/systems/normalize/iterativeCheck.js',
  'src/systems/normalize/iterativeCircumstances.js',
  'src/systems/normalize/iterativeLibrary.js',
  'src/systems/normalize/iterativeRuleLists.js',
  'src/systems/normalize/iterativeSessionSupply.js',
  'src/systems/normalize/iterativeStartRules.js',
  'src/systems/normalize/workpieceStatuses.js',
  'src/systems/scopedEntityReads.js',
  'src/systems/toolBreakageAuthority.js',
  'src/toolBreakageRuntime.js',
  'src/ui/svelte/apps/manager/component/startRuleEdits.js',
  'src/ui/svelte/apps/manager/iterative/counterRuleSources.js',
  'src/ui/svelte/apps/manager/iterative/iterativeFieldFaults.js',
  'src/ui/svelte/apps/manager/iterative/iterativeFaultCopy.js',
  'src/ui/model/iterativeLibraryNames.js',
  'src/ui/svelte/apps/manager/iterative/iterativeLibraryModel.js',
  'src/utils/definitionIndex.js',
  'src/utils/failureResultPolicy.js',
  'src/utils/objectPath.js',
  'src/utils/recipeActivationMessages.js',
  'src/utils/routedOutcomeKeywords.js',
]);
export const START_RULES_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/apps/manager/component/IterativeStartingCountersCard.svelte',
  'src/ui/svelte/apps/manager/component/StartRuleRows.svelte',
  'src/ui/svelte/apps/manager/iterative/ActionExpressionField.svelte',
  'src/ui/svelte/apps/manager/iterative/FaultLine.svelte',
  'src/ui/svelte/apps/manager/iterative/IterativeWord.svelte',
  'src/ui/svelte/components/StatBox.svelte',
]);

/** Raw (uncompiled) modules the harness copies into the temp tree verbatim. */
export const COMPONENT_EDIT_VIEW_RAW_MODULES = Object.freeze([
  // The component scope leaves, spread from their own tier rather than restated; see
  // `COMPONENT_SCOPE_LEAF_MODULES`.
  ...COMPONENT_SCOPE_LEAF_MODULES,
  // The shared subject check-modifier picker's resolver: it asks what an
  // absent `maxModifierPicks` means rather than coercing it. These four close its graph.
  'src/systems/characterLibraries.js',
  'src/systems/checkModifierResolver.js',
  'src/systems/checkModifierRouter.js',
  'src/systems/salvageCheckUsability.js',
  'src/utils/checkModifierPicks.js',
  'src/systems/toolCheckBonus.js',
  'src/utils/craftingCheckExpression.js',
  'src/utils/rollExpressionAverage.js',
  'src/utils/rollFormulaRollability.js',
  ...FOUNDRY_BRIDGE_RAW_MODULES,
  ...LOCALIZE_OR_RAW_MODULES,
  'src/ui/svelte/util/listReorderAnnouncement.js',
  // The salvage stage list's macro and trigger vocabularies.
  'src/ui/svelte/apps/manager/complicationVocabularies.js',
  // The one derivation of a `<Stepper>`'s three accessible names from its field label;
  // the tree reaches it through the salvage check override's custom field.
  'src/ui/svelte/components/stepperLabels.js',
  'src/ui/svelte/util/componentEditor.js',
  // The add-new essence offer projection; ComponentEditView imports it to
  // withhold a disabled essence from the quantity grid.
  'src/ui/model/essenceValidation.js',
  // The component category vocabulary is imported by ComponentEditView too, and lives in
  // `COMPONENT_SCOPE_LEAF_MODULES` above, because `worldVocabulary.js` asks it whether a name is
  // the general bucket and every tree spreading that tier needs it.
  'src/ui/svelte/apps/manager/component/salvageDcPresets.js',
  // The salvage check override: the target resolver for its Player sees line, the
  // adjustment labels its formatted Stepper reads, and the comparison word.
  ...CHECK_TARGET_RAW_MODULES,
  'src/utils/scalars.js',
  'src/ui/svelte/apps/manager/checks/checkAdjustmentLabel.js',
  'src/utils/checkAdjustmentFormat.js',
  'src/ui/svelte/apps/manager/checks/checksCopy.js',
  'src/ui/svelte/apps/manager/checks/previewActorId.js',
  'src/ui/svelte/apps/manager/component/overridePlayerSees.js',
  // A count check's override line reads the required count and the pool description.
  'src/systems/countCheck.js',
  'src/systems/countEvaluation.js',
  // The three converted selects' option vocabularies, mapped beside the view.
  'src/ui/svelte/apps/manager/component/componentEditSelectOptions.js',
  'src/utils/categoryIcons.js',
  'src/utils/recipeCategories.js',
  'src/utils/categoryNormalization.js',
  'src/systems/categoryTree.js',
  'src/ui/svelte/apps/manager/categoryViewOptions.js',
  'src/ui/model/categoryTreeOptions.js',
  // The salvage mode pill's label source — it carries 'Routed by
  // check' for the persisted 'routed' token. Import-free leaf.
  'src/ui/svelte/apps/manager/resolutionModeOptions.js',
  'src/ui/svelte/actions/dismissOnOutsideClick.js',
  // The identity strip's drop target + its portaled overflow menu.
  'src/ui/svelte/actions/dragDrop.js',
  'src/ui/svelte/actions/portal.js',
  'src/ui/svelte/actions/anchoredPopover.js',
  'src/ui/svelte/util/overlayBounds.js',
  'src/ui/svelte/util/iconPickerPopover.js',
  'src/ui/svelte/util/listboxNavigation.js',
  'src/ui/svelte/util/pickerOptionModel.js',
  'src/ui/svelte/util/appLocalizer.js',
  // `ActionMenu`'s own placement helper.
  'src/ui/svelte/util/actionMenuLayout.js',
  'src/ui/svelte/util/overlayHost.js',
  // The complications section.
  'src/utils/componentComplications.js',
  'src/ui/model/complicationSummary.js',
  'src/ui/svelte/apps/manager/component/complicationActivityCopy.js',
  'src/systems/characterPrerequisites.js',
  'src/ui/model/macroReference.js',
  // `ItemDropZone`'s payload resolver — it covers BOTH shipped drag shapes, so the macro
  // drop and the identity strip's item drop read one implementation.
  'src/ui/svelte/util/dropUtils.js',
  // The rules editor's own Validation tab model.
  'src/ui/svelte/apps/manager/component/componentRulesValidation.js',
  // …and its row action's focus and announcement halves.
  'src/ui/svelte/apps/manager/validationFocus.js',
  'src/ui/svelte/apps/manager/validationAnnouncement.js',
  'src/ui/svelte/util/announceAfterFocus.js',
  // Both salvage result rows are the requirement row, whose search is a typeahead.
  ...RESULT_ROW_RAW_MODULES,
  'src/ui/svelte/actions/typeaheadPanel.js',
  ...START_RULES_RAW_MODULES,
]);

/** Rune modules the harness compiles: the requirement row's typeahead. */
export { TYPEAHEAD_RUNE_MODULES as COMPONENT_EDIT_VIEW_RUNE_MODULES } from './svelte-component-harness.js';

/** `.svelte` modules the harness compiles. */
export const COMPONENT_EDIT_VIEW_COMPILED_MODULES = Object.freeze([
  ...START_RULES_COMPILED_MODULES,
  // The catalogue attribution banner and the shared inherit row, both composed by
  // the two system-scope component screens.
  'src/ui/svelte/apps/manager/scoped/SharedDefinitionCallout.svelte',
  'src/ui/svelte/apps/manager/scoped/InheritRow.svelte',
  'src/ui/svelte/components/StatusToggle.svelte',
  'src/ui/svelte/components/Medallion.svelte',
  'src/ui/svelte/components/Button.svelte',
  // The manager's one chip.
  'src/ui/svelte/components/Chip.svelte',
  // The manager's one icon-only push-button.
  'src/ui/svelte/components/IconButton.svelte',
  // The shared no-state primitive.
  'src/ui/svelte/components/EmptyState.svelte',
  // Rendered by the salvage block.
  'src/ui/svelte/components/ToggleCard.svelte',
  'src/ui/svelte/components/SearchablePopover.svelte',
  'src/ui/svelte/components/SearchablePopoverPanel.svelte',
  // The shared one-of-n picker. The category card, the outcome-routing rows, the
  // salvage DC presets and the complications section's two clause controls all render it, and a
  // `.svelte` the tree renders but this list omits hangs the suite (# cancelled) rather than
  // failing it.
  'src/ui/svelte/components/Select.svelte',
  // The salvage result quantity + the progressive DC are the shared Stepper.
  // Import-free leaf, so it needs no `rawModules` entry — but omit it here and the suite hangs.
  'src/ui/svelte/components/Stepper.svelte',
  // The shared essence quantity card.
  'src/ui/svelte/apps/manager/components/EssenceQuantityCard.svelte',
  // The shared overflow action menu, which the identity strip below renders for its
  // source commands.
  'src/ui/svelte/components/ActionMenu.svelte',
  'src/ui/svelte/apps/manager/component/ComponentIdentityStrip.svelte',
  // The shared subject check-modifier picker, rendered inside the salvage
  // block. A `.svelte` the tree renders but this list omits hangs the suite.
  'src/ui/svelte/apps/manager/SubjectModifierPicker.svelte',
  'src/ui/svelte/components/SelectionCheckbox.svelte',
  'src/ui/svelte/components/Field.svelte',
  // The manager's one labelled push-button; every salvage add control and
  // the Manage presets link render through it.
  'src/ui/svelte/components/Button.svelte',
  // The manager's one on/off switch. Reached twice over: the salvage gate
  // renders it directly, and `ToggleCard` above renders it too.
  'src/ui/svelte/components/StatusToggle.svelte',
  'src/ui/svelte/components/ModifierPillSelect.svelte',
  // The complications section and its two shared rows.
  'src/ui/svelte/components/SegmentedControl.svelte',
  'src/ui/svelte/apps/manager/ComplicationEffectRow.svelte',
  'src/ui/svelte/apps/manager/ComplicationSummaryRow.svelte',
  // The GM read-only stage complication list a salvage stage row's body renders.
  'src/ui/svelte/apps/manager/StageComplicationList.svelte',
  'src/ui/svelte/apps/manager/ProgressiveStageList.svelte',
  'src/ui/svelte/components/ItemDropZone.svelte',
  // The product's one row disclosure, adopted by the summary row `ComplicationSummaryRow`.
  'src/ui/svelte/components/RowDisclosure.svelte',
  // The product's one ordered list: the progressive salvage stage list renders it.
  'src/ui/svelte/components/SortableList.svelte',
  'src/ui/svelte/apps/manager/component/ComponentComplicationsSection.svelte',
  // The editor tabs, validation surface, callout and inspector card leaves.
  'src/ui/svelte/components/EditorTabs.svelte',
  'src/ui/svelte/components/EditorValidationSurface.svelte',
  'src/ui/svelte/components/Callout.svelte',
  'src/ui/svelte/components/InspectorCard.svelte',
  'src/ui/svelte/apps/manager/IconFactRow.svelte',
  'src/ui/svelte/apps/manager/scoped/ScopedEntityPreview.svelte',
  // The world entry's own rail.
  'src/ui/svelte/apps/manager/scoped/WorldComponentEntryPreviewRail.svelte',
  // The rail's essence run is the shared essence chip, a static import of the rail and so
  // two rungs down from this tree's root.
  'src/ui/svelte/apps/manager/components/EssenceChip.svelte',
  // The salvage check override and the notice it names a kept override with.
  'src/ui/svelte/components/Notice.svelte',
  // Its Player sees block and the Checks Studio's own Preview-as picker it reuses.
  'src/ui/svelte/apps/manager/checks/PreviewAsPicker.svelte',
  'src/ui/svelte/components/Kicker.svelte',
  // A Starting Counter Rule's box is a well.
  'src/ui/svelte/components/Well.svelte',
  'src/ui/svelte/apps/manager/component/OverridePlayerSees.svelte',
  'src/ui/svelte/apps/manager/component/CheckOverrideField.svelte',
  ...RESULT_ROW_COMPILED_MODULES,
  // The rules editor's cards and Validation tab.
  'src/ui/svelte/apps/manager/component/ComponentCategoryTagsCards.svelte',
  'src/ui/svelte/apps/manager/component/ComponentDifficultyCard.svelte',
  'src/ui/svelte/apps/manager/component/ComponentEssencesCard.svelte',
  'src/ui/svelte/apps/manager/component/ComponentSalvageStages.svelte',
  // A salvage result set's head is the set card.
  'src/ui/svelte/components/SetCard.svelte',
  // The salvage well's outcome routing.
  'src/ui/svelte/components/RoutingOverview.svelte',
  'src/ui/svelte/apps/manager/component/ComponentSalvageCard.svelte',
  'src/ui/svelte/apps/manager/component/ComponentRulesValidationTab.svelte',
  'src/ui/svelte/apps/manager/ComponentEditView.svelte',
]);

/** A mount harness for one of the editor's cards under `component/`. */
export function componentCardHarness(name) {
  return createMountedComponentHarness({
    repoRoot: resolve(import.meta.dirname, '../..'),
    tmpPrefix: `fabricate-${name}-`,
    rawModules: COMPONENT_EDIT_VIEW_RAW_MODULES,
    runeModules: TYPEAHEAD_RUNE_MODULES,
    compiledModules: [...COMPONENT_EDIT_VIEW_COMPILED_MODULES],
    componentPath: `src/ui/svelte/apps/manager/component/${name}.svelte`,
  });
}

/** A mount harness for the whole `ComponentEditView`. */
export function componentEditViewHarness(tmpPrefix) {
  return createMountedComponentHarness({
    repoRoot: resolve(import.meta.dirname, '../..'),
    tmpPrefix,
    rawModules: COMPONENT_EDIT_VIEW_RAW_MODULES,
    runeModules: TYPEAHEAD_RUNE_MODULES,
    compiledModules: [...COMPONENT_EDIT_VIEW_COMPILED_MODULES],
    componentPath: 'src/ui/svelte/apps/manager/ComponentEditView.svelte',
  });
}

/** The fallback-only `text` and interpolating `format` a card takes from its host. */
export const cardText = (_key, fallback) => fallback;
export const cardFormat = (_key, fallback, data) =>
  Object.entries(data ?? {}).reduce(
    (result, [token, value]) => result.replaceAll(`{${token}}`, String(value)),
    fallback
  );

/** Mirror `ComponentEditView`'s `text`/`format` wiring: `game.i18n`, else the fallback. */
export const keyedCardText = (key, fallback) => {
  const translated = game.i18n.localize(key);
  return translated && translated !== key ? translated : fallback;
};
export const keyedCardFormat = (key, fallback, data) =>
  cardFormat(key, keyedCardText(key, fallback), data);

/** A call log, and callbacks that append `[name, ...args]` to it. */
export function callRecorder() {
  const calls = [];
  const record =
    (name) =>
    (...args) => {
      calls.push([name, ...args]);
    };
  return { calls, record };
}
