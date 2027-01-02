// ratchet-exempt(file-size): the learned-time tests reuse this file's fixtures and builders.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  CraftingListingBuilder,
  CRAFTING_BROWSE_STATUS,
} from '../src/ui/presenters/CraftingListingBuilder.js';
import { ResolutionModeService } from '../src/systems/ResolutionModeService.js';
import { resolveCheckFormulaDisplay } from '../src/systems/checkRoll.js';
import { describeCheckTarget } from '../src/ui/presenters/checkDescriptor.js';
import { underTargetPromptFields } from '../src/systems/checkRollDecision.js';
import { promptJournalStageCheck } from '../src/bootstrap/journalOperations.js';
import { rollPromptTarget } from '../src/ui/svelte/apps/crafting/rollPromptTarget.js';
import * as T from './helpers/checkTargetCopy.js';
import { localized } from './helpers/localizedCopy.js';
import { stubPromptSurface } from './helpers/rollPromptDialogStub.js';

import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import { DEFAULT_RECIPE_IMAGE } from '../src/models/Recipe.js';
import { authoredComplication } from './helpers/complicationFixtures.js';

/** A `Roll` for display resolution: `@path` reads roll data and every formula validates. */
const FORMULA_ROLL = {
  replaceFormulaData: (formula, data) =>
    String(formula).replaceAll(/@([\w.]+)/g, (_match, path) =>
      String(path.split('.').reduce((node, key) => node?.[key], data) ?? 'NaN')
    ),
  validate: () => true,
};

// A minimal CraftingEngine used ONLY to pin the player-listing DC to the number the engine actually
// rolls against (`_resolveSimpleCheckDc`), so the parity assertions bind to real engine behaviour
// rather than a hard-coded literal.
const parityEngine = new CraftingEngine({});
const engineDc = (system, config, recipe) =>
  parityEngine._resolveSimpleCheckDc(system, config, recipe, null, null);

const PLAYER = { id: 'user-1', isGM: false };
const GM = { id: 'gm-1', isGM: true };

const MODE_LABEL_KEYS = {
  simple: 'FABRICATE.Admin.SystemSettings.ResolutionSimple',
  routedByIngredients: 'FABRICATE.Admin.SystemSettings.ResolutionRoutedByIngredients',
  routedByCheck: 'FABRICATE.Admin.SystemSettings.ResolutionRoutedByCheck',
  progressive: 'FABRICATE.Admin.SystemSettings.ResolutionProgressive',
  alchemy: 'FABRICATE.Admin.SystemSettings.ResolutionAlchemy',
};

function makeSystem(overrides = {}) {
  return {
    id: 'sys-1',
    name: 'Smithing',
    resolutionMode: 'simple',
    craftingCheck: {
      simple: { rollFormula: '1d20', dc: 15 },
      routed: {},
      progressive: {},
    },
    recipeVisibility: { knowledge: { learn: { consumeOnLearn: true } } },
    components: [{ id: 'c1', name: 'Iron Sword', img: 'icons/sword.webp' }],
    ...overrides,
  };
}

function makeRecipe(overrides = {}) {
  const sets = overrides.ingredientSets ?? [{ id: 'set-1', name: 'Set One' }];
  const resultGroups = overrides.resultGroups ?? [
    {
      id: 'g1',
      name: 'Default',
      checkOutcomeIds: [],
      results: [{ componentId: 'c1', quantity: 2 }],
    },
  ];
  return {
    id: 'recipe-1',
    name: 'Iron Sword',
    img: 'icons/sword.webp',
    craftingSystemId: 'sys-1',
    description: 'A sturdy blade.',
    recipeItemId: null,
    linkedRecipeItemUuid: null,
    timeRequirement: { hours: 2 },
    ...overrides,
    ingredientSets: sets,
    resultGroups,
    getExecutionSteps() {
      return [{ id: 'step-1', name: 'Step 1', ingredientSets: sets, resultGroups }];
    },
  };
}

function makeCraftability(overrides = {}) {
  return {
    canCraft: true,
    satisfiableSet: { id: 'set-1' },
    ingredientStates: [{ description: '2x Iron', need: 2, have: 2, satisfied: true }],
    essenceStates: [{ type: 'fire', need: 1, have: 1, satisfied: true }],
    toolStates: [{ name: 'Hammer', available: true }],
    missing: { ingredients: [], essences: [], tools: [] },
    ...overrides,
  };
}

function makeBuilder({
  entries = [{ recipe: makeRecipe(), access: { reason: 'ok' } }],
  system = makeSystem(),
  craftability = makeCraftability(),
  exhausted = false,
  isSystemBlockedForRecipes = null,
  recipeItemDefinition = null,
  resolveCheckFormula = null,
  localize = (key) => key,
} = {}) {
  const craftingSystemManager = {
    getSystem: (id) => (id === system.id ? system : null),
    getRecipeItemDefinition: () => recipeItemDefinition,
  };
  const resolutionModeService = new ResolutionModeService(craftingSystemManager);
  const recipeManager = {
    evaluateCraftability: () => craftability,
    // The detail phase resolves a recipe id through the manager and its access through the
    // visibility service, so the fixture answers both from the same entries the
    // summary phase is built from.
    getRecipe: (id) => entries.find((entry) => entry.recipe?.id === id)?.recipe ?? null,
  };
  const recipeVisibility = {
    getVisibleRecipes: () => entries,
    evaluateRecipeAccess: ({ recipe }) =>
      entries.find((entry) => entry.recipe?.id === recipe?.id)?.access ?? {
        visible: false,
        reason: 'visibility',
      },
    isKnowledgeItemExhausted: () => exhausted,
  };
  return new CraftingListingBuilder({
    recipeManager,
    recipeVisibility,
    resolutionModeService,
    craftingSystemManager,
    localize,
    nowWorldTime: () => 1000,
    ...(isSystemBlockedForRecipes ? { isSystemBlockedForRecipes } : {}),
    ...(resolveCheckFormula ? { resolveCheckFormula } : {}),
  });
}

/** The listing (cheap summaries) plus the DETAIL model for its first row. */
function buildOne(opts, viewer = PLAYER) {
  const builder = makeBuilder(opts);
  const craftingActor = { id: 'actor-1', items: [] };
  const listing = builder.buildListing({ craftingActor, viewer });
  const first = listing.summaries[0] ?? null;
  return {
    listing,
    recipe: first
      ? builder.buildRecipeDetail({ recipeId: first.id, craftingActor, viewer })
      : undefined,
  };
}

describe('CraftingListingBuilder — listing shape', () => {
  it('projects worldTime, counts, and the selected actor id', () => {
    const { listing } = buildOne();
    assert.equal(listing.worldTime, 1000);
    assert.equal(listing.selectedActorId, 'actor-1');
    assert.deepEqual(listing.counts, { available: 1, total: 1 });
  });

  it('names the crafting systems of the listed recipes, with their picture, and nothing else of them', () => {
    const { listing } = buildOne({
      system: makeSystem({ description: 'Work metal.', img: ' icons/forge.webp ', gmNotes: 'hidden' }),
    });
    assert.deepEqual(listing.systems, [
      { id: 'sys-1', name: 'Smithing', description: 'Work metal.', img: 'icons/forge.webp' },
    ]);
  });

  it('names no system when no recipe is listed', () => {
    assert.deepEqual(buildOne({ entries: [] }).listing.systems, []);
  });

  it('skips entries with no recipe', () => {
    const { listing } = buildOne({
      entries: [{ access: { reason: 'ok' } }, { recipe: makeRecipe(), access: { reason: 'ok' } }],
    });
    assert.equal(listing.summaries.length, 1);
  });
});

describe('CraftingListingBuilder — per-set craftability', () => {
  it('folds the per-set evaluateCraftability result (essences + tools + ingredients)', () => {
    const craftability = makeCraftability();
    const { recipe } = buildOne({ craftability });
    assert.equal(recipe.ingredientSets.length, 1);
    const set = recipe.ingredientSets[0];
    assert.equal(set.id, 'set-1');
    assert.equal(set.label, 'Set One');
    assert.deepEqual(set.craftability.essenceStates, craftability.essenceStates);
    assert.deepEqual(set.craftability.toolStates, craftability.toolStates);
    assert.deepEqual(set.craftability.ingredientStates, craftability.ingredientStates);
  });

  it('labels an unnamed ingredient set through the fallback key', () => {
    const recipe = makeRecipe({ ingredientSets: [{ id: 'set-x', name: '' }] });
    const { recipe: model } = buildOne({ entries: [{ recipe, access: { reason: 'ok' } }] });
    assert.equal(model.ingredientSets[0].label, 'FABRICATE.App.Crafting.IngredientSetFallback');
  });
});

describe('CraftingListingBuilder — browse status per reason', () => {
  it('available when materials satisfied and access ok', () => {
    const { recipe } = buildOne();
    assert.equal(recipe.browseStatus, CRAFTING_BROWSE_STATUS.AVAILABLE);
    assert.deepEqual(recipe.blockingReasons, []);
  });

  it('missingMaterials when canCraft is false', () => {
    const { recipe } = buildOne({ craftability: makeCraftability({ canCraft: false }) });
    assert.equal(recipe.browseStatus, CRAFTING_BROWSE_STATUS.MISSING_MATERIALS);
    assert.equal(recipe.blockingReasons[0], 'FABRICATE.App.Crafting.Blocking.MissingMaterials');
  });

  it('locked when access reason is locked', () => {
    const { recipe } = buildOne({
      entries: [{ recipe: makeRecipe(), access: { reason: 'locked' } }],
    });
    assert.equal(recipe.browseStatus, CRAFTING_BROWSE_STATUS.LOCKED);
  });

  it('unknown when access reason is knowledge', () => {
    const { recipe } = buildOne({
      entries: [{ recipe: makeRecipe(), access: { reason: 'knowledge' } }],
    });
    assert.equal(recipe.browseStatus, CRAFTING_BROWSE_STATUS.UNKNOWN);
  });

  it('exhausted when the recipe item is used up (and access otherwise ok)', () => {
    const { recipe } = buildOne({ exhausted: true });
    assert.equal(recipe.browseStatus, CRAFTING_BROWSE_STATUS.EXHAUSTED);
  });

  it('a GM never sees an exhausted status (knowledge bypass)', () => {
    const { recipe } = buildOne({ exhausted: true }, GM);
    assert.equal(recipe.browseStatus, CRAFTING_BROWSE_STATUS.AVAILABLE);
  });

});

