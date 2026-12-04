/** The rebuilt GM recipe library (issue 643) and its extracted inspector. */
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import {
  CHECK_TARGET_RAW_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SELECT_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';
import { createRecipeBrowserState } from '../../src/ui/model/recipeBrowserModel.js';
import { buildInterleavedCategoryOrder } from '../helpers/interleavedCategoryLibrary.js';
import { itResolvesTheRecipesOwnImage } from '../helpers/recipeOwnImageCases.js';
import { describeBrowserBulkSelection } from '../helpers/browserBulkSelectionCases.js';
import { describeBrowserListState } from '../helpers/browserListStateCases.js';
// Issue 1504: a converted control is a shared `<Select>`.
import {
  assertSelectHasResolvedName,
  chooseSelectOption,
  openSelectPanel,
  selectOptionLabels,
  selectTriggerText,
} from '../helpers/select-control.js';
// Issue 1506: the row and inspector states are chips, so the tone is the chip's own class.
import { chipToneOf } from '../helpers/chipTone.js';
// Issue 1515: the blocked-enable strip is a `<Notice>`.
import { getCaseById } from '../../scripts/lib/viewLabCases.js';
import { evaluateIterativeReadiness } from '../../src/systems/iterative/iterativeReadiness.js';
import { normalizeIterativeLibrary } from '../../src/systems/normalize/iterativeLibrary.js';
import { RESOLUTION_MODES } from '../../src/systems/resolutionModeAvailability.js';
import {
  iterativeRecipeIssues,
  iterativeRecipeStatus,
  iterativeStatusPill,
} from '../../src/ui/model/iterativeRecipeIssues.js';
import {
  createIterativeStatusContext,
  defineIterativeStatus,
} from '../../src/ui/svelte/stores/recipeIterativeStatus.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { choosePageSize } from '../helpers/page-size-control.js';
import { buildLabContent, LAB_SYSTEM_IDS } from '../view-lab/world/labContent.js';
import { seedIterativeRecipes, seedIterativeState } from '../view-lab/world/labIterative.js';

const repoRoot = resolve(import.meta.dirname, '../..');

// The activation gate the store's row reads, run over the lab content.
const { Recipe } = await import('../../src/models/Recipe.js');
const { RecipeActivationError } = await import('../../src/systems/RecipeActivationError.js');
const { RecipeManager } = await import('../../src/systems/RecipeManager.js');
const { localizeRecipeActivationError, localizeRecipeActivationParts } =
  await import('../../src/utils/recipeActivationMessages.js');
const { installFoundryUtilsEnv } = await import('../helpers/foundryEnv.js');
// A lab result carries no id, so the model mints one through Foundry's `randomID`.
installFoundryUtilsEnv();

const RECIPE_RAW_MODULES = [
  // Issue 1506: the one tone map the converted status pills read at a dynamic site.
  ...STATUS_TONE_RAW_MODULES,
  // Issue 1504: the raw closure the shared `<Select>` reaches through `SearchablePopover`.
  ...SEARCHABLE_POPOVER_RAW_MODULES,
  ...FOUNDRY_BRIDGE_RAW_MODULES,
  ...LOCALIZE_OR_RAW_MODULES,
  'src/ui/svelte/util/listReorderAnnouncement.js',
  'src/ui/svelte/util/craftingImageDefaults.js',
  'src/utils/recipeCategories.js',
  // #1663: the ONE implementation behind both category shims; imports nothing.
  'src/utils/categoryNormalization.js',
  // The lifted browse state's default page size, which the browse-list composable reads.
  'src/ui/model/managerBrowserViewState.js',
  'src/ui/model/recipeBrowserModel.js',
  // The row's labelled pills, and the iterative pill rule the model reads with its closure (#3010).
  'src/ui/svelte/apps/manager/recipes/recipeStatusPills.js',
  'src/ui/svelte/apps/manager/recipes/recipeBrowserLabels.js',
  'src/ui/model/iterativeRecipeIssues.js',
  // ... and the one status table both editors' headers read too.
  'src/ui/svelte/apps/manager/iterative/iterativeStatusCopy.js',
  'src/systems/iterative/iterativeReadiness.js',
  'src/systems/iterative/materialBasis.js',
  'src/systems/iterative/worldMaterialBasis.js',
  'src/systems/iterative/iterativeStartBlockers.js',
  'src/systems/iterative/workpieceStatusReadiness.js',
  'src/systems/iterative/workpieceStatusPhase.js',
  'src/systems/iterative/circumstanceReadiness.js',
  'src/systems/iterative/iterativeReadinessMessages.js',
  'src/systems/iterative/circumstanceAdvance.js',
  'src/systems/iterative/preflightAttempt.js',
  'src/systems/iterative/iterativeRefusals.js',
  'src/systems/iterative/actionAdjustments.js',
  'src/systems/iterative/attemptPrerequisites.js',
  'src/systems/characterPrerequisites.js',
  'src/systems/iterative/everySessionPhase.js',
  'src/systems/iterative/actionDifficulty.js',
  'src/systems/iterative/checkLanding.js',
  'src/systems/normalize/iterativeCheck.js',
  'src/models/match/matchTypes.js',
  'src/models/reconstructibleDefaults.js',
  'src/models/Ingredient.js',
  'src/models/componentStartRules.js',
  'src/config/stackQuantityPathPresets.js',
  'src/models/IngredientGroup.js',
  'src/models/Tool.js',
  'src/systems/characterLibraries.js',
  'src/systems/countEvaluation.js',
  'src/systems/itemStackQuantity.js',
  'src/systems/toolBreakageAuthority.js',
  'src/systems/toolCheckBonus.js',
  'src/utils/checkModifierPicks.js',
  'src/utils/rollExpressionAverage.js',
  'src/utils/rollFormulaRollability.js',
  'src/systems/checkModifierResolver.js',
  'src/systems/checkModifierRouter.js',
  'src/systems/countCheck.js',
  'src/toolBreakageRuntime.js',
  'src/systems/checkRouting.js',
  'src/systems/craftingCheckRefusal.js',
  // ... and the Session Supply policy readiness judges, with the flag key it writes under.
  'src/systems/iterative/sessionSupply.js',
  'src/config/flags.js',
  // ... which reads the components a material may name through the shared read seam.
  'src/systems/scopedEntityReads.js',
  'src/utils/sourceReferenceUnion.js',
  'src/systems/worldScopeEntityGrouping.js',
  'src/systems/SettingsBackedStore.js',
  'src/systems/scopedDefinitionStore.js',
  'src/systems/scopedDefinitions.js',
  'src/systems/toolScope.js',
  'src/systems/essenceScope.js',
  'src/systems/componentScope.js',
  'src/utils/definitionIndex.js',
  'src/systems/iterative/counterRule.js',
  'src/systems/normalize/iterativeRecord.js',
  'src/systems/normalize/iterativeCounterRule.js',
  'src/systems/iterative/attemptLibrary.js',
  'src/systems/iterative/expressionReadiness.js',
  'src/systems/iterative/adjustmentReadiness.js',
  'src/systems/iterative/startRuleReadiness.js',
  'src/systems/iterative/expression.js',
  'src/systems/iterative/iterativeTerms.js',
  'src/systems/characterLibraries.js',
  'src/systems/normalize/iterativeLibrary.js',
  'src/systems/normalize/iterativeRuleLists.js',
  'src/systems/normalize/iterativeSessionSupply.js',
  'src/systems/normalize/iterativeCircumstances.js',
  'src/systems/iterative/actionCategory.js',
  'src/systems/normalize/iterativeAdjustments.js',
  'src/systems/normalize/iterativeStartRules.js',
  'src/systems/normalize/everySessionEffects.js',
  'src/systems/normalize/workpieceStatuses.js',
  'src/systems/salvageCheckUsability.js',
  'src/models/iterativeStepConfig.js',
  'src/utils/scalars.js',
  'src/utils/recipeActivationMessages.js',
  'src/utils/routedOutcomeKeywords.js',
  'src/utils/failureResultPolicy.js',
  'src/utils/craftingCheckExpression.js',
  // ... which reads a stored essence icon through the shared normaliser and its catalogue.
  'src/ui/svelte/util/essenceIcons.js',
  'src/ui/svelte/util/foundryIconVocabulary.js',
  'src/ui/svelte/util/foundryIconCatalogue.js',
  'src/ui/svelte/util/foundryIconCatalogue.json',
  // ... which names a reward row by its glyph and its unit's display name, and draws a choice
  // group as one row of its alternatives (issue 1773).
  'src/ui/presenters/resultKindGlyphs.js',
  'src/utils/choiceGroupShape.js',
  'src/systems/currencyProfile.js',
  'src/utils/randomId.js',
  'src/config/currencyPresets.js',
  'src/utils/objectPath.js',
  // ... which names its check sort key from the system's evaluation (issue 2005) ...
  ...CHECK_TARGET_RAW_MODULES,
  // ... which since issue 1688 runs on the shared adapter-driven pipeline.
  'src/ui/model/entityBrowserModel.js',
  // entityBrowserModel imports the shared category totals (issue 676).
  'src/ui/model/browserGroupCounts.js',
  // ... and, since issue 1036, the shared page-window model too. Same consequence.
  'src/ui/model/browserPagination.js',
  // The pure bulk selection + staging model (issue 1010). Since issue 1706 the browser no
  // longer imports it for the four selection helpers — those moved to the composable below.
  'src/ui/model/recipeBulkEditModel.js',
  // Its shared leaf: those selection helpers live here and `recipeBulkEditModel.js`
  // re-exports them, so it is a STATIC import of that module. Naming only the model HANGS
  // the suite (`# cancelled`) rather than failing it.
  'src/utils/bulkSelectionModel.js',
];

const RECIPE_PRIMITIVES = [
  ...PAGINATION_COMPILED_MODULES,
  // Select's own compiled closure (issue 1504) is spread beside this list wherever it is used
  // (`...RECIPE_PRIMITIVES, ...SELECT_COMPILED_MODULES`), not folded in here — it covers the
  // manager's ONE chip (issue 883) and shared no-state primitive (issue 785) too. Both
  // harnesses below render them now that the browser's filter and check pills are `Chip`s, so
  // hoisting is required: the file-level guard in `mounted-harness-primitive-allowlist.test.js`
  // reads the WHOLE file, so naming a primitive in only one of two harnesses reads as covered.
  'src/ui/svelte/components/Medallion.svelte',
  'src/ui/svelte/components/CollapsibleGroupHeader.svelte',
  'src/ui/svelte/components/IconButton.svelte',
  'src/ui/svelte/components/SearchField.svelte',
  'src/ui/svelte/components/FilterBar.svelte',
  'src/ui/svelte/components/StatusToggle.svelte',
];

const browser = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-recipes-browser-',
  rawModules: RECIPE_RAW_MODULES,
  // The selection wiring is a runes composable (issue 1706), so it is COMPILED rather than copied.
  // The inspector harness below renders no selection at all, so it is named here rather than
  // hoisted into RECIPE_RAW_MODULES.
  // The browse-list wiring is a second runes composable (issue 1716), reached through the view.
  runeModules: [
    'src/ui/svelte/apps/manager/bulkSelection.svelte.js',
    'src/ui/svelte/apps/manager/browserListState.svelte.js',
  ],
  compiledModules: [
    ...RECIPE_PRIMITIVES,
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/SegmentedControl.svelte',
    // The manager's ONE selection control and its ONE multi-select toolbar row (issue
    // 1010). The inspector harness below does not render either, so they are named here
    // rather than hoisted into RECIPE_PRIMITIVES.
    'src/ui/svelte/components/SelectionCheckbox.svelte',
    'src/ui/svelte/apps/manager/BulkSelectionToolbar.svelte',
    // The blocked-enable strip is the shared `<Notice>` as of issue 1515. The inspector
    // harness below renders none, so it is named here rather than hoisted; omitting it HANGS
    // this suite (`# cancelled`) rather than failing it.
    'src/ui/svelte/components/Notice.svelte',
    'src/ui/svelte/apps/manager/RecipesBrowserView.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/RecipesBrowserView.svelte',
});

const inspector = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-recipe-browser-inspector-',
  rawModules: RECIPE_RAW_MODULES,
  compiledModules: [
    ...RECIPE_PRIMITIVES,
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/apps/manager/recipes/RecipeProduceRow.svelte',
    'src/ui/svelte/apps/manager/InspectorPanel.svelte',
    'src/ui/svelte/apps/manager/recipes/RecipeBrowserInspector.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/recipes/RecipeBrowserInspector.svelte',
});

function makeRecipe(overrides = {}) {
  return {
    id: overrides.id || 'r1',
    name: overrides.name || 'Healing Draught',
    description: 'Restores a small amount of health.',
    img: 'icons/svg/book.svg',
    category: 'general',
    enabled: true,
    locked: false,
    incomplete: false,
    stepCount: 1,
    ingredientCount: 2,
    resultItemCount: 1,
    resultGroupCount: 1,
    checkSummary: { kind: 'dc', dc: 15 },
    requirementsPreview: [],
    ...overrides,
  };
}

const CATEGORIES = [
  { name: 'alchemy', count: 1 },
  { name: 'smithing', count: 1 },
];

const GROUPED = [
  makeRecipe({ id: 'r1', name: 'Acid Flask', category: 'alchemy' }),
  makeRecipe({ id: 'r2', name: 'Bronze Ingot', category: 'smithing', ingredientCount: 4 }),
];

function rowIds(root) {
  return [...root.querySelectorAll('.manager-recipe-row')].map((row) => row.dataset.recipeId);
}

