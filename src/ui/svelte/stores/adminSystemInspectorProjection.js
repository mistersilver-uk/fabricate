/**
 * adminSystemInspectorProjection — the `selectedSystem` inspector projection, as a pure module.
 *
 * `buildSelectedSystemViewData` is the object every manager inspector, editor and settings
 * accordion reads, and `enrichRecipeItemLibrary` is its asynchronous second half: the
 * Books & Scrolls library resolved against the world (linked item name/img, derived type,
 * member recipes, learned-by count). Both were lifted out of `adminStore.js` UNCHANGED.
 *
 * THE RETURNED OBJECT IS A HAND-BUILT ALLOWLIST, and it is the one in this repo that has
 * cost the most. A field omitted here is invisible to the UI however correctly the
 * normalizer and the write path behave — that is how `componentCategories`,
 * `categoryIcons`, `toolBreakage`, the progressive check config and the failure-consumption
 * policy each shipped correct-but-unreadable. The per-field comments below are the record
 * of those; keep them attached to the fields they explain.
 *
 * The two-phase publish stays in the store, not here: `buildSelectedSystemViewData` paints
 * `recipeItemDefinitions` synchronously with stored fallbacks and `enrichRecipeItemLibrary`
 * produces the resolved list, which the store must spread into a NEW `selectedSystem`
 * object — Svelte's `$derived` only re-propagates on a changed parent reference, so an
 * in-place mutation leaves the enriched counts stuck on the phase-1 projection.
 *
 * Deliberately a LEAF under `stores/`: no `.svelte` imports from `src/ui/svelte/stores/`,
 * so this module cannot reach a mounted-component test's dependency closure.
 */
import { activityFailureResultPolicy } from '../../../utils/failureResultPolicy.js';
import { buildLearnedRecipeActorIndex } from '../../../utils/recipeDeleteImpact.js';
import {
  normalizeModifierPolicy,
  resolveActiveCraftingCheckFormula,
  resolveActiveGatheringCheckFormula,
  resolveActiveSalvageCheckFormula,
} from '../../../systems/checkModifierResolver.js';
import {
  TOOL_BREAKAGE_AUTHORITIES,
  resolveToolBreakageAuthority,
} from '../../../systems/toolScope.js';
import { normalizeD100Rule } from '../../../systems/gatheringD100Rule.js';
import { failureCostFields } from '../../../systems/gatheringFailureCosts.js';
import { resolvedToolsFor } from '../../../systems/scopedEntityReads.js';
import {
  recipeItemLabelFromUuid as _recipeItemLabelFromUuid,
  recipeItemTypeFromRecipeCount as _recipeItemTypeFromRecipeCount,
} from '../apps/manager/knowledge/knowledgeStudio.js';

import {
  clonePlain as _clonePlain,
  normalizeGatheringLibraryTool as _normalizeGatheringLibraryTool,
} from './adminStoreInternals.js';

// ---------------------------------------------------------------------------
// Books & Scrolls recipe-item projection
//
// The library surface reads each recipe item enriched with its resolved
// game-world item (name/img/type), its linked recipes (reverse ref via
// `recipe.recipeItemId`), and how many world actors have learned any of those
// recipes. Resolution touches `fromUuid`, so it is done ONCE per refresh and
// batched with `Promise.all` (never inside a Svelte `$derived`/`$effect`).
// ---------------------------------------------------------------------------

// `_recipeItemLabelFromUuid` and `_recipeItemTypeFromRecipeCount` live in the pure
// `knowledge/knowledgeStudio.js` projection and are imported at the top of this module.
// The Books & Scrolls Type pill and the Knowledge surface's Type column read the same
// derivation, so the two cannot drift.

// Synchronous fallback projection painted immediately by the refresh's first publish. The
// resolved name/img/type, linked `recipes[]`, and `learnedByCount` are filled in
// asynchronously by {@link enrichRecipeItemLibrary} before the enriched publish.
function _projectRecipeItemDefinitionSync(def) {
  const originItemUuid = def?.originItemUuid || '';
  return {
    id: def?.id || '',
    originItemUuid,
    img: def?.img || '',
    description: def?.description || '',
    enabled: def?.enabled !== false,
    // Book membership (many-to-many) — the recipe ids this book contains.
    recipeIds: Array.isArray(def?.recipeIds) ? def.recipeIds.map((id) => String(id)) : [],
    caps: _clonePlain(def?.caps || {}),
    resolvedName: def?.name || _recipeItemLabelFromUuid(originItemUuid) || 'Recipe item',
    resolvedImg: def?.img || 'icons/svg/item-bag.svg',
    derivedType: _recipeItemTypeFromRecipeCount(0),
    linkMissing: false,
    recipes: [],
    learnedByCount: 0,
  };
}