describe('CraftingListingBuilder — system blocked for recipes', () => {
  it('drops a recipe whose system is blocked for a non-GM player', () => {
    const { listing } = buildOne({ isSystemBlockedForRecipes: (id) => id === 'sys-1' });
    assert.equal(listing.summaries.length, 0, 'a blocked system exposes no recipes to a player');
    assert.deepEqual(listing.counts, { available: 0, total: 0 });
  });

  it('retains a recipe from a blocked system for a GM (bypass)', () => {
    const { listing } = buildOne({ isSystemBlockedForRecipes: (id) => id === 'sys-1' }, GM);
    assert.equal(listing.summaries.length, 1, 'a GM is never gated by the block predicate');
    assert.equal(listing.summaries[0].id, 'recipe-1');
  });
});

describe('CraftingListingBuilder — teaser redaction (non-leak)', () => {
  const teaserEntry = {
    recipe: makeRecipe({ description: 'SECRET blade of fire.' }),
    access: {
      reason: 'teaser',
      teaserState: { hiddenFields: ['ingredients', 'results', 'description'] },
    },
  };

  it('redacts every hidden field for a non-GM viewer', () => {
    const { recipe } = buildOne({ entries: [teaserEntry] });
    assert.equal(recipe.browseStatus, CRAFTING_BROWSE_STATUS.DISCOVERY);
    assert.equal(recipe.redaction.redacted, true);
    assert.equal(recipe.flavor, '', 'description is redacted');
    assert.deepEqual(recipe.ingredientSets, [], 'no ingredient sets leak');
    assert.deepEqual(recipe.result.items, [], 'no result items leak');
    assert.equal(recipe.check, null, 'no check leaks');
    assert.equal(recipe.outcomeTiers, null, 'no outcome tiers leak');
    assert.deepEqual(recipe.progressiveStages, [], 'no progressive stages leak');
  });

  it('a GM sees the full recipe even when the access reason is teaser', () => {
    const { recipe } = buildOne({ entries: [teaserEntry] }, GM);
    assert.equal(recipe.redaction.redacted, false);
    assert.equal(recipe.flavor, 'SECRET blade of fire.');
    assert.equal(recipe.ingredientSets.length, 1);
    assert.equal(recipe.result.items.length, 1);
    assert.notEqual(recipe.check, null);
  });

  it('a partial teaser hides only the listed field, still surfacing the rest', () => {
    // hiddenFields names ONLY ingredients: results, check, and description still
    // surface, exercising the showResults / showDescription true branches while
    // ingredientSets is redacted to empty.
    const { recipe } = buildOne({
      entries: [
        {
          recipe: makeRecipe({ description: 'A partly hidden brew.' }),
          access: { reason: 'teaser', teaserState: { hiddenFields: ['ingredients'] } },
        },
      ],
    });
    assert.equal(recipe.redaction.redacted, true);
    assert.equal(recipe.browseStatus, CRAFTING_BROWSE_STATUS.DISCOVERY);
    assert.deepEqual(recipe.ingredientSets, [], 'the named ingredients field is still redacted');
    assert.equal(recipe.flavor, 'A partly hidden brew.', 'description surfaces (not hidden)');
    assert.equal(recipe.result.items.length, 1, 'results surface (not hidden)');
    assert.notEqual(recipe.check, null, 'the check surfaces (not hidden)');
  });
});

describe('CraftingListingBuilder — category projection', () => {
  it('projects the reserved general category + its localized label for an uncategorized recipe', () => {
    // makeRecipe() authors no category → normalizeRecipeCategory defaults to general.
    const { recipe } = buildOne();
    assert.equal(recipe.category, 'general', 'defaults to the reserved general token');
    assert.equal(
      recipe.categoryLabel,
      'FABRICATE.Common.General',
      'general localizes (never a bare token) — passthrough localize returns the key'
    );
  });

  it('surfaces a custom category token verbatim as its own label (no prettify)', () => {
    const { recipe } = buildOne({
      entries: [{ recipe: makeRecipe({ category: 'weapons' }), access: { reason: 'ok' } }],
    });
    assert.equal(recipe.category, 'weapons', 'custom token is the raw filter-match key');
    assert.equal(recipe.categoryLabel, 'weapons', 'custom token is surfaced verbatim, not prettified');
  });

  it('rides category + categoryLabel on the shared base so a teaser carries them too', () => {
    const { recipe } = buildOne({
      entries: [
        {
          recipe: makeRecipe({ category: 'potions' }),
          access: { reason: 'teaser', teaserState: { hiddenFields: ['ingredients', 'results', 'description'] } },
        },
      ],
    });
    assert.equal(recipe.redaction.redacted, true, 'the teaser is redacted');
    assert.equal(recipe.category, 'potions', 'category rides on ...base onto the teaser model');
    assert.equal(recipe.categoryLabel, 'potions', 'categoryLabel rides on ...base onto the teaser model');
  });
});

// A recipe's own image outranks a linked recipe-item definition's.
describe('CraftingListingBuilder — recipe image (own image, never a containing book)', () => {
  const BOOK_IMG = 'icons/weapons/club.webp';

  it('renders the recipe own image, not a linked recipe item image', () => {
    const recipe = makeRecipe({ img: 'icons/sword.webp', recipeItemId: 'ri-1' });
    const { recipe: model } = buildOne({
      entries: [{ recipe, access: { reason: 'ok' } }],
      recipeItemDefinition: { img: BOOK_IMG },
    });
    assert.equal(model.img, 'icons/sword.webp');
  });

  it('falls back to the blueprint for an image-less recipe, even when linked to a book', () => {
    const recipe = makeRecipe({ img: DEFAULT_RECIPE_IMAGE, recipeItemId: 'ri-1' });
    const { recipe: model } = buildOne({
      entries: [{ recipe, access: { reason: 'ok' } }],
      recipeItemDefinition: { img: BOOK_IMG },
    });
    assert.equal(model.img, DEFAULT_RECIPE_IMAGE);
  });

  it('treats the generic item bag as "no image" and renders the blueprint, never the bag', () => {
    // The reason this routes through `resolveRecipeImage` rather than collapsing to
    // `recipe.img || DEFAULT`: a bag-valued recipe would otherwise render the bag.
    const recipe = makeRecipe({ img: 'icons/svg/item-bag.svg', recipeItemId: 'ri-1' });
    const { recipe: model } = buildOne({
      entries: [{ recipe, access: { reason: 'ok' } }],
      recipeItemDefinition: { img: BOOK_IMG },
    });
    assert.equal(model.img, DEFAULT_RECIPE_IMAGE);
    assert.notEqual(model.img, 'icons/svg/item-bag.svg');
  });

  it('passes through a custom recipe img when there is no linked item', () => {
    const { recipe } = buildOne();
    assert.equal(recipe.img, 'icons/sword.webp');
  });

  it('resolves a redacted teaser the same way, with no linked item image to leak', () => {
    const recipe = makeRecipe({ img: DEFAULT_RECIPE_IMAGE, recipeItemId: 'ri-1' });
    const { recipe: model } = buildOne({
      entries: [
        {
          recipe,
          access: { reason: 'teaser', teaserState: { hiddenFields: ['ingredients'] } },
        },
      ],
      recipeItemDefinition: { img: BOOK_IMG },
    });
    assert.equal(model.redaction.redacted, true);
    assert.notEqual(model.img, BOOK_IMG, 'the linked item icon must not leak');
    assert.equal(model.img, DEFAULT_RECIPE_IMAGE);
  });
});

describe('CraftingListingBuilder — mode label', () => {
  for (const [mode, key] of Object.entries(MODE_LABEL_KEYS)) {
    it(`labels ${mode} through the resolution-mode key map`, () => {
      const system = makeSystem({ resolutionMode: mode });
      const { recipe } = buildOne({ system });
      assert.equal(recipe.modeToken, mode);
      assert.equal(recipe.modeLabel, key);
    });
  }
});