/** [category, countText] per rendered group, in DOM order, for the current page. The
 * category is read off the group list's region id (`manager-recipe-group-<category>`). */
function recipeGroupsOnPage(root) {
  return [...root.querySelectorAll('.manager-recipe-group')]
    .filter((section) => section.querySelector('[data-group-header]'))
    .map((section) => {
      const list = section.querySelector('ul.manager-recipe-group-list');
      const category = list ? list.id.replace('manager-recipe-group-', '') : '';
      return [category, section.querySelector('.fab-group-count').textContent.trim()];
    });
}

/**
 * A multi-category library whose row NAMES are assigned round-robin across the
 * categories, so a global name sort (the pre-issue-801 paginate-then-group order)
 * SCATTERS each category across every page. Only category-major ordering makes a category
 * contiguous — so this fixture binds the view's grouped pipeline end to end.
 */
function interleavedRecipeLibrary(plan) {
  return buildInterleavedCategoryOrder(plan).map((category, index) =>
    makeRecipe({ id: `r${index}`, name: `Item ${String(index + 1).padStart(2, '0')}`, category })
  );
}

before(async () => {
  await browser.setup();
  await inspector.setup();
});
after(() => {
  browser.teardown();
  inspector.teardown();
});
afterEach(() => {
  browser.remount();
  inspector.remount();
});

describe('RecipesBrowserView defaults (the smoke harness depends on these)', () => {
  it('renders every recipe with its category groups EXPANDED and no filter applied', async () => {
    const root = await browser.mount({
      recipes: GROUPED,
      recipeCategories: CATEGORIES,
      showRecipeCategories: true,
    });

    assert.deepEqual(rowIds(root), ['r1', 'r2'], 'both recipes are visible on page 1');
    const headers = [...root.querySelectorAll('[data-group-header]')];
    assert.equal(headers.length, 2, 'one header per category');
    for (const header of headers) {
      assert.equal(header.getAttribute('aria-expanded'), 'true', 'groups default to expanded');
    }
    assert.ok(root.querySelector('[data-recipe-filter-chip]') === null, 'no filter starts active');
    assert.ok(root.querySelector('.fabricate-pagination') === null, 'the fixture fits one page');
  });

  it('renders the rows as a list of cards, not a table', async () => {
    const root = await browser.mount({ recipes: GROUPED, showRecipeCategories: false });
    assert.equal(root.querySelector('.manager-recipe-group-list').getAttribute('role'), 'list');
    assert.equal(root.querySelector('.manager-recipe-row').tagName, 'LI');
    assert.ok(root.querySelector('[role="table"]') === null);
  });

  // The model groups the PAGE, not the filtered list.
  it('pairs what the group RENDERS with the category total across the filtered list', async () => {
    const many = Array.from({ length: 12 }, (_, index) =>
      makeRecipe({
        id: `r${index + 1}`,
        // Zero-padded so name-ascending order is also numeric order.
        name: `Draught ${String(index + 1).padStart(2, '0')}`,
        category: 'alchemy',
      })
    );
    const root = await browser.mount({
      recipes: many,
      recipeCategories: [{ name: 'alchemy', count: 12 }],
      showRecipeCategories: true,
    });

    const countText = () => root.querySelector('.fab-group-count').textContent.trim();
    const renderedRows = () => root.querySelectorAll('.manager-recipe-row').length;

    assert.equal(renderedRows(), 12, 'the default page holds all twelve');
    assert.equal(countText(), '12 recipes', 'a wholly-shown group says it once, not "12 of 12"');

    assert.ok(Boolean(root.querySelector('.fabricate-pagination')), 'twelve rows render the pager');
    choosePageSize(root, '', '10');

    assert.equal(renderedRows(), 10, 'page 1 of a 10-row page');
    assert.equal(countText(), '10 of 12 recipes', 'ten rows below it, twelve in the category');

    root.querySelector('[data-pagination-next]').click();
    flushSync();

    assert.equal(renderedRows(), 2, 'page 2 holds the remaining two');
    assert.equal(countText(), '2 of 12 recipes', 'the header agrees with the two rows below it');
  });

  // "1 recipes" was the shipped component-browser bug.
  it('handles the singular on both the whole-group and the paged form', async () => {
    const many = Array.from({ length: 11 }, (_, index) =>
      makeRecipe({
        id: `r${index + 1}`,
        name: `Draught ${String(index + 1).padStart(2, '0')}`,
        category: 'alchemy',
      })
    );
    const root = await browser.mount({
      recipes: many,
      recipeCategories: [{ name: 'alchemy', count: 11 }],
      showRecipeCategories: true,
    });
    const countText = () => root.querySelector('.fab-group-count').textContent.trim();

    choosePageSize(root, '', '10');
    root.querySelector('[data-pagination-next]').click();
    flushSync();

    assert.equal(root.querySelectorAll('.manager-recipe-row').length, 1, 'page 2 holds one row');
    assert.equal(countText(), '1 of 11 recipes', 'never "1 recipes", never a bare "1"');
  });

  it('collapses and re-expands a category group through its header button', async () => {
    const root = await browser.mount({
      recipes: GROUPED,
      recipeCategories: CATEGORIES,
      showRecipeCategories: true,
    });
    const header = root.querySelector('[data-group-header]');
    const controls = header.getAttribute('aria-controls');

    header.click();
    flushSync();
    assert.equal(header.getAttribute('aria-expanded'), 'false');
    assert.ok(root.querySelector(`#${controls}`) === null, 'the collapsed group hides its rows');
    assert.deepEqual(rowIds(root), ['r2']);

    header.click();
    flushSync();
    assert.deepEqual(rowIds(root), ['r1', 'r2']);
  });
});

// Issue 801 — with grouping ON the recipe library is ordered category-major before
// pagination, so a category larger than the page renders contiguously across the
// boundary. The contiguity is bound in the util test through `buildRecipeBrowserModel`;
// this confirms the same reaches the rendered mount.
describe('RecipesBrowserView category-major grouped pagination (issue 801)', () => {
  it('renders each category contiguously across a page boundary, N of M on both sides', async () => {
    // alchemy (6) · general (12, the boundary-spanning bucket, in its plain-alpha slot)
    // · smithing (4) = 22 rows.
    const root = await browser.mount({
      recipes: interleavedRecipeLibrary([
        ['alchemy', 6],
        ['general', 12],
        ['smithing', 4],
      ]),
      recipeCategories: [
        { name: 'alchemy', count: 6 },
        { name: 'general', count: 12 },
        { name: 'smithing', count: 4 },
      ],
      showRecipeCategories: true,
    });

    // Shrink the page to 10 so general (12) must span two pages.
    choosePageSize(root, '', '10');

    // Page 1: the whole alchemy bucket, then the first slice of general.
    assert.equal(root.querySelectorAll('.manager-recipe-row').length, 10, 'page 1 holds ten');
    assert.deepEqual(recipeGroupsOnPage(root), [
      ['alchemy', '6 recipes'],
      ['general', '4 of 12 recipes'],
    ]);

    // Page 2: general CONTINUES contiguously (its remaining 8), then smithing begins.
    root.querySelector('[data-pagination-next]').click();
    flushSync();
    assert.deepEqual(recipeGroupsOnPage(root), [
      ['general', '8 of 12 recipes'],
      ['smithing', '2 of 4 recipes'],
    ]);

    // Page 3: smithing finishes; general never reappears on a non-adjacent page.
    root.querySelector('[data-pagination-next]').click();
    flushSync();
    assert.deepEqual(recipeGroupsOnPage(root), [['smithing', '2 of 4 recipes']]);
  });
});

// Issue 1010 — the recipe half of the manager's multi-select contract. The cases are the
// shared, parameterised run in `browserBulkSelectionCases.js`, instantiated here and in
// `components-browser-view-mounted.test.js` alike: the two studios render the SAME
// `BulkSelectionToolbar` over the SAME `bulkSelectionModel.js`, so a second hand-copied
// run of the same eight bodies would be duplication rather than coverage.
describeBrowserBulkSelection({
  label: 'RecipesBrowserView',
  prefix: 'recipe',
  rowClass: 'manager-recipe-row',
  rowIdKey: 'recipeId',
  selectionKey: 'bulkSelectedRecipeIds',
  rowsProp: 'recipes',
  harness: browser,
  createBrowserState: createRecipeBrowserState,
  makeFlatRows: (count) =>
    Array.from({ length: count }, (_, index) =>
      makeRecipe({
        id: `f${index + 1}`,
        // Zero-padded so name-ascending order is also numeric order.
        name: `Flask ${String(index + 1).padStart(2, '0')}`,
        category: 'general',
      })
    ),
  flatId: (index) => `f${index}`,
  makeGroupedRows: () => [
    makeRecipe({ id: 'a1', name: 'Acid Flask', category: 'alchemy' }),
    makeRecipe({ id: 'a2', name: 'Alkahest', category: 'alchemy' }),
    makeRecipe({ id: 's1', name: 'Bronze Ingot', category: 'smithing' }),
    makeRecipe({ id: 's2', name: 'Steel Ingot', category: 'smithing' }),
  ],
  grouped: {
    // The header's `data-group-header` is the DISPLAY name.
    collapseHeader: 'alchemy',
    hiddenIds: ['a1', 'a2'],
    visibleIds: ['s1', 's2'],
  },
  props: (recipes, extra = {}) => ({
    recipes,
    // Grouping is ON by default but the recipe browser also gates it on the system
    // actually having a category vocabulary, so both must be supplied or the grouped
    // branch of `pageIds` is never exercised.
    showRecipeCategories: true,
    recipeCategories: [...new Set(recipes.map((recipe) => recipe.category))].map((name) => ({
      name,
      count: recipes.filter((recipe) => recipe.category === name).length,
    })),
    ...extra,
  }),
  rowControls: {
    scope: '.manager-recipe-cluster',
    count: 3,
    why:
      'the row still carries exactly its three cluster buttons — lock, enable and edit — ' +
      'so the smoke walk that reaches Edit through them is undisturbed by the new control',
  },
});

describeBrowserListState({
  label: 'RecipesBrowserView',
  harness: browser,
  props: ({ rowCount, selectedSystemId, browserState }) => {
    const recipes = Array.from({ length: rowCount }, (_, index) =>
      makeRecipe({ id: `s${index + 1}`, name: `Salve ${index + 1}`, category: 'general' })
    );
    return {
      recipes,
      showRecipeCategories: true,
      recipeCategories: [{ name: 'general', count: recipes.length }],
      selectedSystemId,
      browserState,
    };
  },
  // The category names a vocabulary the new system does not share.
  resetAxes: { categoryFilter: ['alchemy', 'all'], pageIndex: [1, 0] },
  // Status and lock are preferences, and the page size with them.
  preservedAxes: { statusFilter: 'off', lockFilter: 'locked', pageSize: 5 },
});

describe('RecipesBrowserView filtering and sorting', () => {
  it('filters by status and by lock state, each with a clearable chip', async () => {
    const rows = [
      makeRecipe({ id: 'r1', name: 'On' }),
      makeRecipe({ id: 'r2', name: 'Off', enabled: false }),
      makeRecipe({ id: 'r3', name: 'Locked', locked: true }),
    ];
    const root = await browser.mount({ recipes: rows });

    const off = root.querySelector('[data-recipe-status-option="off"] input');
    off.checked = true;
    off.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    flushSync();
    assert.deepEqual(rowIds(root), ['r2']);
    assert.ok(root.querySelector('[data-recipe-filter-chip="status"]'));

    root.querySelector('[data-recipe-filter-chip="status"] .manager-recipe-chip-clear').click();
    flushSync();

    const locked = root.querySelector('[data-recipe-lock-option="locked"] input');
    locked.checked = true;
    locked.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    flushSync();
    assert.deepEqual(rowIds(root), ['r3']);
    assert.ok(root.querySelector('[data-recipe-filter-chip="lock"]'));
  });

  it('flips the sort direction without changing the sort key', async () => {
    const root = await browser.mount({ recipes: GROUPED, showRecipeCategories: false });
    assert.deepEqual(rowIds(root), ['r1', 'r2'], 'name ascending by default');

    const direction = root.querySelector('[data-recipe-sort-direction]');
    assert.equal(direction.dataset.recipeSortDirection, 'asc');
    direction.click();
    flushSync();

    assert.equal(
      root.querySelector('[data-recipe-sort-direction]').dataset.recipeSortDirection,
      'desc'
    );
    assert.deepEqual(rowIds(root), ['r2', 'r1']);
  });

  it('offers an empty state that clears the filters', async () => {
    const root = await browser.mount({ recipes: [makeRecipe({ id: 'r1' })] });

    const off = root.querySelector('[data-recipe-status-option="off"] input');
    off.checked = true;
    off.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    flushSync();
    assert.deepEqual(rowIds(root), []);

    root.querySelector('[data-clear-filters="recipes"]').click();
    flushSync();
    assert.deepEqual(rowIds(root), ['r1']);
  });
});