// Resolve one linked game-world item. Returns `{ doc, missing }`; `missing` is
// true only when a uuid is present but cannot be resolved (deleted/broken link).
async function _resolveRecipeItemSource(uuid) {
  if (!uuid || typeof globalThis.fromUuid !== 'function') return { doc: null, missing: false };
  try {
    const doc = await globalThis.fromUuid(uuid);
    return { doc: doc || null, missing: !doc };
  } catch (_) {
    return { doc: null, missing: true };
  }
}

// The `recipeId -> Set(actorId)` index of learned recipes is no longer built here. It is
// `buildLearnedRecipeActorIndex` in `utils/recipeDeleteImpact.js`, which the
// bulk-delete describer and `CraftingSystemManager.deleteRecipes` also count through, so
// "Learned by 4" on a book and "4 characters will forget them" on the delete card are one
// derivation rather than three that agree by convention.
//
// Two properties came with the move and both are load-bearing:
//
//  - the walk is SCOPED to `selectWritableActors`, the cascade's own set. It
//    is a no-op in any GM session, because `isOwner` is unconditionally true for a GM and
//    the Studio is GM-only, so `learnedByCount` states no different figure than it did;
//  - the ids still come from the shared entry-boundary reader rather than `Object.keys`, so a
//    dotted recipe id — persisted as a subtree by `Document#update` — is counted here exactly as
//    the deletion cascade counts it.
//
// Best-effort: `game.*` may be unavailable in a headless context, which yields an empty
// index rather than a throw.

// The legacy reverse-ref index: `recipeItemId -> rows`. Built ONLY while the system's
// membership-basis marker is unset, so it costs nothing on a system that has switched
// basis and cannot be consulted there by accident.
function _legacyRecipeItemIndex(recipeList) {
  const index = new Map();
  for (const recipe of recipeList) {
    const key = String(recipe?.recipeItemId || '');
    if (!key) continue;
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(recipe);
  }
  return index;
}

// Enrich the synchronously-projected recipe items with async-resolved
// name/img/type plus their derived `recipes[]` and `learnedByCount`. Called once
// per refresh from the async phase; `fromUuid` resolution is batched.
//
// This is the recipe-book membership reader that answers the same many-to-many from the
// BOOK's side, where the shared `recipeItemDefinitionsContaining`
// (`utils/recipeItemMembership.js`, asked by `adminRecipeRowProjection.buildRecipeList`)
// answers it from the RECIPE's. Like that one, it takes the basis as a PARAMETER threaded
// from the raw manager system rather than inferring it — the inference available here
// would have been per DEFINITION ("this book's `recipeIds` is empty, so it must be
// un-migrated"), which is the retired system-wide predicate at definition scope.
//
// It is NOT a second implementation of the membership rule and must not become one: it
// resolves ids the recipe-side projection already derived, in the opposite direction.
//
// The parameter is BELT AND BRACES at this call site, and saying so is more useful than
// overstating it: `recipes` is the PROJECTED recipe list, whose `recipeItemId`
// `buildRecipeList` derives from `recipeItemDefinitionsContaining` rather than copying
// the raw legacy scalar. So on a marked system an emptied book's former members already
// carry `recipeItemId: ''`, and `_legacyRecipeItemIndex` could not resurrect them even if
// this guard were dropped — the basis decision has already been taken upstream. What the
// parameter buys is that this function does not have a SECOND, differently-shaped opinion
// about the basis for a future caller to hand a rawer list to
// (`ui-system-studio/spec.md` § Books & Scrolls Surface, the membership-basis paragraph).
//
// `learnerIndex` is the caller's one per-refresh build of the learned-knowledge index. The store
// needs the same index on a render path — the bulk-delete describer recomputes on every
// selection change and must iterate no actors — so building it once per refresh and threading it
// here is what stops the same world walk happening twice per refresh. Omitting it builds one, so
// a caller that has no cache still works.
export async function enrichRecipeItemLibrary(
  projectedItems,
  recipes,
  membershipResolvesByRecipeIds,
  learnerIndex = null
) {
  const items = Array.isArray(projectedItems) ? projectedItems : [];
  if (items.length === 0) return [];

  const recipeList = Array.isArray(recipes) ? recipes : [];
  const recipeById = new Map();
  for (const recipe of recipeList) recipeById.set(String(recipe?.id), recipe);
  // `=== true` exactly as `recipeItemDefinitionsContaining` tests it: a missing boolean
  // fails to LEGACY, which is the safe direction, and `null` is what the index being
  // absent means downstream.
  const legacyIndex =
    membershipResolvesByRecipeIds === true ? null : _legacyRecipeItemIndex(recipeList);
  const toRecipeRef = (recipe) => ({
    id: recipe.id,
    name: recipe.name,
    category: recipe.category || '',
  });

  const actorIndex =
    learnerIndex instanceof Map
      ? learnerIndex
      : buildLearnedRecipeActorIndex(globalThis.game?.actors);
  const resolved = await Promise.all(
    items.map((item) => _resolveRecipeItemSource(item.originItemUuid))
  );

  return items.map((item, index) => {
    const { doc, missing } = resolved[index];
    // Canonical membership: the book's `recipeIds`. `legacyIndex` is null once the
    // system resolves by `recipeIds`, so an empty array then means "this book has no
    // members" — full stop — rather than "this book has not migrated".
    const memberIds = Array.isArray(item.recipeIds) ? item.recipeIds : [];
    const linkedRecipes =
      memberIds.length > 0
        ? memberIds
            .map((id) => recipeById.get(String(id)))
            .filter(Boolean)
            .map(toRecipeRef)
        : (legacyIndex?.get(String(item.id)) || []).map(toRecipeRef);
    const learnedActors = new Set();
    for (const recipe of linkedRecipes) {
      const actorsForRecipe = actorIndex.get(recipe.id);
      if (actorsForRecipe) for (const actorId of actorsForRecipe) learnedActors.add(actorId);
    }
    return {
      ...item,
      resolvedName: doc?.name || item.resolvedName,
      resolvedImg: doc?.img || item.resolvedImg,
      derivedType: _recipeItemTypeFromRecipeCount(linkedRecipes.length),
      linkMissing: missing,
      recipes: linkedRecipes,
      learnedByCount: learnedActors.size,
    };
  });
}