describe('CraftingListingBuilder — crafting check', () => {
  it('simple mode: check is optional and usable from an authored roll formula', () => {
    const { recipe } = buildOne();
    assert.equal(recipe.check.usable, true);
    assert.equal(recipe.check.optional, true);
    assert.equal(recipe.check.mandatory, false);
  });

  it('simple mode: a disabled, formula-less optional check surfaces no card (null)', () => {
    const system = makeSystem({
      craftingCheck: { simple: { rollFormula: '   ' }, routed: {}, progressive: {} },
    });
    const { recipe } = buildOne({ system });
    assert.equal(
      recipe.check,
      null,
      'no empty DC-only card when the check is off, formula-less, and optional'
    );
  });

  it('routedByCheck mode: check is mandatory', () => {
    const system = makeSystem({
      resolutionMode: 'routedByCheck',
      craftingCheck: { simple: {}, routed: { rollFormula: '' }, progressive: {} },
    });
    const { recipe } = buildOne({ system });
    assert.equal(recipe.check.mandatory, true);
    assert.equal(recipe.check.optional, false);
    assert.equal(recipe.check.usable, false);
  });

  it('routedByIngredients: an authored simple check reads as required (it is rolled and can fail)', () => {
    const system = makeSystem({
      resolutionMode: 'routedByIngredients',
      craftingCheck: { simple: { rollFormula: '1d20', dc: 12 }, routed: {}, progressive: {} },
    });
    const { recipe } = buildOne({ system });
    assert.equal(recipe.check.usable, true);
    assert.equal(recipe.check.mandatory, true, 'an active simple check is not optional');
    assert.equal(recipe.check.optional, false);
    assert.equal(recipe.check.dc, 12, 'the pass/fail gate uses the simple DC');
  });

  it('routedByCheck + fixed: DC is nulled (tiers match by value range, not DC)', () => {
    const system = makeSystem({
      resolutionMode: 'routedByCheck',
      craftingCheck: { simple: {}, routed: { rollFormula: '1d20', dc: 12, type: 'fixed' }, progressive: {} },
    });
    const { recipe } = buildOne({ system });
    assert.equal(recipe.check.dc, null);
  });

  it('routedByCheck + relative: DC is preserved', () => {
    const system = makeSystem({
      resolutionMode: 'routedByCheck',
      craftingCheck: { simple: {}, routed: { rollFormula: '1d20', dc: 12, type: 'relative' }, progressive: {} },
    });
    const { recipe } = buildOne({ system });
    assert.equal(recipe.check.dc, 12);
  });

  it('routedByIngredients: no simple formula + checks off → no card (null)', () => {
    const system = makeSystem({
      resolutionMode: 'routedByIngredients',
      craftingCheck: { simple: {}, routed: {}, progressive: {} },
    });
    const { recipe } = buildOne({ system });
    assert.equal(
      recipe.check,
      null,
      'an ingredient-routed recipe with no authored check and checks off shows no card'
    );
  });

  it('routedByIngredients: no formula but checks enabled → keeps the GM misconfig note', () => {
    const system = makeSystem({
      resolutionMode: 'routedByIngredients',
      features: { craftingChecks: true },
      craftingCheck: { simple: {}, routed: {}, progressive: {} },
    });
    const { recipe } = buildOne({ system });
    assert.notEqual(recipe.check, null, 'checksEnabled keeps the card so the GM sees the note');
    assert.equal(recipe.check.usable, false);
    assert.equal(recipe.check.optional, true);
  });

  it('simple: an authored check is only required when checks are enabled', () => {
    const disabled = makeSystem({
      craftingCheck: { simple: { rollFormula: '1d20', dc: 10 }, routed: {}, progressive: {} },
    });
    assert.equal(buildOne({ system: disabled }).recipe.check.optional, true, 'checks disabled → optional');

    const enabled = makeSystem({
      features: { craftingChecks: true },
      craftingCheck: { simple: { rollFormula: '1d20', dc: 10 }, routed: {}, progressive: {} },
    });
    assert.equal(buildOne({ system: enabled }).recipe.check.mandatory, true, 'checks enabled → required');
  });

  it('alchemy checkMode=none: no check card (null)', () => {
    const system = makeSystem({
      resolutionMode: 'alchemy',
      alchemy: { checkMode: 'none' },
      craftingCheck: { simple: { rollFormula: '1d20', dc: 10 }, routed: {}, progressive: {} },
    });
    assert.equal(buildOne({ system }).recipe.check, null, 'None mode surfaces no crafting-check card');
  });

  it('alchemy checkMode=simple: mandatory pass/fail check, ungated by checksEnabled', () => {
    const system = makeSystem({
      resolutionMode: 'alchemy',
      alchemy: { checkMode: 'simple' },
      // checks disabled at the master toggle — alchemy simple is still mandatory
      craftingCheck: { enabled: false, simple: { rollFormula: '1d20', dc: 10 }, routed: {}, progressive: {} },
    });
    const check = buildOne({ system }).recipe.check;
    assert.equal(check.usable, true);
    assert.equal(check.mandatory, true, 'alchemy simple is mandatory regardless of checksEnabled');
    assert.equal(check.optional, false);
    assert.equal(check.dc, 10, 'the pass/fail gate uses the simple DC');
  });

  it('alchemy checkMode=tiered: mandatory routed check (routed slot); fixed nulls the DC', () => {
    const system = makeSystem({
      resolutionMode: 'alchemy',
      alchemy: { checkMode: 'tiered' },
      craftingCheck: {
        simple: {},
        routed: { rollFormula: '1d20', dc: 12, type: 'fixed' },
        progressive: {},
      },
    });
    const check = buildOne({ system }).recipe.check;
    assert.equal(check.usable, true);
    assert.equal(check.mandatory, true, 'alchemy tiered is mandatory');
    assert.equal(check.dc, null, 'a fixed routed check has no meaningful DC');
  });

  it('resolves the check formula against the actor via the injected resolver', () => {
    const system = makeSystem({
      craftingCheck: {
        simple: { rollFormula: '1d20 + @prof', dc: 15 },
        routed: {},
        progressive: {},
      },
    });
    const seen = [];
    const { recipe } = buildOne({
      system,
      resolveCheckFormula: (formula, actor) => {
        seen.push({ formula, actorId: actor?.id });
        return { display: formula.replace('@prof', '2'), resolved: true };
      },
    });
    assert.equal(recipe.check.resolvedFormula, '1d20 + 2');
    assert.equal(recipe.check.formulaResolved, true);
    assert.deepEqual(seen, [{ formula: '1d20 + @prof', actorId: 'actor-1' }]);
  });

  it('flags an unresolvable check formula as a formula error', () => {
    const { recipe } = buildOne({
      resolveCheckFormula: () => ({ display: '1d20 + NaN', resolved: false }),
    });
    assert.equal(recipe.check.resolvedFormula, '1d20 + NaN');
    assert.equal(recipe.check.formulaResolved, false);
  });

  it('leaves the check unresolved (null) when no resolver is wired', () => {
    const { recipe } = buildOne();
    assert.equal(recipe.check.resolvedFormula, null);
    assert.equal(recipe.check.formulaResolved, null);
  });
});

describe('CraftingListingBuilder — check DC resolution', () => {
  it('simple: the recipe difficulty tier DC wins over the static default (engine parity)', async () => {
    const system = makeSystem({
      craftingCheck: {
        simple: { rollFormula: '1d20', dc: 15, tiers: [{ id: 'common', name: 'Common', dc: 13 }] },
        routed: {},
        progressive: {},
      },
    });
    const tieredRecipe = makeRecipe({ checkTierId: 'common' });
    const { recipe } = buildOne({
      system,
      entries: [{ recipe: tieredRecipe, access: { reason: 'ok' } }],
    });
    assert.equal(recipe.check.dc, 13, 'the tier DC, not the system default of 15');
    assert.equal(
      recipe.check.dc,
      await engineDc(system, system.craftingCheck.simple, tieredRecipe),
      'the displayed DC equals the DC the engine rolls against'
    );
  });

  it('simple: a fractional tier DC is truncated to match the engine', async () => {
    const system = makeSystem({
      craftingCheck: {
        simple: { rollFormula: '1d20', dc: 15, tiers: [{ id: 'common', dc: 13.7 }] },
        routed: {},
        progressive: {},
      },
    });
    const tieredRecipe = makeRecipe({ checkTierId: 'common' });
    const { recipe } = buildOne({
      system,
      entries: [{ recipe: tieredRecipe, access: { reason: 'ok' } }],
    });
    assert.equal(recipe.check.dc, 13, 'Math.trunc(13.7)');
    assert.equal(recipe.check.dc, await engineDc(system, system.craftingCheck.simple, tieredRecipe));
  });

  it('simple: no checkTierId falls back to the truncated static DC', () => {
    const system = makeSystem({
      craftingCheck: {
        simple: { rollFormula: '1d20', dc: 15, tiers: [{ id: 'common', dc: 13 }] },
        routed: {},
        progressive: {},
      },
    });
    const { recipe } = buildOne({ system });
    assert.equal(recipe.check.dc, 15, 'the static default when no tier is selected');
  });

  it('simple: an unmatched checkTierId falls back to the static DC (distinct engine branch)', async () => {
    const system = makeSystem({
      craftingCheck: {
        simple: { rollFormula: '1d20', dc: 15, tiers: [{ id: 'common', dc: 13 }] },
        routed: {},
        progressive: {},
      },
    });
    const unmatchedRecipe = makeRecipe({ checkTierId: 'nope' });
    const { recipe } = buildOne({
      system,
      entries: [{ recipe: unmatchedRecipe, access: { reason: 'ok' } }],
    });
    assert.equal(recipe.check.dc, 15, 'an id that matches no tier falls back to the static DC');
    assert.equal(
      recipe.check.dc,
      await engineDc(system, system.craftingCheck.simple, unmatchedRecipe)
    );
  });

  it('simple: a dynamic (macro) DC shows no chip (null), not the static fallback', () => {
    // The non-null static dc is load-bearing: it makes `=== null` provably reject the old
    // `config.dc`-shown behaviour.
    const system = makeSystem({
      craftingCheck: {
        simple: { rollFormula: '1d20', dc: 15, dcMode: 'dynamic', macroUuid: 'Macro.abc' },
        routed: {},
        progressive: {},
      },
    });
    const { recipe } = buildOne({ system });
    assert.equal(recipe.check.dc, null, 'a browse-time listing never runs the macro');
  });

  it('routedByCheck + relative: the tier DC wins over the static routed DC (engine parity)', async () => {
    const system = makeSystem({
      resolutionMode: 'routedByCheck',
      craftingCheck: {
        simple: {},
        routed: {
          rollFormula: '1d20',
          dc: 12,
          type: 'relative',
          tiers: [{ id: 'hard', dc: 18 }],
        },
        progressive: {},
      },
    });
    const tieredRecipe = makeRecipe({ checkTierId: 'hard' });
    const { recipe } = buildOne({
      system,
      entries: [{ recipe: tieredRecipe, access: { reason: 'ok' } }],
    });
    assert.equal(recipe.check.dc, 18, 'the tier DC, not the static routed.dc of 12');
    assert.notEqual(recipe.check.dc, 12);
    assert.equal(
      recipe.check.dc,
      await engineDc(system, system.craftingCheck.routed, tieredRecipe),
      'the routed-relative display DC equals the engine-resolved DC'
    );
  });

  it('a rollFormula slot with no finite static DC shows no chip (deliberate divergence from the engine 15)', async () => {
    const system = makeSystem({
      craftingCheck: { simple: { rollFormula: '1d20' }, routed: {}, progressive: {} },
    });
    const { recipe } = buildOne({ system });
    assert.equal(recipe.check.dc, null, 'no chip where no DC is authored, unlike the engine 15');
    assert.equal(
      await engineDc(system, system.craftingCheck.simple, makeRecipe()),
      15,
      'the engine falls back to 15 — the builder intentionally does not chase it'
    );
  });

  it('teaser: a shown-results teaser surfaces the tier DC; a hidden-results teaser hides the check', () => {
    // Uses a tiered fixture (tier DC 13 ≠ static 15) so the actor-less
    // `_buildCheck(system, mode, recipe)` call site actually threads the recipe.
    const system = makeSystem({
      craftingCheck: {
        simple: { rollFormula: '1d20', dc: 15, tiers: [{ id: 'common', dc: 13 }] },
        routed: {},
        progressive: {},
      },
    });
    const shown = buildOne({
      system,
      entries: [
        {
          recipe: makeRecipe({ checkTierId: 'common', description: 'SECRET.' }),
          access: { reason: 'teaser', teaserState: { hiddenFields: ['ingredients'] } },
        },
      ],
    }).recipe;
    assert.equal(shown.redaction.redacted, true);
    assert.equal(shown.check.dc, 13, 'the shown-results teaser reports the tier DC, not the static default');

    const hidden = buildOne({
      system,
      entries: [
        {
          recipe: makeRecipe({ checkTierId: 'common', description: 'SECRET.' }),
          access: {
            reason: 'teaser',
            teaserState: { hiddenFields: ['ingredients', 'results', 'description'] },
          },
        },
      ],
    }).recipe;
    assert.equal(hidden.check, null, 'a hidden-results teaser leaks no check');
  });
});

