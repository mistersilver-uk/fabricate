import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import {
  CHECK_EVIDENCE_RAW_MODULES,
  MARKS_AND_NOTICES_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SELECT_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  TYPEAHEAD_RUNE_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';
import { ANNOUNCE_AFTER_FOCUS_MS } from '../../src/ui/svelte/util/announceAfterFocus.js';
import { assertWell } from '../helpers/containerLevels.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { mentions } from '../helpers/localizedCopy.js';
import { managerText, withKeyedI18n } from '../helpers/recipeEditCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-recipe-item-editor-',
  runeModules: TYPEAHEAD_RUNE_MODULES,
  rawModules: [
    'src/ui/svelte/util/rollPromptOrigin.js',
    // The salvage action's state the inspector header and panel share.
    'src/ui/svelte/apps/inventory/detail/salvage/salvageAction.js',
    // The one tone map the converted status pills read at a dynamic site.
    ...STATUS_TONE_RAW_MODULES,
    // The raw closure the shared `<Select>` reaches through `SearchablePopover`.
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    ...CHECK_EVIDENCE_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    // RecipeItemEditor/ToolEditView/EssenceEditView resolve.
    'src/ui/svelte/apps/manager/validationFocus.js',
    // …and the announcement half beside it.
    'src/ui/svelte/apps/manager/validationAnnouncement.js',
    'src/ui/svelte/util/announceAfterFocus.js',
    'src/ui/svelte/util/bookRecipeBrowse.js',
    'src/ui/svelte/util/disclosurePhrase.js',
    'src/ui/svelte/util/recipeItemAccessBadge.js',
    // The Limits tab's character-prerequisite picker imports the pure engine.
    'src/systems/characterPrerequisites.js',
    // The shared salvage-failure fallback literal, read by SalvageRollSummary.
    'src/systems/salvageMessages.js',
    'src/ui/svelte/util/dropUtils.js',
    'src/ui/svelte/actions/dragDrop.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/util/overlayBounds.js',
    // The rail's "How players see it" preview builds a synthetic row (pure helper) and
    // embeds the REAL player InventoryDetail, which pulls in the shared art tile and the
    // resolution behind it.
    'src/ui/svelte/util/recipeItemPreviewRow.js',
    'src/ui/svelte/util/craftingImageDefaults.js',
    'src/ui/svelte/util/craftingArtResolution.js',
    // `SearchablePopover` lays its portaled panel out against the trigger.
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/pickerOptionModel.js',
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/overlayHost.js',
    // The essence colour fold, reached through the embedded player inventory detail.
    'src/ui/svelte/util/essenceTint.js',
    // NOTE: the progressive order/threshold leaves are deliberately NOT listed.
    'src/ui/svelte/apps/crafting/itemDetailsContext.js',
    'src/ui/presenters/itemDetailsKeys.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/Well.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    // The actor portrait.
    'src/ui/svelte/components/Avatar.svelte',
    // The identity row `InventoryDetailHeader` composes.
    'src/ui/svelte/apps/PlayerDetailHeader.svelte',
    ...PAGINATION_COMPILED_MODULES,
    // The shared `<Select>`'s whole compiled closure.
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    ...MARKS_AND_NOTICES_COMPILED_MODULES,
    'src/ui/svelte/components/ItemDropZone.svelte',
    'src/ui/svelte/components/SegmentedControl.svelte',
    // InventoryDetail routes rather than rendering both bodies itself. The
    // preview only ever reaches the BOOK branch, but module resolution is not rendering:
    'src/ui/svelte/apps/inventory/detail/InventoryDetailHeader.svelte',
    'src/ui/svelte/apps/inventory/detail/InventoryDetailPager.svelte',
    'src/ui/svelte/apps/inventory/detail/InventoryBookDetail.svelte',
    // The preview NEVER renders the salvage tree (a book is never salvageable).
    'src/ui/svelte/components/SortableList.svelte',
    'src/ui/svelte/apps/crafting/detail/ProgressiveStageRow.svelte',
    'src/ui/svelte/apps/crafting/detail/ProgressiveStageBand.svelte',
    'src/ui/svelte/apps/crafting/detail/ProgressiveOrderNote.svelte',
    // The shared complication summary row and the leaf it renders.
    'src/ui/svelte/apps/manager/ComplicationSummaryRow.svelte',
    'src/ui/svelte/components/RowDisclosure.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageRollSummary.svelte',
    'src/ui/svelte/apps/crafting/detail/AwardPill.svelte',
    'src/ui/svelte/apps/crafting/detail/CheckEvidenceRows.svelte',
    'src/ui/svelte/components/DiceTiles.svelte',
    'src/ui/svelte/components/FactRow.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageSimpleBody.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageRoutedBody.svelte',
    // The shared ladder the routed body draws, and the row each recovered result is.
    'src/ui/svelte/components/OutcomeLadder.svelte',
    'src/ui/svelte/components/ListRow.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageProgressiveBody.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageMisconfiguredBody.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageToolRequirements.svelte',
    'src/ui/svelte/apps/inventory/detail/InventorySalvagePanel.svelte',
    // The multi-system participation selector InventoryComponentDetail imports.
    'src/ui/svelte/apps/inventory/detail/InventorySystemSelector.svelte',
    // The inspector's cross-reference lists.
    'src/ui/svelte/components/XrefList.svelte',
    'src/ui/svelte/apps/inventory/detail/InventoryComponentDetail.svelte',
    // The book's recipe search.
    'src/ui/svelte/components/SearchField.svelte',
    'src/ui/svelte/apps/inventory/InventoryDetail.svelte',
    // The promoted tab-strip primitive, a dependency of the tab strip below.
    'src/ui/svelte/components/EditorTabs.svelte',
    'src/ui/svelte/apps/manager/recipe-item/RecipeItemEditorTabs.svelte',
    'src/ui/svelte/apps/manager/recipe-item/RecipeItemOverviewTab.svelte',
    // The Contents tab's membership is a `SetPicker` over the searchable popover.
    'src/ui/svelte/apps/manager/recipe-item/RecipeItemContentsTab.svelte',
    'src/ui/svelte/components/SetPicker.svelte',
    // The Limits tab's two typeaheads.
    'src/ui/svelte/components/Typeahead.svelte',
    'src/ui/svelte/apps/manager/recipe-item/RecipeItemLimitsTab.svelte',
    // The validation surface and the push-button its View rows render. The
    // Validation tab hands the surface its checks and renders no markup itself, so omitting
    // either HANGS this suite (# cancelled) rather than failing it. `Button` is already
    // listed above via the `SELECT_COMPILED_MODULES` spread.
    'src/ui/svelte/components/EditorValidationSurface.svelte',
    'src/ui/svelte/apps/manager/recipe-item/RecipeItemValidationTab.svelte',
    // The preview rail's two sections.
    'src/ui/svelte/components/Rail.svelte',
    'src/ui/svelte/apps/manager/RecipeItemEditor.svelte',
    'src/ui/svelte/components/DetailsButton.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/RecipeItemEditor.svelte',
});
withKeyedI18n(harness);

