/**
 * The one `GatheringTaskEditView` mount the editor's mounted suites share: the editor, every tab
 * and card it renders, and the raw closure they import. Omitting a module HANGS a suite (# cancelled).
 */
import { resolve } from 'node:path';

import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';
import {
  GATHERING_TASK_EDITOR_COMPILED_MODULES,
  GATHERING_TASK_EDITOR_RAW_MODULES,
} from './gatheringTaskEditorModules.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SELECT_COMPILED_MODULES,
  TYPEAHEAD_RUNE_MODULES,
  RESULT_ROW_COMPILED_MODULES,
  RESULT_ROW_RAW_MODULES,
  createMountedComponentHarness,
} from './svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
export const GATHERING_TASK_EDITOR_PATH = 'src/ui/svelte/apps/manager/GatheringTaskEditView.svelte';

/** The fields of a test's props that the editor reads from its task studio. */
const STUDIO_FIELDS = Object.freeze({
  resolutionMode: 'mode',
  switchOff: 'switchOff',
  routedOutcomeTiers: 'routedTiers',
});

/** A task studio as the editor reads one: the system's mode, switch-off readiness and tiers. */
export function taskStudioOf({ mode = null, switchOff = null, routedTiers = [], ...rest } = {}) {
  return { mode, switchOff, routedTiers, openModeSettings: () => {}, ...rest };
}

/**
 * `props` with `resolutionMode`, `switchOff` and `routedOutcomeTiers` folded into a `studio`,
 * remembered in `held` across updates. A `studio` the props pass wins.
 */
function withStudio(props, held) {
  const rest = { ...props };
  let touched = !held.mounted;
  for (const [prop, field] of Object.entries(STUDIO_FIELDS)) {
    if (!(prop in rest)) continue;
    held.fields[field] = rest[prop];
    delete rest[prop];
    touched = true;
  }
  held.mounted = true;
  if ('studio' in rest || !touched) return rest;
  return { ...rest, studio: taskStudioOf(held.fields) };
}

/** A harness mounting the editor, or one of its tabs, its temp directory named by `tmpPrefix`. */
export function createGatheringTaskEditorHarness(
  tmpPrefix,
  componentPath = GATHERING_TASK_EDITOR_PATH
) {
  const harness = createEditorHarness(tmpPrefix, componentPath);
  if (componentPath !== GATHERING_TASK_EDITOR_PATH) return harness;
  let held = { mounted: false, fields: {} };
  return Object.assign(Object.create(harness), {
    mount(props = {}, options) {
      held = { mounted: false, fields: {} };
      return harness.mount(withStudio(props, held), options);
    },
    setProps: (props) => harness.setProps(withStudio(props, held)),
  });
}

