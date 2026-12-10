// ratchet-exempt(file-size): the `toolAlternatives` allowlist entry and its draft case pin the same projection as their neighbours, through this file's counting recipe manager
/** The GM browser projection modules extracted from `adminStore.js`. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { Recipe } from '../../src/models/Recipe.js';
import { evaluateIterativeReadiness } from '../../src/systems/iterative/iterativeReadiness.js';
import {
  iterativeRecipeIssues,
  iterativeRecipeStatus,
} from '../../src/ui/model/iterativeRecipeIssues.js';
import {
  DERIVED_RECIPE_PROJECTION_FIELDS,
  buildRecipeList,
  withoutDerivedRecipeProjectionFields,
} from '../../src/ui/svelte/stores/adminRecipeRowProjection.js';
import {
  buildItemCards,
  hydrateItemCards,
  itemCardSignature,
} from '../../src/ui/svelte/stores/adminComponentRowProjection.js';
import {
  buildSelectedSystemViewData,
  enrichRecipeItemLibrary,
} from '../../src/ui/svelte/stores/adminSystemInspectorProjection.js';
import {
  createIterativeStatusContext,
  defineIterativeStatus,
} from '../../src/ui/svelte/stores/recipeIterativeStatus.js';
import { countingCandidates } from '../helpers/scale/scaleCounters.js';
import { seededRollClass, withRoll } from '../helpers/seededRoll.js';
import { recipeItemDefinitionsContaining } from '../../src/utils/recipeItemMembership.js';

// --- Pinned allowlists ------------------------------------------------------

const SELECTED_SYSTEM_FIELDS = [
  'alchemy',
  'availableScriptMacros',
  'categories',
  'categoryIcons',
  'componentCategories',
  'componentCategoryIcons',
  'componentTagOptions',
  'craftingCheck',
  'description',
  'enabled',
  'essenceDefinitions',
  'features',
  'gatheringCraftingCheck',
  // Travel & Realms PARTICIPATION, and nothing else: the realm library, the reveal
  // mode and the modifier visibility are world scope, so a `realms` array here would be a second
  // and always-empty source of truth for whoever reached for it.
  'gatheringRealmSettings',
  'id',
  'itemTags',
  'managedItemOptions',
  // NO `modifiers` and NO `characterPrerequisites`: both libraries are world scope, so
  // projecting either here would be a second and always-empty source of truth, exactly as the realm
  // and currency notes above describe.
  'name',
  'recipeItemDefinitions',
  'recipeVisibility',
  'requirements',
  'resolutionMode',
  'salvageCraftingCheck',
  'salvageResolutionMode',
  'sceneOptions',
  'showEssences',
  'showRecipeVisibilityKnowledgeOptions',
  'showRecipeVisibilityPlayerNote',
  'showTags',
  'teaserConfig',
  'toolBreakage',
  'tools',
  'visibilityMode',
];

const RECIPE_ROW_FIELDS = [
  'access',
  'accessSummary',
  'allowPlayerResultReorder',
  'category',
  'checkSummary',
  'checkTierId',
  'complex',
  'craftingModifier',
  'description',
  'enableBlocked',
  'enabled',
  'explicitStepCount',
  'id',
  'img',
  'incomplete',
  'ingredientCount',
  'ingredients',
  'ingredientSets',
  'isSimple',
  'locked',
  'minSuccessOutcomeId',
  'name',
  'outcomeRouting',
  'recipeItemId',
  'recipeItemIds',
  'recipeItemName',
  'recipeItemSourceUuid',
  'requirementsPreview',
  'resultGroupCount',
  'resultGroups',
  'resultItemCount',
  'resultSelection',
  'stepCount',
  'steps',
  'structureKey',
  'structureLabel',
  'timeRequirement',
  'toolAlternatives',
  'toolCount',
  'toolIds',
  'tools',
  'visibility',
  'visibilitySummary',
];

// The keys `buildItemCards` DERIVES. The card also spreads the stored component, so the
// full key set varies with the fixture and only the derived half can be pinned exactly.
const ITEM_CARD_DERIVED_FIELDS = [
  'description',
  'essences',
  'hasDescription',
  'hasRegisteredItemUuid',
  'img',
  'registeredItemUuidDisplay',
  'salvageSummary',
  'showEssences',
  'showTags',
  'sourceMissing',
  'sourceOrigin',
  'sourceOriginLabel',
  'startRulesSummary',
  'tags',
];

const RECIPE_ITEM_DEFINITION_FIELDS = [
  'caps',
  'derivedType',
  'description',
  'enabled',
  'id',
  'img',
  'learnedByCount',
  'linkMissing',
  'originItemUuid',
  'recipeIds',
  'recipes',
  'resolvedImg',
  'resolvedName',
];

// The selection triple + the two derivations every activity check carries.
// Nested inside the allowlist above, so an exact top-level set cannot see them.
const CHECK_MODIFIER_SELECTION_FIELDS = [
  'defaultModifierIds',
  'defaultModifierPolicy',
  'maxModifierPicks',
  'modifierFormulaInertCause',
];

function sortedKeys(value) {
  return Object.keys(value || {}).sort((a, b) => a.localeCompare(b));
}

// --- Fixtures ---------------------------------------------------------------

function makeRecipe(overrides = {}) {
  const recipe = {
    id: 'r-1',
    name: 'Iron Ingot',
    description: '  padded  ',
    img: 'ingot.png',
    category: 'Smithing',
    enabled: true,
    locked: false,
    allowPlayerResultReorder: true,
    recipeItemId: '',
    visibility: { restricted: true, allowedUserIds: ['u-1', 'u-2'] },
    ingredientSets: [
      {
        id: 'set-1',
        name: 'Ore',
        ingredientGroups: [
          { id: 'g-1', options: [{ componentId: 'c-1' }, { componentId: 'c-2' }] },
        ],
        toolIds: ['t-set'],
      },
    ],
    resultGroups: [{ id: 'rg-1', name: 'Out', results: [{ componentId: 'c-out' }] }],
    steps: [],
    toolIds: ['t-recipe'],
    ...overrides,
  };
  return {
    ...recipe,
    isSimpleRecipe: () => overrides.simple !== false,
    validate: () => ({ valid: overrides.valid !== false }),
    validateStructure: () => ({ valid: overrides.structureValid !== false }),
    toJSON: () => ({
      id: recipe.id,
      name: recipe.name,
      craftingSystemId: 'sys-1',
      steps: recipe.steps,
      ingredientSets: recipe.ingredientSets,
      resultGroups: recipe.resultGroups,
      resultSelection: overrides.resultSelection ?? null,
      outcomeRouting: overrides.outcomeRouting ?? null,
      checkTierId: overrides.checkTierId ?? null,
      minSuccessOutcomeId: null,
      craftingModifier: overrides.craftingModifier ?? null,
      timeRequirement: overrides.timeRequirement ?? null,
      complex: false,
      toolIds: recipe.toolIds,
      ...(recipe.toolAlternatives && { toolAlternatives: recipe.toolAlternatives }),
      visibility: recipe.visibility,
      access: { characterIds: ['char-1'], playerIds: ['p-1', 'p-2'] },
      ...(recipe.iterative && { iterative: recipe.iterative }),
    }),
  };
}

function makeSystem(overrides = {}) {
  return {
    id: 'sys-1',
    name: 'Forge',
    description: 'A forge',
    enabled: true,
    resolutionMode: 'routedByCheck',
    visibilityMode: 'knowledge',
    features: { essences: true, salvage: true, gathering: true },
    categories: ['Smithing'],
    componentCategories: ['ore'],
    categoryIcons: { Smithing: 'fas fa-hammer' },
    componentCategoryIcons: { ore: 'fas fa-gem' },
    itemTags: ['raw'],
    components: [],
    tools: [
      { id: 'tool-1', name: 'Anvil', sourceUuid: 'Item.anvil', fallbackItemIds: ['Item.alt'] },
    ],
    characterPrerequisites: [],
    requirements: { time: { enabled: true }, currency: { enabled: false, units: [] } },
    craftingCheck: {
      enabled: true,
      mode: 'tiered',
      outcomes: ['hit', 'miss'],
      rollFormula: '1d20',
      maxModifierPicks: 2,
      defaultModifierPolicy: 'playerPicks',
      defaultModifierIds: ['mod-1'],
      routed: { rollFormula: '1d20', dc: 15, tiers: [{ id: 'tier-hard', dc: 18 }] },
      simple: { rollFormula: '1d20', dc: 12 },
      progressive: { rollFormula: '1d20', checkBreakage: { enabled: true } },
      consumption: { consumeIngredientsOnFail: false, breakToolsOnFail: true },
    },
    toolBreakage: { authority: 'checkDriven' },
    salvageResolutionMode: 'routed',
    salvageCraftingCheck: { enabled: true, simple: { rollFormula: '1d20' } },
    gatheringCraftingCheck: { enabled: false },
    alchemy: null,
    recipeVisibility: { listMode: 'knowledge' },
    recipeItemDefinitions: [
      {
        id: 'book-1',
        name: 'Tome',
        originItemUuid: '',
        img: 'tome.png',
        description: 'A tome',
        enabled: true,
        recipeIds: ['r-1'],
        caps: { maxUses: 2 },
      },
    ],
    teaserConfig: { enabled: false, discoveryMode: 'threshold', fragments: [] },
    ...overrides,
  };
}

const COMPONENTS = [
  {
    id: 'c-1',
    name: 'Iron Ore',
    img: '',
    description: 'Raw ore',
    category: 'ore',
    tags: ['raw'],
    essences: { earth: 2 },
    salvage: {
      enabled: true,
      ingredientQuantity: 3,
      toolIds: ['t-1'],
      resultGroups: [{ id: 'g' }],
    },
  },
  {
    id: 'c-2',
    name: 'Coal',
    img: 'coal.png',
    description: '',
    category: 'ore',
    tags: [],
    essences: {},
  },
];

const ESSENCE_BY_ID = new Map([['earth', { id: 'earth', name: 'Earth', icon: 'fas fa-mountain' }]]);

function makeRecipeManager(recipes, blockedIds = []) {
  return {
    getRecipes: () => recipes,
    canActivateRecipe: (recipe) => ({ valid: !blockedIds.includes(recipe.id) }),
  };
}

function makeItemsManager(components) {
  return {
    getItems: (_systemId, searchTerm) =>
      searchTerm
        ? components.filter((c) => c.name.toLowerCase().includes(String(searchTerm).toLowerCase()))
        : components,
  };
}

// --- Tests ------------------------------------------------------------------

describe('adminRecipeRowProjection: the incomplete chip follows the resolution mode', () => {
  // A shell with no ingredient set whose result carries a formula Foundry cannot roll.
  const { Roll } = seededRollClass();
  const staleShell = () =>
    new Recipe({
      id: 'r-stale',
      name: 'Stale',
      craftingSystemId: 'sys-1',
      ingredientSets: [],
      resultGroups: [
        {
          id: 'rg',
          results: [{ id: 'res', componentId: 'c-1', quantity: 1, quantityFormula: 'max(, 2)' }],
        },
      ],
    });
  const chip = async (resolutionMode) => {
    const previousGame = globalThis.game;
    // ratchet-exempt(lint): restored in the finally below.
    Object.assign(globalThis, { game: { settings: { get: () => undefined } } });
    try {
      return await withRoll(Roll, () => {
        const system = makeSystem({ resolutionMode });
        return buildRecipeList(null, makeRecipeManager([staleShell()]), system, '').recipes[0]
          .incomplete;
      });
    } finally {
      // ratchet-exempt(lint): restores the prior global.
      globalThis.game = previousGame;
    }
  };

  it('reads a progressive shell with a stale formula as incomplete, since the formula is dropped', async () => {
    assert.equal(await chip('progressive'), true);
  });

  it('reads the same shell as structurally broken, not incomplete, under another mode', async () => {
    assert.equal(await chip('routedByCheck'), false);
  });
});

describe('adminRecipeRowProjection: a step before the last may have no result set in iterative', () => {
  const { Roll } = seededRollClass();
  /** Two steps, each with one ingredient set; step 1 has no result set. */
  const chainJson = (
    lastGroups = [{ id: 'g', results: [{ id: 'r', componentId: 'c-1', quantity: 1 }] }]
  ) => ({
    id: 'r-chain',
    name: 'Chain Link',
    craftingSystemId: 'sys-1',
    enabled: true,
    steps: [
      {
        id: 's1',
        name: 'Heat',
        ingredientSets: [{ id: 'is1', ingredients: [] }],
        resultGroups: [],
      },
      {
        id: 's2',
        name: 'Close',
        ingredientSets: [{ id: 'is2', ingredients: [] }],
        resultGroups: lastGroups,
      },
    ],
  });
  const chip = (recipe, resolutionMode) =>
    withRoll(
      Roll,
      () =>
        buildRecipeList(null, makeRecipeManager([recipe]), makeSystem({ resolutionMode }), '')
          .recipes[0].incomplete
    );

  for (const [label, build] of [
    ['model path', (json) => Recipe.fromJSON(json)],
    ['count-only path', (json) => ({ ...json, toJSON: () => json })],
  ]) {
    it(`${label}: Chain Link is complete in iterative, incomplete elsewhere`, async () => {
      assert.equal(await chip(build(chainJson()), 'iterative'), false);
      assert.equal(await chip(build(chainJson()), 'routedByCheck'), true);
    });

    it(`${label}: an iterative last step with no result set is still incomplete`, async () => {
      assert.equal(await chip(build(chainJson([])), 'iterative'), true);
    });
  }
});