const LINKED_ITEM = { uuid: 'Item.abc', name: 'Ashfall Compendium', img: '', type: 'Tome' };
const LINKED_RECIPES = [
  { id: 'r1', name: 'Alloy Bronze', category: 'Smithing' },
  { id: 'r2', name: 'Refine Steel', category: 'Smithing' },
];

function draft(overrides = {}) {
  return {
    id: 'ri1',
    originItemUuid: 'Item.abc',
    enabled: true,
    caps: {
      item: { limitUses: false, maxUses: 3, whenSpent: 'destroyed' },
      learn: { limitLearning: false, learnScope: 'perInstance', learnsAllowed: 1 },
    },
    ...overrides,
  };
}

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

describe('RecipeItemEditor (mounted)', () => {
  it('shows an empty state when no recipe item is supplied', async () => {
    const root = await harness.mount({ recipeItem: null });
    assert.ok(root.querySelector('.manager-empty'));
    assert.ok(root.querySelector('[data-recipe-item-editor]') === null);
  });

  it('renders the active tab panel and the right rail (with the embedded player preview)', async () => {
    const root = await harness.mount({
      recipeItem: draft(),
      linkedItem: LINKED_ITEM,
      linkedRecipes: LINKED_RECIPES,
      activeTab: 'overview',
      visibilityMode: 'item',
    });
    assert.ok(
      root.querySelector('[data-recipe-item-tab="overview"]'),
      'overview tab panel renders'
    );
    assert.ok(root.querySelector('[data-recipe-item-rail]'), 'right rail renders');
    // The "How players see it" preview renders the real player InventoryDetail.
    const preview = root.querySelector('[data-recipe-item-preview]');
    assert.ok(preview, 'preview wrapper renders');
    assert.ok(
      preview.querySelector('[data-inventory-recipe-item]'),
      'the embedded player book detail renders'
    );
    assert.ok(
      preview.querySelector('[data-inventory-access-badge]'),
      'the player access badge renders'
    );
    assert.ok(root.querySelector('[data-recipe-item-rules]'), 'effective rules render');
    // Each is a rail section named by its kicker.
    const rail = root.querySelector('[data-recipe-item-rail]');
    const sections = [...rail.querySelectorAll(':scope > .fab-rail')];
    assert.deepEqual(
      sections.map(
        (section) =>
          document.querySelector(`[id="${section.getAttribute('aria-labelledby')}"]`)?.textContent
      ),
      [managerText('RecipeItem.Rail.HowPlayersSee'), managerText('RecipeItem.Rail.EffectiveRules')]
    );
    assert.ok(sections[0].contains(preview), 'the preview sits in the first section');
    assert.ok(
      sections[1].contains(root.querySelector('[data-recipe-item-rules]')),
      'and the rules in the second'
    );
    const rules = [...root.querySelectorAll('[data-recipe-item-rule]')];
    assert.ok(rules.length > 0, 'the rules list draws its rows');
    for (const rule of rules) assertWell(rule, 'a rule row', { tone: '' });
    assertWell(rail.querySelector(':scope > .manager-recipe-item-rail-note'), 'the live note');
  });

  // The preview renders the real player component.
  it('the preview renders the real player book detail and NEVER a salvage tab', async () => {
    const root = await harness.mount({
      recipeItem: draft(),
      linkedItem: LINKED_ITEM,
      linkedRecipes: LINKED_RECIPES,
      activeTab: 'overview',
      visibilityMode: 'item',
    });
    const preview = root.querySelector('[data-recipe-item-preview]');
    assert.ok(
      preview.querySelector('[data-inventory-recipe-item]'),
      'still the real player book detail, not a re-implementation'
    );
    assert.ok(
      preview.querySelector('[data-inventory-detail-tab="salvage"]') === null,
      'no Info | Salvage strip'
    );
    assert.ok(
      preview.querySelector('[data-inventory-salvage-panel]') === null,
      'and no salvage panel'
    );
  });

  it('switches the rendered tab with the activeTab prop', async () => {
    const root = await harness.mount({
      recipeItem: draft(),
      linkedItem: LINKED_ITEM,
      linkedRecipes: LINKED_RECIPES,
      activeTab: 'limits',
      visibilityMode: 'item',
    });
    assert.ok(root.querySelector('[data-recipe-item-tab="limits"]'));
    assert.ok(root.querySelector('[data-recipe-item-tab="overview"]') === null);
  });

  it('routes the tab strip selection through onSelectTab', async () => {
    const calls = [];
    const root = await harness.mount({
      recipeItem: draft(),
      linkedItem: LINKED_ITEM,
      linkedRecipes: LINKED_RECIPES,
      activeTab: 'overview',
      onSelectTab: (id) => calls.push(id),
    });
    root.querySelector('[data-recipe-item-tab-button="contents"]').click();
    assert.deepEqual(calls, ['contents']);
  });

  it('derives the contents count and a neutral, named passing validation badge', async () => {
    const root = await harness.mount({
      recipeItem: draft(),
      linkedItem: LINKED_ITEM,
      linkedRecipes: LINKED_RECIPES,
      activeTab: 'overview',
      visibilityMode: 'item',
    });
    assert.equal(
      root.querySelector('[data-recipe-item-tab-count="contents"]').textContent.trim(),
      '2'
    );
    assert.equal(
      root.querySelector('[data-recipe-item-tab-button="contents"]').getAttribute('aria-label'),
      managerText('TabCounts.TabNameWithCounts', {
        label: managerText('RecipeItem.Tabs.Contents'),
        counts: managerText('TabCounts.LinkedRecipesOther', { count: LINKED_RECIPES.length }),
      }),
      'the tab names its count through the app’s localizer, which the picker’s context brings'
    );
    const validation = root.querySelector('[data-recipe-item-tab-badge="validation"]');
    assert.equal(validation.querySelector('.manager-chip-spoken').textContent.trim(), '✓');
    assert.ok(validation.classList.contains('is-neutral'), 'a pass asks for no attention');
    assert.equal(validation.querySelector('.manager-chip-name').textContent, managerText('Validation.SummaryAllClear'));
  });

  it('turns the validation badge danger when the linked item is missing', async () => {
    const root = await harness.mount({
      recipeItem: draft({ originItemUuid: '' }),
      linkedItem: null,
      linkedRecipes: [],
      activeTab: 'overview',
      visibilityMode: 'item',
    });
    const validation = root.querySelector('[data-recipe-item-tab-badge="validation"]');
    // itemLinked + recipeLinked both fail = 2 critical.
    assert.equal(validation.textContent.trim(), '2');
    assert.ok(validation.classList.contains('is-danger'));
    assert.ok(
      !root
        .querySelector('[data-recipe-item-tab-button="contents"]')
        .querySelector('.manager-editor-tab-count'),
      'no linked recipe draws no Contents count'
    );
  });

  it('recomputes the embedded item-mode preview and effective rules from caps', async () => {
    const root = await harness.mount({
      recipeItem: draft({
        caps: { item: { limitUses: true, maxUses: 5, whenSpent: 'inert' }, learn: {} },
      }),
      linkedItem: LINKED_ITEM,
      linkedRecipes: LINKED_RECIPES,
      activeTab: 'overview',
      visibilityMode: 'item',
    });
    const preview = root.querySelector('[data-recipe-item-preview]');
    // Item mode: the embedded player access badge reads the use cap; the affordance is Craft.
    const badge = preview.querySelector('[data-inventory-access-badge]');
    assert.match(badge.textContent, /NUses/, 'the access badge reflects the use cap');
    assert.match(badge.textContent, /5/, 'the use cap value shows');
    assert.ok(
      preview.querySelector('[data-inventory-craft="r1"]'),
      'item-mode books show Craft (not Learn)'
    );
    assert.ok(
      preview.querySelector('[data-inventory-learn="r1"]') === null,
      'no Learn affordance in item mode'
    );
    const rules = root.querySelector('[data-recipe-item-rules]').textContent;
    assert.ok(rules.includes(managerText('RecipeItem.Rules.NUsesPerCopy', { n: 5 })));
    assert.ok(rules.includes(managerText('RecipeItem.Rules.InertWhenSpent')));
  });

  it('shows the knowledge-mode embedded preview and rules when the visibility mode is knowledge', async () => {
    const root = await harness.mount({
      recipeItem: draft({
        caps: {
          item: {},
          learn: { limitLearning: true, learnScope: 'perInstance', learnsAllowed: 3 },
        },
      }),
      linkedItem: LINKED_ITEM,
      linkedRecipes: LINKED_RECIPES,
      activeTab: 'overview',
      visibilityMode: 'knowledge',
    });
    const badge = root.querySelector('[data-recipe-item-preview] [data-inventory-access-badge]');
    assert.match(badge.textContent, /LearnUpToPerCopy/, 'the badge reads the per-copy learn cap');
    assert.match(badge.textContent, /3/, 'the learn cap value shows');
    // Knowledge mode ⇒ per-recipe Learn affordance in the embedded detail.
    assert.ok(
      root.querySelector('[data-recipe-item-preview] [data-inventory-learn="r1"]'),
      'knowledge books show Learn'
    );
    assert.ok(
      root
        .querySelector('[data-recipe-item-rules]')
        .textContent.includes(managerText('RecipeItem.Rules.AppliesEveryRecipe'))
    );
  });

  it('resolves a generic/empty recipe image to the blueprint in the embedded preview', async () => {
    const root = await harness.mount({
      recipeItem: draft({
        caps: { item: {}, learn: { limitLearning: false } },
      }),
      linkedItem: LINKED_ITEM,
      // A single linked recipe carrying Foundry's generic item-bag image.
      linkedRecipes: [{ id: 'r1', name: 'Forge Club', img: 'icons/svg/item-bag.svg' }],
      activeTab: 'overview',
      visibilityMode: 'knowledge',
    });
    const thumb = root.querySelector(
      '[data-recipe-item-preview] [data-inventory-learn-recipe="r1"] img'
    );
    assert.ok(thumb, 'the embedded recipe thumbnail renders');
    assert.match(
      thumb.getAttribute('src'),
      /blueprint-recipe-alchemical\.webp$/,
      'shows the blueprint'
    );
    assert.ok(!/item-bag\.svg$/.test(thumb.getAttribute('src')), 'never the generic item-bag SVG');
  });

  it('renders the learn-all CTA in the embedded preview for a Limited-learning book with Recipes-allowed 1', async () => {
    const root = await harness.mount({
      recipeItem: draft({
        caps: {
          item: {},
          learn: { limitLearning: true, learnScope: 'perInstance', learnsAllowed: 1 },
        },
      }),
      linkedItem: LINKED_ITEM,
      linkedRecipes: [{ id: 'r1', name: 'Forge Club' }],
      activeTab: 'overview',
      visibilityMode: 'knowledge',
    });
    const cta = root.querySelector('[data-recipe-item-preview] [data-inventory-learn-all]');
    assert.ok(
      cta,
      'the embedded learn-all CTA is not hidden when the cap (1) covers the single recipe'
    );
    // A single-recipe book reads the singular "Read & learn".
    assert.match(cta.textContent, /ReadLearnAllRecipeSingular/, 'single recipe ⇒ singular CTA');
  });

  it('renders the embedded player preview even when the book has no recipes', async () => {
    const root = await harness.mount({
      recipeItem: draft(),
      linkedItem: LINKED_ITEM,
      linkedRecipes: [],
      activeTab: 'overview',
      visibilityMode: 'item',
    });
    const preview = root.querySelector('[data-recipe-item-preview]');
    assert.ok(
      preview.querySelector('[data-inventory-recipe-item]'),
      'the embedded detail still renders'
    );
    // No recipes ⇒ no Learn/Craft affordances (the embedded detail shows its empty note).
    assert.ok(preview.querySelector('[data-inventory-learn="r1"]') === null, 'no Learn affordance');
    assert.ok(preview.querySelector('[data-inventory-craft="r1"]') === null, 'no Craft affordance');
  });

  it('surfaces requirements as "Needs:" effective-rules rows (each with a Satisfied? toggle) driving the embedded preview', async () => {
    const root = await harness.mount({
      recipeItem: draft({
        caps: {
          item: {},
          learn: {
            limitLearning: true,
            learnScope: 'perInstance',
            learnsAllowed: 3,
            prerequisiteIds: ['r1'],
            characterPrerequisiteIds: ['p1'],
          },
        },
      }),
      linkedItem: LINKED_ITEM,
      linkedRecipes: LINKED_RECIPES,
      characterPrerequisites: [
        {
          id: 'p1',
          name: 'Wizardly',
          icon: 'fas fa-hat-wizard',
          path: 'skills.arc.rank',
          op: 'gte',
          value: 2,
        },
      ],
      activeTab: 'overview',
      visibilityMode: 'knowledge',
    });
    // Effective rules carry one "Needs: <name>" ROW per requirement, both kinds.
    const rules = root.querySelector('[data-recipe-item-rules]').textContent;
    assert.ok(
      rules.includes(
        managerText('RecipeItem.Rules.NeedsKnowledge', { name: LINKED_RECIPES[0].name })
      ),
      'a Required Knowledge rule row'
    );
    assert.ok(
      rules.includes(managerText('RecipeItem.Rules.NeedsKnowledge', { name: 'Wizardly' })),
      'a Learning prerequisite rule row'
    );
    // The character-prereq rule sub shows the human-readable preview (@path op value).
    assert.match(rules, /arc\.rank/, 'the prereq preview appears as the rule sub');
    // Each Needs row carries a Satisfied? toggle (the cap rows do not).
    assert.ok(
      root.querySelector('[data-recipe-item-satisfied-toggle="r1"]'),
      'the Required Knowledge row has a Satisfied? toggle'
    );
    assert.ok(
      root.querySelector('[data-recipe-item-satisfied-toggle="p1"]'),
      'the Learning prerequisite row has a Satisfied? toggle'
    );

    // The embedded player preview shows both requirement chips (default satisfied ⇒ met).
    const preview = root.querySelector('[data-recipe-item-preview]');
    const rk = preview.querySelector('[data-inventory-requirement="r1"]');
    assert.ok(rk, 'the embedded preview renders the Required Knowledge chip');
    assert.ok(
      rk.querySelector('i.fa-graduation-cap'),
      'the Required Knowledge chip uses the graduation-cap icon'
    );
    assert.equal(rk.getAttribute('data-requirement-met'), 'true', 'default is satisfied/met');
    assert.ok(
      preview.querySelector('[data-inventory-requirement="p1"]'),
      'the character prereq chip renders too'
    );
  });

  it('the Satisfied? toggle flips the embedded preview met/unmet + Learn gating', async () => {
    const root = await harness.mount({
      recipeItem: draft({
        caps: {
          item: {},
          learn: {
            limitLearning: true,
            learnScope: 'perInstance',
            learnsAllowed: 3,
            prerequisiteIds: ['req-a'],
          },
        },
      }),
      linkedItem: LINKED_ITEM,
      linkedRecipes: [{ id: 'r1', name: 'Alloy Bronze' }],
      availableRecipes: [{ id: 'req-a', name: 'Prereq A' }],
      activeTab: 'overview',
      visibilityMode: 'knowledge',
    });
    const preview = () => root.querySelector('[data-recipe-item-preview]');
    // Default satisfied ⇒ the requirement is met and the recipe's Learn button is enabled.
    assert.equal(
      preview()
        .querySelector('[data-inventory-requirement="req-a"]')
        .getAttribute('data-requirement-met'),
      'true'
    );
    assert.equal(
      preview().querySelector('[data-inventory-learn="r1"]').disabled,
      false,
      'Learn enabled while satisfied'
    );

    // Flip the toggle OFF → the requirement becomes unmet and Learn is disabled.
    root.querySelector('[data-recipe-item-satisfied-toggle="req-a"]').click();
    flushSync();
    assert.equal(
      preview()
        .querySelector('[data-inventory-requirement="req-a"]')
        .getAttribute('data-requirement-met'),
      'false',
      'requirement flips to unmet'
    );
    assert.equal(
      preview().querySelector('[data-inventory-learn="r1"]').disabled,
      true,
      'Learn disabled when unmet'
    );

    // Flip back ON → met + enabled again.
    root.querySelector('[data-recipe-item-satisfied-toggle="req-a"]').click();
    flushSync();
    assert.equal(
      preview()
        .querySelector('[data-inventory-requirement="req-a"]')
        .getAttribute('data-requirement-met'),
      'true'
    );
    assert.equal(
      preview().querySelector('[data-inventory-learn="r1"]').disabled,
      false,
      'Learn re-enabled'
    );
  });

  it('drops the "Needs:" rules/toggles and the preview requirement chips when Limited learning is off (gates toggle-gated)', async () => {
    const root = await harness.mount({
      recipeItem: draft({
        caps: {
          item: {},
          learn: {
            limitLearning: false,
            prerequisiteIds: ['r1'],
            characterPrerequisiteIds: ['p1'],
          },
        },
      }),
      linkedItem: LINKED_ITEM,
      linkedRecipes: LINKED_RECIPES,
      characterPrerequisites: [
        { id: 'p1', name: 'Wizardly', icon: 'fas fa-hat-wizard', path: 'x', op: 'gte', value: 1 },
      ],
      activeTab: 'overview',
      visibilityMode: 'knowledge',
    });
    assert.ok(
      root.querySelector('[data-recipe-item-satisfied-toggle="r1"]') === null,
      'no Satisfied? toggle when off'
    );
    assert.equal(
      mentions(
        root.querySelector('[data-recipe-item-rules]').textContent,
        'FABRICATE.Admin.Manager.RecipeItem.Rules.NeedsKnowledge'
      ),
      false,
      'no Needs rules when off'
    );
    assert.ok(
      root.querySelector('[data-recipe-item-preview] [data-inventory-requirement]') === null,
      'no preview requirement chips when off'
    );
  });
});
// ── The row action moves focus, end to end ──────────────────────────────────────────────────
describe('RecipeItemEditor — the validation row action reaches the control', () => {
  // Identity, asserted as a BOOLEAN. Handing a live happy-dom element to `node:assert` renders its
  // subtree, its parents and its owner document when the assertion fails, which takes the process
  // out with a heap OOM — a real failure wearing a crash's costume.
  const assertIs = (actual, expected, message) => assert.equal(actual === expected, true, message);

  /**
   * Mount the editor on its Validation tab with the shell's own route write wired back into the
   * `activeTab` prop, exactly as `RecipeItemEditView` does: this editor does not own its route,
   * so a test that dropped `onSelectTab` would prove the action changed nothing.
   */
  async function openValidation(props) {
    const root = await harness.mount({
      activeTab: 'validation',
      visibilityMode: 'item',
      onSelectTab: (tab) => harness.setProps({ activeTab: tab }),
      ...props,
    });
    return root;
  }

  async function activateIssueView(root, checkId) {
    const button = root.querySelector(
      `[data-recipe-item-check="${checkId}"] [data-recipe-item-validation-view]`
    );
    assert.ok(Boolean(button), `the ${checkId} row renders a View button`);
    button.click();
    // NO `flushSync` BEFORE THE AWAIT.
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
    flushSync();
    return button;
  }

  const announcement = (root) =>
    root.querySelector('[data-recipe-item-issue-announcement]').textContent.trim();

  /**
   * Wait for a sentence that is queued behind a focus utterance. A `polite` region is
   * queued speech and a focus change CANCELS queued speech, so the sentence is written after the
   * move — the rule `src/ui/svelte/util/announceAfterFocus.js` owns for the whole module. The
   * delay is IMPORTED: a local copy would silently start asserting the un-delayed state.
   */
  async function flushAnnouncement() {
    await new Promise((resolve) => setTimeout(resolve, ANNOUNCE_AFTER_FOCUS_MS + 40));
    flushSync();
  }

  it('routes to Overview and focuses the DROP ZONE, whose focusability rides an attribute bag', async () => {
    const root = await openValidation({
      recipeItem: draft({ originItemUuid: '' }),
      linkedItem: null,
      linkedRecipes: [],
    });

    await activateIssueView(root, 'itemLinked');

    assert.ok(
      Boolean(root.querySelector('[data-recipe-item-tab="overview"]')),
      'the route changed'
    );
    const zone = root.querySelector('[data-validation-target="recipe-item-source"]');
    assert.ok(Boolean(zone), 'the Overview tab carries the addressed zone');
    assertIs(document.activeElement, zone, 'and it holds focus');
    // THE TWO ATTRIBUTES, READ OFF THE RENDERED ELEMENT. happy-dom focuses anything.
    assert.equal(zone.tagName, 'DIV', 'a zone root is not natively focusable');
    assert.equal(
      zone.getAttribute('tabindex'),
      '-1',
      'so it declares the tabindex that makes the focus real'
    );
    assert.equal(
      zone.getAttribute('data-keyboard-focus'),
      'true',
      'and the attribute that tells Foundry the window is focused — without which Space pauses ' +
        'the game and the arrows pan the canvas behind the open application'
    );
    assert.equal(
      zone.getAttribute('data-validation-focused'),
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
      `${managerText('RecipeItem.Tabs.Overview')} — ${managerText('RecipeItem.Overview.DropHint')}`,
      'the region names the destination it reached and then the zone, a group named by its title'
    );
  });

  it('routes to Contents and focuses the link-recipe trigger, which never disables', async () => {
    // The trigger opens a staged `SetPicker` over every recipe of the system, so a
    // book linking nothing still has a control to land on; the recipe editor's own route-only
    // row is held in `recipe-edit-mounted`.
    const root = await openValidation({
      recipeItem: draft(),
      linkedItem: LINKED_ITEM,
      linkedRecipes: [],
    });

    await activateIssueView(root, 'recipeLinked');

    assert.ok(
      Boolean(root.querySelector('[data-recipe-item-tab="contents"]')),
      'the route changed'
    );
    const trigger = root.querySelector('[data-validation-target="recipe-item-link-recipe"]');
    assert.ok(Boolean(trigger), 'the Contents tab carries the addressed trigger');
    assertIs(document.activeElement, trigger, 'and it holds focus, not `<body>`');
    assert.equal(trigger.tagName, 'BUTTON', 'a native button, focusable without a tabindex');
    assert.equal(trigger.getAttribute('data-validation-focused'), '', 'and it is marked');
  });
});
