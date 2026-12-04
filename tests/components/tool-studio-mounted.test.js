import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { tick } from 'svelte';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { ANNOUNCE_AFTER_FOCUS_MS } from '../../src/ui/svelte/util/announceAfterFocus.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { assertButtonsHoldTheirLabels } from '../helpers/labelInNameRatchet.js';
import { settle } from '../helpers/listboxKeyboardDriver.js';
import {
  assertSelectHasResolvedName,
  chooseSelectOption,
  selectOptionLabels,
  selectOptionValues,
  selectTriggerText,
} from '../helpers/select-control.js';
import {
  CHOICE_GROUP_RAW_MODULES,
  CHOICE_GROUP_COMPILED_MODULES,
  createMountedComponentHarness,
  KIND_MENU_COMPILED_MODULES,
  KIND_MENU_RAW_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SELECT_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  TYPEAHEAD_RUNE_MODULES,
} from '../helpers/svelte-component-harness.js';
import { WORLD_TOOL_SCOPE_RAW_MODULES } from '../helpers/toolMountModules.js';
import {
  describeValidationAddressPairing,
  describeValidationHostContract,
} from '../helpers/validationAddressContracts.js';

/** The `Preview as` roster's trigger, which the conversion moved its hook onto (issue 1510). */
const PREVIEW_ACTOR = '.fabricate-select-trigger[data-tool-preview-actor]';

const repoRoot = resolve(import.meta.dirname, '../..');
const fabricateCss = readStylesheet();
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-tool-editor-',
  rawModules: [
    // Issue 1506: the one tone map the converted status pills read at a dynamic site.
    ...STATUS_TONE_RAW_MODULES,
    'src/config/flags.js',
    'src/models/Ingredient.js',
    // Ingredient filters its payload through the shared omitted-when-default machinery
    // (issue 1135). Same rule as every other entry here: omit it and the suite hangs.
    'src/models/reconstructibleDefaults.js',
    'src/models/IngredientGroup.js',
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
    // The add-new essence offer projection (issue 1036).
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
    // …and the announcement half beside it (issue 1517, review r1).
    'src/ui/svelte/apps/manager/validationAnnouncement.js',
    'src/ui/svelte/util/announceAfterFocus.js',
    'src/ui/svelte/apps/manager/tools/toolStudio.js',
    // The repair block's plain-language readback (issue 1373, maintainer round 5).
    'src/ui/svelte/apps/manager/tools/toolRepairSummary.js',
    // The ONE ingredient-kind table (issue 1373, round 8).
    'src/ui/svelte/components/pickerRowKinds.js',
    // `toolStudio.js` delegates the Tool display precedence to this layering-neutral leaf
    // so the engines and chat cards can reuse it too (issue 1119).
    'src/models/toolDisplay.js',
    // THE WORLD SCOPE CLOSURE, and it is new to this tree (issue 1373). The rules editor draws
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
    // The shared side-panel icon fact row (issue 881).
    'src/ui/svelte/apps/manager/IconFactRow.svelte',
    'src/ui/svelte/components/ChanceSlider.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/Stepper.svelte',
    // The shared selection control (issue 772). `ModifierLibraryRow` below trails it after
    // the conversion, so it is in this tree's static graph; the harness's closure validator
    // throws for a shared-harness suite that omits it.
    'src/ui/svelte/components/SelectionCheckbox.svelte',
    // The shipped segmented primitive (issue 975).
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
    // THE FOUR NEW LEAVES OF THE RULES EDITOR (issue 1373).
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
    // Issue 2512: every ingredient set is drawn in the set card.
    'src/ui/svelte/components/SetCard.svelte',
    'src/ui/svelte/apps/manager/recipe/RecipeIngredientSetCard.svelte',
    // The shared scoped-entity patterns the Tool Studio is converted onto (issue 1362).
    'src/ui/svelte/apps/manager/scoped/ScopedEntityPreview.svelte',
    'src/ui/svelte/apps/manager/scoped/ScopedValidationTab.svelte',
    'src/ui/svelte/apps/manager/tools/ToolBehaviorPreview.svelte',
    // `ToolBehaviorPreview` renders the shipped pager for its `Required for` region since
    // issue 1373's parity round. This editor passes no `requiredForPageSize`, so it draws no
    // pager - but the import is STATIC, so it is in this tree's graph either way and the
    // harness's closure validator throws for a shared-harness suite that omits it.
    ...PAGINATION_COMPILED_MODULES,
    // Issue 1504: the shared `<Select>`'s whole compiled closure.
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/apps/manager/tools/ToolBreakageTab.svelte',
    'src/ui/svelte/apps/manager/tools/ToolEditorTabs.svelte',
    // `ToolEditorTabs` is a thin caller of the shared strip primitive (issue 1038).
    'src/ui/svelte/components/EditorTabs.svelte',
    'src/ui/svelte/apps/manager/tools/ToolRepairRequirements.svelte',
    // The shared `REPLACEMENT COMPONENT` card (issue 1373, maintainer round 2). The system
    // editor's own bespoke block became a caller of it, so it is in this tree's static graph
    // and an omission HANGS this suite rather than failing it.
    'src/ui/svelte/apps/manager/tools/ToolReplacementTarget.svelte',
    // The shared world-modifier ROW (issue 1373, maintainer round 4). Both the Tool bonus
    // list and the Checks Studio catalogue render it, so it is static in this tree's graph
    // and an omission HANGS this suite rather than failing it.
    'src/ui/svelte/apps/manager/ModifierLibraryRow.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/apps/manager/tools/ToolRequirementsTab.svelte',
    'src/ui/svelte/apps/manager/tools/ToolValidationTab.svelte',
    // The failed-save notice at the editor's notice position (issue 1522).
    'src/ui/svelte/components/Notice.svelte',
    // The editor's header (issue 1777).
    'src/ui/svelte/components/PageHeader.svelte',
    'src/ui/svelte/apps/manager/ToolEditView.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/ToolEditView.svelte',
});