describe('adminRecipeRowProjection.buildRecipeList (direct, no store)', () => {
  it('projects rows carrying exactly the pinned allowlist of fields', () => {
    const recipes = [makeRecipe()];
    const result = buildRecipeList(null, makeRecipeManager(recipes), makeSystem(), '');

    assert.equal(result.recipes.length, 1);
    assert.deepEqual(sortedKeys(result.recipes[0]), RECIPE_ROW_FIELDS);
  });

  it('names a counting check pill by its successes needed, never its DC or a missing formula', () => {
    const recipes = [
      makeRecipe({ id: 'r-tier', checkTierId: 'tier-hard' }),
      makeRecipe({ id: 'r-unset', checkTierId: 'tier-unset' }),
      makeRecipe({ id: 'r-default' }),
    ];
    const pills = (routed) => {
      const system = makeSystem();
      Object.assign(system.craftingCheck.routed, routed);
      return buildRecipeList(null, makeRecipeManager(recipes), system, '').recipes.map(
        (row) => row.checkSummary
      );
    };
    const counting = {
      rollFormula: '',
      evaluation: { product: 'count', direction: 'under', pool: { required: 2 } },
      tiers: [
        { id: 'tier-hard', dc: 18, successes: 4 },
        { id: 'tier-unset', dc: 30, successes: null },
      ],
    };
    // An unset tier falls back to the pool's count, as the engine's `countRequired` does.
    assert.deepEqual(pills(counting), [
      { kind: 'successes', dc: 4 },
      { kind: 'successes', dc: 2 },
      { kind: 'successes', dc: 2 },
    ]);
    assert.deepEqual(pills({ ...counting, dcMode: 'dynamic' })[0], {
      kind: 'dynamicSuccesses',
      dc: null,
    });
  });

  it('names a roll-under Target and a character value in the check pill, never a DC', () => {
    const recipes = [
      makeRecipe({ id: 'r-tier', checkTierId: 'tier-hard' }),
      makeRecipe({ id: 'r-default' }),
    ];
    const pills = (evaluation) => {
      const system = makeSystem();
      system.craftingCheck.routed.evaluation = evaluation;
      return buildRecipeList(null, makeRecipeManager(recipes), system, '').recipes.map(
        (row) => row.checkSummary
      );
    };
    assert.deepEqual(pills({ product: 'sum', direction: 'under', target: { source: 'fixed' } }), [
      { kind: 'target', dc: 18 },
      { kind: 'target', dc: 15 },
    ]);
    for (const direction of ['over', 'under']) {
      const attribute = {
        product: 'sum',
        direction,
        target: { source: 'attribute', expression: '@a' },
      };
      assert.deepEqual(
        pills(attribute),
        [
          { kind: 'attribute', dc: null },
          { kind: 'attribute', dc: null },
        ],
        `${direction}: a character value sorts with the number-less rows`
      );
    }
    assert.deepEqual(pills({ product: 'sum', direction: 'over' })[0], { kind: 'dc', dc: 18 });

    const dynamic = (evaluation) => {
      const system = makeSystem();
      Object.assign(system.craftingCheck.routed, { evaluation, dcMode: 'dynamic' });
      return buildRecipeList(null, makeRecipeManager(recipes), system, '').recipes[0].checkSummary;
    };
    assert.deepEqual(dynamic({ product: 'sum', direction: 'under', target: { source: 'fixed' } }), {
      kind: 'dynamicTarget',
      dc: null,
    });
    assert.deepEqual(dynamic({ product: 'sum', direction: 'over' }), { kind: 'dynamic', dc: null });
  });

  it('reads every row of an iterative system as Per action, with or without a usable routed check', () => {
    const kinds = (system) =>
      buildRecipeList(
        null,
        makeRecipeManager([makeRecipe({ id: 'r-a' }), makeRecipe({ id: 'r-b' })]),
        system,
        ''
      ).recipes.map((row) => row.checkSummary);
    const perAction = [
      { kind: 'perAction', dc: null },
      { kind: 'perAction', dc: null },
    ];
    const routed = makeSystem({ resolutionMode: 'iterative' });
    assert.ok(
      String(routed.craftingCheck.routed.rollFormula).trim(),
      'the fixture check is usable'
    );
    assert.deepEqual(kinds(routed), perAction, 'a usable routed check');
    const bare = makeSystem({ resolutionMode: 'iterative' });
    Object.assign(bare.craftingCheck.routed, { rollFormula: '' });
    Object.assign(bare.craftingCheck.simple, { rollFormula: '' });
    assert.deepEqual(kinds(bare), perAction, 'no usable check');
    const off = makeSystem({ resolutionMode: 'alchemy', alchemy: { checkMode: 'none' } });
    assert.deepEqual(
      kinds(off)[0],
      { kind: 'checkOff', dc: null },
      'alchemy check off is unchanged'
    );
  });

  it('derives the structure, counts, check pill and membership a row cannot compute', () => {
    const recipes = [
      makeRecipe({ id: 'r-ok', checkTierId: 'tier-hard' }),
      makeRecipe({ id: 'r-blocked', name: 'Broken', valid: false, structureValid: false }),
    ];
    const system = makeSystem();
    system.recipeItemDefinitions[0].recipeIds = ['r-ok'];
    const result = buildRecipeList(null, makeRecipeManager(recipes, ['r-blocked']), system, '');
    const [ok, blocked] = result.recipes;

    assert.deepEqual(ok.checkSummary, { kind: 'dc', dc: 18 }, 'the row resolves its tier DC');
    assert.equal(ok.structureKey, 'simple');
    assert.equal(ok.ingredientCount, 2);
    assert.equal(ok.toolCount, 1, 'a simple recipe counts only its ingredient-set tools');
    assert.equal(ok.resultItemCount, 1);
    assert.equal(ok.visibilitySummary, 'Restricted (2)');
    assert.deepEqual(ok.accessSummary, { characterCount: 1, playerCount: 2 });
    assert.deepEqual(ok.recipeItemIds, ['book-1'], 'membership resolves through the book');
    assert.equal(ok.recipeItemName, 'Tome');
    assert.equal(ok.enableBlocked, false);

    assert.equal(blocked.enableBlocked, true, 'activation refusal is projected');
    assert.equal(
      blocked.incomplete,
      false,
      'a structurally broken recipe is un-enableable WITHOUT being incomplete — the two are different facts'
    );
    assert.deepEqual(blocked.recipeItemIds, [], 'a non-member book contributes nothing');
  });

  it('filters by search term while counting categories over the unfiltered library', () => {
    const recipes = [
      makeRecipe({ id: 'r-1', name: 'Iron Ingot' }),
      makeRecipe({ id: 'r-2', name: 'Steel Bar', category: 'Alloying' }),
    ];
    const result = buildRecipeList(null, makeRecipeManager(recipes), makeSystem(), 'steel');

    assert.deepEqual(
      result.recipes.map((row) => row.id),
      ['r-2']
    );
    assert.deepEqual(
      result.recipeCategories.map((entry) => entry.name).sort((a, b) => a.localeCompare(b)),
      ['Alloying', 'Smithing'],
      'the category rail counts every recipe, not the filtered page'
    );
  });

  it('returns the empty shape with no selected system', () => {
    assert.deepEqual(buildRecipeList(null, makeRecipeManager([]), null, ''), {
      recipes: [],
      rosterRecipes: [],
      recipeRoster: [],
      recipeCategories: [],
      recipeTagPlaceholderCounts: {},
      showVisibilitySummary: false,
      iterativeSetupCount: 0,
    });
  });

  // The two recipe cohorts. `recipes` is the search-filtered COHORT the GM library
  // lists.

  it('returns the unfiltered projected cohort alongside the filtered rows', () => {
    const recipes = [makeRecipe({ id: 'r-1' }), makeRecipe({ id: 'r-2', name: 'Steel Bar' })];
    const manager = makeRecipeManager(recipes);

    const unsearched = buildRecipeList(null, manager, makeSystem(), '');
    assert.equal(
      unsearched.rosterRecipes,
      unsearched.recipes,
      'with no term the two are the SAME array, not a copy, so the no-search cost is unchanged'
    );

    const searched = buildRecipeList(null, manager, makeSystem(), 'steel');
    assert.deepEqual(
      searched.recipes.map((row) => row.id),
      ['r-2'],
      'the browser rows stay filtered'
    );
    assert.deepEqual(
      searched.rosterRecipes.map((row) => row.id),
      ['r-1', 'r-2'],
      'the roster cohort is unfiltered and in roster order'
    );
    // Its published table: the same roster, cut to what resolves a taught recipe.
    assert.deepEqual(
      searched.recipeRoster.map(({ id, name }) => [id, name]),
      searched.rosterRecipes.map(({ id, name }) => [id, name])
    );
    assert.deepEqual(Object.keys(searched.recipeRoster[0]), ['id', 'name', 'img']);
  });

  it('selects the filtered rows positionally, so two recipes sharing an id both survive', () => {
    // An id-keyed selection would collapse these into one row referenced twice, changing the length
    // and the identities the browser renders.
    const recipes = [
      makeRecipe({ id: 'r-dup', name: 'Iron Ingot' }),
      makeRecipe({ id: 'r-dup', name: 'Iron Rivet' }),
    ];
    const result = buildRecipeList(null, makeRecipeManager(recipes), makeSystem(), 'iron');

    assert.equal(result.recipes.length, 2, 'both matching rows are kept');
    assert.notEqual(result.recipes[0], result.recipes[1], 'and they are distinct row objects');
    assert.deepEqual(
      result.recipes.map((row) => row.name),
      ['Iron Ingot', 'Iron Rivet']
    );
  });

  it('keeps the search predicate over the recipe MODELS, not the trimmed projected rows', () => {
    // `makeRecipe`'s description is `' padded '` and `_createRecipeRow` TRIMS it, so a term
    // carrying significant surrounding whitespace matches the model and not the row.
    const result = buildRecipeList(
      null,
      makeRecipeManager([makeRecipe()]),
      makeSystem(),
      ' padded '
    );

    assert.equal(
      result.recipes[0]?.description,
      'padded',
      'control: the ROW description is trimmed'
    );
    assert.deepEqual(
      result.recipes.map((row) => row.id),
      ['r-1'],
      'the term still selects the row, because the predicate reads the untrimmed model'
    );
  });

  it('keeps recipeTagPlaceholderCounts over the FILTERED cohort', () => {
    // The deliberately-filtered half, pinned against an over-correction.
    const tagged = makeRecipe({
      id: 'r-tag',
      name: 'Herbal Brew',
      ingredientSets: [
        {
          id: 'set-tag',
          ingredientGroups: [
            {
              id: 'g-tag',
              options: [{ componentId: 'c-1', match: { type: 'tags', tags: ['herb'] } }],
            },
          ],
        },
      ],
    });
    const manager = makeRecipeManager([tagged, makeRecipe({ id: 'r-2', name: 'Steel Bar' })]);

    assert.deepEqual(
      buildRecipeList(null, manager, makeSystem(), '').recipeTagPlaceholderCounts,
      { herb: 1 },
      'control: the placeholder is counted with no search active'
    );
    assert.deepEqual(
      buildRecipeList(null, manager, makeSystem(), 'steel').recipeTagPlaceholderCounts,
      {},
      'a tag referenced only by a non-matching recipe still contributes nothing'
    );
  });

  it('keeps showVisibilitySummary identical with and without a search term', () => {
    const system = makeSystem({ recipeVisibility: { listMode: 'player' } });
    const manager = makeRecipeManager([makeRecipe()]);

    assert.equal(buildRecipeList(null, manager, system, '').showVisibilitySummary, true);
    assert.equal(
      buildRecipeList(null, manager, system, 'zzz-no-match').showVisibilitySummary,
      true
    );
  });
});