describe('CraftingListingBuilder — check evaluation', () => {
  const skill = { source: 'attribute', expression: '@skills.craft.value' };
  const withEvaluation = (evaluation) =>
    makeSystem({
      craftingCheck: {
        simple: { rollFormula: '1d20 + @prof', dc: 15, evaluation },
        routed: {},
        progressive: {},
      },
    });

  it('derives the display formula with the check evaluation', () => {
    const seen = [];
    buildOne({
      system: withEvaluation({ direction: 'under' }),
      resolveCheckFormula: (formula, actor, context, evaluation) => {
        seen.push(evaluation);
        return { display: formula, resolved: true };
      },
    });
    assert.equal(seen.length, 1);
    assert.deepEqual(
      [seen[0].product, seen[0].direction, seen[0].target.source],
      ['sum', 'under', 'fixed'],
      'the normalized evaluation, not the sum/over default'
    );
  });

  it('shows a DC chip only for a summed roll-over fixed DC', () => {
    const dc = (evaluation) => buildOne({ system: withEvaluation(evaluation) }).recipe.check.dc;
    assert.equal(dc(undefined), 15);
    assert.equal(dc({ direction: 'over' }), 15);
    assert.equal(dc({ direction: 'under' }), null, 'a roll-under target is no DC to meet or beat');
    assert.equal(dc({ direction: 'over', target: skill }), null, 'a character value is no single DC');
    assert.equal(dc({ direction: 'under', target: skill }), null);
    assert.equal(dc({ product: 'count' }), null);
  });
});

describe('CraftingListingBuilder — success-counting check', () => {
  const format = (key, data) =>
    key === 'FABRICATE.Check.CountRoll.Pool'
      ? `${data.pool}d${data.die} · each ${data.comparison} ${data.threshold}`
      : key;
  const countSystem = (pool, extra = {}, features = { craftingChecks: true }) =>
    makeSystem({
      features,
      craftingCheck: {
        simple: {
          rollFormula: '1d20 + @prof',
          dc: 15,
          evaluation: { product: 'count', direction: 'under', pool: { die: 20, ...pool } },
          ...extra,
        },
        routed: {},
        progressive: {},
      },
    });
  const checkFor = (system, craftingActor = null, opts = {}) => {
    const builder = makeBuilder({ system, localize: format, ...opts });
    const { summaries } = builder.buildListing({ craftingActor, viewer: PLAYER });
    return builder.buildRecipeDetail({ recipeId: summaries[0].id, craftingActor, viewer: PLAYER }).check;
  };

  it('is usable, and so mandatory by the existing rules, with no retained formula, and shows no DC', () => {
    const actor = { id: 'a', items: [], system: {} };
    const check = checkFor(countSystem({ base: '2', threshold: '13' }, { rollFormula: '' }), actor);
    assert.deepEqual([check.usable, check.mandatory, check.optional, check.dc], [true, true, false, null]);
    const disabled = checkFor(countSystem({ base: '2', threshold: '13' }, { rollFormula: '' }, {}), actor);
    assert.ok(disabled, 'an active count check still surfaces its card with checks disabled');
    assert.deepEqual([disabled.usable, disabled.mandatory], [true, false]);
  });

  it('shows the pool line in place of the retained formula, resolved for the acting character', () => {
    const seen = [];
    const system = countSystem({ base: '@skills.smith.rank + 2.8', threshold: '13' }, { thresholdMode: 'exceed' });
    const actor = { id: 'a', items: [], getRollData: () => ({ skills: { smith: { rank: 4 } } }) };
    const check = checkFor(system, actor, { resolveCheckFormula: (formula) => seen.push(formula) });
    assert.deepEqual(
      [check.rollFormula, check.resolvedFormula, check.formulaResolved],
      ['(@skills.smith.rank + 2.8)d20 · each < 13', '6d20 · each < 13', true],
      'the authored line, then the pool 6.8 rounded down'
    );
    assert.deepEqual(seen, [], 'the inert 1d20 + @prof is never resolved or shown');
  });

  it('flags a pool the character cannot read, and shows the authored line without an actor', () => {
    const system = countSystem({ base: '@skills.smith.rank', threshold: '13' });
    const missing = checkFor(system, { id: 'a', items: [], getRollData: () => ({}) });
    assert.deepEqual(
      [missing.rollFormula, missing.resolvedFormula, missing.formulaResolved],
      ['(@skills.smith.rank)d20 · each ≤ 13', null, false]
    );
    const literal = countSystem({ base: '3', threshold: '13' });
    const builder = makeBuilder({ system: literal, localize: format });
    const summary = builder.buildListing({ craftingActor: null, viewer: PLAYER }).summaries[0];
    const teaserFree = builder.buildRecipeDetail({ recipeId: summary.id, craftingActor: null, viewer: PLAYER });
    assert.deepEqual(
      [teaserFree.check.rollFormula, teaserFree.check.resolvedFormula, teaserFree.check.formulaResolved],
      ['3d20 · each ≤ 13', null, null]
    );
  });

  it('brackets a threshold read from the character, and shows no line for a blank pool or threshold', () => {
    const line = (pool) => checkFor(countSystem(pool)).rollFormula;
    assert.equal(line({ base: '2', threshold: '@abilities.int.mod + 11' }), '2d20 · each ≤ (@abilities.int.mod + 11)');
    assert.equal(line({ base: '2', threshold: '-1.5' }), '2d20 · each ≤ -1.5');
    assert.equal(line({ base: '', threshold: '8' }), null, 'never "()d20"');
    assert.equal(line({ base: '2', threshold: ' ' }), null);
  });
});

describe('CraftingListingBuilder — a count check\'s successes needed', () => {
  const countCheck = (extra = {}) => ({
    rollFormula: '1d20', dc: 15,
    tiers: [{ id: 'hard', name: 'Hard', dc: 18, successes: 3 }, { id: 'open', name: 'Open', dc: 12, successes: null }],
    evaluation: { product: 'count', direction: 'over', pool: { die: 10, base: '4', threshold: '8', required: 2 } },
    ...extra,
  });
  const neededFor = ({ mode = 'simple', slot = 'simple', check = countCheck(), checkTierId = null } = {}) => {
    const system = makeSystem({
      resolutionMode: mode,
      features: { craftingChecks: true },
      craftingCheck: { simple: {}, routed: {}, progressive: {}, [slot]: check },
    });
    const builder = makeBuilder({ system, entries: [{ recipe: makeRecipe({ checkTierId }), access: { reason: 'ok' } }] });
    const { summaries } = builder.buildListing({ craftingActor: null, viewer: PLAYER });
    const detail = builder.buildRecipeDetail({ recipeId: summaries[0].id, craftingActor: null, viewer: PLAYER });
    return detail.check;
  };

  it('reads the recipe tier\'s successes, else the pool\'s, and never a DC', () => {
    const plain = neededFor();
    assert.deepEqual([plain.successesNeeded, plain.dc], [2, null]);
    assert.equal(neededFor({ checkTierId: 'hard' }).successesNeeded, 3, 'the tier\'s successes, not its DC 18');
    assert.equal(neededFor({ checkTierId: 'open' }).successesNeeded, 2, 'a tier with none falls back to the pool');
    assert.equal(
      neededFor({ mode: 'routedByCheck', slot: 'routed', check: countCheck({ type: 'relative' }) }).successesNeeded,
      2,
      'a relative ladder is anchored on the count'
    );
  });

  it('names no count where nothing grades against one, and leaves a summed check unchanged', () => {
    const absent = (check) => !Object.hasOwn(check, 'successesNeeded');
    assert.ok(absent(neededFor({ mode: 'routedByCheck', slot: 'routed', check: countCheck({ type: 'fixed' }) })));
    assert.ok(absent(neededFor({ mode: 'progressive', slot: 'progressive' })));
    assert.ok(absent(neededFor({ check: countCheck({ dcMode: 'dynamic', macroUuid: 'Macro.x' }) })), 'a macro sets it');
    const summed = neededFor({ check: countCheck({ evaluation: undefined }) });
    assert.ok(absent(summed));
    assert.equal(summed.dc, 15);
  });
});