describe('RecipesBrowserView row readout (issue 643 §9)', () => {
  const recipe = makeRecipe({ ingredientCount: 2, resultItemCount: 1, resultGroupCount: 3 });

  it('shows N in and N out in simple mode', async () => {
    const root = await browser.mount({ recipes: [recipe], resolutionMode: 'simple' });
    const io = root.querySelector('[data-recipe-io]');
    assert.match(io.textContent, /2 in/);
    assert.match(io.textContent, /1 out/);
    assert.ok(io.querySelector('.manager-recipe-io-routed') === null);
  });

  it('replaces the out half with the result-GROUP count plus a routing glyph in routed modes', async () => {
    for (const mode of ['routedByIngredients', 'routedByCheck']) {
      const root = await browser.mount({ recipes: [recipe], resolutionMode: mode });
      const io = root.querySelector('[data-recipe-io]');
      assert.match(io.textContent, /2 in/, `${mode} still reports the ingredient count`);
      assert.match(io.textContent, /3 sets/, `${mode} reports result SETS`);
      assert.equal(
        io.textContent.includes('out'),
        false,
        `${mode} must not invent an outputs count`
      );
      assert.ok(io.querySelector('.manager-recipe-io-routed'), `${mode} shows the routing glyph`);
      browser.remount();
    }
  });

  it('says "1 set", never "1 sets"', async () => {
    const root = await browser.mount({
      recipes: [makeRecipe({ resultGroupCount: 1 })],
      resolutionMode: 'routedByCheck',
    });
    const io = root.querySelector('[data-recipe-io]').textContent;
    assert.match(io, /1 set\b/);
    assert.equal(/1 sets/.test(io), false);
  });

  it('shows the projected check DC in the mono face', async () => {
    const withDc = await browser.mount({
      recipes: [makeRecipe({ checkSummary: { kind: 'dc', dc: 18 } })],
    });
    const dcPill = withDc.querySelector('[data-recipe-check]');
    assert.equal(dcPill.dataset.recipeCheck, 'dc');
    assert.match(dcPill.textContent, /DC 18/);
    // The DC is the archetypal numeric in this row.
    assert.ok(dcPill.classList.contains('is-mono'), 'a DC is a numeric and reads in the mono face');
    browser.remount();

    const dynamic = await browser.mount({
      recipes: [makeRecipe({ checkSummary: { kind: 'dynamic', dc: null } })],
    });
    assert.equal(
      dynamic.querySelector('[data-recipe-check]').classList.contains('is-mono'),
      false,
      'a macro-resolved DC has no number to set'
    );
  });

  it('names a counting pill by its successes needed in the mono face, and sorts by the count (issue 2006)', async () => {
    const root = await browser.mount({
      recipes: [
        makeRecipe({ id: 'r-three', name: 'Three', checkSummary: { kind: 'successes', dc: 3 } }),
        makeRecipe({ id: 'r-one', name: 'One', checkSummary: { kind: 'successes', dc: 1 } }),
      ],
    });
    const pill = (id) => root.querySelector(`[data-recipe-id="${id}"] [data-recipe-check]`);
    assert.equal(pill('r-three').dataset.recipeCheck, 'successes');
    assert.equal(pill('r-three').textContent.trim(), '3 successes');
    assert.equal(pill('r-one').textContent.trim(), '1 success');
    assert.ok(pill('r-three').classList.contains('is-mono'), 'a count is a numeric like a DC');
    assert.ok(selectOptionLabels(root, '[data-recipe-sort]').includes('Successes needed'));
    chooseSelectOption(root, '[data-recipe-sort]', 'dc');
    flushSync();
    const order = [...root.querySelectorAll('[data-recipe-id]')].map((row) => row.dataset.recipeId);
    assert.deepEqual(
      order.filter((id) => id.startsWith('r-')),
      ['r-one', 'r-three']
    );
    browser.remount();

    const macro = await browser.mount({
      recipes: [makeRecipe({ checkSummary: { kind: 'dynamicSuccesses', dc: null } })],
    });
    assert.equal(
      macro.querySelector('[data-recipe-check]').textContent.trim(),
      'Dynamic successes'
    );
    browser.remount();
  });

  it('names a roll-under Target in the mono face, and a character value by its source (issue 2005)', async () => {
    const target = await browser.mount({
      recipes: [makeRecipe({ checkSummary: { kind: 'target', dc: 12 } })],
    });
    const targetPill = target.querySelector('[data-recipe-check]');
    assert.equal(targetPill.dataset.recipeCheck, 'target');
    assert.equal(targetPill.textContent.trim(), 'Target 12');
    assert.ok(targetPill.classList.contains('is-mono'), 'a target is a numeric like a DC');
    browser.remount();

    const attribute = await browser.mount({
      recipes: [makeRecipe({ checkSummary: { kind: 'attribute', dc: null } })],
    });
    const attributePill = attribute.querySelector('[data-recipe-check]');
    assert.equal(attributePill.dataset.recipeCheck, 'attribute');
    assert.equal(attributePill.textContent.trim(), 'Character value');
    assert.ok(attributePill.querySelector('i.fa-user'), 'the Target source card glyph');
    assert.equal(attributePill.classList.contains('is-mono'), false, 'a phrase is not a number');
    assert.ok(selectOptionLabels(attribute, '[data-recipe-sort]').includes('Check target'));
    browser.remount();

    const macro = await browser.mount({
      recipes: [makeRecipe({ checkSummary: { kind: 'dynamicTarget', dc: null } })],
    });
    assert.equal(macro.querySelector('[data-recipe-check]').textContent.trim(), 'Dynamic target');
    browser.remount();

    const empty = await browser.mount({
      recipes: [],
      checkEvaluation: { product: 'sum', direction: 'under', target: { source: 'fixed' } },
    });
    assert.ok(
      selectOptionLabels(empty, '[data-recipe-sort]').includes('Check target'),
      'no rows (QE Q7)'
    );
    browser.remount();

    const roll = await browser.mount({
      recipes: [makeRecipe({ checkSummary: { kind: 'dc', dc: 12 } })],
    });
    const sortLabels = selectOptionLabels(roll, '[data-recipe-sort]');
    assert.ok(
      sortLabels.includes('Check DC') && !sortLabels.includes('Check target'),
      'roll-high keeps DC'
    );
  });

  it('tones each check pill by what it states, so the sheet no longer paints it (issue 3043)', async () => {
    const toneOfKind = async (kind) => {
      const root = await browser.mount({
        recipes: [makeRecipe({ checkSummary: { kind, dc: 12 } })],
      });
      const pill = root.querySelector('[data-recipe-check]');
      const tone = chipToneOf(pill);
      browser.remount();
      return { tone, pill };
    };
    assert.equal((await toneOfKind('dc')).tone, 'info');
    assert.equal((await toneOfKind('successes')).tone, 'info');
    assert.equal((await toneOfKind('none')).tone, 'warning');
    assert.equal((await toneOfKind('ingredients')).tone, 'neutral');

    const root = await browser.mount({
      recipes: [makeRecipe({ checkSummary: { kind: 'perAction', dc: null } })],
    });
    const pill = root.querySelector('[data-recipe-check]');
    assert.equal(pill.dataset.recipeCheck, 'perAction');
    assert.equal(pill.textContent.trim(), 'Per action');
    assert.ok(
      pill.classList.contains('is-neutral'),
      'a working state with no difficulty is neutral'
    );
    assert.ok(!pill.classList.contains('is-info'), 'it states no difficulty');
    assert.ok(!pill.classList.contains('is-warning'), 'and it is not a fault');
    assert.ok(pill.querySelector('i.fa-dice-d20'), 'the crafting check glyph');
    assert.equal(
      pill.getAttribute('title'),
      'Each Crafting Action rolls this system’s crafting check, or doesn’t.'
    );
    assert.equal(pill.classList.contains('is-mono'), false, 'a phrase is not a number');
  });

  // The two check-LESS states are not the same fact.
  it('warns when the system cannot roll for a recipe, and stays neutral when it need not', async () => {
    const noCheck = await browser.mount({
      recipes: [makeRecipe({ checkSummary: { kind: 'none', dc: null } })],
    });
    const warning = noCheck.querySelector('[data-recipe-check]');
    assert.equal(warning.dataset.recipeCheck, 'none');
    assert.match(warning.textContent, /No check/, 'a warning that says nothing is not a warning');
    assert.equal(/—/.test(warning.textContent), false, 'the em dash said nothing at all');
    assert.ok(warning.querySelector('i.fa-triangle-exclamation'), 'it reads as a warning');
    assert.ok(warning.querySelector('i.fa-ban') === null, 'the ban glyph is retired');
    assert.equal(warning.classList.contains('is-mono'), false, 'a phrase is not a number');
    browser.remount();

    const byIngredients = await browser.mount({
      recipes: [makeRecipe({ checkSummary: { kind: 'ingredients', dc: null } })],
    });
    const neutral = byIngredients.querySelector('[data-recipe-check]');
    assert.equal(neutral.dataset.recipeCheck, 'ingredients');
    assert.match(neutral.textContent, /By ingredients/);
    assert.ok(neutral.querySelector('i.fa-code-branch'), 'routing, not a roll');
    assert.ok(
      neutral.querySelector('i.fa-triangle-exclamation') === null,
      'a working configuration must not be reported as a problem'
    );
  });
});

// Issue 1010 — the row's two AUTHORING-state pills read ONE predicate.
describe('RecipesBrowserView authoring-state pills (issue 1010)', () => {
  const pills = (root, id) =>
    [
      ...root.querySelectorAll(`[data-recipe-id="${id}"] .manager-recipe-name-row .manager-chip`),
    ].map((pill) => [chipToneOf(pill), pill.textContent.trim()]);

  it('paints an off, blocked recipe RED and says enabling would be refused', async () => {
    // `incomplete: false` is the load-bearing half.
    const root = await browser.mount({
      recipes: [makeRecipe({ id: 'r1', enabled: false, incomplete: false, enableBlocked: true })],
    });
    assert.deepEqual(pills(root, 'r1'), [
      ['subtle', 'Disabled'],
      ['danger', "Can't enable"],
    ]);
  });

  it('paints an ON, blocked recipe AMBER — unfinished, but nothing is being refused', async () => {
    // The activation gate fires only on the transition INTO enabled.
    const root = await browser.mount({
      recipes: [makeRecipe({ id: 'r1', enabled: true, incomplete: false, enableBlocked: true })],
    });
    assert.deepEqual(pills(root, 'r1'), [['warning', 'Incomplete']]);
  });

  // The mirror, and the case that makes the two above non-vacuous.
  it('paints no authoring pill on a row only the narrower incomplete predicate flags', async () => {
    const root = await browser.mount({
      recipes: [makeRecipe({ id: 'r1', enabled: false, incomplete: true, enableBlocked: false })],
    });
    assert.deepEqual(pills(root, 'r1'), [['subtle', 'Disabled']]);
  });
});