/**
 * The two-tier row. The claim is narrow and mechanical: the fields
 * `recipeBrowserModel` reads to filter, sort, count and paginate are computed for EVERY row in the
 * cohort, and everything else is computed only for the rows something actually reads.
 */
describe('adminRecipeRowProjection: summary tier vs detail tier', () => {
  /** A recipe manager whose expensive seams count their calls. */
  function makeCountingRecipeManager(recipes, blockedIds = []) {
    const calls = { canActivateRecipe: 0, toJSON: 0, getRecipes: 0, previewSets: 0 };
    const instrumented = recipes.map((recipe) => ({
      ...recipe,
      // The ALLOCATION-heavy half of the detail tier, counted where it actually happens.
      ingredientSets: countingCandidates(
        recipe.ingredientSets,
        {
          bump: () => {
            calls.previewSets += 1;
          },
        },
        'previewSets'
      ),
      toJSON: () => {
        calls.toJSON += 1;
        return recipe.toJSON();
      },
    }));
    return {
      calls,
      recipes: instrumented,
      manager: {
        getRecipes: () => {
          calls.getRecipes += 1;
          return instrumented;
        },
        canActivateRecipe: (recipe) => {
          calls.canActivateRecipe += 1;
          return { valid: !blockedIds.includes(recipe.id) };
        },
      },
    };
  }

  function makeCohort(size) {
    return Array.from({ length: size }, (_, index) =>
      makeRecipe({ id: `r-${index}`, name: `Recipe ${String(index).padStart(3, '0')}` })
    );
  }

  it('projects the whole cohort cheaply: no toJSON and no activation check per row', () => {
    const { calls, manager } = makeCountingRecipeManager(makeCohort(50));
    const result = buildRecipeList(null, manager, makeSystem(), '');

    assert.equal(result.recipes.length, 50, 'the whole cohort is projected');
    assert.equal(calls.toJSON, 0, 'no row body is cloned to build the cohort');
    assert.equal(calls.canActivateRecipe, 0, 'no row runs the activation gate to build the cohort');
    assert.equal(
      calls.previewSets,
      0,
      'and no requirements-preview object graph is built — the sort keys are folded ' +
        'arithmetically over the same sets rather than derived from the preview'
    );
  });

  it('POSITIVE CONTROL: reading a detail field is what performs the work', () => {
    const { calls, manager } = makeCountingRecipeManager(makeCohort(50));
    const rows = buildRecipeList(null, manager, makeSystem(), '').recipes;

    // Exactly the page a default browser open renders.
    for (const row of rows.slice(0, 25)) void row.requirementsPreview;
    assert.equal(calls.toJSON, 25, 'the counters CAN go up — one clone per row read');
    assert.equal(
      calls.previewSets,
      25,
      'including the preview builder — one ingredient set MAPPED per row read. What this ' +
        'counter observes is `map` specifically, which is precisely what separates the ' +
        "preview from the summary tier's `for...of` fold over the same array. So a red here " +
        'means one of two things, and they are not the same thing: the preview went eager ' +
        'again (the regression this guards), or the preview kept its behaviour and stopped ' +
        'using `map`, which blinds the instrument. In the second case re-point the counter ' +
        'at the new iteration — do not relax the assertion, which is how the separation ' +
        'stops being measured at all.'
    );

    for (const row of rows.slice(0, 25)) void row.enableBlocked;
    assert.equal(calls.canActivateRecipe, 25, 'and one activation check per row read');
  });

  const ITERATIVE = Object.freeze({
    counters: [{ counterId: 'heat', start: 0, visible: true }],
    step: { actions: { mode: 'all', actionIds: [] }, success: [] },
  });
  const iterativeCohort = (size) =>
    makeCohort(size).map((recipe, index) =>
      index % 2 === 0 ? makeRecipe({ id: recipe.id, iterative: ITERATIVE }) : recipe
    );

  it('adds `iterative` to an iterative row alone, and only as a detail field', () => {
    const { calls, manager } = makeCountingRecipeManager(iterativeCohort(4));
    const rows = buildRecipeList(null, manager, makeSystem(), '').recipes;

    assert.deepEqual(sortedKeys(rows[1]), RECIPE_ROW_FIELDS, 'a non-iterative row keeps its keys');
    assert.deepEqual(
      sortedKeys(rows[0]),
      [...RECIPE_ROW_FIELDS, 'iterative'].sort((a, b) => a.localeCompare(b))
    );
    assert.equal(calls.toJSON, 0, 'listing the keys clones no row body');
    assert.deepEqual(rows[0].iterative, ITERATIVE, 'the draft carries the instances and the step');
    assert.equal(calls.toJSON, 1, 'reading it is one detail clone');
    assert.equal(JSON.parse(JSON.stringify(rows[1])).iterative, undefined);
  });

  it('projects an iterative cohort with no toJSON until a detail field is read', () => {
    const { calls, manager } = makeCountingRecipeManager(iterativeCohort(50));
    const rows = buildRecipeList(null, manager, makeSystem(), '').recipes;

    assert.equal(rows.length, 50);
    assert.equal(calls.toJSON, 0, 'no iterative row is cloned to build the cohort');
    void rows[0].steps;
    assert.equal(calls.toJSON, 1);
  });

  it('memoizes each tier per row, so a second read costs nothing', () => {
    const { calls, manager } = makeCountingRecipeManager(makeCohort(3));
    const [row] = buildRecipeList(null, manager, makeSystem(), '').recipes;

    void row.steps;
    void row.requirementsPreview;
    void row.visibility;
    void row.enableBlocked;
    void row.enableBlocked;

    assert.equal(calls.toJSON, 1, 'the detail bundle is produced once for the row');
    assert.equal(calls.canActivateRecipe, 1, 'so is the activation verdict');
  });

  it('carries every SORT KEY in the summary tier, so a cohort sort is not a cohort hydrate', () => {
    const { calls, manager } = makeCountingRecipeManager(makeCohort(20));
    const rows = buildRecipeList(null, manager, makeSystem(), '').recipes;

    // The four sort keys the recipe library offers besides `name`, plus the row's I/O
    // readout, read over the WHOLE filtered cohort before pagination.
    for (const row of rows) {
      assert.equal(typeof row.ingredientCount, 'number');
      assert.equal(typeof row.resultItemCount, 'number');
      assert.equal(typeof row.resultGroupCount, 'number');
      assert.equal(typeof row.checkSummary.dc, 'number');
      assert.equal(typeof row.category, 'string');
      assert.equal(typeof row.enabled, 'boolean');
      assert.equal(typeof row.locked, 'boolean');
    }
    assert.equal(calls.toJSON, 0, 'reading every sort key materialised no detail');
    assert.equal(calls.canActivateRecipe, 0, 'nor any activation verdict');

    // `enableBlocked` is the fifth sort key. It IS answerable across the cohort — it just
    // costs one activation check per row, which is why it is slotted on its own.
    assert.deepEqual(
      rows.map((row) => row.enableBlocked),
      rows.map(() => false)
    );
    assert.equal(calls.canActivateRecipe, 20, 'sorting by attention answers every row');
    assert.equal(calls.toJSON, 0, 'and still materialises no detail bundle');
  });

  it('projects from the roster the caller already fetched, rather than fetching it again', () => {
    const { calls, manager, recipes } = makeCountingRecipeManager(makeCohort(5));

    const result = buildRecipeList(null, manager, makeSystem(), '', { roster: recipes });
    assert.equal(result.recipes.length, 5, 'the supplied roster IS the cohort');
    assert.equal(
      calls.getRecipes,
      0,
      'a supplied roster is used as-is: the store already holds this array for its essence ' +
        'cards, and re-fetching copies the whole library a second time per refresh'
    );

    // POSITIVE CONTROL, same fixture, same counter: omitting the roster fetches one.
    buildRecipeList(null, manager, makeSystem(), '');
    assert.equal(calls.getRecipes, 1, 'the counter CAN go up — and the fallback still works');
  });

  it('resolves book membership through ONE cohort bucket index, not a scan per recipe', () => {
    let definitionsExamined = 0;
    const definitions = countingCandidates(
      Array.from({ length: 8 }, (_, index) => ({
        id: `book-${index}`,
        name: `Book ${index}`,
        originItemUuid: '',
        recipeIds: [`r-${index}`],
      })),
      {
        bump: () => {
          definitionsExamined += 1;
        },
      },
      'definitionsExamined'
    );
    const system = makeSystem({
      recipeItemDefinitions: definitions,
      membershipResolvesByRecipeIds: true,
    });
    const { manager, recipes } = makeCountingRecipeManager(makeCohort(50));

    const rows = buildRecipeList(null, manager, system, '').recipes;
    assert.deepEqual(rows[3].recipeItemIds, ['book-3'], 'membership still resolves correctly');
    assert.equal(
      definitionsExamined,
      0,
      'the buckets are built with one pass over the definitions, so no recipe pays a scan'
    );

    // POSITIVE CONTROL, same fixture, same counter, same seam: the membership leaf's DEFAULT
    // lookup is the `definitions.filter(...)` the index replaces, and it examines every
    // definition for every recipe — the O(books x recipes) term this cohort index removes.
    for (const recipe of recipes) recipeItemDefinitionsContaining(definitions, recipe, true);
    assert.equal(
      definitionsExamined,
      50 * 8,
      'the counter CAN go up, by exactly the product the bucket index turns into a Map.get'
    );
  });

  it('credits a book that lists the same recipe twice ONCE, exactly as filter() did', () => {
    const system = makeSystem({
      membershipResolvesByRecipeIds: true,
      recipeItemDefinitions: [
        { id: 'book-dup', name: 'Duplicated', originItemUuid: '', recipeIds: ['r-0', 'r-0'] },
        { id: 'book-other', name: 'Other', originItemUuid: '', recipeIds: ['r-0'] },
      ],
    });
    const { manager } = makeCountingRecipeManager(makeCohort(1));
    const [row] = buildRecipeList(null, manager, system, '').recipes;

    // A DEFINITION contributes at most one entry; two DIFFERENT books contribute two.
    assert.deepEqual(row.recipeItemIds, ['book-dup', 'book-other']);
    assert.deepEqual(
      row.recipeItemIds,
      system.recipeItemDefinitions
        .filter((definition) => definition.recipeIds.some((id) => id === 'r-0'))
        .map((definition) => definition.id),
      'the bucket index reproduces the filter() it replaced, duplicate ids included — ' +
        'otherwise the row renders the same book chip twice'
    );
  });

  it('materialises everything through a JSON round-trip, as the editor draft does', () => {
    const { manager } = makeCountingRecipeManager(makeCohort(1));
    const [row] = buildRecipeList(null, manager, makeSystem(), '').recipes;
    // `cloneRecipeDraft` in the manager root is exactly this.
    const draft = JSON.parse(JSON.stringify(row));

    assert.deepEqual(sortedKeys(draft), RECIPE_ROW_FIELDS, 'a cloned draft carries every field');
    assert.equal(draft.structureKey, 'simple');
    assert.equal(draft.visibilitySummary, 'Restricted (2)');
    assert.equal(Array.isArray(draft.requirementsPreview), true);
  });

  it('carries the recipe-wide any-one-of groups into the draft, so a reopened editor keeps them', () => {
    const groups = [{ id: 'tool-group-1', toolIds: ['t-hammer', 't-mallet'] }];
    const { manager } = makeCountingRecipeManager([makeRecipe({ toolAlternatives: groups })]);
    const [row] = buildRecipeList(null, manager, makeSystem(), '').recipes;
    const draft = JSON.parse(JSON.stringify(row));
    assert.deepEqual(draft.toolAlternatives, groups);
    const [bare] = buildRecipeList(
      null,
      makeCountingRecipeManager(makeCohort(1)).manager,
      makeSystem(),
      ''
    ).recipes;
    assert.deepEqual(bare.toolAlternatives, [], 'a recipe with none projects an empty list');
  });

  // The library's iterative status, one readiness evaluation per cohort.
  describe('an iterative system’s rows carry their iterative status', () => {
    const LIBRARY = Object.freeze({
      version: 1,
      counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
      actions: [],
    });
    const heatRule = { source: 'counter', counterId: 'heat', op: '>=', value: 3 };
    const configOf = (counterId) => ({
      counters: [{ counterId, start: 0 }],
      step: { actions: { mode: 'all', actionIds: [] }, success: [heatRule] },
    });
    // Ready, blocking (an unknown counter), then setup (no Counter Instances), in turn.
    const CONFIGS = [configOf('heat'), configOf('rust'), null];
    const statusCohort = (size) =>
      Array.from({ length: size }, (_, index) => {
        const iterative = CONFIGS[index % CONFIGS.length];
        return makeRecipe({ id: `r-${index}`, ...(iterative && { iterative }) });
      });
    const iterativeSystem = () => makeSystem({ resolutionMode: 'iterative', iterative: LIBRARY });
    const withStatus = (fields) =>
      [...fields, 'iterativeStatus'].sort((a, b) => a.localeCompare(b));

    it('adds `iterativeStatus` to every row of an iterative system and to no other', () => {
      const { calls, manager } = makeCountingRecipeManager(statusCohort(3));
      const rows = buildRecipeList(null, manager, iterativeSystem(), '').recipes;

      assert.deepEqual(sortedKeys(rows[0]), withStatus([...RECIPE_ROW_FIELDS, 'iterative']));
      assert.deepEqual(sortedKeys(rows[2]), withStatus(RECIPE_ROW_FIELDS));
      const plain = buildRecipeList(null, manager, makeSystem(), '').recipes;
      for (const row of plain) {
        assert.equal(Object.keys(row).includes('iterativeStatus'), false, `${row.id} has no key`);
      }
      assert.equal(calls.toJSON, 0, 'listing the keys clones no row body');
    });

    it('answers each row’s status as the editor reads it, cloning no row body', () => {
      const { calls, manager, recipes } = makeCountingRecipeManager(statusCohort(6));
      const system = iterativeSystem();
      const rows = buildRecipeList(null, manager, system, '').recipes;
      const issues = evaluateIterativeReadiness(system, recipes);
      const expected = recipes.map((recipe) =>
        iterativeRecipeStatus(iterativeRecipeIssues(issues, recipe, system))
      );

      assert.deepEqual(
        rows.map((row) => row.iterativeStatus),
        expected
      );
      assert.deepEqual(
        expected.slice(0, 3).map((status) => status.id),
        ['ready', 'blocking', 'setup'],
        'the cohort holds every status, so the agreement is not vacuous'
      );
      assert.equal(calls.toJSON, 0, 'the status reads the models, never a clone of one');
    });

    it('evaluates the cohort’s readiness once, on the first status a row reads', () => {
      const roster = statusCohort(30);
      let evaluations = 0;
      const evaluate = (system, recipes) => {
        evaluations += 1;
        return evaluateIterativeReadiness(system, recipes);
      };
      const context = createIterativeStatusContext(iterativeSystem(), roster, { evaluate });
      const rows = roster.map((recipe) => {
        const row = { id: recipe.id };
        defineIterativeStatus(row, recipe, context);
        return row;
      });

      assert.equal(evaluations, 0, 'defining the field evaluates nothing');
      for (const row of rows) void row.iterativeStatus;
      for (const row of rows) void row.iterativeStatus;
      assert.equal(evaluations, 1, 'thirty rows, read twice, share one evaluation');
      assert.equal(rows[0].iterativeStatus, rows[0].iterativeStatus, 'each row keeps its status');
      assert.equal(createIterativeStatusContext(makeSystem(), roster, { evaluate }), null);
      const bare = { id: 'r-0' };
      defineIterativeStatus(bare, roster[0], null);
      assert.deepEqual(Object.keys(bare), ['id'], 'no context, no key');
    });

    it('counts the roster rows that need setup, whatever the search leaves', () => {
      // Ready, blocking, setup in turn: indices 2 and 5 need setup.
      const roster = statusCohort(6).map((recipe, index) => ({
        ...recipe,
        name: index === 2 ? 'Bent Nail' : `Iron Ingot ${index}`,
      }));
      const { calls, manager } = makeCountingRecipeManager(roster);

      const unsearched = buildRecipeList(null, manager, iterativeSystem(), '');
      assert.equal(unsearched.iterativeSetupCount, 2);
      assert.deepEqual(
        [calls.toJSON, calls.previewSets, calls.canActivateRecipe],
        [0, 0, 0],
        'counting reads the status over the models, so no row builds its detail tier'
      );
      const searched = buildRecipeList(null, manager, iterativeSystem(), 'nail');
      assert.deepEqual(
        searched.recipes.map((row) => row.id),
        ['r-2'],
        'the search narrows the rows'
      );
      assert.equal(searched.iterativeSetupCount, 2, 'the count is over the roster');
      assert.equal(
        buildRecipeList(null, manager, makeSystem(), '').iterativeSetupCount,
        0,
        'no other mode carries a status, so none counts'
      );
    });

    it('counts only the setup status, not the ready or blocking rows beside it', () => {
      // Three ready, three blocking, two setup: no other status count equals the setup count.
      const { manager } = makeCountingRecipeManager(statusCohort(8));
      assert.equal(buildRecipeList(null, manager, iterativeSystem(), '').iterativeSetupCount, 2);
      const lone = makeCountingRecipeManager(statusCohort(1)).manager;
      assert.equal(buildRecipeList(null, lone, iterativeSystem(), '').iterativeSetupCount, 0);
    });

    it('is a derived field, so a saved draft never posts it', () => {
      const { manager } = makeCountingRecipeManager(statusCohort(1));
      const [row] = buildRecipeList(null, manager, iterativeSystem(), '').recipes;
      const draft = JSON.parse(JSON.stringify(row));

      assert.deepEqual(draft.iterativeStatus, { id: 'ready' }, 'the draft does carry it');
      assert.ok(DERIVED_RECIPE_PROJECTION_FIELDS.includes('iterativeStatus'));
      assert.equal('iterativeStatus' in withoutDerivedRecipeProjectionFields(draft), false);
    });
  });
});