describe('CraftingListingBuilder — outcome tiers', () => {
  function routedSystem() {
    return makeSystem({
      resolutionMode: 'routedByCheck',
      craftingCheck: {
        simple: {},
        routed: {
          rollFormula: '1d20',
          type: 'fixed',
          fixedOutcomes: [
            { id: 't1', name: 'Success', success: true },
            { id: 't2', name: 'Failure', success: false },
          ],
        },
        progressive: {},
      },
    });
  }

  it('is null for non-routedByCheck modes', () => {
    const { recipe } = buildOne();
    assert.equal(recipe.outcomeTiers, null);
  });

  it('routes only success tiers; a failure tier carries empty awardedResults', () => {
    const { recipe } = buildOne({ system: routedSystem() });
    assert.equal(recipe.outcomeTiers.length, 2);
    const [success, failure] = recipe.outcomeTiers;
    assert.equal(success.success, true);
    assert.deepEqual(success.names, ['Success']);
    // Single-result-group exemption: the lone group is awarded without a name/tier map.
    assert.equal(success.awardedResults.length, 1);
    assert.deepEqual(success.awardedResults[0], {
      name: 'Iron Sword',
      img: 'icons/sword.webp',
      qty: 2,
    });
    assert.equal(failure.success, false);
    assert.deepEqual(failure.names, ['Failure']);
    assert.deepEqual(failure.awardedResults, [], 'a failure-only tier awards nothing');
  });

  it('routedByCheck top-level result list is empty (awards are per tier)', () => {
    const { recipe } = buildOne({ system: routedSystem() });
    assert.deepEqual(recipe.result.items, []);
  });

  // System of five tiers routing to two result groups by explicit tier assignment:
  // Flawed/Standard/Fine → Bronze (Iron Sword ×2), Masterwork → Steel (Steel Sword ×1),
  // Ruined → failure. Used to exercise same-signature collapsing.
  function collapseSetup() {
    const system = makeSystem({
      resolutionMode: 'routedByCheck',
      components: [
        { id: 'c1', name: 'Iron Sword', img: 'icons/sword.webp' },
        { id: 'c2', name: 'Steel Sword', img: 'icons/steel.webp' },
      ],
      craftingCheck: {
        simple: {},
        routed: {
          rollFormula: '1d20',
          type: 'fixed',
          fixedOutcomes: [
            { id: 't-flawed', name: 'Flawed', success: true },
            { id: 't-standard', name: 'Standard', success: true },
            { id: 't-fine', name: 'Fine', success: true },
            { id: 't-master', name: 'Masterwork', success: true },
            { id: 't-ruined', name: 'Ruined', success: false },
          ],
        },
        progressive: {},
      },
    });
    const recipe = makeRecipe({
      resultGroups: [
        {
          id: 'g-bronze',
          name: 'Bronze',
          checkOutcomeIds: ['t-flawed', 't-standard', 't-fine'],
          results: [{ componentId: 'c1', quantity: 2 }],
        },
        {
          id: 'g-steel',
          name: 'Steel',
          checkOutcomeIds: ['t-master'],
          results: [{ componentId: 'c2', quantity: 1 }],
        },
      ],
    });
    return { system, recipe };
  }

  it('collapses tiers with an identical result signature into one entry', () => {
    const { system, recipe } = collapseSetup();
    const { recipe: model } = buildOne({
      system,
      entries: [{ recipe, access: { reason: 'ok' } }],
    });
    // Flawed/Standard/Fine collapse (Iron Sword ×2); Masterwork distinct; Ruined failure.
    assert.equal(model.outcomeTiers.length, 3);
    const [shared, master, ruined] = model.outcomeTiers;
    assert.deepEqual(shared.names, ['Flawed', 'Standard', 'Fine']);
    // Every merged tier's id rides along, so a roll routed through any of them finds this row.
    assert.equal(shared.id, 't-flawed');
    assert.deepEqual(shared.ids, ['t-flawed', 't-standard', 't-fine']);
    assert.deepEqual(master.ids, ['t-master']);
    assert.deepEqual(ruined.ids, ['t-ruined']);
    assert.equal(shared.success, true);
    assert.deepEqual(shared.awardedResults, [
      { name: 'Iron Sword', img: 'icons/sword.webp', qty: 2 },
    ]);
    assert.deepEqual(master.names, ['Masterwork']);
    assert.deepEqual(master.awardedResults, [
      { name: 'Steel Sword', img: 'icons/steel.webp', qty: 1 },
    ]);
    assert.deepEqual(ruined.names, ['Ruined']);
    assert.deepEqual(ruined.awardedResults, []);
  });

  // A success tier whose roll routes to no group awards nothing too, and still never shares the
  // failure tier's row: the success flag is part of the collapse key.
  it('keeps a success tier awarding nothing apart from an earlier failure tier', () => {
    const system = makeSystem({
      resolutionMode: 'routedByCheck',
      components: [{ id: 'c2', name: 'Steel Sword', img: 'icons/steel.webp' }],
      craftingCheck: {
        simple: {},
        routed: {
          rollFormula: '1d20',
          type: 'fixed',
          fixedOutcomes: [
            { id: 't-ruined', name: 'Ruined', success: false },
            { id: 't-lucky', name: 'Lucky', success: true },
            { id: 't-master', name: 'Masterwork', success: true },
          ],
        },
        progressive: {},
      },
    });
    const recipe = makeRecipe({
      resultGroups: [
        { id: 'g-steel', name: 'Steel', checkOutcomeIds: ['t-master'], results: [{ componentId: 'c2', quantity: 1 }] },
        { id: 'g-none', name: 'None', checkOutcomeIds: ['t-elsewhere'], results: [{ componentId: 'c2', quantity: 2 }] },
      ],
    });
    const { recipe: model } = buildOne({ system, entries: [{ recipe, access: { reason: 'ok' } }] });
    const [ruined, lucky] = model.outcomeTiers;
    assert.deepEqual(lucky.awardedResults, [], 'the lucky tier routes to nothing');
    assert.deepEqual(
      model.outcomeTiers.slice(0, 2).map((tier) => [tier.ids, tier.success]),
      [
        [['t-ruined'], false],
        [['t-lucky'], true],
      ]
    );
    assert.equal(ruined.awardedResults.length, 0);
  });

  it('collapses multiple no-award (failure) tiers into a single entry', () => {
    const system = makeSystem({
      resolutionMode: 'routedByCheck',
      craftingCheck: {
        simple: {},
        routed: {
          rollFormula: '1d20',
          type: 'fixed',
          fixedOutcomes: [
            { id: 't1', name: 'Success', success: true },
            { id: 't2', name: 'Ruined', success: false },
            { id: 't3', name: 'Botched', success: false },
          ],
        },
        progressive: {},
      },
    });
    const { recipe } = buildOne({ system });
    assert.equal(recipe.outcomeTiers.length, 2);
    const [success, failure] = recipe.outcomeTiers;
    assert.deepEqual(success.names, ['Success']);
    assert.equal(failure.success, false);
    assert.deepEqual(failure.names, ['Ruined', 'Botched']);
    assert.deepEqual(failure.ids, ['t2', 't3']);
    assert.deepEqual(failure.awardedResults, []);
  });
});

describe('CraftingListingBuilder — default result projection', () => {
  it('resolves the default result items against the system component library', () => {
    const { recipe } = buildOne();
    assert.deepEqual(recipe.result.items, [
      { name: 'Iron Sword', img: 'icons/sword.webp', qty: 2 },
    ]);
    assert.deepEqual(recipe.duration, { minutes: 0, hours: 2, days: 0, months: 0, years: 0 });
  });

  it('falls back to the unknown-component label for an unresolved component id', () => {
    const recipe = makeRecipe({
      resultGroups: [
        {
          id: 'g1',
          name: 'Default',
          checkOutcomeIds: [],
          results: [{ componentId: 'missing', quantity: 1 }],
        },
      ],
    });
    const { recipe: model } = buildOne({ entries: [{ recipe, access: { reason: 'ok' } }] });
    assert.equal(model.result.items[0].name, 'FABRICATE.Labels.UnknownComponent');
  });
});