// Issue 3010: an iterative system's row adds ONE iterative pill, read from the row's status.
describe('RecipesBrowserView iterative status pills (issue 3010)', () => {
  const pillsOf = (root, id) =>
    [
      ...root.querySelectorAll(`[data-recipe-id="${id}"] .manager-recipe-name-row .manager-chip`),
    ].map((pill) => [
      pill.dataset.recipeStatus,
      chipToneOf(pill),
      [...(pill.querySelector('i')?.classList ?? [])]
        .filter((name) => !name.startsWith('svelte-'))
        .join(' '),
      pill.textContent.trim(),
    ]);
  // What `iterativeRecipeStatus` answers is drawn as, written out by hand.
  const DRAWN = {
    setup: () => ['iterativeSetup', 'warning', 'fas fa-flag', 'Needs iterative setup'],
    blocking: (status) => [
      'iterativeBlocking',
      'danger',
      'fas fa-circle-xmark',
      `${status.count} blocking`,
    ],
    ready: () => ['iterativeReady', 'positive', 'fas fa-circle-check', 'Ready'],
  };

  /** The lab's authored Ironworks as library rows, each status read through the store's own field. */
  function ironworksRows(state = 'authoring') {
    const content = buildLabContent();
    seedIterativeState(content, 'populated');
    seedIterativeRecipes(content, [], state);
    const persisted = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.IRONWORKS);
    const system = { ...persisted, iterative: normalizeIterativeLibrary(persisted.iterative) };
    // The persisted entries: the oracle suite pins the same statuses over the Recipe models.
    const recipes = content.recipes.filter((entry) => entry.craftingSystemId === system.id);
    const context = createIterativeStatusContext(system, recipes);
    // Activation's own verdict over the lab content, the predicate the store's row reads.
    const activation = new RecipeManager({
      getCraftingSystemManager: () => ({ getSystem: () => system, getSystems: () => [system] }),
    });
    const rows = recipes.map((recipe) => {
      const enableBlocked = !activation.canActivateRecipe(new Recipe(recipe)).valid;
      const row = makeRecipe({
        id: recipe.id,
        name: recipe.name,
        enabled: recipe.enabled,
        enableBlocked,
      });
      defineIterativeStatus(row, recipe, context);
      return row;
    });
    const statuses = new Map(
      recipes.map((recipe) => [
        recipe.id,
        iterativeRecipeStatus(
          iterativeRecipeIssues(evaluateIterativeReadiness(system, [recipe]), recipe, system)
        ),
      ])
    );
    return { rows, statuses, recipes, activation };
  }

  it('draws each row’s pill from its status, with Ready withheld while enabling is blocked', async () => {
    const { rows, statuses } = ironworksRows();
    const root = await browser.mount({ recipes: rows, showRecipeCategories: false });

    for (const row of rows) {
      const status = iterativeStatusPill(statuses.get(row.id), row.enableBlocked);
      const expected = [
        ...(row.enableBlocked ? [['incomplete', 'warning', 'fas fa-pen-ruler', 'Incomplete']] : []),
        ...(status ? [DRAWN[status.id](status)] : []),
      ];
      assert.deepEqual(pillsOf(root, row.id), expected, `${row.id} draws its status`);
    }
    // The oracle's rows, literally, so the agreement above is not vacuous: each recipe with an
    // enable blocker wears the activation pill beside its iterative one.
    assert.deepEqual(
      pillsOf(root, 'iw-r-nail').map((pill) => pill[3]),
      ['Incomplete', '2 blocking']
    );
    assert.deepEqual(
      pillsOf(root, 'iw-r-rivet').map((pill) => pill[3]),
      ['Incomplete', '3 blocking']
    );
    assert.deepEqual(
      pillsOf(root, 'iw-r-ingot').map((pill) => pill[0]),
      ['incomplete', 'iterativeSetup']
    );
    assert.deepEqual(
      pillsOf(root, 'iw-r-sword').map((pill) => pill[0]),
      ['incomplete', 'iterativeSetup']
    );
    assert.deepEqual(
      pillsOf(root, 'iw-r-blade').map((pill) => pill[0]),
      ['iterativeReady']
    );
    assert.deepEqual(
      pillsOf(root, 'iw-r-hinge').map((pill) => pill[0]),
      ['incomplete'],
      'Hinge is ready by its issues, but activation refuses it, so it wears no Ready'
    );
    // The frame's selector, clause by clause: happy-dom misreads a `:has()` over a compound with
    // attribute values, and cannot match `:not(:has())`, whose one clause is Hinge's assertion above.
    const { expectSelector } = getCaseById('manager-recipes-iterative');
    const clauses = [...expectSelector.matchAll(/(?<!:not\():has\(([^()]*)\)/g)].map(
      ([, arg]) => arg
    );
    clauses.push(expectSelector.slice(expectSelector.lastIndexOf(') ') + 2));
    assert.equal(clauses.length, 6, 'five pill clauses and Blade’s Ready');
    for (const clause of clauses) {
      assert.ok(
        Boolean(document.querySelector(clause)),
        `the iterative status frame lacks ${clause}`
      );
    }
  });

  it('flashes a refused iterative enable with its blocking count, as the capture case draws it', async () => {
    const { rows, recipes, activation } = ironworksRows('chain');
    const calls = [];
    const root = await browser.mount({
      recipes: rows,
      showRecipeCategories: false,
      onToggleEnabled: (id, enabled, options) => {
        calls.push({ id, enabled, options });
      },
    });
    const viewCase = getCaseById('manager-recipes-iterative-enable-refused');
    root.querySelector(viewCase.steps.at(-1).selector).click();
    flushSync();
    assert.deepEqual([calls[0].id, calls[0].enabled], ['iw-r-nail', true]);

    // The store's refusal path, over the issues activation raises for Nail.
    const nail = recipes.find((recipe) => recipe.id === 'iw-r-nail');
    const { issues } = activation.canActivateRecipe(new Recipe(nail));
    const error = new RecipeActivationError(nail.name, issues);
    const localize = (key) => key;
    calls[0].options.onBlocked(
      localizeRecipeActivationError(error, localize),
      localizeRecipeActivationParts(error, localize)
    );
    flushSync();

    const flash = root.querySelector('[data-recipe-flash]');
    assert.equal(
      flash.querySelector('.fab-notice-detail').textContent.trim(),
      'Its iterative setup has 2 issues to fix before it can be enabled. The recipe’s Validation tab lists them.'
    );
    assert.ok(
      Boolean(
        document.querySelector(viewCase.expectSelector.replace('.fabricate-manager', 'body'))
      ),
      `the refused-enable frame's selector matched nothing: ${viewCase.expectSelector}`
    );
  });

  it('draws no iterative pill on a row of another mode', async () => {
    const root = await browser.mount({
      recipes: [makeRecipe({ id: 'r1' }), makeRecipe({ id: 'r2', enabled: false })],
    });
    assert.deepEqual(pillsOf(root, 'r1'), []);
    assert.deepEqual(
      pillsOf(root, 'r2').map((pill) => pill[0]),
      ['disabled']
    );
  });
});

// Issue 3046: an iterative system's library says how many recipes still need setup.
describe('RecipesBrowserView iterative setup notice (issue 3046)', () => {
  const NOTICE = '.manager-recipe-notice [data-iterative-setup-notice]';
  const DETAIL =
    'Recipes that came across in a mode switch kept their ingredients, tools, time and result sets. Counters, end rules and routes aren’t guessed, so a recipe can’t be crafted until you set it up.';
  const mountIterative = (props) =>
    browser.mount({ recipes: [makeRecipe({ id: 'r1' })], resolutionMode: 'iterative', ...props });

  it('counts the recipes in a warning notice, with one detail for every count', async () => {
    const many = await mountIterative({ iterativeSetupCount: 3 });
    const notice = many.querySelector(NOTICE);
    assert.ok(Boolean(notice), 'the notice is drawn');
    assert.equal(notice.dataset.noticeTone, 'warning');
    assert.ok(notice.querySelector('i').classList.contains('fa-flag'), 'it carries the flag glyph');
    assert.equal(
      notice.querySelector('.fab-notice-title').textContent.trim(),
      '3 recipes need iterative setup.'
    );
    assert.equal(notice.querySelector('.fab-notice-detail').textContent.trim(), DETAIL);
    assert.equal(notice.getAttribute('role'), 'status', 'it informs without interrupting');

    const one = await mountIterative({ iterativeSetupCount: 1 });
    const single = one.querySelector(NOTICE);
    assert.equal(
      single.querySelector('.fab-notice-title').textContent.trim(),
      '1 recipe needs iterative setup.'
    );
    assert.equal(single.querySelector('.fab-notice-detail').textContent.trim(), DETAIL);
  });

  it('is absent at zero and outside an iterative system', async () => {
    const zero = await mountIterative({ iterativeSetupCount: 0 });
    assert.ok(!zero.querySelector('[data-iterative-setup-notice]'), 'no notice at zero');
    assert.ok(Boolean(zero.querySelector('.manager-recipe-notice')), 'the slot itself stays');

    for (const resolutionMode of ['simple', 'routedByCheck', 'alchemy']) {
      const root = await mountIterative({ resolutionMode, iterativeSetupCount: 2 });
      assert.ok(
        !root.querySelector('[data-iterative-setup-notice]'),
        `no notice in a ${resolutionMode} system`
      );
    }
  });

  it('counts the system, not the rows a search leaves', async () => {
    // The store narrows `recipes` to the search; its count over the whole roster is the prop.
    const root = await mountIterative({
      recipes: [makeRecipe({ id: 'r1', name: 'Iron Ingot' })],
      recipeSearchTerm: 'ingot',
      iterativeSetupCount: 2,
    });
    assert.equal(
      root.querySelectorAll('.manager-recipe-row[data-recipe-id]').length,
      1,
      'one row is listed'
    );
    assert.equal(
      root.querySelector(`${NOTICE} .fab-notice-title`).textContent.trim(),
      '2 recipes need iterative setup.'
    );
  });

  it('sits in the slot after the flash and above the filter bar', async () => {
    const calls = [];
    const root = await mountIterative({
      recipes: [makeRecipe({ id: 'r1', enabled: false, incomplete: true })],
      iterativeSetupCount: 2,
      onToggleEnabled: (id, enabled, options) => {
        calls.push(options);
      },
    });
    root.querySelector('.fabricate-toggle').click();
    flushSync();
    calls[0].onBlocked('Refused', { title: 'Refused', detail: 'Because.' });
    flushSync();

    const slot = root.querySelector('.manager-recipe-notice');
    const children = [...slot.children];
    assert.equal(children.length, 2, 'the slot holds the flash and the setup notice');
    assert.deepEqual(
      ['data-recipe-flash', 'data-iterative-setup-notice'].map((name) =>
        children.findIndex((child) => child.hasAttribute(name))
      ),
      [0, 1],
      'the flash leads and the setup notice follows'
    );
    assert.ok(
      slot.nextElementSibling.matches('[data-recipe-toolbar]'),
      'the filter bar follows the slot'
    );
  });
});

// Issue 3046 moved the sort and filter-chip copy into `recipeBrowserLabels.js`; the view reads it.
describe('RecipesBrowserView sort and filter-chip labels (issue 3046)', () => {
  it('draws the setup notice in iterative alone, of every resolution mode', async () => {
    const drawn = [];
    for (const resolutionMode of RESOLUTION_MODES) {
      const root = await browser.mount({
        recipes: [makeRecipe({ id: 'r1' })],
        resolutionMode,
        iterativeSetupCount: 2,
      });
      if (root.querySelector('[data-iterative-setup-notice]')) drawn.push(resolutionMode);
      browser.remount();
    }
    assert.deepEqual(drawn, ['iterative']);
  });

  it('names each sort key, and an iterative page the store gave no count draws no notice', async () => {
    const root = await browser.mount({
      recipes: [makeRecipe({ id: 'r1' })],
      resolutionMode: 'iterative',
    });
    assert.deepEqual(selectOptionLabels(root, '[data-recipe-sort]'), [
      'Name',
      'Needs attention',
      'Check DC',
      'Ingredients',
      'Results',
    ]);
    assert.ok(!root.querySelector('[data-iterative-setup-notice]'), 'no prop, no notice');
  });

  it('labels the status, lock, category and search chips', async () => {
    const shared = createRecipeBrowserState();
    shared.statusFilter = 'off';
    shared.lockFilter = 'locked';
    shared.categoryFilter = 'general';
    const root = await browser.mount({
      recipes: [makeRecipe({ id: 'r1', enabled: false, locked: true })],
      recipeCategories: [{ name: 'general', count: 1 }],
      showRecipeCategories: true,
      selectedSystemId: 'sys-1',
      recipeSearchTerm: 'heal',
      browserState: shared,
    });
    const chip = (id) =>
      root.querySelector(`[data-recipe-filter-chip="${id}"] span`)?.textContent.trim();
    assert.equal(chip('status'), 'Status: off');
    assert.equal(chip('lock'), 'Lock: locked');
    assert.equal(
      chip('category'),
      'Category: FABRICATE.Common.General',
      'the harness localizer echoes the key'
    );
    assert.equal(chip('search'), 'Search: heal');
  });
});

// The count is quiet right-aligned METADATA and reports the page WINDOW. As a bordered
// mono chip reading "6 of 6" it looked like a control and never told the GM which page
// they were on.
describe('RecipesBrowserView result count', () => {
  it('reports the page window as a range, in plain muted text', async () => {
    const many = Array.from({ length: 12 }, (_, index) =>
      makeRecipe({ id: `r${index + 1}`, name: `Draught ${String(index + 1).padStart(2, '0')}` })
    );
    const root = await browser.mount({ recipes: many });

    const count = root.querySelector('[data-recipe-count]');
    assert.equal(count.textContent.trim(), '1–12 of 12');
    assert.equal(
      count.classList.contains('manager-chip'),
      false,
      'the count is not a chip to press'
    );

    choosePageSize(root, '', '10');
    assert.equal(root.querySelector('[data-recipe-count]').textContent.trim(), '1–10 of 12');

    root.querySelector('[data-pagination-next]').click();
    flushSync();
    assert.equal(
      root.querySelector('[data-recipe-count]').textContent.trim(),
      '11–12 of 12',
      'the count names the page the GM is actually looking at'
    );
  });
});

describe('RecipesBrowserView lock and enable controls', () => {
  it('never hides the lock or enable controls, and toggles the lock in both directions', async () => {
    const locks = [];
    const root = await browser.mount({
      recipes: [makeRecipe({ id: 'r1', locked: false }), makeRecipe({ id: 'r2', locked: true })],
      onToggleLocked: (id, locked) => locks.push([id, locked]),
    });

    for (const id of ['r1', 'r2']) {
      const row = root.querySelector(`[data-recipe-id="${id}"]`);
      const lock = row.querySelector('[data-recipe-lock]');
      assert.ok(lock, 'the lock control is present');
      // Its hint, not its name, is the tooltip (issue 2541): what a lock does, in both states.
      assert.equal(
        lock.getAttribute('data-tooltip-text'),
        'Locked recipes stay visible to players, but only a GM can craft them.'
      );
      assert.ok(!lock.hasAttribute('title'), 'and no native title stacks a second');
      assert.ok(row.querySelector('.fabricate-toggle'), 'the enable toggle is present');
      // Duplicate / Delete stay inspector-only (issue 643).
      assert.ok(
        row.querySelector('.manager-action-group') === null,
        'the row carries no action group'
      );
    }

    root.querySelector('[data-recipe-id="r1"] [data-recipe-lock]').click();
    root.querySelector('[data-recipe-id="r2"] [data-recipe-lock]').click();
    flushSync();

    assert.deepEqual(
      locks,
      [
        ['r1', true],
        ['r2', false],
      ],
      'lock toggles both ways'
    );
  });

  // The row's Edit pencil is restored (issue 643).
  it('renders a single Edit pencil per row that reports the recipe id', async () => {
    const edits = [];
    const root = await browser.mount({
      recipes: [
        makeRecipe({ id: 'r1', name: 'Acid Flask' }),
        makeRecipe({ id: 'r2', name: 'Bronze Ingot' }),
      ],
      onEditRecipe: (id) => edits.push(id),
    });

    for (const id of ['r1', 'r2']) {
      const editButton = root.querySelector(`[data-recipe-id="${id}"] [data-recipe-edit]`);
      assert.ok(editButton, 'the row carries its own Edit pencil');
      assert.ok(
        editButton.classList.contains('fabricate-icon-button'),
        'styled like the Books & Scrolls row edit'
      );
      assert.ok(
        editButton.querySelector('i.fa-pen'),
        'the Edit affordance is a pen, matching Books & Scrolls'
      );
    }

    root.querySelector('[data-recipe-id="r2"] [data-recipe-edit]').click();
    flushSync();
    assert.deepEqual(edits, ['r2'], 'clicking the pencil opens the editor for that row');
  });
});