describe('adminComponentRowProjection.buildItemCards (direct, no store)', () => {
  it('summarizes Starting Counter Rules only in an iterative system', async () => {
    const componentRules = [
      { componentId: 'c-1', rules: [{ id: 'a' }, { id: 'b' }] },
      { componentId: 'c-2', rules: 'kept as authored' },
    ];
    const read = async (resolutionMode) =>
      buildItemCards(
        makeItemsManager(COMPONENTS),
        makeSystem({ components: COMPONENTS, resolutionMode, iterative: { componentRules } }),
        '',
        { essenceDefinitionById: ESSENCE_BY_ID }
      );
    const [ore, other] = await read('iterative');
    assert.deepEqual(ore.startRulesSummary, { count: 2 });
    assert.equal(other.startRulesSummary, null, 'an unreadable list counts nothing');
    const [routed] = await read('routedByCheck');
    assert.equal(routed.startRulesSummary, null, 'no summary outside an iterative system');
  });

  it('projects every derived card field and reuses a memo hit verbatim', async () => {
    const cache = new Map();
    const system = makeSystem({ components: COMPONENTS });
    const options = {
      showTags: true,
      showEssences: true,
      essenceDefinitionById: ESSENCE_BY_ID,
      enrichToHtml: undefined,
      cache,
    };

    const cold = await buildItemCards(makeItemsManager(COMPONENTS), system, '', options);
    assert.equal(cold.length, 2);
    for (const field of ITEM_CARD_DERIVED_FIELDS) {
      assert.ok(field in cold[0], `the card derives ${field}`);
    }
    assert.deepEqual(cold[0].essences, [
      // `colorToken` is '' when the definition authored none.
      { id: 'earth', name: 'Earth', icon: 'fas fa-mountain', colorToken: '', quantity: 2 },
    ]);
    assert.equal(cold[0].img, 'icons/svg/item-bag.svg', 'an empty img falls back');
    assert.equal(cold[0].salvageSummary.quantityRequired, 3);
    assert.ok(!cold[1].salvageSummary, 'a component with salvage off gets no summary');
    assert.equal(
      cache.size,
      0,
      'projecting the cohort memoizes nothing: the memo keys the HYDRATED half'
    );

    await hydrateItemCards(cold);
    assert.equal(cache.size, 2, 'each hydrated card is memoized');

    // A second projection rebuilds the cheap cards (they are cheap), and their hydration
    // comes back out of the memo rather than off the source documents again.
    const warm = await buildItemCards(makeItemsManager(COMPONENTS), system, '', options);
    await hydrateItemCards(warm);
    assert.equal(cache.size, 2, 'no new memo entries: both hydrations hit');

    // The card-identity contract, stated rather than left implicit.
    assert.ok(warm[0] !== cold[0], 'a refresh projects a FRESH card object');
    assert.deepEqual(warm[0].sourceOrigin, cold[0].sourceOrigin);
    assert.equal(warm[0].description, cold[0].description);
    assert.equal(warm[0].sourceMissing, cold[0].sourceMissing);
  });

  /** A REJECTED hydration must not be memoized. */
  it('does not memoize a REJECTED hydration, so a later render retries — and says so', async () => {
    const component = {
      id: 'c-throw',
      name: 'Thrown',
      img: '',
      description: '',
      category: 'ore',
      tags: [],
      essences: {},
      originItemUuid: 'Compendium.pack.Item.src',
    };
    const originalFromUuid = globalThis.fromUuid;
    globalThis.fromUuid = async () => ({ system: { description: { value: 'Live prose' } } });
    const originalWarn = console.warn;
    const warnings = [];
    console.warn = (...args) => warnings.push(args);
    let enrichAttempts = 0;
    try {
      const [card] = await buildItemCards(
        makeItemsManager([component]),
        makeSystem({ components: [component] }),
        '',
        {
          showTags: true,
          showEssences: false,
          essenceDefinitionById: new Map(),
          enrichToHtml: async (raw) => {
            enrichAttempts += 1;
            if (enrichAttempts === 1) throw new Error('enricher blew up');
            return raw;
          },
        }
      );

      await assert.rejects(() => card.hydrate(), /enricher blew up/);
      assert.equal(card.description, '', 'the card keeps its un-hydrated reading');

      assert.equal(
        warnings.length,
        1,
        'the failure is LOGGED — every view-side caller swallows this rejection, so without ' +
          'a warning here a persistently failing card is completely silent'
      );
      assert.match(
        String(warnings[0][0]),
        /Fabricate \| could not resolve the source document for component "c-throw"/,
        'and it names the component, so a GM staring at a stale description can be told which'
      );
      assert.match(String(warnings[0][1]), /enricher blew up/, 'carrying the original error');

      await card.hydrate();
      assert.equal(enrichAttempts, 2, 'the retry really re-ran the resolution');
      assert.equal(card.description, 'Live prose', 'and the second attempt fills the card');
      assert.equal(
        warnings.length,
        1,
        'a SUCCESSFUL retry adds nothing — the log follows the rejection, not the render'
      );
    } finally {
      globalThis.fromUuid = originalFromUuid;
      console.warn = originalWarn;
    }
  });

  it('runs uncached when no cache is injected', async () => {
    const cards = await buildItemCards(makeItemsManager(COMPONENTS), makeSystem(), '', {
      showTags: false,
      showEssences: false,
      essenceDefinitionById: new Map(),
    });
    assert.deepEqual(cards[0].tags, [], 'tags are suppressed when the feature is off');
    assert.deepEqual(cards[0].essences, []);
  });

  it('invalidates the memo on a system-level flag change, not just an item edit', () => {
    const first = itemCardSignature(COMPONENTS[0], true, true, true, ESSENCE_BY_ID);
    assert.notEqual(
      first,
      itemCardSignature(COMPONENTS[0], true, true, false, ESSENCE_BY_ID),
      'the salvage feature flag is part of the signature'
    );
    assert.notEqual(
      first,
      itemCardSignature(COMPONENTS[0], true, true, true, new Map([['earth', { name: 'Soil' }]])),
      'a renamed essence invalidates the card that displays it'
    );
    assert.equal(
      first,
      itemCardSignature({ ...COMPONENTS[0] }, true, true, true, ESSENCE_BY_ID),
      'the signature is structural, not identity-based'
    );
  });
});