describe('CraftingListingBuilder — per-option products', () => {
  it('projects each ingredient set to the products of its routed result group', () => {
    const system = makeSystem({
      resolutionMode: 'routedByIngredients',
      components: [
        { id: 'c1', name: 'Iron Sword', img: 'icons/iron.webp' },
        { id: 'c2', name: 'Steel Sword', img: 'icons/steel.webp' },
      ],
    });
    const recipe = makeRecipe({
      ingredientSets: [
        { id: 'set-1', name: 'Iron route', resultGroupId: 'g1' },
        { id: 'set-2', name: 'Steel route', resultGroupId: 'g2' },
      ],
      resultGroups: [
        {
          id: 'g1',
          name: 'Iron',
          checkOutcomeIds: [],
          results: [{ componentId: 'c1', quantity: 2 }],
        },
        {
          id: 'g2',
          name: 'Steel',
          checkOutcomeIds: [],
          results: [{ componentId: 'c2', quantity: 1 }],
        },
      ],
    });

    const { recipe: model } = buildOne({
      system,
      entries: [{ recipe, access: { reason: 'ok' } }],
    });

    const [iron, steel] = model.ingredientSets;
    assert.deepEqual(iron.products, [{ name: 'Iron Sword', img: 'icons/iron.webp', qty: 2 }]);
    assert.deepEqual(steel.products, [{ name: 'Steel Sword', img: 'icons/steel.webp', qty: 1 }]);
  });

  it('leaves per-option products empty for routedByCheck (output is per tier)', () => {
    const system = makeSystem({
      resolutionMode: 'routedByCheck',
      craftingCheck: { simple: {}, routed: { rollFormula: '1d20' }, progressive: {} },
    });
    const { recipe } = buildOne({ system });
    for (const set of recipe.ingredientSets) {
      assert.deepEqual(set.products, [], 'a routed-by-check set advertises no per-option products');
    }
  });
});

// Progressive stage list — stages, thresholds and redaction

describe('CraftingListingBuilder — progressive stages', () => {
  const PROGRESSIVE_SYSTEM = {
    ...makeSystem(),
    resolutionMode: 'progressive',
    craftingCheck: {
      simple: {},
      routed: {},
      progressive: { rollFormula: '2d6', awardMode: 'equal' },
    },
    components: [
      { id: 'c1', name: 'Iron Sword', img: 'icons/sword.webp', difficulty: 3 },
      { id: 'c2', name: 'Steel Sword', img: 'icons/steel.webp', difficulty: 5 },
      { id: 'c3', name: 'Mythril Sword', img: 'icons/mythril.webp', difficulty: 4 },
    ],
  };

  const PROGRESSIVE_GROUPS = [
    {
      id: 'g1',
      name: 'Stages',
      checkOutcomeIds: [],
      results: [
        { id: 'r1', componentId: 'c1', quantity: 1 },
        { id: 'r2', componentId: 'c2', quantity: 1 },
        { id: 'r3', componentId: 'c3', quantity: 1 },
      ],
    },
  ];

  const progressiveOpts = (recipeOverrides = {}, system = PROGRESSIVE_SYSTEM) => ({
    system,
    entries: [
      {
        recipe: makeRecipe({ resultGroups: PROGRESSIVE_GROUPS, ...recipeOverrides }),
        access: { reason: 'ok' },
      },
    ],
  });

  it('a progressive recipe surfaces its FULL authored stage list while browsing', () => {
    // The bug this fixes: browsing has no roll, so `checkResult: null` made
    // `initialRemaining` 0 and `awarded` always []. The player saw an empty output list.
    const { recipe } = buildOne(progressiveOpts());
    assert.equal(
      recipe.progressiveStages.length,
      3,
      'every authored stage shows, not the zero-budget award'
    );
    assert.deepEqual(
      recipe.progressiveStages.map((stage) => stage.id),
      ['r1', 'r2', 'r3'],
      'in authored order'
    );
  });

  it('stages carry the display fields the stage list renders', () => {
    const { recipe } = buildOne(progressiveOpts());
    assert.deepEqual(recipe.progressiveStages[0], {
      id: 'r1',
      componentId: 'c1',
      name: 'Iron Sword',
      img: 'icons/sword.webp',
      difficulty: 3,
      threshold: 3,
      detailsKey: 'result:r1',
      qty: 1,
    });
  });

  it('thresholds are CUMULATIVE, computed through the real difficulty lookup', () => {
    // costFor parity: this harness wires a REAL ResolutionModeService, so this asserts
    // the builder spends the same numbers the engine does — not just that the helper works.
    const { recipe } = buildOne(progressiveOpts());
    assert.deepEqual(
      recipe.progressiveStages.map((stage) => stage.threshold),
      [3, 8, 12],
      'equal mode: 3, 3+5, 3+5+4'
    );
  });

  it('the award mode changes the thresholds (exceed is strict)', () => {
    const system = {
      ...PROGRESSIVE_SYSTEM,
      craftingCheck: {
        ...PROGRESSIVE_SYSTEM.craftingCheck,
        progressive: { rollFormula: '2d6', awardMode: 'exceed' },
      },
    };
    const { recipe } = buildOne(progressiveOpts({}, system));
    assert.deepEqual(
      recipe.progressiveStages.map((stage) => stage.threshold),
      [4, 9, 13],
      'exceed: one above each cumulative sum'
    );
  });

  it('a stage whose component has no difficulty omits the threshold', () => {
    const system = {
      ...PROGRESSIVE_SYSTEM,
      components: [
        { id: 'c1', name: 'Iron Sword', img: 'icons/sword.webp', difficulty: 3 },
        { id: 'c2', name: 'Steel Sword', img: 'icons/steel.webp' },
        { id: 'c3', name: 'Mythril Sword', img: 'icons/mythril.webp', difficulty: 4 },
      ],
    };
    const { recipe } = buildOne(progressiveOpts({}, system));
    assert.equal(recipe.progressiveStages[1].difficulty, null, 'no invented 0');
    assert.equal(recipe.progressiveStages[1].threshold, null, 'and no invented threshold');
    assert.equal(
      recipe.progressiveStages[2].threshold,
      7,
      'the skipped stage consumes no budget, so the next is 3+4 and not 3+0+4'
    );
  });

  it('a non-progressive recipe has no stage list', () => {
    const { recipe } = buildOne();
    assert.deepEqual(recipe.progressiveStages, []);
  });

  it('projects progressiveAwardMode so the store can RECOMPUTE thresholds after a reorder', () => {
    // A threshold belongs to a stage's POSITION, so reordering invalidates the baked values and the
    // store must recompute — which it cannot do without the mode.
    assert.equal(buildOne(progressiveOpts()).recipe.progressiveAwardMode, 'equal');
    const system = {
      ...PROGRESSIVE_SYSTEM,
      craftingCheck: {
        ...PROGRESSIVE_SYSTEM.craftingCheck,
        progressive: { rollFormula: '2d6', awardMode: 'partial' },
      },
    };
    assert.equal(buildOne(progressiveOpts({}, system)).recipe.progressiveAwardMode, 'partial');
  });

  it('progressiveAwardMode is null outside progressive mode', () => {
    assert.equal(buildOne().recipe.progressiveAwardMode, null);
  });

  it('a teaser still carries progressiveAwardMode (a system rule, not a spoiler)', () => {
    // The stage list is redacted to [], but the shape stays uniform so the store never
    // branches on a missing key.
    const { recipe } = buildOne({
      system: PROGRESSIVE_SYSTEM,
      entries: [
        {
          recipe: makeRecipe({ resultGroups: PROGRESSIVE_GROUPS }),
          access: {
            reason: 'teaser',
            teaserState: { hiddenFields: ['ingredients', 'results', 'description'] },
          },
        },
      ],
    });
    assert.deepEqual(recipe.progressiveStages, []);
    assert.equal(recipe.progressiveAwardMode, 'equal');
  });

  it('projects allowPlayerResultReorder, defaulting true', () => {
    assert.equal(buildOne(progressiveOpts()).recipe.allowPlayerResultReorder, true);
    assert.equal(
      buildOne(progressiveOpts({ allowPlayerResultReorder: false })).recipe
        .allowPlayerResultReorder,
      false,
      'an authored false reaches the player model'
    );
  });

  it('REDACTION: a DISCOVERY teaser leaks NO stages (mutation: delete the guard)', () => {
    // The teaser is the surface whose entire purpose is not showing a player what the
    // recipe makes. A missing guard leaks names, images, difficulties and thresholds.
    const { recipe } = buildOne({
      system: PROGRESSIVE_SYSTEM,
      entries: [
        {
          recipe: makeRecipe({ resultGroups: PROGRESSIVE_GROUPS }),
          access: {
            reason: 'teaser',
            teaserState: { hiddenFields: ['ingredients', 'results', 'description'] },
          },
        },
      ],
    });
    assert.equal(recipe.browseStatus, CRAFTING_BROWSE_STATUS.DISCOVERY);
    assert.deepEqual(recipe.progressiveStages, [], 'no stages leak to an undiscovered recipe');
  });

  it('REDACTION: a teaser that hides only ingredients still shows its stages', () => {
    const { recipe } = buildOne({
      system: PROGRESSIVE_SYSTEM,
      entries: [
        {
          recipe: makeRecipe({ resultGroups: PROGRESSIVE_GROUPS }),
          access: { reason: 'teaser', teaserState: { hiddenFields: ['ingredients'] } },
        },
      ],
    });
    assert.equal(recipe.progressiveStages.length, 3, 'the showResults true branch');
  });
});

// Progressive component complications — the PLAYER forecast, which the crafting
// read-model publishes on the same stage rows the stage list already renders.