describe('RecipesBrowserView column header (issue 643)', () => {
  it('labels the row columns once, above the whole list', async () => {
    const root = await browser.mount({
      recipes: GROUPED,
      recipeCategories: CATEGORIES,
      showRecipeCategories: true,
    });

    const head = root.querySelector('.manager-recipe-table-head');
    assert.ok(head, 'the list carries a column header');
    // One header for the whole list — NOT one per category group.
    assert.equal(root.querySelectorAll('.manager-recipe-table-head').length, 1);
    assert.match(head.textContent, /Recipe/);
    assert.match(head.textContent, /Requirements/);
    assert.match(head.textContent, /Check/);
    assert.match(head.textContent, /Status/);
    // The header is decorative chrome; the rows carry their own labels.
    assert.equal(head.getAttribute('aria-hidden'), 'true');
  });

  it('renders no column header when the library is empty', async () => {
    const root = await browser.mount({ recipes: [] });
    assert.ok(root.querySelector('.manager-recipe-table-head') === null);
  });
});

// Issue 884 — the row medallion is the recipe's own icon.
describe('RecipesBrowserView row medallion (issue 884)', () => {
  itResolvesTheRecipesOwnImage({
    harness: browser,
    mountProps: (imageOverrides) => ({ recipes: [makeRecipe({ id: 'r1', ...imageOverrides })] }),
    selectImg: (root) =>
      root.querySelector('[data-recipe-id="r1"] .fab-medallion-img').getAttribute('src'),
  });
});

// The filter / sort / group / paginate view-state is lifted to the manager root so it
// survives the edit round-trip (issue 643). The component reads and WRITES an external
// `browserState` object when one is bound; the round-trip itself is proven end-to-end in
// the mounted manager suite, but here we prove the seam: a bound object is mutated in
// place (so the root sees the change) and seeds the controls (so a restored object
// re-applies the GM's filters on remount).
describe('RecipesBrowserView lifted browser state', () => {
  it('writes control changes back into the bound browserState object', async () => {
    // A plain object is not a Svelte `$state` proxy.
    const shared = createRecipeBrowserState();
    const root = await browser.mount({
      recipes: [
        makeRecipe({ id: 'r1', name: 'On' }),
        makeRecipe({ id: 'r2', name: 'Off', enabled: false }),
      ],
      browserState: shared,
    });

    const off = root.querySelector('[data-recipe-status-option="off"] input');
    off.checked = true;
    off.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    flushSync();

    assert.equal(
      shared.statusFilter,
      'off',
      'the control write lands on the bound object, not local state'
    );

    const direction = root.querySelector('[data-recipe-sort-direction]');
    direction.click();
    flushSync();
    assert.equal(
      shared.sortDirection,
      'desc',
      'the sort direction write lands on the bound object too'
    );
  });

  it('seeds its controls from a restored browserState object on mount', async () => {
    const restored = createRecipeBrowserState();
    restored.statusFilter = 'off';
    restored.sortDirection = 'desc';
    const root = await browser.mount({
      recipes: [
        makeRecipe({ id: 'r1', name: 'On' }),
        makeRecipe({ id: 'r2', name: 'Off', enabled: false }),
      ],
      browserState: restored,
    });

    // The status filter the GM left is re-applied without any interaction.
    assert.deepEqual(rowIds(root), ['r2'], 'the restored status filter is applied on mount');
    assert.equal(
      root.querySelector('[data-recipe-sort-direction]').dataset.recipeSortDirection,
      'desc',
      'the restored sort direction is applied on mount'
    );
  });

  // Issue 806 — the editor round-trip. Opening an editor UNMOUNTS this browser and
  // returning REMOUNTS it. The system-change reset must fire on a genuine SYSTEM SWITCH
  // only, not on a remount with the system unchanged. The sentinel therefore lives on the
  // persisted `browserState` (`ui.systemId`), not in component-local `$state` that resets
  // to '' on every mount. These tests cross a real remount with a NON-EMPTY
  // `selectedSystemId` and mutate the view-state AFTER the first mount — if the sentinel
  // were still local (the reverted bug) the return would be misread as a switch and wipe
  // the page/category/collapse, so they FAIL on revert rather than passing vacuously.
  function alchemyHeavyLibrary() {
    // 15 alchemy + 5 smithing, so a page-2 (pageSize 10) alchemy filter is a real page.
    const rows = [];
    for (let i = 0; i < 15; i += 1) {
      rows.push(
        makeRecipe({
          id: `a${i}`,
          name: `Alch ${String(i + 1).padStart(2, '0')}`,
          category: 'alchemy',
        })
      );
    }
    for (let i = 0; i < 5; i += 1) {
      rows.push(
        makeRecipe({
          id: `s${i}`,
          name: `Smith ${String(i + 1).padStart(2, '0')}`,
          category: 'smithing',
        })
      );
    }
    return rows;
  }

  it('preserves page, category filter and collapse across an editor round-trip (same system)', async () => {
    const shared = createRecipeBrowserState();
    const recipes = alchemyHeavyLibrary();

    // First mount with a REAL system id.
    await browser.mount({
      recipes,
      recipeCategories: [
        { name: 'alchemy', count: 15 },
        { name: 'smithing', count: 5 },
      ],
      showRecipeCategories: true,
      selectedSystemId: 'sys-1',
      browserState: shared,
    });
    assert.equal(shared.systemId, 'sys-1', 'the first mount stamps the persisted system sentinel');

    // The GM narrows the library AFTER arriving: a non-default category, page 2.
    shared.categoryFilter = 'alchemy';
    shared.pageSize = 10;
    shared.pageIndex = 1;
    shared.collapsedCategories = new Set(['alchemy']);
    shared.sortKey = 'dc';

    // Open the editor (unmount) then return (remount) with the SAME state object and the
    // SAME system id.
    browser.remount();
    await browser.mount({
      recipes,
      recipeCategories: [
        { name: 'alchemy', count: 15 },
        { name: 'smithing', count: 5 },
      ],
      showRecipeCategories: true,
      selectedSystemId: 'sys-1',
      browserState: shared,
    });

    assert.equal(shared.categoryFilter, 'alchemy', 'the category filter survives the round-trip');
    assert.equal(shared.pageIndex, 1, 'the page survives the round-trip');
    assert.equal(
      shared.collapsedCategories.has('alchemy'),
      true,
      'the collapsed group survives the round-trip'
    );
    assert.equal(shared.sortKey, 'dc', 'the sort key is a preference and is untouched');
  });

  it('resets category, page and collapse on a genuine system switch, keeping sort/group', async () => {
    const shared = createRecipeBrowserState();
    const recipes = alchemyHeavyLibrary();

    await browser.mount({
      recipes,
      recipeCategories: [
        { name: 'alchemy', count: 15 },
        { name: 'smithing', count: 5 },
      ],
      showRecipeCategories: true,
      selectedSystemId: 'sys-1',
      browserState: shared,
    });

    // The default page size keeps the 20-row library on a single page.
    shared.categoryFilter = 'alchemy';
    shared.pageIndex = 1;
    shared.collapsedCategories = new Set(['alchemy']);
    shared.sortKey = 'dc';
    shared.groupByCategory = false;

    // Remount with a DIFFERENT system id: a real switch.
    browser.remount();
    await browser.mount({
      recipes,
      recipeCategories: [
        { name: 'alchemy', count: 15 },
        { name: 'smithing', count: 5 },
      ],
      showRecipeCategories: true,
      selectedSystemId: 'sys-2',
      browserState: shared,
    });

    assert.equal(
      shared.categoryFilter,
      'all',
      'a switch clears the vocabulary-scoped category filter'
    );
    assert.equal(shared.pageIndex, 0, 'a switch returns to the first page');
    assert.equal(shared.collapsedCategories.size, 0, 'a switch re-expands every group');
    assert.equal(shared.systemId, 'sys-2', 'the persisted sentinel advances to the new system');
    assert.equal(shared.sortKey, 'dc', 'sort key is a cross-system preference and is kept');
    assert.equal(
      shared.groupByCategory,
      false,
      'group-by-category is a cross-system preference and is kept'
    );
  });

  it('clamps a restored page that no longer exists to the last valid page', async () => {
    const shared = createRecipeBrowserState();
    const recipes = alchemyHeavyLibrary();

    await browser.mount({
      recipes,
      recipeCategories: [
        { name: 'alchemy', count: 15 },
        { name: 'smithing', count: 5 },
      ],
      showRecipeCategories: true,
      selectedSystemId: 'sys-1',
      browserState: shared,
    });

    // The GM was on page 2 (pageSize 10, 20 rows → two pages) when they opened the editor.
    shared.pageSize = 10;
    shared.pageIndex = 1;

    // While editing, rows were deleted so only 8 remain — page 2 no longer exists.
    browser.remount();
    await browser.mount({
      recipes: recipes.slice(0, 8),
      recipeCategories: [{ name: 'alchemy', count: 8 }],
      showRecipeCategories: true,
      selectedSystemId: 'sys-1',
      browserState: shared,
    });

    // The pager clamps to the last valid page rather than stranding an empty one.
    assert.equal(shared.pageIndex, 0, 'the out-of-range page clamps to the last valid page');
  });

  it('claims a blocked enable through the store seam and flashes it in-window, dismissibly', async () => {
    // The row asks the STORE to enable and hands it an `onBlocked` sink. Supplying
    // that sink is exactly what makes the store SUPPRESS its Foundry notification
    // (asserted against the real store in tests/stores/admin-store-recipe-lock.test.js),
    // so the GM never sees the same refusal twice. The component must therefore never
    // surface the error itself — it has no notification path at all.
    const calls = [];
    const root = await browser.mount({
      recipes: [makeRecipe({ id: 'r1', enabled: false, incomplete: true })],
      onToggleEnabled: (id, enabled, options) => calls.push({ id, enabled, options }),
    });

    assert.ok(root.querySelector('[data-recipe-flash]') === null, 'no flash before a refusal');

    root.querySelector('[data-recipe-id="r1"] .fabricate-toggle').click();
    flushSync();

    assert.equal(calls.length, 1);
    assert.deepEqual([calls[0].id, calls[0].enabled], ['r1', true]);
    assert.equal(
      typeof calls[0].options.onBlocked,
      'function',
      'the row hands the store a blocked-message sink — this is the suppression seam'
    );

    // The store refuses and pushes the localized reason back through the sink.
    calls[0].options.onBlocked('This recipe has no result groups.');
    flushSync();

    const flash = root.querySelector('[data-recipe-flash]');
    assert.ok(flash, 'the refusal renders in-window, not as a Foundry toast');
    assert.equal(flash.getAttribute('role'), 'alert');
    assert.match(flash.textContent, /This recipe has no result groups\./);

    // THE CAPTURE CASE'S OWN SELECTOR.
    const captureSelector = getCaseById(
      'manager-recipes-blocked-enable-flash'
    ).expectSelector.replace('.fabricate-manager ', '');
    assert.ok(
      Boolean(root.querySelector(captureSelector)),
      `the blocked-enable frame's selector matched nothing: ${captureSelector}`
    );

    // `<Notice dismissable>` stamps no per-caller hook on the control it draws.
    root.querySelector('[data-notice-dismiss]').click();
    flushSync();
    assert.ok(!root.querySelector('[data-recipe-flash]'), 'the flash is dismissible');

    // THE REFUSAL ARRIVES AS TWO PARTS WHEN THE STORE CAN BUILD THEM (issue 1515). An activation
    // error carries a recipe name and coded issues, so `adminStore` hands the sink a
    // `{ title, detail }` pair beside the one-line string and the notice draws the name in its
    // title and the reasons in its detail. Read from the primitive's OWN two elements rather than
    // from the strip's `textContent`, which cannot tell a split notice from an unsplit one.
    calls[0].options.onBlocked('Cannot enable recipe "Iron Sword": It has no result groups.', {
      title: 'Cannot enable recipe "Iron Sword"',
      detail: 'It has no result groups.',
    });
    flushSync();

    const split = root.querySelector('[data-recipe-flash]');
    assert.equal(
      split.querySelector('.fab-notice-title').textContent.trim(),
      'Cannot enable recipe "Iron Sword"',
      'the title names what happened, without the reasons trailing it'
    );
    assert.equal(
      split.querySelector('.fab-notice-detail').textContent.trim(),
      'It has no result groups.',
      'and the reasons are the detail line the specimen draws beneath it'
    );
  });

  it('keeps the keyboard inside the browser when the focused flash is dismissed', async () => {
    // Removing the focused dismiss control drops focus to <body>, where Foundry's Escape closes
    // every open window, so the dismissal must hand focus to the search field first.
    const calls = [];
    const root = await browser.mount({
      recipes: [makeRecipe({ id: 'r1', enabled: false, incomplete: true })],
      onToggleEnabled: (id, enabled, options) => {
        calls.push(options);
      },
    });
    root.querySelector(':scope [data-recipe-id="r1"] .fabricate-toggle').click();
    calls[0].onBlocked('This recipe has no result groups.');
    flushSync();

    const dismiss = root.querySelector(':scope [data-recipe-flash] [data-notice-dismiss]');
    dismiss.focus();
    assert.ok(document.activeElement === dismiss, 'pre-condition: the dismiss control holds focus');

    dismiss.click();
    flushSync();

    const search = root.querySelector(':scope [data-recipe-toolbar] input[type="search"]');
    assert.ok(Boolean(search), 'the search field is rendered');
    assert.ok(!root.querySelector(':scope [data-recipe-flash]'), 'the flash is gone');
    assert.ok(document.activeElement === search, 'and the keyboard is on the search field');
  });

  it('never reaches for a Foundry notification itself', async () => {
    const source = readFileSync(
      resolve(repoRoot, 'src/ui/svelte/apps/manager/RecipesBrowserView.svelte'),
      'utf8'
    );
    assert.equal(source.includes('ui.notifications'), false, 'no bare ui.notifications call');
    assert.equal(/\bnotify[?.]/.test(source), false, 'the refusal never bypasses the flash');
  });
});