describe('adminSystemInspectorProjection (direct, no store)', () => {
  it('emits exactly the pinned selectedSystem allowlist', () => {
    const view = buildSelectedSystemViewData(makeSystem(), [], [], [], [], []);
    assert.deepEqual(sortedKeys(view), SELECTED_SYSTEM_FIELDS);
  });

  it('carries the selection triple and inert cause onto all three activity checks', () => {
    const view = buildSelectedSystemViewData(makeSystem(), [], [], [], [], []);
    for (const block of ['craftingCheck', 'salvageCraftingCheck', 'gatheringCraftingCheck']) {
      for (const field of CHECK_MODIFIER_SELECTION_FIELDS) {
        assert.ok(field in view[block], `${block} carries ${field}`);
      }
    }
    assert.equal(view.craftingCheck.defaultModifierPolicy, 'playerPicks');
    assert.equal(view.craftingCheck.maxModifierPicks, 2, 'the pick cap passes through undefaulted');
    assert.equal(
      view.salvageCraftingCheck.maxModifierPicks,
      undefined,
      'an unbounded cap stays undefined rather than being forged into a number'
    );
    assert.equal(view.gatheringCraftingCheck.modifierFormulaInertCause, 'noCheck');
  });

  it('reads a counting check with no retained formula as live, never as missing its formula', () => {
    const counting = { rollFormula: '', dc: 12, evaluation: { product: 'count' } };
    const system = makeSystem();
    system.craftingCheck.routed = { ...counting, tiers: [] };
    system.salvageCraftingCheck.routed = counting;
    const view = buildSelectedSystemViewData(system, [], [], [], [], []);
    assert.equal(
      view.craftingCheck.modifierFormulaInertCause,
      null,
      'the pool rolls, so modifiers apply'
    );
    assert.equal(view.salvageCraftingCheck.modifierFormulaInertCause, null);
    system.craftingCheck.routed = { ...counting, evaluation: { product: 'sum' } };
    const summed = buildSelectedSystemViewData(system, [], [], [], [], []);
    assert.equal(
      summed.craftingCheck.modifierFormulaInertCause,
      'noFormula',
      'a sum still needs one'
    );
  });

  it('projects the fields a hand-built allowlist has historically dropped', () => {
    const view = buildSelectedSystemViewData(makeSystem(), [], [], [], [], []);
    assert.deepEqual(view.componentCategories, ['ore']);
    assert.deepEqual(view.categoryIcons, { Smithing: 'fas fa-hammer' });
    assert.deepEqual(view.componentCategoryIcons, { ore: 'fas fa-gem' });
    assert.equal(view.toolBreakage.authority, 'checkDriven');
    assert.deepEqual(view.craftingCheck.progressive, {
      rollFormula: '1d20',
      checkBreakage: { enabled: true },
    });
    assert.equal(
      view.craftingCheck.consumption.consumeIngredientsOnFail,
      false,
      'a default-true policy authored OFF stays off — a dropped one is inverted, not absent'
    );
    assert.equal(
      view.features.refundOnPlayerCancel,
      true,
      'a legacy system missing the key refunds'
    );
  });

  it('normalizes library tools through the model, coalescing the legacy uuid spellings', () => {
    const view = buildSelectedSystemViewData(makeSystem(), [], [], [], [], []);
    assert.equal(view.tools[0].originItemUuid, 'Item.anvil');
    assert.equal(view.tools[0].registeredItemUuid, 'Item.anvil');
    assert.deepEqual(view.tools[0].aliasItemUuids, ['Item.alt']);
  });

  it('paints the Books & Scrolls library synchronously, then enriches it', async () => {
    const view = buildSelectedSystemViewData(makeSystem(), [], [], [], [], []);
    assert.deepEqual(sortedKeys(view.recipeItemDefinitions[0]), RECIPE_ITEM_DEFINITION_FIELDS);
    assert.deepEqual(view.recipeItemDefinitions[0].recipes, [], 'the paint resolves nothing');
    assert.equal(view.recipeItemDefinitions[0].derivedType, 'Incomplete');

    const enriched = await enrichRecipeItemLibrary(
      view.recipeItemDefinitions,
      [{ id: 'r-1', name: 'Iron Ingot', category: 'Smithing' }],
      true
    );
    assert.deepEqual(sortedKeys(enriched[0]), RECIPE_ITEM_DEFINITION_FIELDS, 'same shape');
    assert.deepEqual(enriched[0].recipes, [
      { id: 'r-1', name: 'Iron Ingot', category: 'Smithing' },
    ]);
    assert.equal(enriched[0].derivedType, 'Scroll', 'one member reads as a scroll');
    assert.equal(enriched[0].learnedByCount, 0);
  });

  it('resolves membership from the book, not the legacy scalar, on a marked system', async () => {
    // `membershipResolvesByRecipeIds: true` retires the legacy `recipe.recipeItemId`
    // index outright, so an emptied book stays empty rather than resurrecting members.
    const view = buildSelectedSystemViewData(
      makeSystem({ recipeItemDefinitions: [{ id: 'book-1', name: 'Tome', recipeIds: [] }] }),
      [],
      [],
      [],
      [],
      []
    );
    const enriched = await enrichRecipeItemLibrary(
      view.recipeItemDefinitions,
      [{ id: 'r-1', name: 'Iron Ingot', recipeItemId: 'book-1' }],
      true
    );
    assert.deepEqual(enriched[0].recipes, []);
  });

  it('returns null with no selected system', () => {
    assert.equal(buildSelectedSystemViewData(null, [], [], [], [], []), null);
  });
});