function createEditorHarness(tmpPrefix, componentPath) {
  return createMountedComponentHarness({
    repoRoot,
    tmpPrefix,
    runeModules: TYPEAHEAD_RUNE_MODULES,
    rawModules: [
      // The raw closure the shared `<Select>` reaches through `SearchablePopover`.
      ...SEARCHABLE_POPOVER_RAW_MODULES,
      // The shared subject check-modifier picker's resolver.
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
      // The result card's stage-list vocabularies.
      'src/ui/svelte/apps/manager/complicationVocabularies.js',
      'src/ui/svelte/components/stepperLabels.js',
      'src/ui/svelte/util/dropRateTier.js',
      'src/ui/svelte/actions/dragDrop.js',
      'src/ui/svelte/actions/dismissOnOutsideClick.js',
      // The availability menus and `ModifierPillSelect`'s add menu are `SearchablePopover`,
      // which portals its panel and lays it out against the trigger.
      'src/ui/svelte/actions/portal.js',
      'src/ui/svelte/actions/anchoredPopover.js',
      'src/ui/svelte/util/overlayBounds.js',
      'src/ui/svelte/util/iconPickerPopover.js',
      'src/ui/svelte/util/listboxNavigation.js',
      'src/ui/svelte/util/pickerOptionModel.js',
      'src/ui/svelte/util/appLocalizer.js',
      'src/ui/svelte/util/overlayHost.js',
      'src/gatheringImageDefaults.js',
      'src/ui/model/complicationSummary.js',
      'src/systems/characterPrerequisites.js',
      // The seven converted option vocabularies.
      'src/ui/svelte/apps/manager/gatheringTaskSelectOptions.js',
      ...GATHERING_TASK_EDITOR_RAW_MODULES,
      // The task check override reads the evaluation and formats an adjustment.
      'src/systems/normalize/checkEvaluation.js',
      'src/ui/svelte/apps/manager/checks/checkAdjustmentLabel.js',
      'src/utils/checkAdjustmentFormat.js',
      'src/utils/scalars.js',
      'src/ui/svelte/apps/manager/checks/checksCopy.js',
      // Its Player sees line, which resolves the target and names the Preview-as character.
      'src/systems/checkTarget.js',
      'src/systems/checkEvaluation.js',
      'src/systems/expressionReader.js',
      'src/utils/localizeWithFallback.js',
      'src/ui/svelte/apps/manager/checks/previewActorId.js',
      'src/ui/svelte/apps/manager/component/overridePlayerSees.js',
      // A count check's override and line: its copy, and the count description.
      'src/ui/svelte/apps/manager/component/taskOverrideCopy.js',
      'src/systems/countCheck.js',
      'src/systems/countEvaluation.js',
      ...RESULT_ROW_RAW_MODULES,
      // The recipe results section's set drafts, routing model and routing edits.
      'src/ui/svelte/apps/manager/recipe/setDrafts.js',
      'src/ui/svelte/apps/manager/recipe/recipeRoutingModel.js',
      'src/ui/svelte/apps/manager/recipe/recipeRoutingEdits.js',
      'src/ui/svelte/apps/manager/recipe/resultSetSources.js',
      'src/utils/routedOutcomeKeywords.js',
      'src/utils/failureResultPolicy.js',
    ],
    // A component missing here does not fail this suite — it HANGS it, reported as `# cancelled`.
    compiledModules: [
      'src/ui/svelte/components/Stepper.svelte',
      'src/ui/svelte/components/ChanceSlider.svelte',
      ...PAGINATION_COMPILED_MODULES,
      // The shared `<Select>`'s whole compiled closure.
      ...SELECT_COMPILED_MODULES,
      'src/ui/svelte/components/Chip.svelte',
      'src/ui/svelte/components/RadioCardGroup.svelte',
      'src/ui/svelte/components/Medallion.svelte',
      'src/ui/svelte/components/RowDisclosure.svelte',
      'src/ui/svelte/apps/manager/ComplicationSummaryRow.svelte',
      'src/ui/svelte/apps/manager/recipe/RecipeResultsSection.svelte',
      // The result group card renders the product's one ordered list and the stage's
      // complication band through it.
      'src/ui/svelte/components/SortableList.svelte',
      'src/ui/svelte/apps/manager/StageComplicationList.svelte',
      'src/ui/svelte/apps/manager/ProgressiveStageList.svelte',
      'src/ui/svelte/apps/manager/recipe/RecipeResultGroupCard.svelte',
      ...RESULT_ROW_COMPILED_MODULES,
      // The set card and the routing line every result set draws.
      'src/ui/svelte/components/SetCard.svelte',
      'src/ui/svelte/components/RouteSources.svelte',
      // The shared subject check-modifier picker and the two primitives it
      // renders. Omitting a `.svelte` the tree reaches HANGS the suite (# cancelled).
      'src/ui/svelte/apps/manager/SubjectModifierPicker.svelte',
      'src/ui/svelte/components/SelectionCheckbox.svelte',
      'src/ui/svelte/components/IconButton.svelte',
      'src/ui/svelte/components/ModifierPillSelect.svelte',
      'src/ui/svelte/components/StatusToggle.svelte',
      'src/ui/svelte/components/ToggleCard.svelte',
      'src/ui/svelte/components/SearchField.svelte',
      'src/ui/svelte/components/Notice.svelte',
      'src/ui/svelte/apps/manager/checks/PreviewAsPicker.svelte',
      'src/ui/svelte/components/Callout.svelte',
      'src/ui/svelte/components/Kicker.svelte',
      'src/ui/svelte/apps/manager/component/OverridePlayerSees.svelte',
      // The task's identity art and its depleted-marker art.
      'src/ui/svelte/components/ArtPicker.svelte',
      ...GATHERING_TASK_EDITOR_COMPILED_MODULES,
      GATHERING_TASK_EDITOR_PATH,
    ],
    componentPath,
  });
}
