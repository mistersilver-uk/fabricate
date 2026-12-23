/** Shared fixtures for the Tool Studio editor suites: module closure, world libraries and props. */
import { TOOL_VALIDATION_CODES } from '../../src/models/Tool.js';

import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';
import {
  CHOICE_GROUP_RAW_MODULES,
  CHOICE_GROUP_COMPILED_MODULES,
  KIND_MENU_COMPILED_MODULES,
  KIND_MENU_RAW_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SELECT_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  TYPEAHEAD_RUNE_MODULES,
} from './svelte-component-harness.js';
import { WORLD_TOOL_SCOPE_RAW_MODULES } from './toolMountModules.js';

/** The module closure `createMountedComponentHarness` needs to mount `ToolEditView`. */
export const TOOL_STUDIO_MODULES = Object.freeze({
  rawModules: [
    // The one tone map the converted status pills read at a dynamic site.
    ...STATUS_TONE_RAW_MODULES,
    'src/config/flags.js',
    'src/models/Ingredient.js',
    'src/models/disclosure.js',
    // Ingredient filters its payload through the shared omitted-when-default machinery.
    // Same rule as every other entry here: omit it and the suite hangs.
    'src/models/reconstructibleDefaults.js',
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
    'src/utils/scalars.js',
    'src/models/Tool.js',
    'src/models/match/matchTypes.js',
    'src/systems/characterModifierPrerequisiteCopy.js',
    'src/systems/characterPrerequisites.js',
    'src/utils/plainTextDescription.js',
    // The add-new essence offer projection.
    'src/ui/model/essenceValidation.js',
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/components/stepperLabels.js',
    'src/ui/svelte/util/chanceColorScale.js',
    'src/ui/svelte/util/dropRateTier.js',
    'src/ui/presenters/recipeCurrency.js',
    'src/ui/svelte/util/dropUtils.js',
    'src/ui/svelte/actions/dragDrop.js',
    // RecipeItemEditor/ToolEditView/EssenceEditView resolve.
    'src/ui/svelte/apps/manager/validationFocus.js',
    // …and the announcement half beside it.
    'src/ui/svelte/apps/manager/validationAnnouncement.js',
    'src/ui/svelte/util/announceAfterFocus.js',
    'src/ui/svelte/apps/manager/tools/toolStudio.js',
    // The repair block's plain-language readback.
    'src/ui/svelte/apps/manager/tools/toolRepairSummary.js',
    // The ONE ingredient-kind table.
    'src/ui/svelte/components/pickerRowKinds.js',
    // `toolStudio.js` delegates the Tool display precedence to this layering-neutral leaf
    // so the engines and chat cards can reuse it too.
    'src/models/toolDisplay.js',
    // The world scope closure. The rules editor draws
    // its inherit/override cards through the shared `scoped/InheritRow`, whose row set comes
    // from the SCOPE DESCRIPTOR — `scopedStudio.js` -> `toolScope.js` + `worldScopeProjection.js`
    // and everything they reach. Imported from the shared manifest rather than re-typed: a copy
    // would go on naming a module the real one had moved past.
    ...WORLD_TOOL_SCOPE_RAW_MODULES,
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...KIND_MENU_RAW_MODULES,
    ...CHOICE_GROUP_RAW_MODULES,
  ],
  runeModules: TYPEAHEAD_RUNE_MODULES,
  compiledModules: [
    // The shared side-panel icon fact row.
    'src/ui/svelte/apps/manager/IconFactRow.svelte',
    'src/ui/svelte/components/ChanceSlider.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/Stepper.svelte',
    // The shared selection control. `ModifierLibraryRow` below trails it, so it is in this
    // tree's static graph; the harness's closure validator throws for a shared-harness suite
    // that omits it.
    'src/ui/svelte/components/SelectionCheckbox.svelte',
    // The shipped segmented primitive.
    'src/ui/svelte/components/SegmentedControl.svelte',
    // The world modifier library's row.
    'src/ui/svelte/apps/manager/ModifierLibraryRow.svelte',
    'src/ui/svelte/components/EditorValidationSurface.svelte',
    'src/ui/svelte/components/ItemDropZone.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/RadioCardGroup.svelte',
    'src/ui/svelte/components/RollDataExpressionInput.svelte',
    'src/ui/svelte/components/ToggleCard.svelte',
    // The leaves of the rules editor.
    'src/ui/svelte/components/ArmedDangerButton.svelte',
    'src/ui/svelte/components/Callout.svelte',
    'src/ui/svelte/apps/manager/scoped/InheritRow.svelte',
    'src/ui/svelte/apps/manager/tools/ToolInheritCard.svelte',
    'src/ui/svelte/apps/manager/tools/ToolSystemScopeCards.svelte',
    'src/ui/svelte/components/ChoiceGroup.svelte',
    'src/ui/svelte/components/PickerRow.svelte',
    'src/ui/svelte/components/PickerRowAmount.svelte',
    'src/ui/svelte/components/PickerRowNameField.svelte',
    'src/ui/svelte/components/PickerRowRewardBody.svelte',
    'src/ui/svelte/components/Field.svelte',
    ...KIND_MENU_COMPILED_MODULES,
    ...CHOICE_GROUP_COMPILED_MODULES,
    // Every ingredient set is drawn in the set card.
    'src/ui/svelte/components/SetCard.svelte',
    'src/ui/svelte/apps/manager/recipe/RecipeIngredientSetCard.svelte',
    // The shared scoped-entity patterns the Tool Studio is built on.
    'src/ui/svelte/apps/manager/scoped/ScopedEntityPreview.svelte',
    'src/ui/svelte/apps/manager/scoped/ScopedValidationTab.svelte',
    'src/ui/svelte/apps/manager/tools/ToolBehaviorPreview.svelte',
    // `ToolBehaviorPreview` renders the shipped pager for its `Required for` region.
    // This editor passes no `requiredForPageSize`, so it draws no
    // pager - but the import is STATIC, so it is in this tree's graph either way and the
    // harness's closure validator throws for a shared-harness suite that omits it.
    ...PAGINATION_COMPILED_MODULES,
    // The shared `<Select>`'s whole compiled closure.
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/apps/manager/tools/ToolBreakageTab.svelte',
    'src/ui/svelte/apps/manager/tools/ToolEditorTabs.svelte',
    // `ToolEditorTabs` is a thin caller of the shared strip primitive.
    'src/ui/svelte/components/EditorTabs.svelte',
    'src/ui/svelte/apps/manager/tools/ToolRepairRequirements.svelte',
    // The shared replacement card and the drop target and well it draws: an omission hangs this suite.
    'src/ui/svelte/apps/manager/tools/ToolReplacementTarget.svelte',
    'src/ui/svelte/components/DropTarget.svelte',
    'src/ui/svelte/components/Well.svelte',
    // The shared world-modifier ROW. Both the Tool bonus
    // list and the Checks Studio catalogue render it, so it is static in this tree's graph
    // and an omission HANGS this suite rather than failing it.
    'src/ui/svelte/apps/manager/ModifierLibraryRow.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/apps/manager/tools/ToolRequirementsTab.svelte',
    'src/ui/svelte/apps/manager/tools/ToolValidationTab.svelte',
    // The failed-save notice at the editor's notice position.
    'src/ui/svelte/components/Notice.svelte',
    // The editor's header.
    'src/ui/svelte/components/PageHeader.svelte',
    'src/ui/svelte/apps/manager/ToolEditView.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/ToolEditView.svelte',
});

export const managedItems = [
  {
    id: 'hammer-component',
    name: "Smith's Hammer",
    img: 'icons/tools/hand/hammer-cobbler-steel.webp',
    description: 'A well-balanced forge hammer. Durable, but the haft splinters when hard used.',
  },
  { id: 'scrap', name: 'Iron Scrap', img: 'icons/commodities/metal/fragments-steel.webp' },
];
export const worldItems = [
  {
    uuid: 'Item.hammer',
    name: "Smith's Hammer",
    img: managedItems[0].img,
    description: managedItems[0].description,
  },
  {
    uuid: 'Item.replacement',
    name: 'Bent Hammer',
    img: managedItems[0].img,
    description: 'Still useful.',
  },
];
// The world character-prerequisite library.
export const prerequisites = [
  { id: 'expert', name: 'Expert Crafter', icon: 'fas fa-star', path: 'prof', op: 'gte', value: 4 },
  {
    id: 'smith',
    name: "Proficient with Smith's Tools",
    icon: 'fas fa-hammer',
    path: 'tools.smith.value',
    op: 'gte',
    value: 1,
  },
  {
    id: 'attuned',
    name: 'Attuned to the Weave',
    icon: 'fas fa-wand-sparkles',
    path: 'attributes.attuned',
    op: 'isTrue',
  },
  {
    id: 'strong',
    name: 'Strength 13 or higher',
    icon: 'fas fa-hand-fist',
    path: 'abilities.str.value',
    op: 'gte',
    value: 13,
  },
  {
    id: 'arena',
    name: 'Trained in Arcana',
    icon: 'fas fa-hat-wizard',
    path: 'skills.arc.value',
    op: 'gte',
    value: 1,
  },
];
// The WORLD modifier library (`characterLibraries.modifiers[]`).
export const modifiers = [
  {
    id: 'mod-prof',
    label: 'Proficiency',
    icon: 'fa-solid fa-medal',
    expression: '@prof',
    isRollExpression: false,
  },
  {
    id: 'mod-int',
    label: 'Intelligence modifier',
    icon: 'fa-solid fa-brain',
    expression: '@abilities.int.mod',
    isRollExpression: false,
  },
  {
    id: 'mod-guidance',
    label: 'Guidance',
    icon: 'fa-solid fa-dice-d4',
    expression: '1d4',
    isRollExpression: true,
  },
];
export const itemTags = ['metal', 'salvage'];
export const essenceOptions = [{ id: 'fire', name: 'Fire', icon: 'fas fa-fire' }];
export const currencyUnits = [{ id: 'gp', label: 'Gold', icon: 'fas fa-coins' }];

export function tool(overrides = {}) {
  return {
    id: 'hammer',
    name: "Smith's Hammer",
    img: managedItems[0].img,
    description: managedItems[0].description,
    registeredItemUuid: 'Item.hammer',
    originItemUuid: 'Item.hammer',
    enabled: true,
    label: '',
    breakage: { mode: 'limitedUses', maxUses: 5 },
    checkBreakable: true,
    onBreak: { mode: 'destroy' },
    repairRequirements: [],
    prerequisites: { enabled: true, ids: ['smith'], gateMode: 'usability' },
    bonus: { enabled: true, expression: '@prof' },
    ...overrides,
  };
}

/**
 * The world projection this `(tool, system)` pair is a member of, in the shape
 * `worldScopeProjection` publishes and `ToolEditView` reads: an entry per world entity, a row
 * per crafting system, and the `inherit` map on the row.
 *
 * @param {object} [options]
 * @param {object} [options.inherited] The per-section inherit map. Absent reads as inheriting.
 * @param {object|null} [options.defaults] The world defaults record for the Tool.
 * @param {boolean} [options.member] Whether this system holds a rules record at all.
 * @returns {object}
 */
export function toolScope({
  inherited = OVERRIDES_EVERYTHING,
  defaults = null,
  member = true,
} = {}) {
  return {
    entries: [
      {
        id: 'hammer',
        defaults,
        systems: [{ systemId: 'sys-forge', member, inherited, enabled: true }],
      },
    ],
  };
}

/** What every MIGRATED tool membership record carries: all four sections overridden. */
export const OVERRIDES_EVERYTHING = Object.freeze({
  breakage: false,
  onBreak: false,
  prerequisites: false,
  bonus: false,
});

/**
 * A failed validation carrying the named failures by CODE. The message is deliberately unrelated
 * wording: routing may read the code and nothing else.
 */
export function failedValidation(...codeNames) {
  const issues = codeNames.map((name) => ({
    code: TOOL_VALIDATION_CODES[name],
    params: {},
    message: 'unrelated wording',
  }));
  return { valid: false, errors: issues.map((issue) => issue.message), issues };
}

export function props(overrides = {}) {
  return {
    tool: tool(),
    validation: { valid: true, errors: [] },
    dirty: false,
    // `breakage`, not `overview`: the system rules editor has no Overview tab.
    activeTab: 'breakage',
    systemId: 'sys-forge',
    systemName: 'The Herbalist',
    scope: toolScope(),
    worldItems,
    managedItems,
    itemTags,
    essenceOptions,
    currencyUnits,
    currencyEnabled: true,
    prerequisiteOptions: prerequisites,
    modifierOptions: modifiers,
    ...overrides,
  };
}