describe('CraftingListingBuilder — progressive complication forecast', () => {
  const systemWith = (complications) => ({
    ...makeSystem(),
    resolutionMode: 'progressive',
    craftingCheck: {
      simple: {},
      routed: {},
      progressive: { rollFormula: '2d6', awardMode: 'equal' },
    },
    components: [
      { id: 'c1', name: 'Iron Sword', img: 'icons/sword.webp', difficulty: 3, complications },
      { id: 'c2', name: 'Steel Sword', img: 'icons/steel.webp', difficulty: 5 },
    ],
  });

  const GROUPS = [
    {
      id: 'g1',
      name: 'Stages',
      checkOutcomeIds: [],
      results: [
        { id: 'r1', componentId: 'c1' },
        { id: 'r2', componentId: 'c2' },
        { id: 'r3', componentId: 'c1' },
      ],
    },
  ];

  /** @param {?function} tune mutate the system before the build, e.g. to author check blocks. */
  const stagesFor = (complications, tune = null) => {
    const system = systemWith(complications);
    tune?.(system);
    return buildOne({
      system,
      entries: [{ recipe: makeRecipe({ resultGroups: GROUPS }), access: { reason: 'ok' } }],
    }).recipe.progressiveStages;
  };

  it('attaches the forecast per RESULT ENTRY, never once per component', () => {
    const stages = stagesFor([authoredComplication()]);
    assert.deepEqual(
      stages.map((stage) => (stage.complications ?? []).map((entry) => entry.name)),
      [['Shrapnel'], [], ['Shrapnel']],
      'the same component staged twice is warned about on both entries'
    );
    assert.ok(!('complications' in stages[1]), 'and the untouched entry keeps no key');
  });

  it('never claims a crafting stage FIRED: crafting has no run record to read one from', () => {
    const stages = stagesFor([authoredComplication()]);
    assert.deepEqual(
      stages.flatMap((stage) => (stage.complications ?? []).map((entry) => entry.fired)),
      [false, false],
      'forecast-only, which is also the un-rolled state'
    );
  });

  it('forecasts against the CRAFTING activity, which the read-model it feeds is', () => {
    // `appliesToActivity` is an equality test on one flag, so the token this builder passes decides
    // both halves at once: with the wrong one a crafting-only complication vanishes from the recipe
    // panel and a salvage-only one is advertised on it.
    const stages = stagesFor([
      authoredComplication({ id: 'x1', name: 'Quench', activity: 'crafting' }),
      authoredComplication({ id: 'x2', name: 'Slip', activity: 'salvage' }),
    ]);
    assert.deepEqual(
      stages.map((stage) => (stage.complications ?? []).map((entry) => entry.name)),
      [['Quench'], [], ['Quench']],
      'the crafting-only complication is forecast on both of its entries; the salvage-only one is not'
    );
  });

  it("filters the forecast with the RECIPE check block's trigger ids, not salvage's", () => {
    // The mirror of the salvage-side assertion in `progressive-stage-complications.test.js`, and it
    // fails CLOSED rather than open: read from the wrong block — or from nothing — and
    // `checkTriggerIdsOf` yields ids this complication does not name, so a complication the runtime
    // WILL fire is silently absent from the player's forecast.
    const stages = stagesFor(
      [
        authoredComplication({ id: 'x1', name: 'Quench', when: { checkTrigger: 'craft-1' } }),
        authoredComplication({ id: 'x2', name: 'Slip', when: { checkTrigger: 'salv-1' } }),
      ],
      (system) => {
        system.craftingCheck.progressive.checkBreakage = { triggers: [{ id: 'craft-1' }] };
        // A DIFFERENT id space, deliberately: a forecast filtered against it would drop the
        // recipe's own complication and admit one this recipe can never fire.
        system.salvageCraftingCheck = {
          progressive: { checkBreakage: { triggers: [{ id: 'salv-1' }] } },
        };
      }
    );

    assert.deepEqual(
      stages.map((stage) => (stage.complications ?? []).map((entry) => entry.name)),
      [['Quench'], [], ['Quench']],
      'the trigger the recipe block owns can fire, and the salvage block trigger cannot'
    );
  });

  it('drops a gmOnly complication and leaves the stage rows byte-identical', () => {
    const none = stagesFor([]);
    const gmOnly = stagesFor([authoredComplication({ visibility: 'gmOnly' })]);
    assert.equal(JSON.stringify(gmOnly), JSON.stringify(none));
    const keys = 'id,componentId,name,img,difficulty,threshold,detailsKey,qty';
    assert.equal(Object.keys(none[0]).join(','), keys);
  });

  it('REDACTION: a teaser that hides results surfaces no forecast either', () => {
    const { recipe } = buildOne({
      system: systemWith([authoredComplication()]),
      entries: [
        {
          recipe: makeRecipe({ resultGroups: GROUPS }),
          access: { reason: 'teaser', teaserState: { hiddenFields: ['results'] } },
        },
      ],
    });
    assert.deepEqual(recipe.progressiveStages, []);
  });
});

