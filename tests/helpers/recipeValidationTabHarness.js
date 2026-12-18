/** The mounted `RecipeValidationTab` closure, shared by its suites. */
import { FOUNDRY_BRIDGE_RAW_MODULES } from './foundryBridgeModules.js';

export const RECIPE_VALIDATION_TAB_HARNESS = {
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    // recipeReadiness dispatches through the match-type registry.
    'src/config/flags.js',
    'src/models/match/matchTypes.js',
    'src/ui/svelte/apps/manager/recipe/recipeReadiness.js',
    'src/utils/ingredientOptionLeaves.js',
    // …which reads `resultGroupRequired` off the step model and its rule helpers.
    'src/models/iterativeStepConfig.js',
    'src/systems/normalize/iterativeCheck.js',
    'src/systems/normalize/checkEvaluation.js',
    'src/systems/iterative/counterRule.js',
    'src/systems/normalize/iterativeRecord.js',
    'src/systems/normalize/iterativeCounterRule.js',
    'src/systems/iterative/actionCategory.js',
    'src/systems/normalize/iterativeAdjustments.js',
    // …which reads the routed warnings off the routing model.
    'src/ui/svelte/apps/manager/recipe/recipeRoutingModel.js',
    'src/utils/routedOutcomeKeywords.js',
    'src/utils/failureResultPolicy.js',
    // …which reads a result choice group's problems through its edits.
    'src/ui/svelte/components/resultGroupEdits.js',
    'src/ui/svelte/util/draftId.js',
    'src/utils/randomId.js',
    'src/ui/svelte/components/pickerRowKinds.js',
    'src/utils/choiceGroupShape.js',
    'src/utils/rollFormulaRollability.js',
    // The tab localizes a signature-collision blocker row via this pure leaf.
    'src/utils/recipeActivationMessages.js',
    'src/utils/scalars.js',
    // The iterative rows' mapper, their words and their step numbers.
    'src/ui/svelte/apps/manager/recipe/iterative/iterativeRecipeReadiness.js',
    'src/ui/svelte/apps/manager/iterative/iterativeFaultCopy.js',
    'src/ui/svelte/apps/manager/checks/checksCopy.js',
    'src/utils/fillPlaceholders.js',
  ],
  compiledModules: [
    // The manager's one chip. A `.svelte` the tree renders but the
    // harness omits hangs the suite (# cancelled) rather than failing it.
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    // Each issue row's "View" renders through the manager's push-button primitive.
    'src/ui/svelte/components/Button.svelte',
    // The validation surface. This tab hands it the readiness and renders
    // none of the markup itself, so omitting it here cancels the suite.
    'src/ui/svelte/components/EditorValidationSurface.svelte',
    'src/ui/svelte/apps/manager/recipe/RecipeValidationTab.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/recipe/RecipeValidationTab.svelte',
};