// The library inspector against brief §3.3.
const INSPECTOR_COMPONENTS = [
  { id: 'cmp-herb', name: 'Mountain Herb', img: 'icons/herb.webp' },
  { id: 'cmp-potion', name: 'Healing Potion', img: 'icons/potion.webp' },
];
const INSPECTOR_ESSENCES = [{ id: 'fire', name: 'Fire', icon: 'fas fa-fire' }];

function makeAuthoredRecipe(overrides = {}) {
  return makeRecipe({
    ingredientSets: [
      {
        id: 'set-1',
        essences: { fire: 2 },
        ingredientGroups: [
          {
            id: 'grp-1',
            options: [
              { id: 'o1', quantity: 2, match: { type: 'component', componentId: 'cmp-herb' } },
              { id: 'o2', quantity: 1, match: { type: 'currency', unit: 'gp', amount: 25 } },
            ],
          },
        ],
      },
    ],
    resultGroups: [
      {
        id: 'g1',
        name: 'On success',
        results: [{ id: 'res-1', componentId: 'cmp-potion', quantity: 3 }],
      },
    ],
    ...overrides,
  });
}

describe('RecipeBrowserInspector (mounted)', () => {
  it('answers Ingredients / Results / Steps / Crafting check in the stat grid', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({
        id: 'r1',
        stepCount: 2,
        ingredientCount: 4,
        resultItemCount: 3,
        checkSummary: { kind: 'dc', dc: 17 },
      }),
      recipeCount: 1,
    });

    const stat = (id) =>
      root.querySelector(`[data-recipe-fact="${id}"] .manager-recipe-stat-value`);
    assert.equal(stat('ingredients').textContent, '4');
    assert.equal(stat('results').textContent, '3');
    assert.equal(stat('steps').textContent, '2');
    assert.equal(stat('check').textContent, 'DC 17', 'the store already projects the resolved DC');
    for (const [checkSummary, text] of [
      [{ kind: 'target', dc: 12 }, 'Target 12'],
      [{ kind: 'attribute', dc: null }, 'Character value'],
      [{ kind: 'dynamicTarget', dc: null }, 'Dynamic'],
      [{ kind: 'successes', dc: 2 }, '2 successes'],
      [{ kind: 'dynamicSuccesses', dc: null }, 'Dynamic'],
    ]) {
      await inspector.setProps({ selectedRecipe: makeRecipe({ id: 'r1', checkSummary }) });
      assert.equal(stat('check').textContent, text, 'issue 2005: no DC outside roll-high fixed');
    }
    assert.ok(
      root.querySelector('[data-recipe-fact="structure"]') === null,
      'Structure restated the row the GM just clicked and is gone'
    );
  });

  it('marks a recipe that produces nothing as a DANGER stat, not merely a zero', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({ id: 'r1', resultItemCount: 0, resultGroups: [] }),
      recipeCount: 1,
    });
    assert.ok(
      root
        .querySelector('[data-recipe-fact="results"] .manager-recipe-stat-value')
        .classList.contains('is-danger')
    );
  });

  // `Edit recipe` is the POINT of the inspector.
  it('renders the selected recipe with its image and its Duplicate / Edit / Delete ladder', async () => {
    let edited = 0;
    let duplicated = 0;
    let deleted = 0;
    const root = await inspector.mount({
      selectedRecipe: makeAuthoredRecipe({ id: 'r1' }),
      recipeCount: 1,
      showRecipeCategories: true,
      onEdit: () => {
        edited += 1;
      },
      onDuplicate: () => {
        duplicated += 1;
      },
      onDelete: () => {
        deleted += 1;
      },
    });

    assert.equal(root.querySelector('[data-medallion]').dataset.medallion, 'image');
    assert.ok(
      root.querySelector('[data-recipe-category]'),
      'the category is a hero chip, not a stat'
    );

    assert.deepEqual(
      [
        ...root.querySelectorAll('.manager-recipe-browser-inspector-actions [data-recipe-action]'),
      ].map((button) => button.dataset.recipeAction),
      ['duplicate', 'edit', 'delete'],
      'Duplicate (secondary), then Edit (primary), then Delete demoted below it'
    );

    root.querySelector('[data-recipe-action="edit"]').click();
    root.querySelector('[data-recipe-action="duplicate"]').click();
    root.querySelector('[data-recipe-action="delete"]').click();
    flushSync();
    assert.deepEqual([edited, duplicated, deleted], [1, 1, 1]);
  });

  // The inspector is ONE column on the panel background, not five nested boxes.
  it('renders its sections as micro-labels on the panel, not as nested cards', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeAuthoredRecipe({ id: 'r1' }),
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });

    assert.equal(
      root.querySelectorAll('.fabricate-card').length,
      0,
      'a panel inside a window does not also need five boxes'
    );
    // This proves only that the selector can match. The real pair is the liveness test in
    // `tests/retired-manager-classes.test.js`, which reds when `InspectorCard` stops writing
    // `fabricate-card`.
    const box = root.ownerDocument.createElement('div');
    box.innerHTML = '<section class="fabricate-card"></section>';
    assert.equal(
      box.querySelectorAll('.fabricate-card').length,
      1,
      'the selector can count a card'
    );
    assert.equal(
      root.textContent.includes('Recipe details'),
      false,
      'the invented heading over the stat grid is gone'
    );
    assert.deepEqual(
      [...root.querySelectorAll('.manager-recipe-browser-inspector-label')].map((label) =>
        label.textContent.trim()
      ),
      ['Selected recipe', 'Requires', 'Produces']
    );
  });

  // Exactly TWO chips on one line: what it is, and whether it is on. The third used to be
  // "Unlocked" — a pill for a NON-state, which forced the row to wrap — and the status chip
  // read "Active" while the row's switch inches away read "On".
  it('shows the category and an On/Off status dot, and no chip for the absence of a state', async () => {
    const on = await inspector.mount({
      selectedRecipe: makeRecipe({ id: 'r1', enabled: true, locked: false }),
      recipeCount: 1,
      showRecipeCategories: true,
    });

    assert.equal(
      on.querySelectorAll('.manager-chip-row > *').length,
      2,
      'category + status, one line'
    );
    const status = on.querySelector('.manager-chip.is-positive');
    assert.equal(
      status.textContent.trim(),
      'On',
      'the same state has the same name as the row switch'
    );
    assert.ok(status.querySelector('i.fa-circle'), 'the status pill leads with a dot');
    assert.equal(on.textContent.includes('Unlocked'), false, 'unlocked is not a state to chip');
    assert.equal(
      on.textContent.includes('Active'),
      false,
      'the state is named On, as the row names it'
    );
    inspector.remount();

    const off = await inspector.mount({
      selectedRecipe: makeRecipe({ id: 'r1', enabled: false, locked: true }),
      recipeCount: 1,
      showRecipeCategories: true,
    });
    assert.equal(off.querySelector('.manager-chip.is-subtle').textContent.trim(), 'Off');
    assert.ok(off.querySelector('.manager-chip.is-accent'), 'Locked IS a state and keeps its pill');
  });

  // The panel is the one surface with the room for the recipe's flavour text.
  it('shows the flavour text whole', async () => {
    const description = 'A classic arming sword. '.repeat(12).trim();
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({ id: 'r1', description }),
      recipeCount: 1,
    });
    assert.equal(
      root.querySelector('.manager-recipe-browser-inspector-flavour').textContent.trim(),
      description
    );
    assert.equal(root.textContent.includes('…'), false, 'nothing is truncated');
  });

  // The rows render `getRecipeCategoryLabel(...)`.
  it('labels the category through the same helper the rows use', async () => {
    const general = await inspector.mount({
      selectedRecipe: makeRecipe({ id: 'r1', category: 'general' }),
      recipeCount: 1,
      showRecipeCategories: true,
    });
    assert.equal(
      general.querySelector('[data-recipe-category]').textContent.trim(),
      'FABRICATE.Common.General',
      'the reserved category is localized, not printed raw'
    );
    inspector.remount();

    const custom = await inspector.mount({
      selectedRecipe: makeRecipe({ id: 'r1', category: 'Alchemy' }),
      recipeCount: 1,
      showRecipeCategories: true,
    });
    assert.equal(
      custom.querySelector('[data-recipe-category]').textContent.trim(),
      'Alchemy',
      'a custom category keeps the GM-authored name'
    );
  });

  it('falls back to the reserved label when the recipe carries no category', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({ id: 'r1', category: '' }),
      recipeCount: 1,
      showRecipeCategories: true,
    });
    assert.equal(
      root.querySelector('[data-recipe-category]').textContent.trim(),
      'FABRICATE.Common.General'
    );
  });

  it('lists what the recipe REQUIRES, each option as its own match type', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeAuthoredRecipe({ id: 'r1' }),
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
      essenceOptions: INSPECTOR_ESSENCES,
    });

    // The two options share ONE requirement.
    const group = root.querySelector('[data-recipe-requirement="anyOf"]');
    assert.ok(group, 'a two-option requirement renders as an any-one-of group');
    assert.ok(
      group.querySelector('.manager-recipe-flow-anyof-label'),
      'the group is led by an ANY ONE OF label'
    );
    const members = [...group.querySelectorAll('[data-recipe-requirement]')];
    assert.deepEqual(
      members.map((member) => member.dataset.recipeRequirement),
      ['component', 'currency'],
      'a currency cost is not a component; both are equal members of the group'
    );
    assert.match(members[0].textContent, /Mountain Herb/);
    assert.match(members[0].querySelector('.manager-recipe-flow-qty').textContent, /×2/);
    assert.match(members[1].textContent, /25 gp/);
    // No member is inset or promoted — the group frame carries the "alternatives" signal.
    assert.ok(root.querySelector('.is-alternative') === null);

    // The per-SET essence is an AND requirement: a flat entry, not a group member.
    const essence = root.querySelector(
      '.manager-recipe-flow-list > [data-recipe-requirement="essence"]'
    );
    assert.ok(essence, 'the set essence is a flat requirement outside the any-one-of group');
    assert.match(essence.textContent, /Fire/);
  });

  it('lists what the recipe PRODUCES, with a success-toned group pill and a mono quantity', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeAuthoredRecipe({ id: 'r1' }),
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });

    const rows = [...root.querySelectorAll('[data-recipe-produces]')];
    assert.equal(rows.length, 1);
    assert.equal(rows[0].dataset.recipeProduces, 'success');
    assert.match(rows[0].textContent, /Healing Potion/);
    // The pill carries the GM-AUTHORED group name.
    const pill = rows[0].querySelector('.manager-recipe-flow-group');
    assert.equal(pill.textContent.trim(), 'On success');
    assert.ok(pill.classList.contains('is-success'));
    assert.match(rows[0].querySelector('.manager-recipe-flow-qty').textContent, /×3/);
    assert.ok(root.querySelector('[data-recipe-produces-empty]') === null);
  });

  // Issue 1773: a reward row names itself from the rosters the inspector is handed, with its
  // kind's glyph, never a raw recipe or unit id under a cube.
  it('names a currency and a knowledge reward by their own rosters and glyphs', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeAuthoredRecipe({
        id: 'r1',
        resultGroups: [
          {
            id: 'g1',
            name: 'On success',
            results: [
              {
                id: 'coin',
                kind: 'currency',
                unit: 'gp',
                quantity: 1,
                quantityFormula: '2d6',
                label: 'Guild bounty',
              },
              { id: 'purse', kind: 'currency', unit: 'gp', quantity: 4 },
              { id: 'lore', kind: 'knowledge', recipeId: 'r-sword', quantity: 1 },
            ],
          },
        ],
      }),
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
      recipeOptions: [{ id: 'r-sword', name: 'Forge Longsword' }],
      currencyUnits: [{ id: 'gp', label: 'Gold', abbreviation: 'gp' }],
    });

    const rows = [...root.querySelectorAll('[data-recipe-produces]')].map((row) => [
      row.dataset.recipeProducesKind,
      row.querySelector(':scope .manager-recipe-flow-icon i')?.className ?? '',
      row.querySelector('.manager-recipe-flow-name').textContent.trim(),
      row.querySelector('.manager-recipe-flow-qty').textContent.trim(),
    ]);
    assert.deepEqual(rows, [
      ['currency', 'fa-solid fa-coins', 'Guild bounty', '2d6 gp'],
      ['currency', 'fa-solid fa-coins', 'FABRICATE.App.Crafting.Io.CurrencyReward', '4 gp'],
      [
        'knowledge',
        'fa-solid fa-book-open',
        'Forge Longsword',
        'FABRICATE.App.Crafting.Io.RecipeKnowledge',
      ],
    ]);
  });

  it('names a currency requirement by its denomination label, never the generated unit id', async () => {
    const recipe = makeAuthoredRecipe({
      id: 'r1',
      ingredientSets: [
        {
          id: 'set-1',
          ingredientGroups: [
            {
              id: 'g1',
              options: [
                {
                  id: 'o1',
                  quantity: 1,
                  match: { type: 'currency', unit: 'kB45g8G7uUeiLATc', amount: 8 },
                },
              ],
            },
          ],
        },
      ],
    });
    const root = await inspector.mount({
      selectedRecipe: recipe,
      recipeCount: 1,
      currencyUnits: [{ id: 'kB45g8G7uUeiLATc', label: 'Handfuls' }],
    });
    const name = root.querySelector(
      ':scope [data-recipe-requirement="currency"] .manager-recipe-flow-name'
    );
    assert.equal(name.textContent.trim(), '8 Handfuls');
    inspector.remount();

    // a unit gone from the currency config keeps its raw id
    const orphan = await inspector.mount({
      selectedRecipe: recipe,
      recipeCount: 1,
      currencyUnits: [],
    });
    assert.equal(
      orphan
        .querySelector(':scope [data-recipe-requirement="currency"] .manager-recipe-flow-name')
        .textContent.trim(),
      '8 kB45g8G7uUeiLATc'
    );
  });

  it('says outright that a recipe with no results makes nothing on a successful craft', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({ id: 'r1', resultGroups: [], resultItemCount: 0 }),
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });

    const empty = root.querySelector('[data-recipe-produces-empty]');
    assert.ok(empty, 'the GM is told, not left with a blank card');
    assert.match(empty.textContent, /a successful craft makes nothing/);
  });

  // The reserved alchemy-Simple failure group is what a FAILED craft makes. Filtering it out
  // of Produces (as this used to) made an alchemy recipe's failure output INVISIBLE in the one
  // surface whose job is to say what a recipe makes. It is shown, in danger, and the
  // successful-craft-makes-nothing warning still fires — because it is still true.
  it("shows the reserved role: 'failure' group in danger, and still says a success makes nothing", async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({
        id: 'r1',
        resultItemCount: 1,
        resultGroups: [
          {
            id: 'g-fail',
            name: 'On a failed check',
            role: 'failure',
            results: [{ id: 'x', componentId: 'cmp-potion', quantity: 1 }],
          },
        ],
      }),
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });

    const rows = [...root.querySelectorAll('[data-recipe-produces]')];
    assert.equal(rows.length, 1, 'the failure output is not deleted from the panel');
    assert.equal(rows[0].dataset.recipeProduces, 'failure');
    assert.ok(rows[0].classList.contains('is-failure'), 'a failure output rings in danger');
    assert.ok(
      rows[0].querySelector('.manager-recipe-flow-group.is-failure'),
      'and its group pill does too'
    );
    assert.ok(
      root.querySelector('[data-recipe-produces-empty]'),
      'a recipe whose only group is the failure group still makes nothing on a success'
    );
  });

  it("says a locked, incomplete, disabled recipe can't be enabled", async () => {
    const root = await inspector.mount({
      // `enableBlocked` is the projection field the pill now reads (issue 1010).
      selectedRecipe: makeRecipe({
        id: 'r1',
        enabled: false,
        locked: true,
        incomplete: true,
        enableBlocked: true,
      }),
      recipeCount: 1,
    });

    assert.ok(root.querySelector('.manager-chip.is-accent'), 'the locked state shows');
    assert.equal(root.querySelector('.manager-chip.is-danger').textContent.trim(), "Can't enable");
  });

  it('routes an empty, component-less system to Components rather than to a dead form', async () => {
    let addComponents = 0;
    const root = await inspector.mount({
      selectedRecipe: null,
      recipeCount: 0,
      componentCount: 0,
      onAddComponents: () => {
        addComponents += 1;
      },
    });

    assert.match(root.textContent, /Set up recipes/);
    root.querySelector('.fabricate-button.is-primary').click();
    flushSync();
    assert.equal(addComponents, 1);
  });

  it('prompts for a selection when recipes exist but none is selected', async () => {
    const root = await inspector.mount({ selectedRecipe: null, recipeCount: 3 });
    assert.match(root.textContent, /Select a recipe/);
    assert.ok(root.querySelector('[data-recipe-inspector]') === null);
  });

  // Routed-by-ingredients pairing (issue 643): set-1 (Herb route) requires Mountain Herb
  // and routes to grp-1 (produces Healing Potion); set-2 (Potion route) requires Healing
  // Potion and routes to grp-2 (produces Mountain Herb) — so a route's requirement and its
  // produce name each other's component, making the filtered lists unambiguous.
  function makeRoutedByIngredientsRecipe(overrides = {}) {
    return makeRecipe({
      id: 'r-routed',
      resultItemCount: 2,
      resultGroupCount: 2,
      checkSummary: { kind: 'ingredients', dc: null },
      ingredientSets: [
        {
          id: 'set-1',
          name: 'Herb route',
          resultGroupId: 'grp-1',
          ingredientGroups: [
            {
              id: 'ig1',
              options: [
                { id: 'o1', quantity: 2, match: { type: 'component', componentId: 'cmp-herb' } },
              ],
            },
          ],
        },
        {
          id: 'set-2',
          name: 'Potion route',
          resultGroupId: 'grp-2',
          ingredientGroups: [
            {
              id: 'ig2',
              options: [
                { id: 'o2', quantity: 1, match: { type: 'component', componentId: 'cmp-potion' } },
              ],
            },
          ],
        },
      ],
      resultGroups: [
        {
          id: 'grp-1',
          name: 'Result Group 1',
          results: [{ id: 'x1', componentId: 'cmp-potion', quantity: 3 }],
        },
        {
          id: 'grp-2',
          name: 'Result Group 2',
          results: [{ id: 'x2', componentId: 'cmp-herb', quantity: 1 }],
        },
      ],
      ...overrides,
    });
  }

  const ROUTE_SET = '[data-recipe-route="ingredient-set"]';

  it('routed by ingredients: one ingredient-set dropdown filters both lists and drops the group pill', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRoutedByIngredientsRecipe(),
      resolutionMode: 'routedByIngredients',
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });

    assert.ok(root.querySelector(ROUTE_SET), 'the ingredient-set dropdown renders');
    // The lower result-set dropdown was removed — the single set dropdown drives both lists.
    assert.ok(
      root.querySelector('[data-recipe-route="result-set"]') === null,
      'no redundant result-set dropdown'
    );
    assert.equal(assertSelectHasResolvedName(root, ROUTE_SET), 'Select ingredient set');
    assert.equal(root.querySelector(ROUTE_SET).getAttribute('data-select-size'), 'inline');
    assert.ok(
      openSelectPanel(root, ROUTE_SET).classList.contains('fabricate-select-popover-ticked'),
      'the routes are cousins, so the list keeps its tick column'
    );
    assert.deepEqual(selectOptionLabels(root, ROUTE_SET), ['Herb route', 'Potion route']);
    assert.equal(selectTriggerText(root, ROUTE_SET), 'Herb route', 'defaults to the first set');

    const requires = root.querySelector('.manager-recipe-flow-list');
    assert.match(requires.textContent, /Mountain Herb/, 'Requires shows set-1 requirement');
    assert.doesNotMatch(requires.textContent, /Healing Potion/, 'and only that set');

    const produceRows = [...root.querySelectorAll('[data-recipe-produces]')];
    assert.equal(produceRows.length, 1, 'only the routed result group is produced');
    assert.match(produceRows[0].textContent, /Healing Potion/, 'grp-1 produces the potion');
    assert.ok(
      root.querySelector('.manager-recipe-flow-group') === null,
      'no Result Group pill in the produces list'
    );
  });

  it('routed by ingredients: choosing an ingredient set re-filters both the Requires and Produces lists', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRoutedByIngredientsRecipe(),
      resolutionMode: 'routedByIngredients',
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });

    chooseSelectOption(root, ROUTE_SET, 'set-2');
    assert.equal(selectTriggerText(root, ROUTE_SET), 'Potion route');

    const requires = root.querySelector('.manager-recipe-flow-list');
    assert.match(requires.textContent, /Healing Potion/, 'Requires now shows set-2');
    assert.doesNotMatch(requires.textContent, /Mountain Herb/);
    const produceRows = [...root.querySelectorAll('[data-recipe-produces]')];
    assert.equal(produceRows.length, 1);
    assert.match(
      produceRows[0].textContent,
      /Mountain Herb/,
      'set-2 routes to grp-2, which produces the herb'
    );
  });

  it('non-routed modes keep the flat lists and the group pill, with no dropdowns', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRoutedByIngredientsRecipe(),
      resolutionMode: 'simple',
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });

    assert.ok(
      root.querySelector('[data-recipe-route]') === null,
      'no routing dropdowns outside routed-by-ingredients'
    );
    // Both groups' produces are listed, each keeping its group pill.
    const produceRows = [...root.querySelectorAll('[data-recipe-produces]')];
    assert.equal(produceRows.length, 2);
    assert.ok(
      root.querySelector('.manager-recipe-flow-group'),
      'the group pill stays outside routed-by-ingredients'
    );
  });

  it('progressive: shows per-component DC (not a group pill or quantity) and keeps ordered repeats', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({
        id: 'r-prog',
        checkSummary: { kind: 'progressive', dc: null },
        resultItemCount: 3,
        resultGroupCount: 1,
        resultGroups: [
          {
            id: 'g1',
            name: 'Result Group 1',
            results: [
              { id: 'a', componentId: 'cmp-herb', quantity: 1 },
              { id: 'b', componentId: 'cmp-potion', quantity: 1 },
              // The SAME component again, later in the order — it must appear twice.
              { id: 'c', componentId: 'cmp-herb', quantity: 1 },
            ],
          },
        ],
      }),
      resolutionMode: 'progressive',
      recipeCount: 1,
      componentOptions: [
        { id: 'cmp-herb', name: 'Mountain Herb', img: 'icons/herb.webp', difficulty: 8 },
        { id: 'cmp-potion', name: 'Healing Potion', img: 'icons/potion.webp', difficulty: 14 },
      ],
    });

    const rows = [...root.querySelectorAll('[data-recipe-produces]')];
    assert.equal(rows.length, 3, 'a repeated component appears once per ordered entry');
    // No redundant "Result Group 1" pill, and no "×1" quantity implying a bulk output.
    assert.ok(
      root.querySelector('.manager-recipe-flow-group.is-success') === null,
      'no group pill in progressive'
    );
    assert.ok(
      root.querySelector('.manager-recipe-flow-qty') === null,
      'no quantity in progressive'
    );

    // Each row shows the component's DC, in authoring order (8, 14, 8 — the herb twice).
    const dcs = [...root.querySelectorAll('[data-recipe-produces-dc]')].map((el) =>
      el.textContent.trim()
    );
    assert.deepEqual(dcs, ['DC 8', 'DC 14', 'DC 8']);
  });

  it('progressive: an unset component difficulty reads as "No difficulty", not "DC "', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({
        id: 'r-prog2',
        checkSummary: { kind: 'progressive', dc: null },
        resultItemCount: 1,
        resultGroupCount: 1,
        resultGroups: [
          {
            id: 'g1',
            name: 'Result Group 1',
            results: [{ id: 'a', componentId: 'cmp-herb', quantity: 1 }],
          },
        ],
      }),
      resolutionMode: 'progressive',
      recipeCount: 1,
      componentOptions: [{ id: 'cmp-herb', name: 'Mountain Herb', img: 'icons/herb.webp' }],
    });

    assert.equal(
      root.querySelector('[data-recipe-produces-dc]').textContent.trim(),
      'No difficulty'
    );
  });

  it('routed by check: full-width collapsible outcome-tier sections named by tier, collapsed by default', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({
        id: 'r-check',
        checkSummary: { kind: 'dc', dc: 12 },
        resultItemCount: 3,
        resultGroupCount: 2,
        resultGroups: [
          {
            id: 'g1',
            name: 'Result Group 1',
            checkOutcomeIds: ['t-std'],
            results: [
              { id: 'a', componentId: 'cmp-herb', quantity: 1 },
              { id: 'b', componentId: 'cmp-potion', quantity: 2 },
            ],
          },
          {
            id: 'g2',
            name: 'Result Group 2',
            checkOutcomeIds: ['t-master'],
            results: [{ id: 'c', componentId: 'cmp-potion', quantity: 1 }],
          },
        ],
      }),
      resolutionMode: 'routedByCheck',
      outcomeTiers: [
        { id: 't-std', name: 'Standard' },
        { id: 't-master', name: 'Masterwork' },
      ],
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });

    const tiers = [...root.querySelectorAll('[data-recipe-produces-group]')];
    assert.equal(tiers.length, 2, 'two outcome-tier sections');
    const heads = tiers.map((t) => t.querySelector('.manager-recipe-produces-tier-head'));
    assert.ok(heads.every(Boolean), 'each section has a full-width header button');

    // Named by the OUTCOME TIER (from checkOutcomeIds), not "Result Group N".
    assert.deepEqual(
      heads.map((h) => h.querySelector('.manager-recipe-produces-tier-name').textContent.trim()),
      ['Standard', 'Masterwork']
    );

    // Collapsed by default: no produce rows are rendered until a tier is expanded.
    assert.ok(root.querySelector('[data-recipe-produces]') === null, 'sections start collapsed');
    assert.equal(heads[0].getAttribute('aria-expanded'), 'false');

    // Expanding a tier reveals its rows (no per-row pill); other tiers stay collapsed.
    heads[0].click();
    flushSync();
    assert.equal(heads[0].getAttribute('aria-expanded'), 'true');
    assert.equal(
      tiers[0].querySelectorAll('[data-recipe-produces]').length,
      2,
      'the tier reveals its two items'
    );
    assert.equal(
      tiers[1].querySelectorAll('[data-recipe-produces]').length,
      0,
      'other tiers remain collapsed'
    );
    assert.ok(
      tiers[0].querySelector('[data-recipe-produces] .manager-recipe-flow-group') === null,
      'no per-row group pill inside an expanded tier'
    );
    assert.match(
      tiers[0].textContent,
      /×2/,
      'quantities still show (routed-by-check is not progressive)'
    );
  });

  it('multi-step: paginates one step at a time with its own Requires/Produces and an (x/y) hint', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({
        id: 'r-multi',
        stepCount: 2,
        steps: [
          {
            id: 's1',
            name: 'Prepare',
            ingredientSets: [
              {
                id: 'set1',
                ingredientGroups: [
                  {
                    id: 'ig1',
                    options: [
                      {
                        id: 'o1',
                        quantity: 2,
                        match: { type: 'component', componentId: 'cmp-herb' },
                      },
                    ],
                  },
                ],
              },
            ],
            resultGroups: [
              {
                id: 'g1',
                name: 'Base',
                results: [{ id: 'r1', componentId: 'cmp-potion', quantity: 1 }],
              },
            ],
          },
          {
            id: 's2',
            name: 'Finish',
            ingredientSets: [
              {
                id: 'set2',
                ingredientGroups: [
                  {
                    id: 'ig2',
                    options: [
                      {
                        id: 'o2',
                        quantity: 1,
                        match: { type: 'component', componentId: 'cmp-potion' },
                      },
                    ],
                  },
                ],
              },
            ],
            resultGroups: [
              {
                id: 'g2',
                name: 'Final',
                results: [{ id: 'r2', componentId: 'cmp-herb', quantity: 3 }],
              },
            ],
          },
        ],
      }),
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });

    // A pager with the step name and an (x / y) hint; only the FIRST step is shown.
    const pager = root.querySelector('[data-recipe-step-pager]');
    assert.ok(pager, 'the multi-step pager renders');
    assert.equal(root.querySelector('[data-recipe-step-name]').textContent.trim(), 'Prepare');
    assert.equal(root.querySelector('[data-recipe-step-count]').textContent.trim(), '1 / 2');
    assert.match(root.textContent, /Mountain Herb/, 'step 1 requires the herb');
    assert.doesNotMatch(
      root.querySelector('.manager-recipe-flow-list').textContent,
      /Healing Potion.*Healing Potion/s,
      'only step 1 content is shown, not both steps flattened'
    );

    // Prev is disabled on the first step; Next advances to step 2.
    assert.equal(root.querySelector('[data-recipe-step-prev]').disabled, true);
    root.querySelector('[data-recipe-step-next]').click();
    flushSync();

    assert.equal(root.querySelector('[data-recipe-step-name]').textContent.trim(), 'Finish');
    assert.equal(root.querySelector('[data-recipe-step-count]').textContent.trim(), '2 / 2');
    assert.equal(
      root.querySelector('[data-recipe-step-next]').disabled,
      true,
      'Next is disabled on the last step'
    );
    // Step 2 requires the potion and produces the herb (×3).
    const produces = [...root.querySelectorAll('[data-recipe-produces]')];
    assert.equal(produces.length, 1);
    assert.match(produces[0].textContent, /Mountain Herb/);
    assert.match(produces[0].textContent, /×3/);
  });

  it('multi-step: an empty INTERMEDIATE step reads as neutral progress, the terminal one as a gap', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({
        id: 'r-empty-intermediate',
        steps: [
          {
            id: 's1',
            name: 'Fold',
            ingredientSets: [
              {
                id: 'set1',
                ingredientGroups: [
                  {
                    id: 'ig1',
                    options: [
                      {
                        id: 'o1',
                        quantity: 2,
                        match: { type: 'component', componentId: 'cmp-herb' },
                      },
                    ],
                  },
                ],
              },
            ],
            resultGroups: [{ id: 'g1', name: 'Nothing yet', results: [] }],
          },
          {
            id: 's2',
            name: 'Finish',
            ingredientSets: [
              {
                id: 'set2',
                ingredientGroups: [
                  {
                    id: 'ig2',
                    options: [
                      {
                        id: 'o2',
                        quantity: 1,
                        match: { type: 'component', componentId: 'cmp-herb' },
                      },
                    ],
                  },
                ],
              },
            ],
            resultGroups: [{ id: 'g2', name: 'Final', results: [] }],
          },
        ],
      }),
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });

    const intermediate = root.querySelector('[data-recipe-produces-empty]');
    assert.ok(intermediate, 'the GM is told what the step is for');
    assert.match(intermediate.textContent, /only advances the craft/);
    assert.ok(
      intermediate.classList.contains('manager-muted'),
      'the neutral note reuses the muted copy class'
    );
    assert.ok(
      !intermediate.classList.contains('manager-recipe-flow-empty'),
      'an intermediate step is not a gap, so it carries no danger panel'
    );
    assert.ok(!intermediate.querySelector('i'), 'and no alarm icon');

    root.querySelector('[data-recipe-step-next]').click();
    flushSync();

    const terminal = root.querySelector('[data-recipe-produces-empty]');
    assert.ok(terminal, 'the terminal step still warns');
    assert.match(terminal.textContent, /a successful craft makes nothing/);
    assert.ok(
      terminal.classList.contains('manager-recipe-flow-empty'),
      'the terminal-step panel keeps its danger tone'
    );
    assert.ok(Boolean(terminal.querySelector('i')), 'and its alarm icon');
  });

  it('multi-step: a step with NO result group at all keeps the danger note, not the neutral one', async () => {
    // `stepMissingResultGroup` is unchanged by issue 1907: only a step that DECLARES a group may
    // award nothing. A shell step reading "it only advances the craft" would hide a real gap.
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({
        id: 'r-shell-step',
        steps: [
          {
            id: 's1',
            name: 'Fold',
            ingredientSets: [
              {
                id: 'set1',
                ingredientGroups: [
                  {
                    id: 'ig1',
                    options: [
                      {
                        id: 'o1',
                        quantity: 2,
                        match: { type: 'component', componentId: 'cmp-herb' },
                      },
                    ],
                  },
                ],
              },
            ],
            resultGroups: [],
          },
          {
            id: 's2',
            name: 'Finish',
            ingredientSets: [
              {
                id: 'set2',
                ingredientGroups: [
                  {
                    id: 'ig2',
                    options: [
                      {
                        id: 'o2',
                        quantity: 1,
                        match: { type: 'component', componentId: 'cmp-herb' },
                      },
                    ],
                  },
                ],
              },
            ],
            resultGroups: [
              {
                id: 'g2',
                name: 'Final',
                results: [{ id: 'r2', componentId: 'cmp-potion', quantity: 1 }],
              },
            ],
          },
        ],
      }),
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });

    const empty = root.querySelector('[data-recipe-produces-empty]');
    assert.ok(empty, 'the missing group is still reported');
    assert.ok(
      empty.classList.contains('manager-recipe-flow-empty'),
      'a step with no result group is a gap, so it keeps the danger panel'
    );
    assert.ok(Boolean(empty.querySelector('i')), 'and its alarm icon');
    assert.match(empty.textContent, /a successful craft makes nothing/);
  });

  it('iterative: Chain Link step 1 has no result set and reads neutral, unlike in another mode', async () => {
    const content = buildLabContent();
    seedIterativeState(content, 'populated');
    seedIterativeRecipes(content, [], 'chain');
    const chain = content.recipes.find((entry) => entry.id === 'iw-r-chain');
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({ id: chain.id, name: chain.name, steps: chain.steps }),
      resolutionMode: 'iterative',
      recipeCount: 1,
    });

    const waived = root.querySelector('[data-recipe-produces-empty]');
    assert.match(waived.textContent, /only advances the craft/);
    assert.ok(waived.classList.contains('manager-muted'), 'a waived step carries the neutral note');
    // What `manager-recipes-iterative-chain-step-empty` reads, bar Playwright's `:has-text`.
    assert.equal(root.querySelector('[data-recipe-step-name]').textContent.trim(), 'Heat the rod');
    assert.ok(!root.querySelector('.manager-recipe-flow-empty'), 'and no danger panel');

    await inspector.setProps({ resolutionMode: 'routedByCheck' });
    const required = root.querySelector('[data-recipe-produces-empty]');
    assert.match(required.textContent, /a successful craft makes nothing/);
    assert.ok(
      required.classList.contains('manager-recipe-flow-empty'),
      'outside iterative the step still needs a set, so it keeps the danger note'
    );
  });

  it('alchemy: two outcome sections — Success and Failure — never "Result Group N"', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({
        id: 'r-alc',
        resultItemCount: 2,
        resultGroupCount: 2,
        resultGroups: [
          {
            id: 'g-succ',
            name: 'Result Group 1',
            results: [{ id: 'a', componentId: 'cmp-potion', quantity: 1 }],
          },
          {
            id: 'g-fail',
            name: 'Result Group 2',
            role: 'failure',
            results: [{ id: 'b', componentId: 'cmp-herb', quantity: 1 }],
          },
        ],
      }),
      resolutionMode: 'alchemy',
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });

    const sections = [...root.querySelectorAll('[data-recipe-produces-outcome]')];
    assert.deepEqual(
      sections.map((s) => s.dataset.recipeProducesOutcome),
      ['success', 'failure']
    );
    const heads = sections.map((s) => s.querySelector('.manager-recipe-produces-outcome-head'));
    assert.deepEqual(
      heads.map((h) => h.textContent.trim()),
      ['Success', 'Failure']
    );
    assert.ok(heads[0].classList.contains('is-success'));
    assert.ok(heads[1].classList.contains('is-failure'));
    assert.match(
      sections[0].textContent,
      /Healing Potion/,
      'success section shows the success item'
    );
    assert.match(
      sections[1].textContent,
      /Mountain Herb/,
      'failure section shows the failure item'
    );
    assert.doesNotMatch(
      root.querySelector('.manager-recipe-flow-list').textContent,
      /Result Group/,
      'no anonymous "Result Group N" text in alchemy produces'
    );
  });

  it('simple with check: Success + Failure sections, Failure reads "No results" when the reserved group is empty', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({
        id: 'r-simple',
        checkSummary: { kind: 'dc', dc: 16 },
        resultGroups: [
          {
            id: 'g-succ',
            name: 'Result Group 1',
            results: [{ id: 'a', componentId: 'cmp-potion', quantity: 1 }],
          },
        ],
      }),
      resolutionMode: 'simple',
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });

    const sections = [...root.querySelectorAll('[data-recipe-produces-outcome]')];
    assert.deepEqual(
      sections.map((s) => s.dataset.recipeProducesOutcome),
      ['success', 'failure']
    );
    assert.match(sections[0].textContent, /Healing Potion/, 'success shows the produced item');
    assert.ok(
      root.querySelector('[data-recipe-outcome-empty="failure"]'),
      'failure shows a No-results state'
    );
    assert.match(sections[1].textContent, /No results/);
  });

  it('simple WITHOUT a check keeps the plain single-group produces (no Success/Failure split)', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({
        id: 'r-simple-nocheck',
        checkSummary: { kind: 'none', dc: null },
        resultGroups: [
          { id: 'g1', results: [{ id: 'a', componentId: 'cmp-potion', quantity: 1 }] },
        ],
      }),
      resolutionMode: 'simple',
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });
    assert.ok(
      root.querySelector('[data-recipe-produces-outcome]') === null,
      'no outcome sections without a check'
    );
    assert.match(root.querySelector('.manager-recipe-flow-list').textContent, /Healing Potion/);
  });

  // Issue 1773: a choice group is one Produces entry holding its alternatives, captioned with how
  // many it awards and who chooses.
  it('draws a result choice group as a box of its alternatives, captioned by its cell', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({
        id: 'r-choice',
        resultGroups: [
          {
            id: 'g1',
            results: [
              {
                id: 'c1',
                chooser: 'rolled',
                awardStrategy: 'upTo',
                awardCount: 2,
                alternatives: [
                  { id: 'a', componentId: 'cmp-herb', quantity: 2 },
                  { id: 'b', componentId: 'cmp-potion', quantity: 1 },
                ],
              },
            ],
          },
        ],
      }),
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });
    const box = root.querySelector('[data-recipe-produces-choice="success"]');
    assert.ok(box, 'the group is one box');
    assert.equal(
      box.querySelector('.manager-recipe-flow-anyof-label').textContent.trim(),
      'Up to 2 of · Rolled'
    );
    assert.deepEqual(
      [...box.querySelectorAll('[data-recipe-produces]')].map(
        (row) => row.querySelector('.manager-recipe-flow-name').textContent
      ),
      ['Mountain Herb', 'Healing Potion']
    );
  });

  it('draws a failed check’s choice group and each of its alternatives in the failure tone', async () => {
    const root = await inspector.mount({
      selectedRecipe: makeRecipe({
        id: 'r-ruin',
        resultGroups: [
          { id: 'ok', results: [{ id: 'r', componentId: 'cmp-potion', quantity: 1 }] },
          {
            id: 'ruin',
            role: 'failure',
            results: [
              {
                id: 'c1',
                alternatives: [
                  { id: 'a', componentId: 'cmp-herb', quantity: 1 },
                  { id: 'b', componentId: 'cmp-potion', quantity: 1 },
                ],
              },
            ],
          },
        ],
      }),
      recipeCount: 1,
      componentOptions: INSPECTOR_COMPONENTS,
    });
    const box = root.querySelector('[data-recipe-produces-choice="failure"]');
    assert.ok(box, 'the failed check’s group is one failure box');
    assert.deepEqual(
      [...box.querySelectorAll('[data-recipe-produces]')].map((row) =>
        row.getAttribute('data-recipe-produces')
      ),
      ['failure', 'failure']
    );
  });

  // Issue 884 — the hero medallion is the recipe's own icon.
  itResolvesTheRecipesOwnImage({
    harness: inspector,
    mountProps: (imageOverrides) => ({
      selectedRecipe: makeRecipe({ id: 'r1', ...imageOverrides }),
      recipeCount: 1,
    }),
    selectImg: (root) =>
      root
        .querySelector('.manager-recipe-browser-inspector-hero .fab-medallion-img')
        .getAttribute('src'),
  });
});