/**
 * Which of the two FORMULA-DERIVED reasons a check-modifier catalogue is INERT applies, or
 * `null` when it is live. Discriminated rather than collapsed to one boolean because each cause needs
 * different GM-facing copy — "this mode rolls no check" is a different fix from "this
 * check has no formula yet". The order matters: a mode with no check slot has no formula
 * to inspect.
 *
 * A formula that is authored but never spends the placeholder is not a cause: the resolved
 * scalar is appended to whatever the GM authored, so an authored formula always carries it and
 * the state is unreachable.
 *
 * Per-activity: crafting, salvage and gathering select over the same catalogue, so they need the
 * same answer and it must come from one derivation. The argument is whichever of the three
 * `resolveActive*CheckFormula` siblings owns the activity — all three return the same shape for
 * exactly this reason.
 *
 * Gathering `d100` is not a cause this function returns: the d100 rolled against each drop's
 * chance IS that mode's check, and it rolls no formula, so a kept selection is harmless and the
 * Checks route reports nothing for it. Deciding that needs the gathering resolution mode, which
 * is not derivable from this argument, so `ChecksView.svelte` applies it where the mode is in
 * scope. Nothing here may be read as a claim that d100 rolls no check.
 * @param {{ slot: string|null, checkUsable: boolean }} formula
 * @returns {'noCheck'|'noFormula'|null}
 */
function _checkModifierInertCause(formula) {
  if (formula.slot === null) return 'noCheck';
  if (!formula.checkUsable) return 'noFormula';
  return null;
}

