/** The dependency manifest the mounted tool suites compile against. */

/** The Tool model closure, declared by every mounted tool suite. */
import { FOUNDRY_BRIDGE_RAW_MODULES } from './foundryBridgeModules.js';

export const TOOL_TREE_RAW_MODULES = Object.freeze([
  'src/config/flags.js',
  'src/models/Ingredient.js',
  'src/models/disclosure.js',
  'src/models/IngredientGroup.js',
  'src/models/IngredientAllOf.js',
  'src/utils/ingredientOptionLeaves.js',
  'src/models/componentStartRules.js',
  'src/systems/normalize/iterativeStartRules.js',
  'src/systems/normalize/everySessionEffects.js',
  'src/systems/normalize/workpieceStatuses.js',
  'src/systems/iterative/counterRule.js',
  'src/systems/normalize/iterativeRecord.js',
  'src/systems/normalize/iterativeCounterRule.js',
  'src/models/Tool.js',
  'src/models/match/matchTypes.js',
  'src/models/reconstructibleDefaults.js',
  'src/models/toolDisplay.js',
  'src/ui/svelte/apps/manager/tools/toolStudio.js',
  // The repair block's plain-language readback.
  'src/ui/svelte/apps/manager/tools/toolRepairSummary.js',
  // The one ingredient-kind table.
  'src/ui/svelte/components/pickerRowKinds.js',
  ...FOUNDRY_BRIDGE_RAW_MODULES,
  'src/ui/svelte/util/overlayHost.js',
  // The one tone map the converted status chips read.
  'src/ui/svelte/util/statusChipTone.js',
]);

/** The `.svelte` primitives every mounted tool tree renders. */
export const TOOL_TREE_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/apps/manager/IconFactRow.svelte',
  'src/ui/svelte/components/Button.svelte',
]);

/** The WORLD SCOPE closure, spread on top of `TOOL_TREE_RAW_MODULES`. */
export const WORLD_TOOL_SCOPE_RAW_MODULES = Object.freeze([
  'src/systems/worldScopeEntityGrouping.js',
  'src/systems/componentScope.js',
  'src/systems/essenceScope.js',
  'src/systems/SettingsBackedStore.js',
  'src/systems/scopedDefinitionStore.js',
  'src/utils/scalars.js',
  'src/systems/scopedDefinitions.js',
  'src/systems/toolScope.js',
  'src/ui/svelte/apps/manager/scoped/scopedStudio.js',
  'src/ui/svelte/apps/manager/scoped/worldToolStudio.js',
  'src/ui/svelte/stores/worldScopeProjection.js',
  // `worldScopeProjection.js` counts the World Vocabulary's per-entry references, so its own
  // static closure reaches the vocabulary core and the shipped counter.
  'src/systems/worldVocabulary.js',
  'src/ui/model/vocabularyUsage.js',
  'src/utils/componentCategories.js',
  // The one implementation behind both category shims; imports nothing.
  'src/utils/categoryNormalization.js',
  'src/utils/recipeCategories.js',
  // The shared list frame's lifted view-state, reached through `EntityCatalogueShell`
  // -> `EntityListInspectorFrame`.
  'src/ui/model/managerBrowserViewState.js',
]);