describe('CraftingListingBuilder — the check card names a roll-under or character-value target', () => {
  const format = (key, data) => localized(key, data);
  const skill = { source: 'attribute', expression: '@skills.smith.level' };
  const SERA = { id: 'actor-1', name: 'Sera Vane', items: [], getRollData: () => ({ skills: { smith: { level: 12 } } }) };
  const checkOf = (simple, { actor = SERA, recipe = makeRecipe(), ...options } = {}) => {
    const builder = makeBuilder({
      system: makeSystem({ craftingCheck: { simple: { rollFormula: '1d20', dc: 12, ...simple }, routed: {}, progressive: {} } }),
      entries: [{ recipe, access: { reason: 'ok' } }],
      localize: format,
      ...options,
    });
    return builder.buildRecipeDetail({ recipeId: recipe.id, craftingActor: actor, viewer: PLAYER }).check;
  };

  it('states a fixed roll-under target with its comparison, and a sum/over card keeps its DC chip alone', () => {
    const under = checkOf({ evaluation: { direction: 'under' } });
    assert.deepEqual(under.target, { direction: 'under', text: T.line(12), source: '' });
    assert.equal(under.dc, null);
    const exceed = checkOf({ evaluation: { direction: 'under' }, thresholdMode: 'exceed' });
    assert.equal(exceed.target.text, T.line(12, 'StayUnder'));
    const over = checkOf({});
    assert.equal(over.dc, 12);
    assert.ok(!Object.hasOwn(over, 'target'), 'a sum/over fixed card is unchanged');
  });

  it("names a character value by the character's name, the typed formula and the tier's adjustment", () => {
    const recipe = makeRecipe({ checkTierId: 'hard' });
    const tiers = [{ id: 'hard', name: 'Hard Work', adjustment: -2 }];
    assert.deepEqual(checkOf({ evaluation: { direction: 'under', target: skill }, tiers }, { recipe }).target, {
      direction: 'under',
      text: T.line(10),
      source: T.facts(T.sera(12), T.adjustment('Hard Work', '−2')),
    });
    const multiplied = { ...skill, adjustmentKind: 'multiply', baseAdjustment: 0.5 };
    assert.deepEqual(checkOf({ evaluation: { direction: 'over', target: multiplied } }).target, {
      direction: 'over',
      text: T.line(6, 'MeetOrBeat'),
      source: T.facts(T.sera(12), T.difficulty('×½')),
    });
  });

  it('names no target for a routed or progressive slot, whatever its source', () => {
    const slotCheck = (resolutionMode, slots) =>
      makeBuilder({
        system: makeSystem({
          resolutionMode,
          craftingCheck: { simple: {}, routed: {}, progressive: {}, ...slots },
        }),
        localize: format,
      }).buildRecipeDetail({ recipeId: 'recipe-1', craftingActor: SERA, viewer: PLAYER }).check;
    const outcomes = {
      relativeOutcomes: [{ id: 'ok', name: 'Ok', success: true, dc: 0 }],
      fixedOutcomes: [{ id: 'ok', name: 'Ok', success: true, start: 1, end: 100 }],
    };
    for (const type of ['fixed', 'relative']) {
      const routed = { type, rollFormula: '1d100', dc: 50, ...outcomes };
      for (const evaluation of [{ direction: 'under', target: skill }, { direction: 'under' }]) {
        const check = slotCheck('routedByCheck', { routed: { ...routed, evaluation } });
        assert.ok(check, `${type}: the routed card renders`);
        assert.ok(!Object.hasOwn(check, 'target'), `${type} ${JSON.stringify(evaluation)}`);
      }
    }
    for (const evaluation of [{ direction: 'over', target: skill }, { direction: 'under' }]) {
      const progressive = slotCheck('progressive', {
        progressive: { rollFormula: '1d20', evaluation },
      });
      assert.ok(progressive && !Object.hasOwn(progressive, 'target'), JSON.stringify(evaluation));
    }
  });

  it('describes no fixed-range check even when handed one directly', () => {
    const target = describeCheckTarget({
      config: { type: 'fixed', rollFormula: '1d100' },
      recipe: makeRecipe(),
      evaluation: { product: 'sum', direction: 'under', target: skill },
      anchor: NaN,
      actor: SERA,
      localize: format,
    });
    assert.equal(target, null);
  });

  it('names no target for a dynamic (macro) roll-under check', () => {
    assert.ok(!Object.hasOwn(checkOf({ evaluation: { direction: 'under' }, dcMode: 'dynamic' }), 'target'));
  });

  describe('a held Tool bonus on the card', () => {
    const toolState = (expression, extra = {}) => ({
      available: true,
      bonusEligible: true,
      contributionInput: { tool: { id: `t-${expression}`, bonus: { enabled: true, expression } }, primaryActor: SERA },
      ...extra,
    });
    const cardWith = (statesBySet, sets = [{ id: 'set-1' }], localize = format) => {
      const builder = makeBuilder({
        system: makeSystem({ craftingCheck: { simple: { rollFormula: '1d20', dc: 11, evaluation: { direction: 'under' } }, routed: {}, progressive: {} } }),
        entries: [{ recipe: makeRecipe({ ingredientSets: sets }), access: { reason: 'ok' } }],
        localize,
      });
      // The per-set evaluation the detail already runs answers each set's tool states.
      builder.recipeManager.evaluateCraftability = (_sources, view) =>
        makeCraftability({ toolStates: statesBySet[view.ingredientSets?.[0]?.id] ?? [] });
      return builder.buildRecipeDetail({ recipeId: 'recipe-1', craftingActor: SERA, viewer: PLAYER }).check.target;
    };

    it('adds a held flat Tool bonus exactly as the prompt chip does', async () => {
      const held = cardWith({ 'set-1': [toolState('2')] });
      const facts = T.facts(T.base(11), T.tools('+2'));
      assert.deepEqual(held, { direction: 'under', text: T.line(13), source: facts });
      const card = cardWith({ 'set-1': [toolState('2')] }, undefined, T.english);
      const surface = stubPromptSurface(() => null);
      try {
        await promptJournalStageCheck({
          label: 'Iron Sword', displayFormula: '1d20', target: 11, direction: 'under', comparison: 'meet',
          ...underTargetPromptFields({ product: 'sum', direction: 'under' }, { toolContributions: [{ value: 2 }] }),
        });
      } finally {
        surface.restore();
      }
      const chip = rollPromptTarget(surface.view, []);
      assert.deepEqual([card.text, card.source], [chip.chipText, chip.source], 'the card agrees with the chip');
    });

    it('names a rolled Tool bonus as pending, and omits an unheld, ineligible or absent one', () => {
      assert.equal(cardWith({ 'set-1': [toolState('1d4')] }).text, T.line(T.pending(11, '1d4')));
      for (const states of [[], [toolState('2', { available: false })], [toolState('2', { bonusEligible: false })]]) {
        assert.equal(cardWith({ 'set-1': states }).text, T.line(11));
      }
    });

    it('treats an unresolvable non-dice bonus as absent, not pending', () => {
      assert.equal(cardWith({ 'set-1': [toolState('@skills.missing + 2')] }).text, T.line(11));
    });

    it('omits the bonus when it depends on which set the prompt is given (an ambiguous choice)', () => {
      const sets = [{ id: 'set-1' }, { id: 'set-2' }];
      const differing = cardWith({ 'set-1': [toolState('2')], 'set-2': [toolState('3')] }, sets);
      assert.equal(differing.text, T.line(11));
      assert.equal(
        cardWith({ 'set-1': [toolState('2')], 'set-2': [toolState('2')] }, sets).text,
        T.line(13),
        'the same bonus whichever set is used is no choice at all'
      );
    });

    it('omits an ambiguous rolled bonus rather than merging different dice into one pending value', () => {
      const sets = [{ id: 'set-1' }, { id: 'set-2' }];
      assert.equal(
        cardWith({ 'set-1': [toolState('1d4')], 'set-2': [toolState('1d6')] }, sets).text,
        T.line(11)
      );
    });

    it('reads the whole-recipe tool states when the recipe has no ingredient sets', () => {
      assert.equal(cardWith({ undefined: [toolState('2')] }, []).text, T.line(13));
    });
  });

  it('says a character value cannot be read rather than invent one, and names none with no character', () => {
    const missing = checkOf({ evaluation: { direction: 'under', target: { ...skill, expression: '@skills.gone' } } });
    assert.deepEqual(missing.target, { unresolved: T.unresolved() });
    assert.ok(!Object.hasOwn(checkOf({ evaluation: { target: skill } }, { actor: null }), 'target'));
  });

  it('never appends a roll-under benefit to the formula, and names it in the target as the prompt does', () => {
    const resolveCheckFormula = (formula, actor, craftingModifier, evaluation) =>
      resolveCheckFormulaDisplay(formula, actor, craftingModifier, FORMULA_ROLL, evaluation);
    const system = (direction) => ({
      craftingCheck: {
        simple: { rollFormula: '1d20', dc: 12, evaluation: { direction } },
        routed: {},
        progressive: {},
        defaultModifierPolicy: 'addAll',
        defaultModifierIds: ['steady'],
      },
      modifiers: [{ id: 'steady', label: 'Steady hands', expression: '2' }],
    });
    const shown = (direction) => {
      const builder = makeBuilder({ system: makeSystem(system(direction)), localize: format, resolveCheckFormula });
      return builder.buildRecipeDetail({ recipeId: 'recipe-1', craftingActor: SERA, viewer: PLAYER }).check;
    };
    assert.match(shown('over').resolvedFormula, /\+ 2/, 'positive control: over appends the modifier');
    const under = shown('under');
    assert.equal(under.resolvedFormula, '1d20', 'under, the benefit raises the target instead');
    assert.deepEqual(
      under.target,
      { direction: 'under', text: T.line(14), source: T.facts(T.base(12), T.modifiers('+2')) },
      'the card target includes the applied modifier, as the prompt chip does'
    );
  });
});

describe('CraftingListingBuilder — a check that cannot roll for this character', () => {
  const UNROLLABLE = CRAFTING_BROWSE_STATUS.CHECK_UNROLLABLE;
  const smith = { source: 'attribute', expression: '@skills.smith.level' };
  const SERA = { id: 'actor-1', items: [], getRollData: () => ({ skills: { smith: { level: 12 } } }) };
  const BARE = { id: 'actor-1', items: [], getRollData: () => ({}) };
  const statusFor = (
    actor,
    { resolutionMode = 'simple', simple = {}, progressive = {}, craftability = makeCraftability() } = {}
  ) => {
    const builder = makeBuilder({
      craftability,
      system: makeSystem({
        resolutionMode,
        craftingCheck: { simple: { rollFormula: '1d20', dc: 12, ...simple }, routed: {}, progressive },
      }),
    });
    const listing = builder.buildListing({ craftingActor: actor, viewer: PLAYER });
    const detail = builder.buildRecipeDetail({ recipeId: 'recipe-1', craftingActor: actor, viewer: PLAYER });
    return [listing.summaries[0].browseStatus, detail.browseStatus, detail.blockingReasons];
  };

  it('labels the row and the detail when the target path is missing, not Ready to craft', () => {
    const simple = { evaluation: { direction: 'under', target: smith } };
    assert.deepEqual(statusFor(BARE, { simple }), [
      UNROLLABLE,
      UNROLLABLE,
      ['FABRICATE.App.Crafting.Blocking.CheckUnrollable'],
    ]);
    assert.deepEqual(statusFor(SERA, { simple }).slice(0, 2), [
      CRAFTING_BROWSE_STATUS.AVAILABLE,
      CRAFTING_BROWSE_STATUS.AVAILABLE,
    ]);
  });

  it('ranks a check that cannot roll above missing materials, which gathering can clear', () => {
    const simple = { evaluation: { direction: 'under', target: smith } };
    const craftability = makeCraftability({ canCraft: false });
    assert.deepEqual(statusFor(BARE, { simple, craftability }).slice(0, 2), [UNROLLABLE, UNROLLABLE]);
    // The detail model reads exact craftability; this fixture's summary snapshot holds no shortfall.
    assert.equal(statusFor(SERA, { simple, craftability })[1], CRAFTING_BROWSE_STATUS.MISSING_MATERIALS);
  });

  it('reads a counting pool path the character lacks the same way', () => {
    const progressive = {
      evaluation: { product: 'count', direction: 'over', pool: { base: '@skills.smith.level', threshold: '8' } },
      checkBreakage: { triggers: [] },
    };
    const options = { resolutionMode: 'progressive', progressive };
    assert.equal(statusFor(BARE, options)[0], UNROLLABLE);
    assert.equal(statusFor(SERA, options)[0], CRAFTING_BROWSE_STATUS.AVAILABLE);
  });
});

describe('CraftingListingBuilder — learned world time', () => {
  const learnedActor = (entry) => ({
    id: 'actor-1',
    items: [],
    getFlag: (scope, key) =>
      key === 'fabricate.learnedRecipes' ? { 'recipe-1': entry } : undefined,
  });
  const summaryFor = (access, viewer, entry = { learnedAt: 1, learnedAtWorld: 500 }) => {
    const builder = makeBuilder({ entries: [{ recipe: makeRecipe(), access }] });
    return builder.buildListing({ craftingActor: learnedActor(entry), viewer }).summaries[0];
  };
  const learnedAccess = (knowledge) => ({ reason: 'ok', knowledge });

  const learned = learnedAccess({ hasLearned: true, hasMatchedItem: false });

  it('exposes the learn time to a player, to a GM, and while the book is still carried', () => {
    const withBook = learnedAccess({ hasLearned: true, hasMatchedItem: true });
    assert.equal(summaryFor(learned, PLAYER).learnedAtWorld, 500);
    assert.equal(summaryFor(learned, GM).learnedAtWorld, 500);
    assert.equal(summaryFor(withBook, PLAYER).learnedAtWorld, 500);
  });

  it('exposes nothing with no learned entry, no recorded world time, or a teaser', () => {
    const viaBook = learnedAccess({ hasLearned: false, hasMatchedItem: true });
    assert.equal(summaryFor(viaBook, PLAYER, null).learnedAtWorld, null);
    assert.equal(summaryFor(learned, PLAYER, { learnedAt: 1 }).learnedAtWorld, null);
    const teaser = { reason: 'teaser', teaserState: { hiddenFields: ['ingredients'] }, knowledge: learned.knowledge };
    assert.equal(summaryFor(teaser, PLAYER).learnedAtWorld, null);
  });
});