/**
 * The check-modifier facts the Checks card and the recipe editor need beyond the raw
 * `craftingCheck` fields, projected as an extension of the allowlist below.
 *
 * `maxModifierPicks` is passed through RAW and is deliberately NOT defaulted — no `|| 1`,
 * no `?? 0`. Absence is a real value ("unlimited"), distinct from every authored bound,
 * and both authoring surfaces render it as such. A default here would forge a GM decision
 * that was never made and would silently truncate recipe picks already on disk. The key is
 * always emitted so the shape is fixed; its value is `undefined` when unbounded. What
 * absence MEANS at resolution time is `resolveMaxModifierPicks`'s answer (`Infinity`), and
 * this projection deliberately does not pre-empt it.
 *
 * "Does this rule defer the selection?" is deliberately NOT projected alongside it. Both
 * surfaces already receive the normalized rule, and `policyDefersSelection` exists on the
 * resolver so an authoring surface can ask it directly — which is what the Checks card
 * does, live against the radio group the GM is clicking. A projected copy would answer
 * from the last persisted rule and would be the one derivation on this axis capable of
 * disagreeing with the card that reads it.
 *
 * Per-activity: one builder, three call sites, so the salvage and gathering Modifiers sections
 * can report `noCheck` / `noFormula` at all. The activity picks which
 * `resolveActive*CheckFormula` sibling answers and which check block the cap is read from.
 *
 * Gathering is answered against `d100`, because the gathering resolution mode lives on the
 * gathering economy config, which this projection cannot see, and both formula-rolled modes
 * are rendered `disabled` — so `d100` is the only mode a GM can select.
 *
 * ITS `modifierFormulaInertCause` IS THEREFORE `noCheck`, AND THAT IS NOT THE GM-FACING
 * ANSWER. Gathering `d100` reports nothing: the d100 rolled against each drop's chance IS that
 * mode's check, and a kept selection is harmless. `ChecksView.svelte` applies the mode where it
 * is in scope, and no surface reads
 * this projection's gathering cause today — the one consumer
 * (`CraftingSystemManagerRoot.svelte`, for the recipe Overview banner) reads the CRAFTING
 * projection only. Any future consumer must apply the same override rather than render
 * `noCheck`'s copy, which tells a GM the mode rolls nothing and to switch to one that
 * rolls. When 683 ships, the real mode is threaded in here and this stops being a
 * constant.
 *
 * @param {object} system The selected crafting system.
 * @param {'crafting'|'salvage'|'gathering'} activity
 */
function _buildCheckModifierRuleView(system, activity) {
  const formula =
    activity === 'salvage'
      ? resolveActiveSalvageCheckFormula(system)
      : activity === 'gathering'
        ? resolveActiveGatheringCheckFormula(system)
        : resolveActiveCraftingCheckFormula(system);
  const check =
    activity === 'salvage'
      ? system?.salvageCraftingCheck
      : activity === 'gathering'
        ? system?.gatheringCraftingCheck
        : system?.craftingCheck;
  return {
    modifierFormulaInertCause: _checkModifierInertCause(formula),
    maxModifierPicks: check?.maxModifierPicks,
    highestModifierCount: check?.highestModifierCount,
  };
}

/**
 * The selection triple every activity check carries over the system catalogue, projected
 * through one derivation so the three cannot drift.
 *
 * `defaultModifierPolicy` is normalized through the resolver's own vocabulary rather than
 * a local copy of it, for the reason the crafting projection already records: a
 * hand-maintained allowlist here would silently rewrite a stored `playerPicks` to `addAll` and
 * make the rule unselectable. It also means a world still carrying the legacy `byRecipe` value
 * projects as `bySubject`, so the radio group selects correctly before the migration has run.
 *
 * @param {object|null|undefined} check The persisted activity check block.
 * @param {object} system The selected crafting system.
 * @param {'crafting'|'salvage'|'gathering'} activity
 */
function _buildCheckModifierSelectionView(check, system, activity) {
  return {
    defaultModifierPolicy: normalizeModifierPolicy(check?.defaultModifierPolicy) ?? 'addAll',
    defaultModifierIds: Array.isArray(check?.defaultModifierIds)
      ? [...check.defaultModifierIds]
      : [],
    ..._buildCheckModifierRuleView(system, activity),
  };
}

/**
 * Which scope authored the resolved tool-breakage authority.
 *
 * A 1:1 image of `resolveToolBreakageAuthority`'s three return paths: the system's own
 * recognized token, then the world's, then the default. It is a separate derivation rather
 * than a second return value from the resolver because the resolver is engine code with four
 * non-UI callers that want the token alone; this is the UI's question.
 *
 * @param {object|null} worldToolBreakage The world `toolBreakage` block.
 * @param {object|null} systemToolBreakage The crafting system's own `toolBreakage` block.
 * @returns {'system'|'world'|'default'}
 */
/** d100's rule block: its failure rule, and a copy of its triggers when it stores any. */
function _d100RuleView(d100) {
  const triggers = d100?.checkBreakage?.triggers;
  const kept = Array.isArray(triggers) && triggers.length > 0;
  return {
    ...normalizeD100Rule(d100),
    ...(kept && { checkBreakage: _clonePlain(d100.checkBreakage) }),
  };
}