const managedItems = [
  {
    id: 'hammer-component',
    name: "Smith's Hammer",
    img: 'icons/tools/hand/hammer-cobbler-steel.webp',
    description: 'A well-balanced forge hammer. Durable, but the haft splinters when hard used.',
  },
  { id: 'scrap', name: 'Iron Scrap', img: 'icons/commodities/metal/fragments-steel.webp' },
];
const worldItems = [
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
// THE WORLD CHARACTER-PREREQUISITE LIBRARY (issue 1308).
const prerequisites = [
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
const modifiers = [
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
const itemTags = ['metal', 'salvage'];
const essenceOptions = [{ id: 'fire', name: 'Fire', icon: 'fas fa-fire' }];
const currencyUnits = [{ id: 'gp', label: 'Gold', icon: 'fas fa-coins' }];

function tool(overrides = {}) {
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
function toolScope({ inherited = OVERRIDES_EVERYTHING, defaults = null, member = true } = {}) {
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
const OVERRIDES_EVERYTHING = Object.freeze({
  breakage: false,
  onBreak: false,
  prerequisites: false,
  bonus: false,
});

function props(overrides = {}) {
  return {
    tool: tool(),
    validation: { valid: true, errors: [] },
    dirty: false,
    // `breakage`, not `overview`: the system rules editor has no Overview tab (issue 1373).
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

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

describe('Tool Studio editor (mounted)', () => {
  it('draws the dirty chip at the header density of the 38px buttons beside it', async () => {
    const root = await harness.mount(props({ dirty: true }));
    const chip = root.querySelector('[data-tool-editor-status]');
    assert.ok(Boolean(chip.closest('.manager-header-actions')), 'the chip is in the cluster');
    assert.ok(chip.classList.contains('is-header'), 'the chip stands beside 38px buttons');
    const buttons = [...root.querySelectorAll(':scope .manager-header-actions .fabricate-button')];
    assert.ok(buttons.length > 0, 'the cluster draws its buttons');
    assert.ok(
      buttons.every((button) => button.classList.contains('is-size-38')),
      'every header action stands at the 38 rung (issue 2257 D10)'
    );
  });

  it('renders header-only actions, three accessible tabs, and no Kind', async () => {
    const navigation = [];
    const root = await harness.mount(
      props({
        systemName: 'The Herbalist',
        // The argument count is recorded: the shell's `selectSystemAndShowBrowser(systemId)`
        // must not receive a click event as its system id (issue 1777).
        onOpenSystems: (...args) => {
          navigation.push(['systems', args.length]);
        },
        onOpenSystem: (...args) => {
          navigation.push(['system', args.length]);
        },
        onOpenTools: (...args) => {
          navigation.push(['tools', args.length]);
        },
      })
    );

    assert.equal(root.querySelectorAll('[data-tool-editor-header]').length, 1);
    const header = root.querySelector('[data-tool-editor-header]');
    assert.ok(header.classList.contains('fabricate-page-header'), 'drawn by PageHeader');
    assert.deepEqual(
      [...header.querySelectorAll('.manager-breadcrumbs > :not(i)')].map((crumb) => [
        crumb.tagName.toLowerCase(),
        crumb.textContent,
      ]),
      [
        ['button', 'Crafting Systems'],
        ['button', 'The Herbalist'],
        ['button', 'Tool Rules'],
        ['span', "Smith's Hammer"],
      ],
      'the whole trail, root to leaf'
    );
    root.querySelector('[data-tool-editor-open-systems]').click();
    root.querySelector('[data-tool-editor-open-system]').click();
    root.querySelector('[data-tool-editor-open-tools]').click();
    assert.deepEqual(navigation, [
      ['systems', 0],
      ['system', 0],
      ['tools', 0],
    ]);
    assert.match(root.querySelector('[data-tool-editor-image]').getAttribute('src'), /hammer/);
    // THE SUBTITLE STATES SCOPE, NOT THE LINK (issue 1373). `Linked game-world Item` is the
    // WORLD editor's subtitle and describes the one thing this screen cannot change.
    assert.equal(
      root.querySelector('[data-tool-editor-source-context]').textContent,
      'Rules in The Herbalist · identity comes from the world Tool'
    );
    assert.ok(root.querySelector('[data-tool-editor-status]') === null);
    assertButtonsHoldTheirLabels(assert, root);
    assert.equal(
      root
        .querySelector('[data-tool-editor-back][aria-label="Back to Tool Rules list"]')
        .textContent.trim(),
      'Back to Tool Rules'
    );
    // NO `Delete` IN THE HEADER. On a screen whose subject is one world Tool adopted by many
    // crafting systems, `Delete` names no scope; the design puts it on the world entry and gives
    // system scope the explained `Stop using this Tool here` callout instead.
    assert.ok(!root.querySelector('[data-tool-editor-delete]'), 'no bare Delete at system scope');
    assert.ok(root.querySelector('[data-tool-editor-save]'));
    assert.equal(root.querySelector('[data-tool-editor-save]').textContent.trim(), 'Save rules');
    assert.equal(root.querySelectorAll('[role="tab"]').length, 3);
    assert.deepEqual(
      [...root.querySelectorAll('[role="tab"] span:first-of-type')].map((node) => node.textContent),
      ['Breakage', 'Requirements', 'Validation']
    );
    const tabPanel = root.querySelector('[role="tabpanel"]');
    assert.equal(tabPanel.id, 'tool-panel-breakage');
    assert.equal(tabPanel.getAttribute('aria-labelledby'), 'tool-tab-breakage');
    // `-1`, NOT `0` (issue 1517, review r1). The panel is the ROUTE-ONLY validation row's focus
    // destination and must be focusable programmatically; it is not a tab STOP, which is what `0`
    // made it — an empty scroll container in the Tab order between the strip and the first field,
    // which no other editor panel in the manager is.
    assert.equal(tabPanel.getAttribute('tabindex'), '-1');
    assert.equal(tabPanel.getAttribute('data-keyboard-focus'), 'true');
    // THE LINKED-ITEM CARD IS NOT HERE.
    assert.ok(!root.querySelector('[data-tool-source-card]'), 'no source card at system scope');
    assert.ok(!root.querySelector('[data-tool-description]'), 'and no linked-Item description');
    assert.match(root.querySelector('[data-tool-preview-identity]').textContent, /Smith's Hammer/);
    assert.match(
      root.querySelector('[data-tool-preview-identity]').textContent,
      /Rules in The Herbalist · identity comes from the world Tool/
    );
    assert.doesNotMatch(root.textContent, /\bKind\b/);
    assert.ok(root.querySelector('footer') === null);
  });

  it('opens Breakage with the two system-scope controls and no standing explainer', async () => {
    const root = await harness.mount(props());

    // THERE IS NO OVERVIEW TAB, so there is no overview panel (issue 1373). The two controls a
    // crafting system genuinely authors that are not rules — its enable switch and its
    // display-label OVERRIDE — open the Breakage tab as a band, which is where the design puts
    // the one it draws (`Enabled in <System>`).
    assert.ok(!root.querySelector('[data-tool-overview-tab]'), 'no overview panel');
    const band = root.querySelector('[data-tool-system-scope]');
    assert.ok(Boolean(band), 'the system-scope band opens the Breakage tab');
    assert.deepEqual(
      [...band.children].map((section) => section.dataset.toolOverviewRegion),
      ['enabled', 'identity']
    );
    assert.match(
      root.querySelector('[data-tool-enabled]').textContent,
      /Enabled in The Herbalist.*Recipes and salvage in this system can require it\./s
    );
    // THE EXPLAINER IS GONE. Six paragraphs of standing documentation occupied the space the
    // design gives to the player preview; the design's rail does not have it at all.
    assert.ok(!root.querySelector('[data-tool-how-it-works]'), 'no standing explainer card');
    assert.ok(!root.querySelector('[data-tool-preview-live-update]'), 'and no live-update strip');
  });

  it('draws the rail regions the design has, and not the two decorations it does not', async () => {
    const root = await harness.mount(
      props({
        requiredFor: [
          { id: 'recipe-anvil', kind: 'recipe', name: 'Anvil Reforging' },
          { id: 'task-seam', kind: 'gathering', name: 'Quarry Open Seam' },
        ],
      })
    );

    // THE IDENTITY CARD IS A THUMBNAIL.
    const identity = root.querySelector('[data-tool-preview-identity]');
    assert.ok(!identity.querySelector('.manager-chip'), 'no status pill and no duplicate chips');
    assert.ok(!root.querySelector('.manager-tool-preview-chips'), 'and no chip strip at all');

    // HOW PLAYERS SEE IT — the art, the uses pill, the name and the broken preview.
    const player = root.querySelector('[data-tool-player-preview]');
    assert.ok(Boolean(player), 'the player preview renders');
    assert.match(player.textContent, /5 uses left/);
    assert.match(player.textContent, /A working copy\. Recipes and gathering tasks accept it\./);
    assert.equal(root.querySelector('[data-tool-player-name]').textContent, "Smith's Hammer");

    // PREVIEW AS — the actor selector, the gate sentence and the usability row.
    assert.ok(Boolean(root.querySelector(PREVIEW_ACTOR)), 'the actor selector renders');
    assert.equal(
      assertSelectHasResolvedName(root, PREVIEW_ACTOR),
      'No actor, Preview as actor',
      'the kicker above it is a paragraph, so the trigger keeps its own name string'
    );
    assert.equal(selectTriggerText(root, PREVIEW_ACTOR), 'No actor');
    assert.match(root.querySelector('[data-tool-preview-gate]').textContent, /One prerequisite/);
    assert.match(
      root.querySelector('[data-tool-preview-usability]').textContent,
      /Usable, adding @prof/
    );

    // REQUIRED FOR — one row per referencing recipe and gathering task, each with its kind chip.
    const rows = [...root.querySelectorAll('[data-tool-required-row]')];
    assert.deepEqual(
      rows.map((row) => row.querySelector('strong').textContent),
      ['Anvil Reforging', 'Quarry Open Seam']
    );
    assert.deepEqual(
      rows.map((row) => row.querySelector('.manager-chip').textContent),
      ['Recipe', 'Gathering']
    );
  });

  it('shows what breakage does to a copy, and never writes it', async () => {
    // `Show as broken` is a PREVIEW state.
    const patches = [];
    const root = await harness.mount(
      props({
        tool: tool({ onBreak: { mode: 'flagBroken' } }),
        onPatch: (patch) => patches.push(patch),
      })
    );

    const broken = root.querySelector('[data-tool-player-broken]');
    broken.checked = true;
    broken.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();

    assert.match(
      root.querySelector('[data-tool-player-note]').textContent,
      /Marked broken and renamed/
    );
    assert.equal(
      root.querySelector('[data-tool-player-name]').textContent,
      "Smith's Hammer (Broken)"
    );
    assert.equal(
      root.querySelector('[data-tool-player-image]').dataset.toolPlayerImage,
      'tool',
      'a marked-broken copy is still the Tool, dimmed and renamed'
    );
    assert.deepEqual(patches, [], 'the broken preview writes nothing');
  });

  // THE PREVIEW SHOWS THE CONSEQUENCE, NOT A WORD FOR IT (issue 1373, maintainer round 2).
  it('empties the inventory tile when the Tool is DESTROYED on break', async () => {
    const root = await harness.mount(props({ tool: tool({ onBreak: { mode: 'destroy' } }) }));
    const broken = root.querySelector('[data-tool-player-broken]');
    broken.checked = true;
    broken.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();

    const tile = root.querySelector('[data-tool-player-image]');
    assert.equal(tile.dataset.toolPlayerImage, 'none', 'the slot is empty');
    assert.ok(!tile.querySelector('img'), 'no art is drawn for a copy that is gone');
    assert.ok(
      !root.querySelector('[data-tool-player-preview] .manager-chip'),
      'and no chip names the outcome the empty box already states'
    );
  });

  it('draws the REPLACEMENT Component when the Tool is swapped on break', async () => {
    const root = await harness.mount(
      props({
        tool: tool({
          onBreak: {
            mode: 'replaceWith',
            replacementTarget: { type: 'component', componentId: 'scrap' },
          },
        }),
      })
    );
    const broken = root.querySelector('[data-tool-player-broken]');
    broken.checked = true;
    broken.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();

    const tile = root.querySelector('[data-tool-player-image]');
    assert.equal(tile.dataset.toolPlayerImage, 'replacement');
    assert.equal(
      tile.querySelector('img').getAttribute('src'),
      managedItems[1].img,
      'the tile draws what the Tool BECOMES'
    );
    assert.equal(
      root.querySelector('[data-tool-player-name]').textContent.trim(),
      managedItems[1].name,
      'and the caption names it, not the Tool it replaced'
    );
  });

  it('evaluates the Tool against a chosen actor, and says what that character gets', async () => {
    // `PREVIEW AS` is the design's third rail region and it is a REAL evaluation, not a label:
    const root = await harness.mount(
      props({
        tool: tool({
          prerequisites: { enabled: true, ids: ['strong'], gateMode: 'usability' },
          bonus: { enabled: false, expression: '' },
        }),
        // A REAL prerequisite shape. `evaluatePrerequisite` reads `path`/`op`/`value`.
        prerequisiteOptions: [
          {
            id: 'strong',
            name: 'Strength 13 or higher',
            path: 'abilities.str.mod',
            op: 'gte',
            value: 2,
          },
        ],
        actorOptions: [
          { uuid: 'Actor.brawn', name: 'Brawn' },
          { uuid: 'Actor.wisp', name: 'Wisp' },
        ],
        getActorRollData: async (uuid) =>
          uuid === 'Actor.brawn'
            ? { abilities: { str: { mod: 3 } } }
            : { abilities: { str: { mod: 0 } } },
      })
    );

    assert.deepEqual(selectOptionLabels(root, PREVIEW_ACTOR), ['No actor', 'Brawn', 'Wisp']);

    chooseSelectOption(root, PREVIEW_ACTOR, 'Actor.brawn');
    await tick();
    await tick();
    assert.equal(selectTriggerText(root, PREVIEW_ACTOR), 'Brawn', 'the trigger states the choice');
    assert.match(
      root.querySelector('[data-tool-preview-gate]').textContent,
      /Brawn meets every prerequisite\./
    );
    assert.match(
      root.querySelector('[data-tool-preview-usability]').textContent,
      /Usable, with no check bonus/
    );

    chooseSelectOption(root, PREVIEW_ACTOR, 'Actor.wisp');
    await tick();
    await tick();
    assert.match(
      root.querySelector('[data-tool-preview-gate]').textContent,
      /Wisp does not meet: Strength 13 or higher/
    );
    // The GATE MODE decides the consequence, and the row states the one that applies.
    assert.match(root.querySelector('[data-tool-preview-usability]').textContent, /Unusable here/);

    // AND BACK TO NO ACTOR. The sentinel row is the one whose `dataId` differs from the id the
    // primitive hands to `onChange` — `__unchanged__` against the empty string — so it is the row
    // a reader cannot check without driving it; the spelling is the hand-maintained mirror
    // `select-mounted.test.js` pins against `Select.svelte`.
    chooseSelectOption(root, PREVIEW_ACTOR, '__unchanged__');
    await tick();
    await tick();
    assert.equal(
      selectTriggerText(root, PREVIEW_ACTOR),
      'No actor',
      'the roster clears back to its sentinel'
    );
    assert.match(
      root.querySelector('[data-tool-preview-gate]').textContent,
      /One prerequisite must be met\./u,
      'and the gate sentence returns to the no-actor copy rather than keeping Wisp’s verdict'
    );
  });

  it('states the required-for empty case rather than an empty region', async () => {
    const root = await harness.mount(props({ requiredFor: [] }));
    assert.match(
      root.querySelector('[data-tool-required-for-empty]').textContent,
      /Nothing in The Herbalist requires it yet\./
    );
  });

  it('draws every behaviour section as an inherit-aware card', async () => {
    const toggles = [];
    const root = await harness.mount(
      props({
        scope: toolScope({
          inherited: { breakage: true, onBreak: false },
          defaults: { id: 'hammer', breakage: { mode: 'limitedUses', maxUses: 2 } },
        }),
        onToggleInherited: (section, next) => toggles.push([section, next]),
      })
    );

    // THE INHERITING SECTION states the world value and offers no controls.
    const breakage = root.querySelector('[data-tool-rule-card="breakage"]');
    assert.equal(breakage.dataset.toolRuleState, 'inheriting');
    assert.equal(breakage.querySelector('[data-tool-rule-chip]').textContent, 'Inheriting');
    assert.match(
      breakage.querySelector('[data-scoped-inherit-note="breakage"], .manager-scoped-inherit-label')
        .textContent,
      /World default: 2 uses/
    );
    assert.match(
      root.querySelector('[data-tool-rule-inherited="breakage"]').textContent,
      /2 uses.*Following the world Tool\. Flip the switch/s
    );
    assert.ok(!breakage.querySelector('input[name="tool-breakage-mode"]'), 'no mode controls');

    // THE OVERRIDDEN SECTION states the override and draws its own controls.
    const onBreak = root.querySelector('[data-tool-rule-card="onBreak"]');
    assert.equal(onBreak.dataset.toolRuleState, 'overridden');
    assert.equal(onBreak.querySelector('[data-tool-rule-chip]').textContent, 'Overridden');
    assert.ok(onBreak.querySelector('[data-tool-on-break-controls]'), 'its controls are offered');

    // The switch writes a BOOLEAN for a NAMED section, never a toggle of unknown current state.
    breakage.querySelector('[data-scoped-inherit-toggle="breakage"]').click();
    onBreak.querySelector('[data-scoped-inherit-toggle="onBreak"]').click();
    assert.deepEqual(toggles, [
      ['breakage', false],
      ['onBreak', true],
    ]);
  });

  it('draws no inherit affordance for a Tool the world catalogue has no record of', async () => {
    // A pre-migration in-system Tool has no world half.
    const root = await harness.mount(props({ scope: { entries: [] } }));

    assert.equal(
      root.querySelector('[data-tool-rule-card="breakage"]').dataset.toolRuleState,
      'local'
    );
    assert.ok(!root.querySelector('[data-scoped-inherit-toggle]'), 'no inherit switch');
    assert.ok(!root.querySelector('[data-tool-rule-chip]'), 'and no inheritance pill');
    assert.ok(!root.querySelector('[data-tool-remove-from-system]'), 'and no remove callout');
    assert.ok(root.querySelector('input[name="tool-breakage-mode"]'), 'the controls still draw');
  });

  it('closes the Breakage tab with an explained, armed remove-from-system callout', async () => {
    let removed = 0;
    const root = await harness.mount(props({ onRemoveFromSystem: () => (removed += 1) }));

    const callout = root.querySelector('[data-tool-remove-from-system]');
    assert.ok(Boolean(callout), 'the callout closes the tab');
    assert.match(callout.textContent, /Stop using this Tool here/);
    assert.match(
      callout.textContent,
      /Removes the rules in The Herbalist only\. The world Tool and every other system are untouched\./
    );
    assert.match(callout.textContent, /Remove from system/);

    // ARMED, not immediate: one press arms, the second confirms. The first press must not remove.
    const button = callout.querySelector('button');
    button.click();
    await tick();
    assert.equal(removed, 0, 'arming does not remove');
    assert.match(callout.textContent, /Confirm\?/);
    button.click();
    await tick();
    assert.equal(removed, 1);
  });

  it('states the display label as an override inside the screen own inherit idiom', async () => {
    // THE DEFECT THIS PINS (issue 1373). The card was the only overridable fact on the screen
    // with no state pill, no world-default line and no globe row, wearing the NAME-AUTHORING
    // field treatment with the world Tool own name as its placeholder - on a screen whose
    // subtitle and whose tab strip both say a crafting system authors no identity. A blank
    // field showing a greyed name is indistinguishable from a field that lost one.
    const patches = [];
    const root = await harness.mount(props({ onPatch: (patch) => patches.push(patch) }));

    assert.ok(root.querySelector('[data-tool-name]') === null);
    assert.ok(root.querySelector('[data-tool-enabled] .manager-recipe-status-card'));

    // BLANK IS INHERITING, and inheriting renders the world value read-only - not a disabled
    // field, and not an empty one.
    const card = root.querySelector('[data-tool-rule-card="label"]');
    assert.ok(Boolean(card), 'the display label is a rule card');
    assert.equal(card.dataset.toolRuleState, 'inheriting');
    assert.match(card.textContent, /World default: Smith/);
    assert.ok(!root.querySelector('[data-tool-label]'), 'no field while it inherits');
    assert.ok(
      Boolean(card.querySelector('[data-tool-rule-inherited="label"] .fa-globe')),
      'and the globe row states where the name came from'
    );

    // The switch is the same control, in the same place.
    const toggle = card.querySelector('[data-scoped-inherit-toggle="label"]');
    assert.ok(Boolean(toggle), 'the card carries the shared inherit switch');
    assert.equal(toggle.getAttribute('aria-pressed'), 'false');
    toggle.click();
    // Overriding SEEDS this system own copy of the world name rather than emptying the field,
    // which is the same claim `ToolInheritCard` makes for every other section.
    assert.deepEqual(patches, [{ label: "Smith's Hammer" }]);
  });

  it('renders an ORDINARY field for the label override, never the name treatment', async () => {
    const root = await harness.mount(props({ tool: tool({ label: 'Forge Mallet' }) }));

    const card = root.querySelector('[data-tool-rule-card="label"]');
    assert.equal(card.dataset.toolRuleState, 'overridden');
    const field = root.querySelector('[data-tool-label]');
    assert.ok(Boolean(field), 'the override renders its field');
    assert.equal(field.value, 'Forge Mallet');
    // `manager-recipe-name-input` is this manager NAME-AUTHORING treatment. Wearing it here is
    // half of why the card read as though a crafting system names Tools.
    assert.equal(field.classList.contains('manager-recipe-name-input'), false);
    // NO PLACEHOLDER. The world value is on the card head.
    assert.equal(field.getAttribute('placeholder'), null);
    assert.ok(Boolean(field.closest('.manager-tool-label-field')));
  });

  it('offers NO route to re-point the linked Item, at any of its three former controls', async () => {
    // The negative half of issue 1373's relocation.
    const root = await harness.mount(props());

    assert.ok(!root.querySelector('[data-tool-source-card]'), 'no drop target');
    assert.ok(!root.querySelector('[data-tool-source-copy-uuid]'), 'no copy-uuid action');
    assert.ok(!root.querySelector('[data-tool-source-unlink]'), 'no unlink action');
    assert.ok(!root.querySelector('[data-manager-item-drop-zone]'), 'and no drop zone at all');
  });

  it('routes the header World Tool button out to the world record, when one exists', async () => {
    // Task 4's whole scope: the rules LIST advertises `Inherits world defaults`.
    const routed = [];
    const root = await harness.mount(
      props({
        scope: { entries: [{ id: 'hammer' }] },
        onEditWorldTool: (id) => routed.push(id),
      })
    );

    const button = root.querySelector('[data-tool-editor-world-tool="hammer"]');
    assert.ok(button, 'the header offers the route');
    assert.match(button.textContent, /World Tool/);
    button.click();
    assert.deepEqual(routed, ['hammer']);
  });

  it('withholds that button for a Tool the world catalogue has no record of', async () => {
    // `false` is a real answer rather than a fallback.
    const root = await harness.mount(props({ scope: { entries: [{ id: 'someone-else' }] } }));

    assert.ok(!root.querySelector('[data-tool-editor-world-tool]'));
  });

  it('stages only Display label and routes Enabled through immediate persistence', async () => {
    const patches = [];
    const enabled = [];
    const root = await harness.mount(
      props({
        tool: tool({ label: 'Forge Mallet' }),
        onPatch: (patch) => patches.push(patch),
        onToggleEnabled: (value) => enabled.push(value),
      })
    );

    assert.ok(root.querySelector('[data-tool-name]') === null);
    // The field exists only on the OVERRIDING face of the label card (issue 1373).
    const label = root.querySelector('[data-tool-label]');
    label.value = 'Display-only name';
    label.dispatchEvent(new Event('input', { bubbles: true }));
    root.querySelector('[data-tool-enabled] .fabricate-toggle').click();

    assert.deepEqual(patches, [{ label: 'Display-only name' }]);
    assert.deepEqual(enabled, [false]);
  });

  it('draws the Requirements count as a bare record count, and none at zero', async () => {
    const root = await harness.mount(props());
    const requirements = root.querySelector('#tool-tab-requirements');
    assert.equal(requirements.querySelector('.manager-editor-tab-count')?.textContent, '2');
    assert.ok(!requirements.querySelector('.manager-chip'), 'a record count is never a chip');
    assert.equal(requirements.getAttribute('aria-label'), 'Requirements, 2 requirements');
    harness.remount();
    const empty = await harness.mount(
      props({
        tool: tool({
          prerequisites: { enabled: false, ids: [], gateMode: 'usability' },
          bonus: { enabled: false, expression: '' },
        }),
      })
    );
    assert.ok(
      !empty.querySelector('#tool-tab-requirements').querySelector('.manager-editor-tab-count'),
      'a zero Requirements count draws no count'
    );
  });

  it('routes all three tab controls without moving actions into a footer', async () => {
    const tabs = [];
    const root = await harness.mount(props({ onTabChange: (id) => tabs.push(id) }));
    for (const button of root.querySelectorAll('[role="tab"]')) button.click();
    assert.deepEqual(tabs, ['breakage', 'requirements', 'validation']);
    assert.ok(root.querySelector('footer') === null);
  });

  it('keeps tab relationships truthful and supports standard roving keyboard navigation', async () => {
    const tabs = [];
    const root = await harness.mount(
      props({
        validation: { valid: false, errors: ['broken', 'also broken'] },
        onTabChange: (id) => tabs.push(id),
      })
    );
    const buttons = [...root.querySelectorAll('[role="tab"]')];

    assert.deepEqual(
      buttons.map((button) => button.getAttribute('aria-controls')),
      ['tool-panel-breakage', null, null]
    );
    assert.equal(root.querySelector('#tool-panel-breakage')?.getAttribute('role'), 'tabpanel');
    assert.equal(
      buttons[2].querySelector('.manager-editor-tab-badge').getAttribute('aria-label'),
      '1 issue'
    );

    buttons[0].focus();
    buttons[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.ok(document.activeElement === buttons[1], 'focus is on the second button');
    buttons[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    assert.ok(document.activeElement === buttons[2], 'focus is on the third button');
    buttons[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    assert.ok(document.activeElement === buttons[0], 'focus is on the first button');
    buttons[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    assert.ok(document.activeElement === buttons[2], 'focus is on the third button');
    assert.deepEqual(tabs, ['requirements', 'validation', 'breakage', 'validation']);
  });

  it('offers exactly the authority-owned breakage choices and preserves mode patches', async () => {
    const patches = [];
    const root = await harness.mount(
      props({ activeTab: 'breakage', onPatch: (patch) => patches.push(patch) })
    );
    // FOUR, and `unlimited` leads them (issue 1373). It is not a fourth `breakage.mode`.
    assert.deepEqual(
      Array.from(root.querySelectorAll('input[name="tool-breakage-mode"]')).map(
        (input) => input.value
      ),
      ['unlimited', 'limitedUses', 'breakageChance', 'diceExpression']
    );
    const mechanicChoices = root.querySelectorAll('[data-tool-breakage-choice]');
    assert.equal(mechanicChoices.length, 4);
    for (const choice of mechanicChoices) {
      assert.ok(choice.querySelector('input[type="radio"]'));
      assert.ok(choice.querySelector('[data-tool-choice-icon]'));
      assert.ok(choice.querySelector('[data-tool-choice-title]'));
      assert.ok(choice.querySelector('[data-tool-choice-description]'));
    }
    assert.ok(root.querySelector('[data-tool-breakage-authority-explanation]'));
    // THE ROW NAMES THE SCREEN THAT STILL EXISTS. It read `from the Tools library`.
    assert.match(
      root.querySelector('[data-tool-breakage-authority-explanation]').textContent,
      /World default \u00b7 Tool-specific \u00b7\s+Set for every Tool on the Tool Rules screen\./
    );
    assert.doesNotMatch(
      root.querySelector('[data-tool-breakage-authority-explanation]').textContent,
      /System-wide/
    );
    assert.doesNotMatch(
      root.querySelector('[data-tool-breakage-authority-explanation]').textContent,
      /settings for both models/
    );
    // The bare `manager-tool-section-heading` block is gone: every behaviour section is a
    // `ToolInheritCard` now, and the card's own head carries the title (issue 1373).
    assert.ok(!root.querySelector('[data-tool-breakage-method-heading]'));
    assert.match(
      root.querySelector('[data-tool-rule-card="breakage"] h3').textContent,
      /How this Tool breaks/
    );
    assert.ok(root.querySelector('[data-tool-breakage-config-divider]'));
    assert.ok(root.querySelector('[data-tool-limited-uses-stepper]'));
    // NO PER-COPY EXPLAINER CARD (issue 1373). `Each copy tracks its own remaining uses` restated
    // a fact the rail states one column over, in a card the reference does not draw.
    assert.ok(!root.querySelector('[data-tool-limited-uses-info]'));
    root.querySelector('input[value="breakageChance"]').click();
    root.querySelector('input[value="diceExpression"]').click();
    assert.equal(patches[0].breakage.mode, 'breakageChance');
    assert.equal(patches[1].breakage.mode, 'diceExpression');

    await harness.setProps({
      tool: tool({ breakage: { mode: 'breakageChance', breakageChance: 15 } }),
    });
    const chanceCard = root.querySelector('[data-tool-breakage-chance]');
    const chanceNumber = chanceCard.querySelector('[data-tool-breakage-chance-input]');
    const chanceRange = chanceCard.querySelector('[data-tool-breakage-chance-range]');
    assert.equal(chanceNumber.type, 'number');
    assert.equal(chanceRange.type, 'range');
    assert.equal(chanceNumber.value, '15');
    assert.equal(chanceRange.value, '15');

    chanceNumber.value = '62';
    chanceNumber.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();
    assert.equal(chanceRange.value, '62');
    assert.deepEqual(patches.at(-1), {
      breakage: { mode: 'breakageChance', breakageChance: 62 },
    });
    const chanceControl = chanceCard.querySelector('.manager-tool-breakage-chance-control');
    assert.ok(
      chanceControl.classList.contains('has-continuous-gradient'),
      'Tool breakage renders the optional full-track semantic gradient'
    );
    assert.match(
      chanceControl.getAttribute('style'),
      /--fab-drop-rate-color: color-mix\(in srgb, var\(--fab-warning\).+var\(--fab-badge-gold\)/
    );
    assert.match(
      chanceControl.getAttribute('style'),
      /--fab-chance-slider-track-gradient: var\(--fab-manager-tool-breakage-chance-track-gradient\)/
    );
    assert.match(
      fabricateCss,
      /\.fabricate-manager \.manager-tool-breakage-chance-control\s*\{\s*--fab-manager-tool-breakage-chance-track-gradient:\s*linear-gradient\(\s*90deg,\s*var\(--fab-success\) 0%,\s*var\(--fab-warning\) 33%,\s*var\(--fab-badge-gold\) 66%,\s*var\(--fab-danger\) 100%\s*\);/
    );
    assert.ok(chanceControl.querySelector('.manager-drop-rate-fill'));

    chanceRange.value = '88';
    chanceRange.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();
    assert.equal(chanceNumber.value, '88');
    assert.deepEqual(patches.at(-1), {
      breakage: { mode: 'breakageChance', breakageChance: 88 },
    });

    await harness.setProps({
      tool: tool({ breakage: { mode: 'diceExpression', formula: '1d20', threshold: 5 } }),
    });
    assert.ok(root.querySelector('[data-tool-breakage-formula]').closest('.manager-recipe-field'));
    assert.ok(
      root.querySelector('[data-tool-breakage-threshold]').closest('.manager-recipe-field')
    );

    harness.remount();
    const immune = await harness.mount(
      props({
        activeTab: 'breakage',
        authority: 'checkDriven',
        tool: tool({ checkBreakable: false }),
      })
    );
    assert.deepEqual(
      Array.from(immune.querySelectorAll('input[name="tool-check-breakable"]')).map(
        (input) => input.value
      ),
      ['breakable', 'immune']
    );
    assert.equal(immune.querySelectorAll('[data-tool-breakability-choice]').length, 2);
    assert.equal(immune.querySelector('[data-tool-on-break-controls]').disabled, true);
    assert.equal(
      immune.querySelectorAll('[data-tool-on-break-choice] input:disabled').length,
      3,
      'the immune fieldset removes every on-break radio from interaction'
    );
  });

  it('draws a null maxUses as Unlimited uses on every surface of the editor', async () => {
    // THE DEFECT THIS PINS (issue 1373). `breakage: { mode: "limitedUses", maxUses: null }` is a
    // valid saved state - `src/models/Tool.js:23` documents the null as UNLIMITED, the runtime
    // short-circuits on it, `normalizeBreakage` reads the retired `mode: "immune"` forward onto
    // it, and `Tool#validate` accepts it. Every READING surface said `Unlimited uses`. The
    // editor did not: the radio group had no option for the state, so it fell to `Limited uses`,
    // and the stepper beside it printed `tool.breakage.maxUses ?? 1` as `1`. The pane and the
    // rail therefore stated DIFFERENT RULES for one saved Tool, with Save disabled, and the
    // Validation tab called it `All clear`.
    const root = await harness.mount(
      props({ tool: tool({ breakage: { mode: 'limitedUses', maxUses: null } }) })
    );

    const checked = Array.from(root.querySelectorAll('input[name="tool-breakage-mode"]')).find(
      (input) => input.checked
    );
    assert.equal(checked?.value, 'unlimited', 'the radio group selects the state it is in');
    assert.ok(
      !root.querySelector('[data-tool-limited-uses-stepper]'),
      'and offers no uses stepper, which is what drew the null as 1'
    );
    // THE RAIL, THE PLAYER PREVIEW AND THE PANE NOW AGREE. The first two are the surfaces that
    // were already right; the assertion is that the pane has joined them, not that they moved.
    assert.match(root.querySelector('[data-tool-preview-breakage]').textContent, /Unlimited uses/);
    assert.match(root.querySelector('[data-tool-player-preview]').textContent, /Unlimited uses/);
    assert.match(
      root.querySelector('[data-tool-breakage-choice="unlimited"]').textContent,
      /Unlimited uses/
    );
  });

  it('seeds a real count when the GM leaves Unlimited uses, and clears it on return', async () => {
    // THE OTHER DOOR INTO THE SAME DEFECT. `createBreakageConfigs` seeded its `limitedUses`
    // config with `maxUses: null` - the UNLIMITED answer - so choosing `Limited uses` from any
    // other mode wrote the state the GM had just left, silently, while the stepper drew `1`.
    const patches = [];
    const root = await harness.mount(
      props({
        tool: tool({ breakage: { mode: 'limitedUses', maxUses: null } }),
        onPatch: (patch) => patches.push(patch),
      })
    );

    root.querySelector('[data-tool-breakage-choice="limitedUses"] input').click();
    assert.deepEqual(patches, [{ breakage: { mode: 'limitedUses', maxUses: 1 } }]);

    await harness.setProps(
      props({
        tool: tool({ breakage: { mode: 'limitedUses', maxUses: 4 } }),
        onPatch: (patch) => patches.push(patch),
      })
    );
    assert.equal(root.querySelector('[data-tool-max-uses]').value, '4');
    root.querySelector('[data-tool-breakage-choice="unlimited"] input').click();
    // Back to the state the model calls unlimited.
    assert.deepEqual(patches[1], { breakage: { mode: 'limitedUses', maxUses: null } });
  });

  it('hides a switched-off requirements section rather than greying its controls', async () => {
    // THE DEFECT THIS PINS (issue 1373). The card head said `Character prerequisites` +
    // `Overridden` with the inherit switch at the right margin; the body opened with a SECOND
    // full card heading, restating the head own hint verbatim, with a second switch at the same
    // margin - and below it five greyed rows, a greyed summary line and a greyed radio pair. A
    // GM reading a card that says `Overridden` over a greyed-out body cannot tell which of the
    // two switches greyed it.
    const root = await harness.mount(
      props({
        activeTab: 'requirements',
        tool: tool({
          prerequisites: { enabled: false, ids: [], gateMode: 'usability' },
          bonus: { enabled: false, expression: '' },
        }),
      })
    );

    assert.ok(
      Boolean(root.querySelector('[data-tool-prerequisites-enabled]')),
      'the section switch stays, and keeps the hook the smoke hit-tests'
    );
    assert.ok(!root.querySelector('[data-tool-prerequisite-list]'), 'no greyed checklist');
    assert.ok(!root.querySelector('[data-radio-card-group="tool-gate-mode"]'), 'no greyed radios');
    assert.ok(!root.querySelector('[data-field="tool-bonus"]'), 'no greyed bonus field');
    // It states the ANSWER instead, in the words the rail states it in one column over.
    assert.match(
      root.querySelector('[data-tool-prerequisites-off]').textContent,
      /Any character may use it/
    );
    assert.match(
      root.querySelector('[data-tool-bonus-off]').textContent,
      /Adds nothing to any check/
    );
    // And no second card head: the body head is a subordinate ROW.
    assert.ok(
      !root.querySelector('[data-tool-requirements-tab] .manager-tool-editor-card-heading')
    );
  });

  it('resets inactive breakage mode values when the mounted editor switches Tools', async () => {
    const patches = [];
    const firstTool = tool({
      id: 'first-hammer',
      breakage: { mode: 'breakageChance', breakageChance: 72 },
    });
    const root = await harness.mount(
      props({
        activeTab: 'breakage',
        tool: firstTool,
        onPatch: (patch) => patches.push(patch),
      })
    );

    root.querySelector('input[value="limitedUses"]').click();
    await harness.setProps({
      tool: tool({ id: 'second-hammer', breakage: { mode: 'limitedUses', maxUses: 3 } }),
    });
    root.querySelector('input[value="breakageChance"]').click();

    assert.deepEqual(patches.at(-1).breakage, { mode: 'breakageChance', breakageChance: 0 });
  });

  it('supports all on-break actions and component-only replacement authoring', async () => {
    const patches = [];
    const root = await harness.mount(
      props({
        activeTab: 'breakage',
        tool: tool({
          onBreak: {
            mode: 'replaceWith',
            replacementTarget: { type: 'component', componentId: 'scrap' },
          },
        }),
        onPatch: (patch) => patches.push(patch),
      })
    );
    assert.deepEqual(
      Array.from(root.querySelectorAll('input[name="tool-on-break"]')).map((input) => input.value),
      ['destroy', 'flagBroken', 'replaceWith']
    );
    const onBreakChoices = root.querySelectorAll('[data-tool-on-break-choice]');
    assert.equal(onBreakChoices.length, 3);
    for (const choice of onBreakChoices) {
      assert.ok(choice.querySelector('[data-tool-choice-icon]'));
      assert.ok(choice.querySelector('[data-tool-choice-title]'));
      assert.ok(choice.querySelector('[data-tool-choice-description]'));
    }
    assert.match(
      root.querySelector('[data-tool-on-break-choice="replaceWith"]').textContent,
      /Replace with component/
    );
    assert.ok(root.querySelector('[data-tool-on-break-divider]'));
    assert.ok(root.querySelector('[data-tool-replacement-target].manager-tool-replacement-card'));
    assert.equal(
      root
        .querySelector('.manager-tool-replacement-component-trigger')
        .classList.contains('fabricate-button'),
      true
    );
    assert.ok(
      root.querySelector(
        '.manager-tool-replacement-component-trigger .manager-tool-replacement-component-name'
      ),
      'the replacement Component trigger uses the shared bounded picker-value geometry'
    );
    assert.ok(
      root.querySelector(
        '.manager-tool-replacement-component-trigger .manager-travel-portrait img'
      ),
      'the selected replacement Component image remains inside the shared portrait wrapper'
    );
    assert.ok(root.querySelector('input[name="tool-replacement-type"]') === null);
    assert.ok(root.querySelector('[data-item-drop-zone="tool-replacement"]') === null);
    root.querySelector('.manager-tool-replacement-component-trigger').click();
    await tick();
    document.querySelector('.manager-travel-option[title="Smith\'s Hammer"]').click();
    const selectedTargets = patches
      .map((patch) => patch.onBreak?.replacementTarget)
      .filter((target) => target?.componentId);
    assert.deepEqual(selectedTargets.at(-1), {
      type: 'component',
      componentId: 'hammer-component',
    });
  });

  it('does not expose legacy direct-Item targets and converts only after Component selection', async () => {
    const patches = [];
    const root = await harness.mount(
      props({
        activeTab: 'breakage',
        tool: tool({
          onBreak: {
            mode: 'replaceWith',
            replacementTarget: {
              type: 'item',
              itemUuid: 'Compendium.mythwright.items.Item.broken',
            },
          },
        }),
        onPatch: (patch) => patches.push(patch),
      })
    );

    assert.ok(root.querySelector('[data-item-drop-zone="tool-replacement"]') === null);
    assert.ok(root.querySelector('input[name="tool-replacement-type"]') === null);
    assert.equal(patches.length, 0, 'rendering a legacy target does not rewrite it');

    root.querySelector('.manager-tool-replacement-component-trigger').click();
    await tick();
    document.querySelector('.manager-travel-option[title="Iron Scrap"]').click();
    assert.deepEqual(patches.at(-1).onBreak.replacementTarget, {
      type: 'component',
      componentId: 'scrap',
    });
  });

  it('refuses a drag on the replacement zone of an immune Tool', async () => {
    let patches = [];
    const root = await harness.mount(
      props({
        activeTab: 'breakage',
        authority: 'checkDriven',
        tool: tool({
          checkBreakable: false,
          onBreak: { mode: 'replaceWith', replacementTarget: null },
        }),
        onPatch: (patch) => {
          patches = [...patches, patch];
        },
      })
    );
    const zone = root.querySelector('[data-tool-replacement-drop]');
    assert.ok(Boolean(zone), 'the zone still renders at rest');
    const over = new Event('dragover', { bubbles: true, cancelable: true });
    zone.dispatchEvent(over);
    await tick();
    assert.equal(over.defaultPrevented, false, 'a disabled zone does not accept the drag');
    assert.equal(zone.getAttribute('data-tool-replacement-drop'), 'idle');
    const drop = new Event('drop', { bubbles: true, cancelable: true });
    drop.dataTransfer = { getData: () => JSON.stringify({ componentId: 'scrap' }) };
    zone.dispatchEvent(drop);
    await tick();
    assert.deepEqual(patches, [], 'and a drop writes nothing');
  });

  it('restores focus to the Component picker trigger after Escape and outside dismissal', async () => {
    const root = await harness.mount(
      props({
        activeTab: 'breakage',
        tool: tool({ onBreak: { mode: 'replaceWith', replacementTarget: null } }),
      })
    );
    const trigger = root.querySelector('.manager-tool-replacement-component-trigger');

    trigger.click();
    await tick();
    const firstPopover = document.querySelector('.manager-travel-popover');
    firstPopover.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await tick();
    assert.ok(document.querySelector('.manager-travel-popover') === null);
    assert.ok(document.activeElement === trigger, 'focus is on the trigger');

    trigger.click();
    await tick();
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await tick();
    assert.ok(document.querySelector('.manager-travel-popover') === null);
    assert.ok(document.activeElement === trigger, 'focus is on the trigger');
    outside.remove();
  });

  it('counts the system’s components per tag in the repair tag adder (issue 2430)', async () => {
    const root = await harness.mount(
      props({
        tool: tool({
          onBreak: { mode: 'flagBroken' },
          repairRequirements: [
            {
              id: 'tags',
              options: [{ quantity: 1, match: { type: 'tags', tags: ['metal'], tagMatch: 'any' } }],
            },
          ],
        }),
        componentTagOptions: [
          { id: 'scrap', tags: ['metal'] },
          { id: 'ingot', tags: ['metal', 'Salvage'] },
        ],
      })
    );
    root.querySelector(':scope [data-tool-repair-requirements] [data-recipe-add-tag]').click();
    await tick();
    await settle();
    assert.deepEqual(
      [...document.querySelectorAll('.fabricate-picker-popover [role="option"]')].map((node) =>
        node.textContent.replaceAll(/\s+/gu, ' ').trim()
      ),
      ['#metal 2 components', '#salvage 0 components'],
      'each tag counts the components carrying it exactly'
    );
  });

  it('offers no new-tag footer on a repair tag row (issue 2515)', async () => {
    const root = await harness.mount(
      props({
        tool: tool({
          onBreak: { mode: 'flagBroken' },
          repairRequirements: [
            {
              id: 'tags',
              options: [{ quantity: 1, match: { type: 'tags', tags: [], tagMatch: 'any' } }],
            },
          ],
        }),
        itemTags: ['metal'],
      })
    );
    root.querySelector(':scope [data-tool-repair-requirements] [data-recipe-add-tag]').click();
    await tick();
    await settle();
    const field = document.querySelector(
      '.fabricate-picker-popover .manager-travel-popover-search input'
    );
    field.value = 'brine';
    field.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
    await tick();
    await settle();
    assert.equal(field.value, 'brine', 'the absent tag is typed');
    assert.ok(!document.querySelector('[data-recipe-tag-create]'), 'and no footer offers it');
  });

  it('reads a zero for a vocabulary tag named like an Object.prototype member (issue 2430)', async () => {
    const root = await harness.mount(
      props({
        tool: tool({
          onBreak: { mode: 'flagBroken' },
          repairRequirements: [
            {
              id: 'tags',
              options: [{ quantity: 1, match: { type: 'tags', tags: [], tagMatch: 'any' } }],
            },
          ],
        }),
        itemTags: ['constructor', 'metal'],
        componentTagOptions: [{ id: 'scrap', tags: ['metal'] }],
      })
    );
    root.querySelector(':scope [data-tool-repair-requirements] [data-recipe-add-tag]').click();
    await tick();
    await settle();
    assert.deepEqual(
      [...document.querySelectorAll('.fabricate-picker-popover [role="option"]')].map((node) =>
        node.textContent.replaceAll(/\s+/gu, ' ').trim()
      ),
      ['#constructor 0 components', '#metal 1 component']
    );
  });

  it('authors all Recipe-compatible repair match kinds and a cross-type OR group', async () => {
    const patches = [];
    const repairRequirements = [
      {
        id: 'component',
        options: [{ quantity: 2, match: { type: 'component', componentId: 'scrap' } }],
      },
      {
        id: 'tags',
        options: [{ quantity: 1, match: { type: 'tags', tags: ['metal'], tagMatch: 'any' } }],
      },
      {
        id: 'essence',
        options: [{ quantity: 1, match: { type: 'essence', essenceId: 'fire', amount: 2 } }],
      },
      {
        id: 'currency',
        options: [{ quantity: 1, match: { type: 'currency', unit: 'gp', amount: 3 } }],
      },
    ];
    const root = await harness.mount(
      props({
        activeTab: 'breakage',
        tool: tool({ onBreak: { mode: 'flagBroken' }, repairRequirements }),
        onPatch: (patch) => patches.push(patch),
      })
    );
    assert.ok(root.querySelector('[data-recipe-group-id="component"]'));
    assert.equal(root.querySelectorAll('[data-recipe-group]').length, 4);
    assert.ok(root.querySelector('[data-recipe-group-id="component"] .is-component'));
    assert.ok(root.querySelector('[data-recipe-group-id="tags"] .is-tag'));
    assert.ok(root.querySelector('[data-recipe-group-id="essence"] [data-recipe-option-essence]'));
    assert.ok(
      root.querySelector('[data-recipe-group-id="currency"] [data-recipe-option-currency]')
    );

    root.querySelector('[data-recipe-group-id="component"] .manager-recipe-or-trigger').click();
    await tick();
    document.querySelector('[data-recipe-add="alternative-essence"]').click();
    await tick();
    // BORN UNNAMED since issue 1373's maintainer round 5.
    assert.deepEqual(patches.at(-1).repairRequirements[0].options[1].match, {
      type: 'essence',
      essenceId: '',
      amount: 1,
    });
  });

  it('adds a repair requirement from the set’s one Ingredient adder, focusing its name field', async () => {
    const patches = [];
    let current = tool({
      onBreak: { mode: 'flagBroken' },
      repairRequirements: [
        {
          id: 'g1',
          options: [{ quantity: 1, match: { type: 'component', componentId: 'scrap' } }],
        },
      ],
    });
    const root = await harness.mount(
      props({
        activeTab: 'breakage',
        tool: current,
        onPatch: (patch) => {
          patches.push(patch);
          current = { ...current, ...patch };
          harness.setProps({ tool: current });
        },
      })
    );
    const adder = root.querySelector(
      ':scope [data-tool-repair-requirements] [data-recipe-add="ingredient"]'
    );
    assert.equal(adder.textContent.trim(), 'Ingredient');
    assert.equal(adder.getAttribute('aria-label'), 'Add an ingredient');
    adder.click();
    await tick();
    assert.equal(
      document
        .querySelector(':scope .manager-recipe-ingredient-menu .manager-action-menu-heading')
        ?.textContent.trim(),
      'Add an ingredient'
    );
    assert.equal(patches.length, 0, 'opening the menu writes nothing');
    document
      .querySelector(
        ':scope .manager-recipe-ingredient-menu [data-recipe-add="ingredient-component"]'
      )
      .click();
    await tick();
    await settle();
    assert.equal(patches.length, 1, 'one write');
    const groups = patches[0].repairRequirements;
    assert.equal(groups.length, 2, 'a requirement is appended');
    assert.deepEqual(groups[1].options, [
      { quantity: 1, match: { type: 'component', componentId: null } },
    ]);
    const field = root
      .querySelectorAll(':scope [data-tool-repair-requirements] [data-recipe-group]')[1]
      ?.querySelector('[data-recipe-option-search]');
    assert.ok(Boolean(field), 'the new row draws its name field');
    assert.ok(document.activeElement === field, 'and focus lands on it');
  });

  it('gates repair essence and currency authoring on the matching system features', async () => {
    const root = await harness.mount(
      props({
        activeTab: 'breakage',
        tool: tool({
          onBreak: { mode: 'flagBroken' },
          repairRequirements: [
            {
              id: 'g1',
              options: [{ quantity: 1, match: { type: 'component', componentId: 'scrap' } }],
            },
          ],
        }),
        essenceOptions: [],
        currencyEnabled: false,
      })
    );

    // A pointer's mousedown dismisses the other open menu before its click opens this one.
    const openedHooks = async (trigger, items) => {
      trigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      trigger.click();
      await tick();
      return [...document.querySelectorAll(items)].map((item) =>
        item.getAttribute('data-recipe-add')
      );
    };
    assert.deepEqual(
      await openedHooks(
        root.querySelector(':scope [data-tool-repair-requirements] [data-recipe-add="ingredient"]'),
        ':scope .manager-recipe-ingredient-menu [role="menuitem"]'
      ),
      ['ingredient-component', 'ingredient-tag'],
      'the set adder offers neither essence nor currency'
    );
    assert.deepEqual(
      await openedHooks(
        root.querySelector('.manager-recipe-or-trigger'),
        ':scope .manager-recipe-or-menu [role="menuitem"]'
      ),
      ['alternative-component', 'alternative-tag'],
      'nor does the row’s "or..."'
    );
    assert.deepEqual(
      selectOptionValues(root, '.fabricate-select-trigger[data-recipe-option-kind]'),
      ['component', 'tags'],
      'and the row’s own kind select offers neither'
    );
  });

  it('edits a repair row in place: names it, steps it and removes it', async () => {
    const patches = [];
    const unnamed = {
      id: 'g1',
      options: [{ quantity: 1, match: { type: 'component', componentId: null } }],
    };
    const kept = {
      id: 'g2',
      options: [{ quantity: 2, match: { type: 'tags', tags: ['metal'], tagMatch: 'any' } }],
    };
    const repairing = (repairRequirements) =>
      tool({ onBreak: { mode: 'flagBroken' }, repairRequirements });
    const root = await harness.mount(
      props({
        activeTab: 'breakage',
        tool: repairing([unnamed, kept]),
        onPatch: (patch) => {
          patches.push(patch);
        },
      })
    );
    const row = () =>
      root.querySelector('[data-recipe-group-id="g1"]').querySelector('[data-recipe-option]');
    /** The one repair set the editor forwarded, applied back as the Tool it edits. */
    async function forwarded() {
      await new Promise((done) => setTimeout(done, 0));
      assert.equal(patches.length, 1, 'one edit forwards one patch');
      const { repairRequirements } = patches.pop();
      await harness.setProps({ tool: repairing(repairRequirements) });
      return repairRequirements;
    }

    const field = row().querySelector('[data-recipe-option-search]');
    field.focus();
    field.value = 'scrap';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();
    document.querySelector('[data-recipe-option-suggestion="scrap"]').click();
    const named = {
      id: 'g1',
      options: [{ quantity: 1, match: { type: 'component', componentId: 'scrap' } }],
    };
    assert.deepEqual(await forwarded(), [named, kept]);
    assert.equal(
      row().querySelector('.manager-recipe-option-chosen-name').textContent,
      'Iron Scrap'
    );

    row().querySelector('[data-stepper-increment]').click();
    assert.deepEqual(await forwarded(), [
      { id: 'g1', options: [{ ...named.options[0], quantity: 2 }] },
      kept,
    ]);
    assert.equal(row().querySelector('[data-recipe-option-quantity]').value, '2');

    row().querySelector('[data-recipe-remove="alternative"]').click();
    assert.deepEqual(await forwarded(), [kept]);
    assert.deepEqual(
      [...root.querySelectorAll('[data-recipe-group]')].map((group) =>
        group.getAttribute('data-recipe-group-id')
      ),
      ['g2']
    );
  });

  // Whitespace between sibling elements is significant in Svelte markup: a newline in the
  // template becomes a text node in the DOM. Adding `.svelte` to Prettier's scope (issue 923)
  // reflowed 211 components, and these two tabs are the only ones whose compiled template
  // changed — eight whitespace text nodes appeared between the kicker/heading/prose blocks
  // and between the info strip's glyph and its paragraph. A Chromium geometry comparison of
  // the pre- and post-format renders showed no layout difference (block containers collapse
  // the run, and the one node that lands directly in a flex container generates no flex item),
  // so the reformat shipped rather than being fenced off with `<!-- prettier-ignore -->`.
  //
  // Nothing else in the suite can see that class of change: every other assertion here reads a
  // single element's own text, and `manager-layout.test.js` exercises a hand-authored fixture
  // rather than these components. This pins the joins so the NEXT reflow cannot move them
  // unnoticed. Expectations are derived from the children rather than written out, so a copy
  // change does not fail the test but a whitespace change does.
  //
  // The `data-*-copy` hooks exist for this test. `.manager-kicker` is not usable as a selector
  // here: `ToolBreakageTab` renders four of them, and `:nth-of-type` scoping would silently
  // follow the wrong node the moment the markup is reordered.
  const joinedByOneSpace = (element, hook) => {
    const children = [...element.children];
    assert.ok(children.length > 1, `${hook} must have sibling children to join`);
    assert.equal(
      element.textContent,
      children.map((child) => child.textContent).join(' '),
      `${hook} must separate each pair of sibling blocks with exactly one space, got ${JSON.stringify(element.textContent.slice(0, 80))}`
    );
  };

  // ── THE DESIGN'S OWN TREATMENTS.
  it('draws both header verbs as one treatment, and keeps the primary primary', async () => {
    // `proto:2601` and `proto:2602` are ONE style string - transparent over a border - so the
    // two verbs that leave this screen render alike. `World Tool` took the neutral role, which
    // is a FILLED control, standing beside a ghost `Back to Tool Rules`.
    const root = await harness.mount(props());
    for (const hook of ['[data-tool-editor-world-tool]', '[data-tool-editor-back]']) {
      assert.ok(
        root.querySelector(hook).classList.contains('is-ghost'),
        `${hook} takes the design's transparent-over-a-border treatment`
      );
    }
    // The green Save is a standing maintainer ruling and is not what this converges.
    assert.ok(root.querySelector('[data-tool-editor-save]').classList.contains('is-primary'));
  });

  it('draws the two breakage configuration labels as titles rather than eyebrows', async () => {
    // `proto:2645` and `proto:2656` state both as `font: 600 11.5px var(--sans);
    // color: var(--text)` - sentence case in the body ink. Both were `.manager-kicker`, which
    // is the uppercase micro-label the reference keeps for a SECTION head; neither heads one.
    const root = await harness.mount(props());
    const usesTitle = root.querySelector('[data-tool-limited-uses-copy] > p');
    assert.equal(usesTitle.textContent.trim(), 'Uses per copy');
    assert.ok(
      !usesTitle.classList.contains('manager-kicker'),
      '`proto:2645` draws a title, not an eyebrow'
    );
    assert.ok(usesTitle.classList.contains('manager-tool-breakage-config-title'));
  });

  it('sizes the repair count pill as the design’s in-line count chip', async () => {
    // `proto:4696`: `padding: 1px 8px; border-radius: 999px; font: 600 9px var(--sans)`.
    const root = await harness.mount(
      props({ tool: tool({ onBreak: { mode: 'flagBroken' }, repairRequirements: [] }) })
    );
    assert.ok(
      root.querySelector('[data-tool-repair-count]').classList.contains('is-list'),
      'the count pill takes the list density'
    );
  });

  it('states the inheritance pill in the design’s two colour families', async () => {
    // `proto:4912` builds this pill from the INFO family while a section inherits and from the
    // WARNING family once it is overridden, and the Tool Rules list inspector already reads that
    // string. This card read `neutral` / `accent` - one model, two vocabularies, one click apart.
    const inheriting = await harness.mount(
      props({
        activeTab: 'requirements',
        scope: toolScope({ inherited: { ...OVERRIDES_EVERYTHING, prerequisites: true } }),
      })
    );
    const inheritingPill = inheriting.querySelector('[data-tool-rule-chip="inheriting"]');
    assert.ok(Boolean(inheritingPill), 'an inheriting section carries its pill');
    assert.ok(inheritingPill.classList.contains('is-info'), '`Inheriting` is the info family');
    assert.ok(!inheritingPill.classList.contains('is-neutral'));
  });

  it('states an overridden section’s pill in the warning family', async () => {
    const root = await harness.mount(props({ activeTab: 'requirements' }));
    const pill = root.querySelector('[data-tool-rule-chip="overridden"]');
    assert.ok(Boolean(pill), 'an overridden section carries its pill');
    assert.ok(pill.classList.contains('is-warning'), '`Overridden` is the warning family');
    assert.ok(!pill.classList.contains('is-accent'));
  });

  it('opens the Requirements card with the scope strip the design gives system scope', async () => {
    // `proto:2855`. It is the ONE element distinguishing this card from the world entry's
    // otherwise identical one, and `world-tool-entry-mounted` asserts its absence there.
    const root = await harness.mount(
      props({ activeTab: 'requirements', systemName: 'The Herbalist' })
    );
    const strip = root.querySelector('[data-tool-requirements-intro]');
    assert.ok(Boolean(strip), 'the system Requirements card opens with the scope strip');
    // NEUTRAL since issue 1505, and the tone is the assertion rather than an incidental. The
    // design system reserves the info tint for a note about LIVE state, and this sentence
    // describes how system scope works — it is true of this card before the GM touches
    // anything. It reads as the specimen's quiet standing statement, not as a signal.
    assert.equal(strip.dataset.calloutTone, 'neutral');
    // The design's own sentence describes a model with no inheritance.
    assert.match(strip.textContent, /The Herbalist/);
    assert.match(strip.textContent, /follows the world Tool until you override it here/);
    // AND IT OPENS THE CARD, which is the half a presence check cannot see.
    const card = root.querySelector('.manager-tool-requirements-card');
    assert.ok(
      card.firstElementChild.matches('[data-tool-requirements-intro]'),
      'the strip is the first thing in the card'
    );
  });

  it('separates the breakage tab sibling blocks with exactly one whitespace run', async () => {
    const root = await harness.mount(props({ activeTab: 'breakage' }));

    // `[data-tool-limited-uses-info]` is GONE with the explainer card it wrapped (issue 1373),
    // and `[data-tool-authority-copy]` is a single block now that the mode row states its
    // provenance in its own element rather than as a third paragraph inside the copy column.
    for (const hook of ['[data-tool-limited-uses-copy]']) {
      const element = root.querySelector(hook);
      assert.ok(element, `${hook} must render`);
      joinedByOneSpace(element, hook);
    }

    // THE ON-BREAK LEGEND IS GONE (issue 1373). It was a `<span>` label welded to a `<small>`
    // reading `Always fires` — a badge that was never news, in the slot the design uses for the
    // inheritance pill. The card above the fieldset carries the title and the pill now, so the
    // fieldset has no legend at all and the join it used to pin does not exist.
    assert.ok(!root.querySelector('[data-tool-on-break-legend]'), 'no on-break legend');
    assert.doesNotMatch(root.textContent, /Always fires/);
  });

  it('separates the requirements tab sibling blocks with exactly one whitespace run', async () => {
    const root = await harness.mount(props({ activeTab: 'requirements' }));

    for (const hook of ['[data-tool-prerequisites-copy]', '[data-tool-bonus-copy]']) {
      const element = root.querySelector(hook);
      assert.ok(element, `${hook} must render`);
      joinedByOneSpace(element, hook);
    }
  });

  // ── E3 AT SYSTEM SCOPE (issue 1373, maintainer round 2) ─────────────────────────────────
  it('heads both sections with an eyebrow inside ONE card, and keeps the system enable row', async () => {
    const root = await harness.mount(props({ activeTab: 'requirements' }));
    const card = root.querySelector('.manager-tool-requirements-card');
    assert.ok(Boolean(card), 'the tab is one card at system scope too');
    assert.deepEqual(
      [...card.querySelectorAll('[data-tool-rule-card]')].map(
        (section) => section.dataset.toolRuleCard
      ),
      ['prerequisites', 'bonus']
    );
    assert.deepEqual(
      [...card.querySelectorAll('[data-tool-rule-eyebrow]')].map((node) => node.textContent.trim()),
      ['Prerequisites', 'Bonus'],
      'the eyebrow is the short word at this scope as well'
    );
    assert.deepEqual(
      [...card.querySelectorAll('.manager-tool-rule-card-title h3')].map((node) =>
        node.textContent.trim()
      ),
      ['Character prerequisites', 'Bonus to the check'],
      'and the title is the sentence'
    );

    // THE HEADER ROW'S CONTROL IS THE INHERIT SWITCH, and the enable switch is in the body.
    for (const [section, hook] of [
      ['prerequisites', 'data-tool-prerequisites-enabled'],
      ['bonus', 'data-tool-bonus-enabled'],
    ]) {
      const rule = card.querySelector(`[data-tool-rule-card="${section}"]`);
      assert.ok(
        Boolean(rule.querySelector(`[data-scoped-inherit-toggle="${section}"]`)),
        'the inheritance switch keeps the head'
      );
      const enable = rule.querySelector(`[${hook}]`);
      assert.ok(Boolean(enable), 'and the section still has its own enable switch');
      assert.ok(
        !enable.closest('.manager-tool-rule-card-head'),
        'which stays in the body rather than joining a second track on the head'
      );
      assert.ok(Boolean(enable.closest('.manager-tool-setting-row')), 'as the first row of it');
    }
  });

  it('authors prerequisite AND gates, gate mode, and a world-modifier bonus', async () => {
    const patches = [];
    const root = await harness.mount(
      props({ activeTab: 'requirements', onPatch: (patch) => patches.push(patch) })
    );
    assert.equal(
      root.querySelectorAll('.manager-tool-prerequisite-list input[type="checkbox"]').length,
      5
    );
    assert.equal(root.querySelectorAll('[data-tool-prerequisite-row]').length, 5);
    assert.deepEqual(
      [
        ...root.querySelectorAll('[data-tool-prerequisite-row] .manager-modifier-readonly-label'),
      ].map((node) => node.textContent),
      [
        'Expert Crafter',
        "Proficient with Smith's Tools",
        'Attuned to the Weave',
        'Strength 13 or higher',
        'Trained in Arcana',
      ]
    );
    assert.ok(root.querySelector('[data-tool-prerequisites-enabled]').closest('.fabricate-toggle'));
    assert.ok(root.querySelector('[data-tool-bonus-enabled]').closest('.fabricate-toggle'));
    assert.equal(
      root
        .querySelector('[data-tool-prerequisites-enabled]')
        .closest('.fabricate-toggle')
        .textContent.trim(),
      ''
    );
    assert.equal(
      root
        .querySelector('[data-tool-bonus-enabled]')
        .closest('.fabricate-toggle')
        .textContent.trim(),
      ''
    );
    // The `<hr>` between the two sections went with the card idiom.
    assert.ok(!root.querySelector('[data-tool-requirements-divider]'));
    assert.equal(root.querySelectorAll('[data-tool-rule-card]').length, 2);
    assert.deepEqual(
      [...root.querySelectorAll('[data-tool-rule-card]')].map((card) => card.dataset.toolRuleCard),
      ['prerequisites', 'bonus']
    );
    // THE BONUS IS A PICK FROM THE WORLD LIBRARY.
    assert.ok(!root.querySelector('.fab-expr-input'), 'no free-text bonus expression field');
    assert.ok(root.querySelector('[data-tool-bonus-preset]') === null);
    root.querySelector('.manager-tool-prerequisite-list input[value="strong"]').click();
    root.querySelector('input[name="tool-gate-mode"][value="bonus"]').click();
    root.querySelector('[data-tool-bonus-modifier="mod-guidance"] input[type="radio"]').click();
    assert.ok(patches.some((patch) => patch.prerequisites?.ids?.includes('strong')));
    assert.ok(patches.some((patch) => patch.prerequisites?.gateMode === 'bonus'));
    assert.ok(patches.some((patch) => patch.bonus?.expression === '1d4'));
  });

  // ── THE BONUS SECTION IS THE WORLD MODIFIER LIBRARY (issue 1373, maintainer round 3) ──────
  it('draws the world modifier library as a single-select ROW list, one row per entry', async () => {
    const root = await harness.mount(props({ activeTab: 'requirements' }));

    const rows = [...root.querySelectorAll('[data-tool-bonus-modifier]')];
    assert.deepEqual(
      rows.map((row) => row.dataset.toolBonusModifier),
      ['mod-prof', 'mod-int', 'mod-guidance'],
      'one row per library entry, in library order'
    );
    assert.deepEqual(
      rows.map((row) => row.classList.contains('manager-modifier-readonly-row')),
      [true, true, true],
      'each entry is the Checks Studio modifier ROW'
    );
    const bonusCard = root.querySelector('[data-tool-rule-card="bonus"]');
    assert.ok(
      !bonusCard.querySelector('.manager-resolution-option'),
      'and no option-card markup survives in the bonus section'
    );
    assert.ok(
      !bonusCard.querySelector('[data-radio-card-group]'),
      'nor the option-card group that wrapped them'
    );
    assert.deepEqual(
      rows.map((row) => row.querySelector('.manager-modifier-readonly-label').textContent.trim()),
      ['Proficiency', 'Intelligence modifier', 'Guidance'],
      'the row carries the entry’s name'
    );
    assert.deepEqual(
      rows.map((row) =>
        row.querySelector('.manager-modifier-readonly-expression').textContent.trim()
      ),
      ['@prof', '@abilities.int.mod', '1d4'],
      'and its expression, in the row’s own mono cell (`proto:2363`)'
    );
    assert.deepEqual(
      rows.map((row) => row.querySelector('input[type="radio"]').checked),
      [true, false, false],
      '`@prof` selects the entry whose expression it is'
    );
    assert.deepEqual(
      [...new Set(rows.map((row) => row.querySelector('input[type="radio"]').name))],
      ['tool-bonus-modifier'],
      'one radio group name across the rows, so arrow keys traverse it as one control'
    );
    // NO THIRD LINE. The design's rows carry an authored `note`.
    assert.equal(
      rows[0].querySelector('.manager-modifier-readonly-label').nextElementSibling.tagName,
      'CODE',
      'the expression follows the name directly, with no description between them'
    );
    assert.equal(
      root.querySelector('[data-tool-bonus-note]').textContent.trim(),
      'Applies @prof to any check this tool is used for, in the way that check applies bonuses.',
      '`proto:4755`'
    );
  });

  it('states that nothing is added until a modifier is picked', async () => {
    const root = await harness.mount(
      props({ activeTab: 'requirements', tool: tool({ bonus: { enabled: true, expression: '' } }) })
    );

    assert.deepEqual(
      [...root.querySelectorAll('[data-tool-bonus-modifier] input[type="radio"]')].map(
        (radio) => radio.checked
      ),
      [false, false, false]
    );
    assert.equal(
      root.querySelector('[data-tool-bonus-note]').textContent.trim(),
      'Nothing is added to the check until you pick a modifier.',
      '`proto:4755`'
    );
  });

  // ── WHERE THE BONUS LANDS (issue 2005): a benefit, per kind of check ───────────────────────
  it('previews the bonus as a benefit for each kind of check, and updates with the pick', async () => {
    const rows = (root) =>
      [...root.querySelectorAll('[data-tool-bonus-behaviour-row]')].map((row) => [
        row.dataset.toolBonusBehaviourRow,
        row.querySelector('dt').textContent.trim(),
        row.querySelector('dd').textContent.trim(),
      ]);
    const root = await harness.mount(
      props({
        activeTab: 'requirements',
        tool: tool({ bonus: { enabled: true, expression: '2' } }),
      })
    );
    assert.deepEqual(rows(root), [
      ['sum-over', 'Adds the dice', '+2 to the total'],
      ['sum-under', 'Lower is better', '+2 to the target'],
      [
        'count',
        'Counts successes',
        'moves the threshold 2, or adds 2 dice, as the check routes it',
      ],
    ]);

    await harness.setProps({ tool: tool({ bonus: { enabled: true, expression: '@prof' } }) });
    assert.equal(
      root.querySelector('[data-tool-bonus-behaviour-row="sum-under"] dd').textContent.trim(),
      '@prof to the target',
      'an expression is named as written'
    );

    await harness.setProps({ tool: tool({ bonus: { enabled: true, expression: '' } }) });
    assert.ok(!root.querySelector('[data-tool-bonus-behaviour]'), 'no bonus, no preview');
  });

  // ── AN EXPRESSION THE LIBRARY DOES NOT CONTAIN IS NOT DISCARDED ──────────────────────────
  it('keeps a hand-typed expression as its own row and lets a library entry replace it', async () => {
    const patches = [];
    const root = await harness.mount(
      props({
        activeTab: 'requirements',
        tool: tool({ bonus: { enabled: true, expression: '@abilities.str.mod + 2' } }),
        onPatch: (patch) => patches.push(patch),
      })
    );

    const rows = [...root.querySelectorAll('[data-tool-bonus-modifier]')];
    assert.equal(rows.length, 4, 'the authored value joins the three library entries');
    const custom = rows[0];
    assert.equal(
      custom.dataset.toolBonusModifier,
      'fabricate:tool-bonus-custom',
      'and it is FIRST, because it is the answer the record currently holds'
    );
    assert.equal(
      custom.querySelector('.manager-modifier-readonly-label').textContent.trim(),
      'Set by hand'
    );
    assert.equal(
      custom.querySelector('.manager-modifier-readonly-expression').textContent.trim(),
      '@abilities.str.mod + 2'
    );
    assert.equal(custom.querySelector('input[type="radio"]').checked, true);
    // THE SENTENCE IS A SIBLING OF THE ROW.
    const hint = root.querySelector('[data-tool-bonus-custom-hint]');
    assert.match(
      hint.textContent,
      /not one of the world modifiers/i,
      'the row says why it is not in the library'
    );
    assert.equal(
      custom.querySelector('input[type="radio"]').getAttribute('aria-describedby'),
      hint.id,
      'and the sentence is announced with the option it explains'
    );
    assert.deepEqual(
      rows.slice(1).map((row) => row.querySelector('input[type="radio"]').checked),
      [false, false, false]
    );

    rows[2].querySelector('input[type="radio"]').click();
    assert.deepEqual(
      patches.map((patch) => patch.bonus?.expression),
      ['@abilities.int.mod'],
      'picking a library entry replaces the typed value'
    );
  });

  // ── AND THE LIBRARY CAN BE EMPTY ─────────────────────────────────────────────────────────
  it('states the empty world modifier library the way the prerequisite list does', async () => {
    const root = await harness.mount(
      props({
        activeTab: 'requirements',
        modifierOptions: [],
        tool: tool({ bonus: { enabled: true, expression: '' } }),
      })
    );

    assert.equal(
      root.querySelector('[data-tool-bonus-empty]').textContent.trim(),
      'No modifiers are defined in this world yet. They are defined under World, Rules and resources.'
    );
    assert.ok(
      !root.querySelector('[data-tool-bonus-list]'),
      'and no empty list frame around nothing'
    );
    assert.equal(
      root.querySelector('[data-tool-bonus-note]').textContent.trim(),
      'Nothing is added to the check until you pick a modifier.',
      'and the standing note still says what the section resolves to'
    );
  });

  // ── THE PREREQUISITE LIST IS THE SAME ROW AS THE BONUS LIST (issue 1373, round 5) ────────
  it('draws the prerequisite list as the shared modifier row, with a checkbox', async () => {
    const patches = [];
    const root = await harness.mount(
      props({
        activeTab: 'requirements',
        tool: tool({ prerequisites: { enabled: true, ids: ['expert'], gateMode: 'block' } }),
        onPatch: (patch) => patches.push(patch),
      })
    );

    const rows = [...root.querySelectorAll('[data-tool-prerequisite-row]')];
    assert.equal(rows.length, 5);

    for (const row of rows) {
      // THE SHARED ROW, not a copy of its class list: the three cells below are written by
      // `ModifierLibraryRow` and by nothing else on this tab.
      assert.ok(
        row.classList.contains('manager-modifier-readonly-row'),
        'every prerequisite row is the shared library row'
      );
      assert.ok(row.querySelector('.manager-modifier-readonly-glyph'));
      assert.ok(row.querySelector('.manager-modifier-readonly-label'));
      assert.ok(row.querySelector('.manager-modifier-readonly-expression'));
      // A `<label>` host, so the whole row is the box's hit target and its accessible name,
      // with the input NESTED rather than the row converted into a `role="checkbox"` wrapper.
      assert.equal(row.tagName, 'LABEL');
      assert.equal(row.querySelectorAll('label').length, 0);
      const box = row.querySelector('input[type="checkbox"]');
      assert.ok(box, 'every prerequisite row renders a real checkbox');
      // A bare Foundry-chromed checkbox is a SECOND selection design.
      assert.ok(row.querySelector('.fab-selection-check.is-sm'));
    }

    // AND THE ROW IS A ROW, not the retired checklist card.
    assert.equal(
      root.querySelectorAll('.manager-checklist-card-row').length,
      0,
      'the bespoke checklist row is gone from this tab'
    );

    // The expression cell carries the entry's real preview.
    assert.deepEqual(
      rows.map((row) => row.querySelector('.manager-modifier-readonly-expression').textContent),
      [
        '@prof ≥ 4',
        '@tools.smith.value ≥ 1',
        '@attributes.attuned is true',
        '@abilities.str.value ≥ 13',
        '@skills.arc.value ≥ 1',
      ]
    );

    // Checked state reaches the visible box, not just the input.
    const expertRow = rows[0];
    assert.equal(expertRow.querySelector('input[value="expert"]').checked, true);
    assert.equal(
      expertRow.querySelector('.fab-selection-check').classList.contains('is-checked'),
      true
    );
    assert.ok(expertRow.classList.contains('is-active'), 'and the row reads as selected');
    assert.equal(rows[1].querySelector('input[value="smith"]').checked, false);
    assert.equal(
      rows[1].querySelector('.fab-selection-check').classList.contains('is-checked'),
      false
    );
    assert.equal(rows[1].classList.contains('is-active'), false);

    // ── AND NEITHER HEADING THE REFERENCE DOES NOT DRAW IS EMITTED ─────────────────────────
    // `proto:2326` runs from the section header row straight into the list at `proto:2328`, and
    // `proto:2334` is one muted sentence that states the AND rule AND introduces the gate pair.
    const cardText = root.querySelector('[data-tool-rule-card="prerequisites"]').textContent;
    assert.equal(cardText.includes('Which prerequisites'), false, 'no list eyebrow');
    // `RadioCardGroup` hides its legend through the sheet unless `legendVisible` is set.
    assert.ok(
      !root.querySelector('[data-tool-rule-card="prerequisites"] .is-legend-visible'),
      'and no visible gate-pair legend — the sentence above it is the introduction'
    );
    assert.equal(
      root
        .querySelector('[data-tool-rule-card="prerequisites"] .manager-resolution-mode-legend')
        .textContent.trim(),
      'When prerequisites fail',
      'the group keeps its accessible name'
    );
    assert.ok(
      cardText.includes(
        'All selected prerequisites are required (AND). When a character fails them:'
      ),
      'the AND rule and the gate introduction are one sentence'
    );

    // And the change callback still reaches the tab's patch handler through the primitive.
    root.querySelector('.manager-tool-prerequisite-list input[value="smith"]').click();
    assert.ok(patches.some((patch) => patch.prerequisites?.ids?.includes('smith')));
  });

  // -- THE TWO ROWS ARE ONE COMPONENT WITH TWO DECLARED VARIANTS (issue 1373, round 6) ------
  it('leads the prerequisite row with its control and stacks its text, and trails the bonus row', async () => {
    const root = await harness.mount(
      props({
        activeTab: 'requirements',
        tool: tool({
          prerequisites: { enabled: true, ids: ['expert'], gateMode: 'block' },
          bonus: { enabled: true, expression: '@prof' },
        }),
      })
    );

    // -- THE PREREQUISITE ROW: CONTROL FIRST, TEXT STACKED ----------------------------------
    for (const row of root.querySelectorAll('[data-tool-prerequisite-row]')) {
      const box = row.querySelector('.fab-selection-check');
      const glyph = row.querySelector('.manager-modifier-readonly-glyph');
      assert.ok(Boolean(box), 'the prerequisite row draws the shared selection box');
      // DOCUMENT_POSITION_FOLLOWING (4): the glyph comes AFTER the box, so the control leads.
      assert.equal(
        box.compareDocumentPosition(glyph) & 4,
        4,
        '`proto:2331` puts the checkbox FIRST, before the glyph — round 5 trailed it'
      );
      // The literal first child is `SelectionCheckbox`'s real input.
      assert.equal(
        row.firstElementChild.tagName,
        'INPUT',
        'the caller control is rendered into the row before anything the row owns'
      );

      const label = row.querySelector('.manager-modifier-readonly-label');
      const expression = row.querySelector('.manager-modifier-readonly-expression');
      const stack = row.querySelector('.manager-modifier-readonly-text');
      assert.ok(Boolean(stack), '`proto:2333` sets the name over the expression in one text block');
      assert.equal(label.parentElement, stack, 'the name is inside that block');
      assert.equal(expression.parentElement, stack, 'and so is the expression');
      assert.ok(
        row.classList.contains('is-text-stacked'),
        'and the row declares the stacked variant, which is what the sheet paints'
      );
      assert.ok(row.classList.contains('is-control-leading'));
    }

    // -- THE BONUS ROW: CONTROL LAST, TEXT INLINE -------------------------------------------
    for (const row of root.querySelectorAll('[data-tool-bonus-modifier]')) {
      const dot = row.querySelector('input[type="radio"]');
      assert.ok(Boolean(dot), 'the bonus row draws a real radio');
      assert.equal(
        row.lastElementChild,
        dot,
        '`proto:2364` trails the dot — the bonus row keeps the shipped trailing slot'
      );
      const label = row.querySelector('.manager-modifier-readonly-label');
      const expression = row.querySelector('.manager-modifier-readonly-expression');
      assert.equal(label.parentElement, row, 'the name is a direct cell of the row');
      assert.equal(expression.parentElement, row, 'and the expression sits inline beside it');
      assert.ok(
        !row.querySelector('.manager-modifier-readonly-text'),
        'the inline face renders no text block at all, so the Checks Studio DOM is untouched'
      );
      assert.equal(row.classList.contains('is-control-leading'), false);
      assert.equal(row.classList.contains('is-text-stacked'), false);
    }
  });

  // -- ONE PREREQUISITE IS "One prerequisite".
  // `manager-tool-prerequisites-selected-1280x720` photographed the preview rail with exactly one
  // prerequisite chosen and it read `1 prerequisites must be met.`. The singular string is not
  // missing - `FABRICATE.Admin.Manager.Tools.Editor.PreviewGateCountOne` has been in `lang/en.json`
  // all along - the call BRANCHED ITS FALLBACK and passed the plural KEY either way, so the
  // singular was selected only in a world with no translation loaded at all.
  it('says "One prerequisite" for one, reading the real locale', async () => {
    const locale = JSON.parse(readFileSync(resolve(repoRoot, 'lang/en.json'), 'utf8'));
    const flat = new Map();
    (function walk(node, prefix) {
      for (const [key, value] of Object.entries(node)) {
        const path = prefix ? `${prefix}.${key}` : key;
        if (value && typeof value === 'object') walk(value, path);
        else flat.set(path, value);
      }
    })(locale, '');
    const previous = globalThis.game.i18n;
    globalThis.game.i18n = {
      localize: (key) => flat.get(key) ?? key,
      format: (key, data) =>
        Object.entries(data || {}).reduce(
          (copy, [name, value]) => copy.replaceAll(`{${name}}`, String(value)),
          flat.get(key) ?? key
        ),
    };
    try {
      // The locale double is only honest if it can be SEEN.
      const one = await harness.mount(
        props({
          activeTab: 'requirements',
          tool: tool({ prerequisites: { enabled: true, ids: ['expert'], gateMode: 'block' } }),
        })
      );
      assert.equal(
        one.querySelector('[data-tool-preview-gate]').textContent.trim(),
        'One prerequisite must be met.',
        'one selected prerequisite reads as one'
      );

      harness.remount();
      const several = await harness.mount(
        props({
          activeTab: 'requirements',
          tool: tool({
            prerequisites: { enabled: true, ids: ['expert', 'smith'], gateMode: 'block' },
          }),
        })
      );
      assert.equal(
        several.querySelector('[data-tool-preview-gate]').textContent.trim(),
        '2 prerequisites must be met.',
        'and the plural is untouched'
      );
    } finally {
      globalThis.game.i18n = previous;
    }
  });

  it('renders the recipe-style grouped validation surface and Validation-only live preview note', async () => {
    const invalidTool = tool({
      breakage: { mode: 'breakageChance', breakageChance: 101 },
      repairRequirements: [{ id: 'empty', options: [] }],
    });
    const root = await harness.mount(
      props({
        activeTab: 'validation',
        tool: invalidTool,
        validation: {
          valid: false,
          errors: ['breakage.breakageChance must be an integer between 0 and 100'],
        },
        focusValidationNonce: 1,
      })
    );
    // FIVE CHECKS, NOT SIX. `A game-world Item is linked` was a check on IDENTITY under a
    // `LINKED ITEM` heading, on a screen that cannot link one (issue 1373). It is stated as a
    // routed notice now, and only when the link is genuinely missing.
    assert.equal(root.querySelectorAll('[data-tool-validation-check]').length, 5);
    // BLOCKING ROWS FIRST, then the studio's authored order (issue 1517). `repair` is the second
    // blocking check on this fixture and it is authored third, so the surface's in-group sort
    // lifts it above `on-break`; the three non-blocking checks keep the order this tab wrote
    // them in, because everything that does not block shares one rank.
    assert.deepEqual(
      [...root.querySelectorAll('[data-tool-validation-check] .manager-recipe-val-title')].map(
        (node) => node.textContent
      ),
      [
        'Breakage settings are complete',
        'Repair requirements are complete',
        'On-break action is complete',
        'Character prerequisites are complete',
        'Check bonus is complete',
      ]
    );
    assert.ok(!root.querySelector('[data-tool-identity-notice]'), 'a linked Tool states nothing');
    assert.equal(
      root
        .querySelector('[data-tool-validation-check="breakage"]')
        .classList.contains('is-invalid'),
      true
    );
    assert.equal(
      root.querySelector('[data-tool-validation-check="repair"]').classList.contains('is-invalid'),
      true
    );
    assert.equal(root.querySelector('[data-editor-validation-count="blocking"]').textContent, '2');
    assert.equal(root.querySelector('[data-editor-validation-count="passing"]').textContent, '3');
    assert.match(
      root.querySelector('[data-editor-validation-summary="block"]').textContent,
      /Needs attention/
    );
    assert.match(root.querySelector('[data-tool-behavior-preview]').textContent, /Smith's Hammer/);
    assert.match(root.querySelector('[data-tool-preview-breakage]').textContent, /101% break/);
    assert.match(
      root.querySelector('[data-tool-validation-check="breakage"]').textContent,
      /Break chance must be between 0% and 100%/
    );
    assert.doesNotMatch(root.textContent, /breakage\.breakageChance|breakageChance/);
    // NO IN-PANE PAGE HEADING (issue 1373). It was the only one of the three tabs to carry an
    // `<h2>` and an intro, and the reference draws neither on any of them - the strip above
    // names the tab, the header above that names the Tool, and the summary card below already
    // states the outcome. `blocking issue` moved to that card, which is asserted next.
    assert.ok(!root.querySelector('.manager-recipe-tab-title'), 'no in-pane page heading');
    assert.ok(!root.querySelector('.manager-recipe-tab-intro'), 'and no intro block');
    assert.match(
      root.querySelector('[data-editor-validation-summary]').textContent,
      /blocking issue/
    );
    assert.ok(
      root.querySelector('[data-tool-validation-tab] > .manager-tool-editor-card') === null
    );
    assert.equal(root.querySelectorAll('[data-tool-preview-rule] i').length, 4);
    assert.ok(!root.querySelector('[data-tool-preview-live-update]'), 'no live-update strip');
    // Issue 881: every effective-rule row is the shared icon fact row.
    assert.equal(
      root.querySelectorAll('[data-tool-preview-rule] > .manager-icon-fact-row').length,
      4
    );
  });

  it('reports a missing bonus independently without duplicating its domain blocker and preserves all-pass state', async () => {
    const root = await harness.mount(
      props({
        activeTab: 'validation',
        tool: tool({ bonus: { enabled: true, expression: '' } }),
        validation: {
          valid: false,
          errors: ['bonus.expression is required when bonus is enabled'],
        },
      })
    );

    assert.equal(
      root
        .querySelector('[data-tool-validation-check="prerequisites"]')
        .classList.contains('is-invalid'),
      false
    );
    assert.equal(
      root.querySelector('[data-tool-validation-check="bonus"]').classList.contains('is-invalid'),
      true
    );
    assert.equal(
      root.querySelector('[data-tool-validation-check="repair"]').classList.contains('is-invalid'),
      false
    );
    assert.equal(
      root.querySelector('[data-tool-validation-check="prerequisites"] .manager-recipe-val-title')
        .textContent,
      'Character prerequisites are complete'
    );
    assert.equal(
      root.querySelector('[data-tool-validation-check="bonus"] .manager-recipe-val-title')
        .textContent,
      'Check bonus is complete'
    );
    assert.equal(
      root.querySelector('[data-tool-validation-check="repair"] .manager-recipe-val-title')
        .textContent,
      'Repair requirements are complete'
    );
    assert.equal(root.querySelector('[data-editor-validation-count="blocking"]').textContent, '1');
    assert.equal(
      root.querySelector('#tool-tab-validation .manager-editor-tab-badge').textContent,
      '1'
    );
    assert.equal(
      root
        .querySelector('#tool-tab-validation .manager-editor-tab-badge')
        .getAttribute('aria-label'),
      '1 issue'
    );
    assert.match(
      root.querySelector('[data-tool-validation-check="bonus"]').textContent,
      /Enter a bonus expression or turn the bonus off/
    );

    harness.remount();
    const validRoot = await harness.mount(props({ activeTab: 'validation' }));
    assert.equal(validRoot.querySelectorAll('[data-tool-validation-check]').length, 5);
    assert.equal(validRoot.querySelectorAll('[data-tool-validation-check].is-invalid').length, 0);
    assert.match(
      validRoot.querySelector('[data-editor-validation-summary="pass"]').textContent,
      /All clear/
    );
    assert.equal(
      validRoot.querySelector('#tool-tab-validation .manager-editor-tab-badge').textContent,
      '✓'
    );
    assert.equal(
      validRoot
        .querySelector('#tool-tab-validation .manager-editor-tab-badge')
        .getAttribute('aria-label'),
      'All checks pass'
    );
  });

  it('uses prototype preview copy on every tab', async () => {
    const root = await harness.mount(props({ activeTab: 'breakage' }));

    assert.equal(
      root.querySelector('[data-tool-behavior-preview] > .manager-kicker').textContent,
      'How it behaves'
    );
    assert.equal(root.querySelector('[data-tool-preview-breakage]').textContent, '5 uses');
    assert.equal(
      root.querySelector('[data-tool-preview-on-break]').textContent,
      'On break: destroy the item'
    );
    assert.equal(
      root.querySelector('[data-tool-preview-prerequisites]').textContent,
      '1 prerequisite'
    );
    assert.equal(
      root.querySelector('[data-tool-preview-bonus]').textContent,
      'Adds @prof to any check'
    );
    // THE IDENTITY CARD CARRIES NEITHER OF THOSE ANSWERS ANY MORE (issue 1373). Its two chips
    // restated the first and fourth effective-rules rows one line below them, and the design
    // draws a thumbnail, a name and a scope sentence.
    assert.doesNotMatch(
      root.querySelector('[data-tool-preview-identity]').textContent,
      /5 uses|@prof/
    );
    // Asserted as a boolean rather than by comparing the node to `null`/an element.
    assert.ok(
      !root.querySelector('[data-tool-preview-live-update]'),
      'the live-update strip is gone with the standing explainer'
    );
  });

  it('localizes effective behavior states instead of exposing stored mode tokens', async () => {
    const root = await harness.mount(
      props({
        authority: 'checkDriven',
        tool: tool({
          checkBreakable: false,
          onBreak: { mode: 'flagBroken' },
          prerequisites: { enabled: false, ids: [], gateMode: 'usability' },
          bonus: { enabled: false, expression: '' },
        }),
      })
    );

    assert.equal(root.querySelector('[data-tool-preview-breakage]').textContent, 'Immune');
    assert.equal(
      root.querySelector('[data-tool-preview-on-break]').textContent,
      'Not applicable while this Tool cannot break'
    );
    assert.equal(
      root.querySelector('[data-tool-preview-prerequisites]').textContent,
      'No prerequisites to use'
    );
    assert.equal(root.querySelector('[data-tool-preview-bonus]').textContent, 'No check bonus');
    assert.doesNotMatch(root.textContent, /flagBroken|limitedUses|breakageChance/);
  });

  it('projects domain validation and save failures to localized safe copy', async () => {
    const rawErrors = [
      'a tool requires either a componentId or its own source references',
      'repairRequirements[2]: Tag-based ingredient match requires at least one tag',
      'unexpected internal validation detail',
    ];
    const root = await harness.mount(
      props({
        activeTab: 'validation',
        validation: { valid: false, errors: rawErrors },
        saveError: 'database adapter exploded',
      })
    );

    const blockers = root.querySelector('[data-tool-validation-tab]').textContent;
    // THE IDENTITY FAILURE IS A ROUTED NOTICE.
    assert.ok(Boolean(root.querySelector('[data-tool-identity-notice]')));
    assert.match(blockers, /Its identity is set on the world Tool, not here/);
    assert.doesNotMatch(blockers, /Link an Item or managed Component/);
    assert.match(blockers, /Repair group 3 is incomplete/);
    assert.match(blockers, /Some Tool settings are incomplete/);
    assert.doesNotMatch(blockers, /componentId|repairRequirements|unexpected internal/);
    // The failed save is the editor's blocking notice at its notice position (issue 1522).
    const saveFailed = root.querySelector(
      ':scope [data-notice-position="page"] > [data-tool-save-error]'
    );
    assert.equal(saveFailed?.getAttribute('role'), 'alert');
    assert.equal(saveFailed.querySelector('.fab-notice-title').textContent, 'Save failed');
    assert.doesNotMatch(saveFailed.textContent, /database adapter/);
    assert.equal(
      root.querySelector('[data-tool-editor-save]').getAttribute('title'),
      'Resolve validation issues before saving.'
    );
  });

  it('routes out of the identity notice to the world Tool, from inside the callout body', async () => {
    // ACTS, rather than seeing (issue 1505). This control is the ONLY route out of "it cannot be
    // saved until that link is restored", and the conversion re-parented it from a sibling
    // `<div>` into a snippet the shared `Callout` renders — which is exactly when a handler
    // binding is lost silently. The header's `[data-tool-editor-world-tool]` route above is a
    // DIFFERENT button, so nothing else in the tree presses this one.
    const routed = [];
    const root = await harness.mount(
      props({
        activeTab: 'validation',
        validation: {
          valid: false,
          errors: ['a tool requires either a componentId or its own source references'],
        },
        scope: { entries: [{ id: 'hammer' }] },
        onEditWorldTool: (id) => {
          routed.push(id);
        },
      })
    );

    const route = root.querySelector('[data-tool-identity-route]');
    assert.ok(route, 'the identity notice offers the route out of the blocked save');
    route.click();
    assert.deepEqual(
      routed,
      ['hammer'],
      'and it forwards the Tool id, from inside the callout body'
    );
  });

  it('accepts every complete repair match kind and rejects an incomplete option', async () => {
    const completeRepairRequirements = [
      {
        id: 'component',
        options: [{ quantity: 1, match: { type: 'component', componentId: 'scrap' } }],
      },
      {
        id: 'tags',
        options: [{ quantity: 1, match: { type: 'tags', tags: ['metal'], tagMatch: 'any' } }],
      },
      {
        id: 'essence',
        options: [{ quantity: 1, match: { type: 'essence', essenceId: 'fire', amount: 2 } }],
      },
      {
        id: 'currency',
        options: [{ quantity: 1, match: { type: 'currency', unit: 'gp', amount: 3 } }],
      },
    ];
    const root = await harness.mount(
      props({
        activeTab: 'validation',
        tool: tool({ repairRequirements: completeRepairRequirements }),
      })
    );

    assert.equal(
      root.querySelector('[data-tool-validation-check="repair"]').classList.contains('is-invalid'),
      false
    );

    harness.remount();
    const incomplete = await harness.mount(
      props({
        activeTab: 'validation',
        tool: tool({
          repairRequirements: [
            ...completeRepairRequirements,
            {
              id: 'incomplete',
              options: [{ quantity: 1, match: { type: 'tags', tags: [] } }],
            },
          ],
        }),
      })
    );

    assert.equal(
      incomplete
        .querySelector('[data-tool-validation-check="repair"]')
        .classList.contains('is-invalid'),
      true
    );

    for (const quantity of ['garbage', '1']) {
      harness.remount();
      const malformedQuantity = await harness.mount(
        props({
          activeTab: 'validation',
          tool: tool({
            repairRequirements: [
              {
                id: `quantity-${quantity}`,
                options: [
                  {
                    quantity,
                    match: { type: 'component', componentId: 'scrap' },
                  },
                ],
              },
            ],
          }),
        })
      );

      assert.equal(
        malformedQuantity
          .querySelector('[data-tool-validation-check="repair"]')
          .classList.contains('is-invalid'),
        true,
        `repair quantity ${JSON.stringify(quantity)} should match model validation`
      );
    }
  });
});

// ── THE ROW ACTION MOVES FOCUS, AND SAYS SO (issue 1517) ────────────────────────────────────
describe('ToolEditView — the validation row action reaches the control (issue 1517)', () => {
  // Identity, asserted as a BOOLEAN. Handing a live happy-dom element to `node:assert` renders
  // its subtree, its parents and its owner document when the assertion fails, which takes the
  // process out with a heap OOM — a real failure wearing a crash's costume.
  const assertIs = (actual, expected, message) => assert.equal(actual === expected, true, message);

  const announcement = (root) =>
    root.querySelector('[data-tool-issue-announcement]').textContent.trim();

  /** The shell's own route write, which this editor delegates to rather than owning. */
  const routed = (overrides) =>
    props({
      activeTab: 'validation',
      onTabChange: (tab) => harness.component.$set({ activeTab: tab }),
      ...overrides,
    });

  async function activateIssueView(root, checkId) {
    const button = root.querySelector(
      `[data-tool-validation-check="${checkId}"] [data-tool-validation-view]`
    );
    assert.ok(Boolean(button), `the ${checkId} row renders a View button`);
    button.click();
    // NO `flushSync` BEFORE THE AWAIT.
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
    flushSync();
    return button;
  }

  /**
   * Wait for a sentence that is QUEUED BEHIND A FOCUS UTTERANCE (issue 1157, adopted here at
   * 1517's review round). A `polite` region is queued speech and a focus change CANCELS queued
   * speech, so the sentence is written after the move — the rule
   * `src/ui/svelte/util/announceAfterFocus.js` owns for the whole module. The delay is IMPORTED:
   */
  async function flushAnnouncement() {
    await new Promise((resolve) => setTimeout(resolve, ANNOUNCE_AFTER_FOCUS_MS + 40));
    await tick();
    flushSync();
  }

  it('hosts the live region OUTSIDE the tab chain, so the route change cannot unmount it', async () => {
    // The defect this shape exists to prevent: the validation surface is inside the tab chain.
    const root = await harness.mount(props({ activeTab: 'breakage' }));
    assert.ok(
      Boolean(root.querySelector('[data-tool-issue-announcement]')),
      'the region is in the DOM on the Breakage tab, before any validation row exists'
    );
    await harness.setProps({ activeTab: 'validation' });
    assert.ok(
      Boolean(root.querySelector('[data-tool-issue-announcement]')),
      'and still on the Validation tab'
    );
    assert.equal(announcement(root), '', 'with nothing to say until an action is taken');
  });

  it('routes to Requirements and focuses the offending SECTION for the bonus row', async () => {
    const root = await harness.mount(
      routed({
        tool: tool({ bonus: { enabled: true, expression: '' } }),
        validation: { valid: false, errors: ['bonus.expression is required'] },
      })
    );

    const button = await activateIssueView(root, 'bonus');
    assert.equal(
      button.getAttribute('data-tool-validation-view'),
      'requirements',
      'the row hook carries the ROUTE'
    );

    assert.equal(
      root.querySelector('[data-tool-editor-panel]').getAttribute('data-tool-editor-panel'),
      'requirements',
      'the route changed'
    );
    const section = root.querySelector('[data-validation-target="tool-bonus"]');
    assert.ok(Boolean(section), 'the Requirements tab carries the addressed section');
    assertIs(document.activeElement, section, 'and it holds focus');
    // Read off the DOM. A section is NOT natively focusable, so it must declare both.
    assert.equal(section.tagName, 'SECTION');
    assert.equal(section.getAttribute('tabindex'), '-1');
    assert.equal(section.getAttribute('data-keyboard-focus'), 'true');
    assert.equal(
      section.getAttribute('data-validation-focused'),
      '',
      'and it is marked, so a POINTER activation paints a ring the :focus reset would strip'
    );
    assert.equal(
      announcement(root),
      '',
      'and the region is EMPTY while the move is in flight: it is cleared before the move and ' +
        'written after it, so a repeat activation of the same row is a CHANGE the region announces'
    );

    await flushAnnouncement();
    assert.equal(
      announcement(root),
      'Requirements',
      'the region names the destination, once the focus utterance has had its turn'
    );
  });

  it('focuses the breakage FORMULA field, a natively focusable control, for a formula failure', async () => {
    const root = await harness.mount(
      routed({
        tool: tool({ breakage: { mode: 'diceExpression', formula: '', threshold: 3 } }),
        validation: { valid: false, errors: ['breakage.formula must be a dice expression'] },
      })
    );

    await activateIssueView(root, 'breakage');

    const control = root.querySelector('[data-validation-target="tool-breakage-formula"]');
    assert.ok(Boolean(control), 'the Breakage tab carries the addressed control');
    assertIs(document.activeElement, control, 'and it holds focus');
    assert.equal(control.tagName, 'INPUT');
    assert.equal(control.getAttribute('tabindex'), null, 'natively focusable, no tabindex needed');
    assert.equal(control.getAttribute('data-validation-focused'), '');
  });

  it('drops the mark once focus moves elsewhere', async () => {
    // A LEAKED MARK IS THE DEFECT INVERTED.
    const root = await harness.mount(
      routed({
        tool: tool({ breakage: { mode: 'diceExpression', formula: '', threshold: 3 } }),
        validation: { valid: false, errors: ['breakage.formula must be a dice expression'] },
      })
    );
    await activateIssueView(root, 'breakage');
    const control = root.querySelector('[data-validation-target="tool-breakage-formula"]');
    assert.equal(control.getAttribute('data-validation-focused'), '');

    control.blur();
    flushSync();

    assert.equal(
      control.getAttribute('data-validation-focused'),
      null,
      'the mark is gone from the control that lost focus'
    );
  });

  it('changes route and moves NO focus for a ROUTE-ONLY row', async () => {
    // ROUTE-ONLY IS A STATED OUTCOME.
    const root = await harness.mount(
      routed({ validation: { valid: false, errors: ['breakage.mode is not recognised'] } })
    );

    const button = await activateIssueView(root, 'breakage');
    assert.equal(button.getAttribute('data-tool-validation-view'), 'breakage');

    assert.equal(
      root.querySelector('[data-tool-editor-panel]').getAttribute('data-tool-editor-panel'),
      'breakage',
      'the route still changed'
    );
    // AND FOCUS STILL MOVES, to the destination panel. Activating the row unmounts the
    // Validation panel the View button was in, so "no control to focus" used to mean focus fell
    // to `<body>`, where every Foundry keybinding is live: Space pauses the game, the arrows pan
    // the canvas behind the window and Tab walks out of the application.
    const panel = root.querySelector('[data-tool-editor-panel]');
    assertIs(document.activeElement, panel, 'the panel holds focus, not `<body>`');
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
    assert.ok(
      !root.querySelector('[data-validation-focused]'),
      'nothing is MARKED: the accent ring names the control a row addressed, and this row ' +
        'addressed none — the panel is where focus went, not what the row was about'
    );

    await flushAnnouncement();
    assert.equal(
      announcement(root),
      'Breakage',
      'and the region names the destination alone, with no control — the panel is not one'
    );
  });

  it('gives a PASSING row no action at all', async () => {
    const root = await harness.mount(props({ activeTab: 'validation' }));
    const passing = root.querySelector('[data-tool-validation-check="onBreak"]');
    assert.ok(Boolean(passing), 'the on-break row renders');
    assert.ok(
      !passing.querySelector('[data-tool-validation-view]'),
      'and a passing check offers no route'
    );
  });

  it('reports two count tiles, because every Tool check is two-state', async () => {
    // The hard-coded `warnings: 0` this tab used to pass drew a Warnings tile its check set can
    // never fill. `EditorValidationSurface` draws the tiles it is REPORTED, so the key's absence
    // is how a site says it cannot answer that question.
    const root = await harness.mount(props({ activeTab: 'validation' }));
    assert.deepEqual(
      [...root.querySelectorAll('[data-editor-validation-count]')].map((tile) =>
        tile.getAttribute('data-editor-validation-count')
      ),
      ['passing', 'blocking']
    );
  });
});
// ── THE PAIR, AND THE HOST THAT JOINS IT (issue 1517, review r1) ────────────────────────────
describeValidationAddressPairing({
  title: 'every Tool address the producer emits is carried by a real control',
  producerFile: 'tools/toolStudio.js',
  tableName: 'CONTROL_BY_ERROR',
  tablePattern: /const CONTROL_BY_ERROR = \{([\s\S]*?)\n\};/u,
  addressPattern: /'([^']+)'/gu,
  expectedAddressCount: 7,
  expectation: 'the four breakage controls, the on-break fieldset and the two requirement sections',
  // WHICH FILE IS SUPPOSED TO CARRY WHICH ADDRESS. The table is keyed by ERROR rather than by
  // check — one check is five different controls depending on the breakage mechanic — so ten
  // entries resolve to seven distinct addresses.
  destinations: {
    'tool-max-uses': 'tools/ToolBreakageTab.svelte',
    'tool-breakage-chance': 'tools/ToolBreakageTab.svelte',
    'tool-breakage-formula': 'tools/ToolBreakageTab.svelte',
    'tool-breakage-threshold': 'tools/ToolBreakageTab.svelte',
    'tool-on-break': 'tools/ToolBreakageTab.svelte',
    'tool-prerequisites': 'tools/ToolRequirementsTab.svelte',
    'tool-bonus': 'tools/ToolRequirementsTab.svelte',
  },
  routeNoun: 'tab',
  destinationNoun: 'tab',
  // THREE OF THE SEVEN RIDE AN ATTRIBUTE BAG.
  focusProvenElsewhere: ['tool-breakage-chance', 'tool-breakage-threshold', 'tool-max-uses'],
});

describeValidationHostContract({
  title: 'ToolEditView wires the row action in the order the mechanism needs',
  hostFile: 'ToolEditView.svelte',
  tabComponent: 'ToolValidationTab',
  routeCall: 'onTabChange(route)',
  regionMarker: 'data-tool-issue-announcement',
  regionOutsideNoun: 'tab chain',
  mustPrecede: [
    {
      marker: "{#if activeTab === 'requirements'}",
      present: 'the tab chain must exist',
      order: 'the region sits outside the tab chain',
    },
  ],
});