function _toolBreakageAuthoritySource(worldToolBreakage, systemToolBreakage) {
  if (TOOL_BREAKAGE_AUTHORITIES.includes(systemToolBreakage?.authority)) return 'system';
  if (TOOL_BREAKAGE_AUTHORITIES.includes(worldToolBreakage?.authority)) return 'world';
  return 'default';
}

/**
 * Build the full selectedSystem view data object.
 * Mirrors RecipeManagerApp._prepareContext() selectedSystem section.
 *
 * `worldToolBreakage` is the world scope's `toolBreakage` block, passed EXPLICITLY by the
 * caller rather than probed from a Foundry global here. The reason is the caller's
 * rather than this module's: `adminStore.js` holds no executable `game.*` at all — all eight
 * occurrences are comments and five of them promise it stays that way — so a probe reached from
 * its refresh path would have been the first. This module is not itself `game.*`-free, and the
 * one probe it does hold (`globalThis.game?.actors`, for the learned-knowledge index) is
 * documented where it happens.
 *
 * `worldToolCorpus` arrives the same way and for the same reason: it is the world
 * tool corpus the `tools` projection unions against, and `null` — the default — means there is
 * no world half, which the read seam answers by handing back the in-system array itself.
 */
// ratchet-exempt(file-size): the one allowlist key the iterative library needs; the literal is the projection's whole contract
export function buildSelectedSystemViewData(
  selectedSystem,
  managedItemOptions,
  componentTagOptions,
  essenceDefinitions,
  availableScriptMacros,
  sceneOptions,
  worldToolBreakage = null,
  worldToolCorpus = null
) {
  if (!selectedSystem) return null;

  const showTags = true;
  const showEssences = selectedSystem.features?.essences === true;

  const listMode = selectedSystem.recipeVisibility?.listMode || 'global';
  const showRecipeVisibilityKnowledgeOptions = listMode === 'knowledge';
  const showRecipeVisibilityPlayerNote = listMode === 'player';

  // Flat system-level visibility strategy. `visibilityMode` gates the whole
  // Crafting surface through the `craftingEffect` matrix.
  const visibilityMode = selectedSystem.visibilityMode || 'knowledge';

  return {
    id: selectedSystem.id,
    name: selectedSystem.name,
    description: selectedSystem.description,
    enabled: selectedSystem.enabled !== false,
    resolutionMode: selectedSystem.resolutionMode || 'simple',
    ...(selectedSystem.iterative && { iterative: selectedSystem.iterative }),
    visibilityMode,

    features: {
      recipeCategories: true,
      itemTags: true,
      essences: selectedSystem.features?.essences === true,
      multiStepRecipes: selectedSystem.features?.multiStepRecipes === true,
      propertyMacros: selectedSystem.features?.propertyMacros === true,
      craftingChecks: selectedSystem.features?.craftingChecks === true,
      outcomeRouting: selectedSystem.features?.outcomeRouting === true,
      effectTransfer: selectedSystem.features?.effectTransfer === true,
      gathering: selectedSystem.features?.gathering === true,
      salvage: selectedSystem.features?.salvage === true,
      // Default-on policy flag: an explicit false forfeits inputs on a
      // player cancel; anything else (incl. a legacy system missing the key) refunds.
      refundOnPlayerCancel: selectedSystem.features?.refundOnPlayerCancel !== false,
    },

    categories: selectedSystem.categories || [],
    // The system-level component category vocabulary. This hand-built
    // projection is an allowlist: without this line the Tags & Categories screen's
    // component-categories section is permanently EMPTY, however correctly the
    // normalizer and the write path behave. Distinct from `_buildManagedItemOptions`,
    // which projects the per-component `category` field.
    componentCategories: selectedSystem.componentCategories || [],
    // Per-category icon maps, parallel to the string vocabularies
    // above. Like `componentCategories`, these are invisible to the Tags &
    // Categories screen unless surfaced through this hand-built allowlist, however
    // correctly the normalizer and write path behave.
    categoryIcons: selectedSystem.categoryIcons || {},
    componentCategoryIcons: selectedSystem.componentCategoryIcons || {},
    itemTags: selectedSystem.itemTags || selectedSystem.tags || [],
    essenceDefinitions,
    managedItemOptions,
    // `{ id, tags }` projection consumed only by the recipe Validation tab's
    // overlapping-requirement detection. Empty when no component carries tags →
    // the overlap check no-ops.
    componentTagOptions,
    // The system's library Tools, through the shared read seam. Surfaced here so
    // the Tools browser and the gathering task editor's tool picker read the system's tools
    // rather than the gathering-config copy.
    //
    // ── WHY THE UNION AND NOT `selectedSystem.tools` ────────────────────────────────────────
    // There must be ONE answer to "which tools does this system have", and `resolvedToolsFor`
    // is it: every non-UI reader already enters there. Reading the raw array here gave the
    // manager a SECOND answer that ignored the world layer entirely — so the world master
    // switch was invisible on the one screen a GM administers Tools from, and a row could read
    // `Inherits world defaults` while displaying the value it had NOT inherited.
    //
    // ── THE CORPUS IS PASSED, NEVER PROBED ─────────────────────────────────────────────────
    // `resolvedToolsFor(system)` with no second argument reaches for `game.fabricate`; this
    // module's caller holds no executable `game.*` and says so, and an explicit corpus is what
    // makes this testable. `null` states there is no world half, and the seam's unknown-half
    // passthrough then answers `selectedSystem.tools` ITSELF — the same array, same identity —
    // so an unmigrated world reads exactly as it did before this change.
    //
    // ── STILL NORMALIZED, AND THE NORMALIZER IS THE SHAPE CONTRACT ─────────────────────────
    // `normalizeGatheringLibraryTool` runs the row through `Tool.fromJSON().toJSON()`, a CLOSED
    // shape. So the union's resolver keys (`member`, `inherited`, `worldEnabled`,
    // `systemEnabled`) are dropped here and the gathering task editor downstream sees the
    // identical field set it always did, while the world-resolved `enabled`, `breakage`,
    // `onBreak` and `repairRequirements` — which ARE `Tool` fields — survive.
    tools: resolvedToolsFor(selectedSystem, worldToolCorpus).map((tool) =>
      _normalizeGatheringLibraryTool(tool)
    ),

    // The character prerequisite library is not projected here. It is a world library, so
    // projecting it off the selected system would be a second, always-empty source of truth —
    // the same trap the currency `units` note below describes. Its readers take it from the
    // view state's own world slice instead.

    // The currency fallback carries participation only: the ladder is world scope, so a `units`
    // array here would be a second, always-empty source of truth for a consumer that reached
    // for it.
    requirements: selectedSystem.requirements || {
      time: { enabled: true },
      currency: { enabled: false },
    },

    // Travel & Realms participation only. The realm library, the reveal mode and
    // the modifier visibility are world scope, so this projection deliberately carries the one
    // boolean the crafting system still owns — the System Settings feature tile beside Currency
    // reads it, and a `realms` array here would be a second, always-empty source of truth.
    gatheringRealmSettings: {
      enabled: selectedSystem.gatheringRealmSettings?.enabled === true,
    },

    craftingCheck: {
      enabled: selectedSystem.craftingCheck?.enabled === true,
      mode: selectedSystem.craftingCheck?.mode || 'passFail',
      outcomesText: Array.isArray(selectedSystem.craftingCheck?.outcomes)
        ? selectedSystem.craftingCheck.outcomes.join(', ')
        : '',
      // The structured routed config edited in the Checks editor must be surfaced
      // so the editor can read back what was persisted (otherwise it always seeds
      // empty and edits look like they never saved).
      routed: selectedSystem.craftingCheck?.routed
        ? _clonePlain(selectedSystem.craftingCheck.routed)
        : null,
      // Same rationale as `routed`: surface the simple pass/fail config so the
      // simple-mode editor (and the recipe tier dropdown) can read it back.
      simple: selectedSystem.craftingCheck?.simple
        ? _clonePlain(selectedSystem.craftingCheck.simple)
        : null,
      // Surface the progressive config too so the progressive editor
      // reads back its persisted checkBreakage (the deep _clonePlain preserves the
      // nested block). Previously unsurfaced, so a progressive edit seeded empty.
      progressive: selectedSystem.craftingCheck?.progressive
        ? _clonePlain(selectedSystem.craftingCheck.progressive)
        : null,
      // Failure consumption policy, so the checks editor can read it back. Mirror the manager
      // normalizer's defaults so a system authored with `consumeIngredientsOnFail: false` seeds
      // off, not the default on — a dropped default-true field is inverted, not merely absent.
      consumption: {
        consumeIngredientsOnFail:
          selectedSystem.craftingCheck?.consumption?.consumeIngredientsOnFail !== false,
        breakToolsOnFail:
          (selectedSystem.craftingCheck?.consumption?.breakToolsOnFail ??
            selectedSystem.craftingCheck?.consumption?.consumeCatalystsOnFail) === true,
      },
      // The failure-result policy: the orthogonal produce axis, a sibling of
      // `consumption` rather than a member of it — which is why `saveCraftingCheckConsumption`
      // cannot carry it and each activity gets its own saver. Read through the shared
      // normalizer so the projection and the manager normalizer cannot disagree about what
      // an absent or unrecognized value means.
      failureResultPolicy: activityFailureResultPolicy(selectedSystem, 'crafting'),
      // Crafting's selection over the system catalogue plus the pick cap and the two
      // derivations both authoring surfaces read. Spread from a
      // named builder so this allowlist keeps stating what it carries while the giant
      // literal gains no new branches — see `_buildCheckModifierRuleView` for why
      // `maxModifierPicks` is passed through undefaulted. The CATALOGUE itself is no
      // longer here: it moved to the system level and is projected below.
      ..._buildCheckModifierSelectionView(selectedSystem.craftingCheck, selectedSystem, 'crafting'),
    },
    // The modifier library is not projected here, for the same reason as the prerequisite
    // library above: it is world scope, so a per-system projection could only ever be empty.
    //
    // The warning this line used to carry still applies to everything AROUND it, and is worth
    // keeping stated: this hand-built projection is an ALLOWLIST, so a field omitted here is
    // INVISIBLE to the UI however correctly the normalizer and the write path behave. When this
    // library was system-scoped, dropping its line left the library editor, all three eligibility
    // pickers, the recipe override control and every gathering drop-row, event and stamina-cost
    // modifier picker reading empty. Those consumers now read the world slice, and the same rule
    // governs it there.
    // Tool-breakage authority: surfaced so the Tools page and the check editors can read it back.
    //
    // Resolved here, once, for all five UI readers. The system's own token is not re-defaulted
    // locally, which would re-create at this call site exactly the unreachability that 1.30.0's
    // absence-preserving normalizer removed: a system that authored nothing would read
    // `toolSpecific` however the world was configured.
    //
    // FOUR MANAGER SURFACES READ THIS FIELD, and they are named exactly because this is the
    // map a lane forbidden to reopen the shell has to navigate by: `ChecksView`, which GATES on
    // it and fans out internally to the crafting, salvage and gathering editors rather than
    // being three of them; `ToolsBrowserView`, which AUTHORS it through the segmented control;
    // `ToolEditView`; and `tools/ToolBrowserInspector`, the Tools right rail, which DRAWS it —
    // `projectToolBehaviorFacts` turns the authority into the per-tool "Immune" / "Roll to
    // break" / "{n}% break" copy. Routing here routes all four, and keeps the count of readers
    // from growing with the screens.
    //
    // AND THE AUTHORING SCOPE BESIDE IT. A control that offers "inherit" as a third choice
    // cannot recover from a RESOLVED token which scope produced it: `checkDriven` looks the
    // same whether this system authored it or the world did. `source` answers one value per
    // branch of `resolveToolBreakageAuthority` — `system`, `world`, `default` — so the screen
    // that authors the layer can show what it is currently inheriting.
    toolBreakage: {
      authority: resolveToolBreakageAuthority(worldToolBreakage, selectedSystem.toolBreakage),
      source: _toolBreakageAuthoritySource(worldToolBreakage, selectedSystem.toolBreakage),
    },
    salvageResolutionMode: selectedSystem.salvageResolutionMode || 'simple',
    salvageCraftingCheck: {
      enabled: selectedSystem.salvageCraftingCheck?.enabled === true,
      failureResultPolicy: activityFailureResultPolicy(selectedSystem, 'salvage'),
      // Salvage's failure consumption: persisted since 1.7.0 and authored on the Salvage
      // On-failure section. Both defaults are traps that this projection has to mirror exactly,
      // the way the crafting projection above already does:
      //
      //  - `consumeComponentOnFail` defaults TRUE via `!== false`, so a projection that
      //    dropped it would INVERT a system authored `false`, not merely lose it.
      //  - `breakToolsOnFail` is read NEW-THEN-LEGACY against `consumeCatalystsOnFail` (the
      //    1.7.0 rename). Reading the new key alone silently flips a pre-1.7.0 system from
      //    ON to OFF the first time a GM opens this section and saves.
      consumption: {
        consumeComponentOnFail:
          selectedSystem.salvageCraftingCheck?.consumption?.consumeComponentOnFail !== false,
        breakToolsOnFail:
          (selectedSystem.salvageCraftingCheck?.consumption?.breakToolsOnFail ??
            selectedSystem.salvageCraftingCheck?.consumption?.consumeCatalystsOnFail) === true,
      },
      // Surface the structured per-mode configs so the salvage Checks editors and
      // the per-component outcome-routing names can read back what was persisted
      // (otherwise they seed empty and edits look like they never saved).
      simple: selectedSystem.salvageCraftingCheck?.simple
        ? _clonePlain(selectedSystem.salvageCraftingCheck.simple)
        : null,
      routed: selectedSystem.salvageCraftingCheck?.routed
        ? _clonePlain(selectedSystem.salvageCraftingCheck.routed)
        : null,
      progressive: selectedSystem.salvageCraftingCheck?.progressive
        ? _clonePlain(selectedSystem.salvageCraftingCheck.progressive)
        : null,
      // Salvage's own selection over the system catalogue, the three keys the salvage Modifiers
      // section reads.
      ..._buildCheckModifierSelectionView(
        selectedSystem.salvageCraftingCheck,
        selectedSystem,
        'salvage'
      ),
    },
    // System-level gathering check. The gathering editor reads these back per
    // resolution mode: d100's failure rule, and the simple, progressive and routed checks.
    gatheringCraftingCheck: {
      // Its triggers ride along: a draft built without them would save them away.
      d100: _d100RuleView(selectedSystem.gatheringCraftingCheck?.d100),
      enabled: selectedSystem.gatheringCraftingCheck?.enabled === true,
      // Gathering carries the produce axis and no consume axis — it has no
      // consumption block at all, so the On-failure section renders this control and no
      // toggles beside it, plus the dormancy notice.
      failureResultPolicy: activityFailureResultPolicy(selectedSystem, 'gathering'),
      // What a failed attempt spends, its absent fields absent, as the engine reads them.
      ...failureCostFields(selectedSystem.gatheringCraftingCheck),
      progressive: selectedSystem.gatheringCraftingCheck?.progressive
        ? _clonePlain(selectedSystem.gatheringCraftingCheck.progressive)
        : null,
      routed: selectedSystem.gatheringCraftingCheck?.routed
        ? _clonePlain(selectedSystem.gatheringCraftingCheck.routed)
        : null,
      simple: selectedSystem.gatheringCraftingCheck?.simple
        ? _clonePlain(selectedSystem.gatheringCraftingCheck.simple)
        : null,
      // Gathering's own selection over the system library. Its
      // `modifierFormulaInertCause` reads `noCheck` for every system, because `d100`
      // is the only gathering mode a GM can select and no sub-config is
      // authored for it.
      //
      // THE SECTION DOES NOT SAY `noCheck` for `d100`: `ChecksView` draws its d100 callout
      // instead, because the d100 rolled against each drop's chance IS that mode's check and a
      // kept selection is harmless. `noCheck`'s copy would deny the mode rolls at all.
      ..._buildCheckModifierSelectionView(
        selectedSystem.gatheringCraftingCheck,
        selectedSystem,
        'gathering'
      ),
    },

    alchemy:
      selectedSystem.resolutionMode === 'alchemy'
        ? {
            checkMode: ['none', 'simple', 'tiered'].includes(selectedSystem.alchemy?.checkMode)
              ? selectedSystem.alchemy.checkMode
              : 'none',
            learnOnCraft: selectedSystem.alchemy?.learnOnCraft === true,
            consumeOnFail: selectedSystem.alchemy?.consumeOnFail !== false,
            showAttemptHistoryToPlayers:
              selectedSystem.alchemy?.showAttemptHistoryToPlayers !== false,
          }
        : null,

    recipeVisibility: selectedSystem.recipeVisibility || {},
    // Books & Scrolls library projection. Painted synchronously with
    // stored name/img fallbacks; refresh() overwrites this with the async-enriched
    // shape (resolved name/img/type, derived recipes[], learnedByCount) before the
    // phase-2 publish. Never resolve `fromUuid` here — this runs synchronously.
    recipeItemDefinitions: Array.isArray(selectedSystem.recipeItemDefinitions)
      ? selectedSystem.recipeItemDefinitions.map(_projectRecipeItemDefinitionSync)
      : [],
    teaserConfig: selectedSystem.teaserConfig || {
      enabled: false,
      discoveryMode: 'threshold',
      fragments: [],
    },
    showRecipeVisibilityKnowledgeOptions,
    showRecipeVisibilityPlayerNote,

    showTags,
    showEssences,
    availableScriptMacros,
    sceneOptions,
  };
}
