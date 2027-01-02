// ratchet-exempt(file-size): the favourites controller, the scope view state the scope pages drive and the By component ticks are handed out here; each lives in its own module.
/**
 * craftingStore — Svelte 5 runes store backing the player-facing Crafting tab.
 *
 * Mirrors {@link createActorBarStore}: a plain factory that NEVER touches Foundry
 * globals (`game`/`ui`/`Hooks`/…). Every Foundry-facing read/write flows through
 * the injected `services` bag (the unified-window seam set built in
 * `SvelteFabricateApp._buildServices`), so the store stays presentational and
 * fully unit-testable.
 *
 * The store holds the redaction-safe listing produced by the
 * `CraftingListingBuilder` (via `services.listCraftingForActor`) plus the local
 * browse state (search, selection, shopping list) and the
 * craft action. The selected character + component-source actors are owned by the
 * sibling stores/seams; this store reads the current ids through `services` when
 * it loads or crafts.
 *
 * ## Two phases: cheap rows, one hydrated detail
 *
 * `listing.summaries` is a page-cheap row per browsable recipe — identity, grouping,
 * browse status and an OPTIMISTIC material-availability verdict, and nothing else. Search,
 * the filters and the A-Z sort all run against those, so browsing costs
 * nothing per recipe beyond the row itself.
 *
 * The rich model the centre column renders — exact per-set craftability, ingredient
 * choices, the essence pool, checks, outcome tiers, durations, steps and progressive
 * stages — is hydrated for the SELECTED recipe only, through `services.hydrateCraftingRecipe`.
 * That mirrors `selectedCraftability` below, which has always round-tripped to a service for
 * one recipe rather than holding a corpus of pre-computed answers.
 *
 * Everything reading the rich model therefore reads `selectedRecipe`, which IS the hydrated
 * object; `selectedSummary` is the row it was hydrated from and is what the browser list
 * highlights. The two are deliberately separate values: the row is what the player picked,
 * the detail is what the app then went and asked for, and conflating them is how a summary
 * field ends up standing in for a detail field nobody noticed was missing.
 *
 * @param {object} deps
 * @param {object} deps.services Injected services bag exposing
 *   `listCraftingForActor({ rememberedActorId, componentSourceActorIds })`,
 *   `hydrateCraftingRecipe({ recipeId, actorId, componentSourceActorIds })` (the exact
 *   rich model for one recipe),
 *   `craftRecipe({ actorId, recipeId, ingredientSetId, ingredientOptionOverrides, componentSourceActorIds })`,
 *   `evaluateSelectedSet({ recipeId, setId, optionOverrides, actorId, componentSourceActorIds })`
 *   (fresh per-set craftability for an in-session option override),
 *   `notify(message)`, `craftErrorMessage()` (localized generic craft-failure
 *   text), `localize(key)` (used to word an authority refusal that carries a
 *   `reason` and no `message`), `getRecipeManager()`, `getCraftingSourceActors()`,
 *   `getSelectedCraftingActorId()`, `getCraftingComponentSourceIds()`, and the
 *   optional sibling `craftingSources` store.
 * @returns {object} The reactive crafting store.
 */

import {
  componentTreeShape,
  liveTerms,
  suggestComponents,
  toggleComponent,
} from '../../model/componentTerms.js';
import {
  countFilterOptions,
  countCategories,
  filterLibrary,
  filterSuggestions,
  filtersActive,
  libraryFilterCount,
  listedSystems,
  normalizeShow,
  normalizeTimeBands,
} from '../../model/craftingLibraryFilters.js';
import {
  SCOPE_OPENING_SORT,
  isScopeScreen,
  scopeKeyOf,
  screenOrLibrary,
} from '../../model/craftingScreens.js';
import { playerCategoryOptions } from '../../model/playerCategoryFilter.js';
import {
  categoryTreeShape,
  offeredCategories,
  ticksForSystem,
} from '../../model/playerCategoryTree.js';
import { notifyAdditionalDice } from '../../presenters/additionalDicePrompt.js';
import {
  isResolvedFailureOutcome,
  journalRefusalMessage,
  resolvedFailureMessage,
} from '../../presenters/journalRunReasons.js';
import {
  CLOSED_SLOT_ID,
  buildRequirementSlots,
  composeSlotKey,
  resolveOpenSlotId,
  suggestChoiceOverrides,
  switchesOntoEssence,
} from '../util/requirementSlots.js';
import {
  addToQueue,
  aggregateShoppingList,
  setQueuedQuantity,
} from '../util/shoppingListAggregator.js';

import { createListingLoad } from './browseListing.svelte.js';
import { createComponentPicks } from './componentPicks.svelte.js';
import { createFavouriteRecipes } from './favouriteRecipes.svelte.js';
import { createPlayerResultOrder } from './playerResultOrder.svelte.js';
import { createRecipeCollections } from './recipeCollections.svelte.js';
import { createRecipeArrangement, createRecipeScope } from './recipeScope.svelte.js';

// ratchet-exempt(file-size): see the file's first line.
export function createCraftingStore({ services } = {}) {
  const listingLoad = createListingLoad({
    fetch: () =>
      services?.listCraftingForActor?.({
        rememberedActorId: currentActorId(),
        componentSourceActorIds: currentSourceIds(),
      }),
    onResult: () => {
      resetScopesFor(currentActorId());
      favourites.read();
      collections.read();
      order.seed();
    },
  });
  const listing = $derived(listingLoad.listing);
  let selectedRecipeId = $state(null);
  let search = $state('');
  let selectedIngredientSetId = $state(null);
  // Option overrides per set, then group: `{ [setId]: { [groupId]: { optionIndex,
  // heldItemId } } }`, empty for the default resolution. Kept across a set switch and reset with
  // the recipe; readers take `selectedIngredientOptions`, the selected set's alone.
  let ingredientOptionsBySet = $state({});
  // The player's essence funding, keyed by the composed scope key (`setId` plus the active step
  // id) → `{ [itemKey]: units }`, because the engine consumes per set per step.
  // Key presence marks a scope the player funded themselves: a scope with no key defers to the
  // resolver's suggestion, and a key mapping to `{}` is an emptied pool sent as exactly that.
  // Reading the value cannot tell them apart, since a zeroed carrier leaves `{}` behind.
  let selectedEssenceAllocation = $state({});
  // The chooser last opened, `${scopeKey}:${slotId}`, stored raw and re-validated on read (see
  // `openSlotId`): a sticky key would open a stale chooser once the set, step or recipe moves.
  let activeSlotKey = $state(null);
  // The rail's own live region: a progressive recipe's stage list speaks in `orderAnnouncement`.
  let slotAnnouncement = $state('');
  let shoppingEntries = $state([]);
  let craftInFlight = $state(false);
  // Per-recipe last craft outcome, keyed by recipe id. A plain object reassigned
  // on write so the rune tracks the change.
  let lastRollResult = $state({});
  let worldTimeTick = $state(0);
  // Left-column filters: session state per window, never saved, kept across a character change.
  const favourites = createFavouriteRecipes({ services, currentActorId });
  const collections = createRecipeCollections({ services, currentActorId });
  // One view per scope page, so Back to a page finds it as it was left.
  const scopes = Object.fromEntries(
    Object.keys(SCOPE_OPENING_SORT).map((id) => [id, createRecipeScope()])
  );
  const componentPicks = createComponentPicks();
  // The library's own component filter, apart from the By component page's ticks.
  const libraryComponents = createComponentPicks();
  // A different character starts every scope page's view over, whichever tab the change was made on;
  // the first listing is no change.
  let scopesActorId;
  function resetScopesFor(actorId) {
    if (scopesActorId !== undefined && actorId !== scopesActorId) {
      for (const [id, view] of Object.entries(scopes)) view.open(SCOPE_OPENING_SORT[id]);
      componentPicks.reset();
      libraryComponents.reset();
    }
    scopesActorId = actorId;
  }
  const scopeOf = (id) => scopes[isScopeScreen(id) ? scopeKeyOf(id) : 'favourites'];
  let show = $state([]);
  let timeBands = $state([]);
  let systemFilter = $state(null);
  // Ticked category tree rows, and each row's open state, which outlasts a trip to details and Back.
  let categoryTicks = $state.raw([]);
  let categoryFolds = $state.raw({});
  // The open page and the library list's window, per window and never saved.
  let screen = $state('workshop');
  let listEpoch = $state(0);
  let renderedRows = $state(0);
  const arrangement = createRecipeArrangement({ onChange: () => resetList() });

  /** Resolve the current component-source actor ids, preferring the sibling store. */
  function currentSourceIds() {
    const fromSibling = services?.craftingSources?.selectedSourceIds;
    if (Array.isArray(fromSibling)) return fromSibling;
    const persisted = services?.getCraftingComponentSourceIds?.();
    return Array.isArray(persisted) ? persisted : [];
  }

  /** Resolve the current crafting actor id from persistence (sticky selection). */
  function currentActorId() {
    return services?.getSelectedCraftingActorId?.() || null;
  }

  /**
   * The crafting actor, picked OUT of the source-actor list the same derive already has.
   *
   * Matched by ID, never by position. `getCraftingSourceActors` unshifts the
   * crafting actor only when it is not already among the persisted component sources, so
   * index 0 is the crafting actor exactly when the player has NOT also lent that actor's
   * inventory — the commonest configuration being the one where it is not.
   *
   * Reuses `currentActorId`, which is the store's one answer to "who is crafting"; a
   * second read of the same setting here could drift from the one the listing loaded with.
   *
   * @param {object[]} sourceActors
   * @returns {object|null}
   */
  function resolveCraftingActorFrom(sourceActors) {
    const actorId = currentActorId();
    if (!actorId || !Array.isArray(sourceActors)) return null;
    return sourceActors.find((actor) => actor?.id === actorId) ?? null;
  }

  const summaries = $derived(Array.isArray(listing?.summaries) ? listing.summaries : []);
  // The categories the visible listing files recipes under, for the group headings.
  const availableCategories = $derived(playerCategoryOptions(summaries));
  // Built once per listing, never per keystroke or fold. A tick the tree no longer draws reads as
  // none, and returns if the listing draws its row again before the next press, which keeps only
  // the ticks the tree draws.
  const categoryShape = $derived(categoryTreeShape(summaries));
  const activeCategories = $derived(offeredCategories(categoryShape, categoryTicks));
  // The systems the player has recipes in, for the system filter, rather than the whole library.
  const availableSystems = $derived(listedSystems(summaries));
  // As with a category, a stored system no longer offered reads as none.
  const activeSystem = $derived(
    availableSystems.some((system) => system.id === systemFilter) ? systemFilter : null
  );
  const componentShape = $derived(
    componentTreeShape(Array.isArray(listing?.components) ? listing.components : [])
  );
  const libraryFilters = $derived({
    search,
    systemId: activeSystem,
    categories: activeCategories,
    show,
    times: timeBands,
    components: {
      shape: componentShape,
      terms: liveTerms(componentShape, libraryComponents.terms),
      mode: libraryComponents.mode,
    },
  });
  // The recipes the other filters list, which the library's component picker counts over.
  const suggestionPool = $derived(
    filterLibrary(summaries, { ...libraryFilters, search: '', components: null }, favourites.ids)
  );
  const componentPool = $derived(
    filterLibrary(summaries, { ...libraryFilters, components: null }, favourites.ids)
  );
  const visibleRecipes = $derived(filterLibrary(summaries, libraryFilters, favourites.ids));
  const filterCounts = $derived(countFilterOptions(summaries, libraryFilters, favourites.ids));
  const categoryCounts = $derived(countCategories(summaries, libraryFilters, favourites.ids));

  // A filter that hides the selected recipe leaves it selected: the lookup spans the whole listing.
  const selectedSummary = $derived(
    selectedRecipeId ? (summaries.find((recipe) => recipe?.id === selectedRecipeId) ?? null) : null
  );

  // The hydrated rich models of this LOAD PASS, keyed by recipe id.
  //
  // Not `$state`, and not a cache with a lifetime of its own: it is dropped wholesale the
  // moment `listing` is replaced, and `load()` is what replaces it — on mount, on an actor
  // change, after a craft, on a scene change, on a world-time tick and on any inventory
  // mutation of a relevant actor. So a hydrated model can never outlive the read pass whose
  // world it describes, which is the same invalidation rule the inventory snapshot behind it
  // obeys, for the same reason: this model carries exact craftability derived from live
  // `actor.items`, and a stale one would tell the player they can craft something they
  // cannot.
  //
  // Within one pass it memoises, and that IS the point of holding it at all: `selectedRecipe`
  // re-derives whenever any of its dependencies moves — a filter, the page, the search box —
  // and re-hydrating the same recipe on each of those would put the exact-evaluation cost
  // back on the browse path this issue exists to take it off.
  let hydratedDetails = new Map();
  let hydratedForListing = null;

  /**
   * The exact rich model for one recipe, asked for once per load pass.
   *
   * Called BOTH from `select()` — so the cost is paid on the click that caused it — and
   * from the `selectedRecipe` derive, which is what covers the selection the player never
   * made: with nothing selected the browser shows the first visible row, and that row
   * changes under them whenever a filter does.
   *
   * A null answer is surfaced as null rather than falling back to the summary row. The two
   * shapes are not substitutable — the summary has no `ingredientSets`, no `check` and no
   * `defaultSetId` — so a fallback would render a detail panel that is silently missing
   * everything, instead of an empty one that is visibly wrong.
   */
  function hydrateDetail(recipeId) {
    if (!recipeId) return null;
    if (hydratedForListing !== listing) {
      hydratedDetails = new Map();
      hydratedForListing = listing;
    }
    if (hydratedDetails.has(recipeId)) return hydratedDetails.get(recipeId);
    const detail =
      services?.hydrateCraftingRecipe?.({
        recipeId,
        actorId: currentActorId(),
        componentSourceActorIds: currentSourceIds(),
      }) ?? null;
    hydratedDetails.set(recipeId, detail);
    return detail;
  }

  // THE rich model. Every consumer of exact craftability, ingredient sets, checks, steps,
  // durations and progressive stages reads this one.
  const selectedRecipe = $derived.by(() => hydrateDetail(selectedSummary?.id ?? null));

  /**
   * Player Result Order editing for the selected recipe, through the composable both
   * progressive player surfaces share.
   *
   * Ordering is applied here and not in the builder: the order must re-derive when the player
   * reorders, without a rebuild round-trip, and both award call sites plus this one then share one
   * reconciliation rule rather than three hand-rolled sorts. The GM's permission gates it,
   * default-true, so only an explicit `false` pins the authored order.
   *
   * The player complication projection rides along for free, because
   * `CraftingListingBuilder._buildProgressiveStages` attaches each stage's player-visible forecast
   * to the row itself; a parallel list keyed by result id would desynchronise at exactly the point
   * the reorder happens.
   *
   * No `markFiredStages` hook is passed, and one must not be added: the fired record is defined on
   * the salvage run record, the immediate crafting path writes none, so this surface has nothing to
   * read and every entry honestly reads `fired: false`. Nor may a component re-derive the tense
   * from a stage being short — `match` and the condition roll mean a missed stage need not have
   * fired anything. No audience filter belongs here either: the rows arrive already redacted
   * builder-side, against the same records the engine fires from, so a second copy of that rule is
   * only an opportunity for the two to drift.
   */
  const order = createPlayerResultOrder({
    scope: 'recipe',
    subject: () => ({
      orderId: selectedRecipe?.id ?? null,
      stages: selectedRecipe?.progressiveStages,
      awardMode: selectedRecipe?.progressiveAwardMode,
      allowReorder: selectedRecipe?.allowPlayerResultReorder !== false,
    }),
    read: () => services?.getProgressiveResultOrder?.(),
    write: (key, ids) => services?.setProgressiveResultOrder?.(key, ids),
    revertMessage: () => services?.progressiveOrderRevertMessage?.(),
  });

  const selectedSet = $derived.by(() => {
    const sets = Array.isArray(selectedRecipe?.ingredientSets) ? selectedRecipe.ingredientSets : [];
    if (sets.length === 0) return null;
    const targetId = selectedIngredientSetId ?? selectedRecipe?.defaultSetId ?? null;
    return sets.find((set) => set?.id === targetId) ?? sets[0];
  });
  const selectedIngredientOptions = $derived(ingredientOptionsBySet[selectedSet?.id ?? ''] ?? {});

  // The pool's scope key. `craftability.essencePool.scopeKey` is the bare SET id;
  // only the store knows which step the model reports as active, so the step half is
  // composed here. A craftable recipe ALWAYS reports a step id — a single-step recipe
  // reports the synthesized `implicit-step` from `Recipe.getExecutionSteps` — so the
  // composed form is what ships; the bare-key branch covers a listing entry that
  // carries no run position at all (a Discovery-Mode teaser, which has no
  // craftability and so never reaches the pool).
  const essenceScopeKey = $derived.by(() => {
    const setId = selectedSet?.id ?? null;
    if (!setId) return null;
    const stepId = selectedRecipe?.activeStepId ?? null;
    return stepId ? `${setId}::${stepId}` : setId;
  });

  // `null` while the player has not funded this scope at all (defer to the resolver's
  // suggestion); an object — POSSIBLY EMPTY — once they have (send exactly that).
  const currentEssenceAllocation = $derived.by(() => {
    const scopeKey = essenceScopeKey;
    if (!scopeKey || !Object.hasOwn(selectedEssenceAllocation, scopeKey)) return null;
    return selectedEssenceAllocation[scopeKey] ?? {};
  });

  // Craftability for the selected set. With no per-group override AND no essence
  // allocation this is the baked listing value (single evaluate at listing-build
  // time). As soon as the player overrides an option OR allocates a carrier to the
  // essence pool, the baked value is stale (ingredient display state is precomputed
  // and NOT reactive to an in-session choice), so re-evaluate the one selected set
  // through the same RecipeManager.evaluateCraftability → resolveIngredientSelection
  // seam the engine consumes, keeping the tiles == the consumed plan.
  //
  // The allocation half of that guard is load-bearing: gating only on overrides means a
  // stepper-only change never re-evaluates, so the pool would ship green and completely inert
  // — every bar frozen at the baked suggestion while the craft consumed something else.
  const selectedCraftability = $derived.by(() => {
    const set = selectedSet;
    const baked = set?.craftability ?? null;
    const overrides = selectedIngredientOptions;
    const allocation = currentEssenceAllocation;
    const hasOverrides = Object.keys(overrides ?? {}).length > 0;
    // PRESENCE, not size: an explicitly emptied pool must re-evaluate too. Sizing it
    // would send a cleared pool straight back to the baked suggestion, so the bars
    // would refill themselves the moment the player zeroed their last carrier.
    const hasAllocation = allocation !== null;
    if (!set?.id || (!hasOverrides && !hasAllocation)) return baked;
    return evaluateSet(set.id, overrides, allocation) ?? baked;
  });

  // Re-evaluate one set through the resolver seam the engine consumes.
  function evaluateSet(setId, overrides, allocation) {
    return services?.evaluateSelectedSet?.({
      recipeId: selectedRecipe?.id ?? null,
      setId,
      optionOverrides: overrides,
      // `null` for an untouched pool: the model never tops up a supplied allocation, and
      // `{}` is one, so only an explicitly emptied pool may send it.
      essenceAllocation: allocation,
      stepId: selectedRecipe?.activeStepId ?? null,
      actorId: currentActorId(),
      componentSourceActorIds: currentSourceIds(),
    });
  }

  // The rail's ordered slot list, and the chooser that is open for it.
  const railSlots = $derived(
    buildRequirementSlots(selectedCraftability, {
      chosenGroupIds: Object.keys(selectedIngredientOptions ?? {}),
    })
  );

  const openSlotId = $derived(
    resolveOpenSlotId({
      slots: railSlots,
      scopeKey: essenceScopeKey,
      rememberedKey: activeSlotKey,
    })
  );

  const shoppingAggregate = $derived.by(() => {
    void listing; // a load pass, such as a station change or an inventory mutation, re-evaluates it
    const recipeManager = services?.getRecipeManager?.() ?? null;
    if (!recipeManager || shoppingEntries.length === 0) return aggregateShoppingList([], null, []);
    const sourceActors = services?.getCraftingSourceActors?.() ?? [];
    return aggregateShoppingList(shoppingEntries, recipeManager, sourceActors, {
      craftingActor: resolveCraftingActorFrom(sourceActors),
    });
  });

  /** Fetch the crafting listing for the current actor + component sources. */
  function load(quiet = false) {
    return listingLoad.refresh(quiet);
  }

  /**
   * Select a recipe by id, resetting every per-selection choice: the ingredient set,
   * the per-group option overrides, the essence allocation and the open chooser.
   * Rapid recipe switching must not leave one recipe's funding pointed at another's.
   */
  function select(recipeId) {
    selectedRecipeId = recipeId ?? null;
    selectedIngredientSetId = null;
    ingredientOptionsBySet = {};
    resetRequirementSelection();
    // Hydrated on the click, so the round-trip belongs to the interaction that asked for it.
    hydrateDetail(selectedRecipeId);
  }

  /**
   * Drop the scoped essence funding, the open chooser and its announcement.
   *
   * Dropping the whole map drops the per-scope "the player funded this" markers with
   * it — they are the same keys — so a scope the player has left can never leave a
   * stale marker pointing at it. A step change needs no reset for the same reason:
   * the step id is part of the scope key, so the new step starts untouched.
   */
  function resetRequirementSelection() {
    selectedEssenceAllocation = {};
    activeSlotKey = null;
    slotAnnouncement = '';
  }

  // A filter or search change starts the library list over (batch and scroll); a reload does not.
  function resetList() {
    listEpoch += 1;
    renderedRows = 0;
  }

  /** Record the library rows drawn, so a returning page draws as many again. */
  const setRenderedRows = (count) =>
    (renderedRows = Number.isInteger(count) && count > 0 ? count : 0);

  function setSearch(value) {
    search = typeof value === 'string' ? value : '';
    resetList();
  }

  /** The ticked Show options (starts the list over). */
  function setShow(keys) {
    show = normalizeShow(keys);
    resetList();
  }

  /** The ticked time bands (starts the list over). */
  function setTimeBands(ids) {
    timeBands = normalizeTimeBands(ids);
    resetList();
  }

  /** Clear the search and every filter at once (starts the list over). */
  function clearFilters() {
    search = '';
    show = [];
    timeBands = [];
    systemFilter = null;
    categoryTicks = [];
    libraryComponents.reset();
    resetList();
  }

  /** Set the search and every filter together, as a removed tag leaves them (starts the list over). */
  function setFilters(next) {
    search = typeof next?.search === 'string' ? next.search : '';
    show = normalizeShow(next?.show);
    timeBands = normalizeTimeBands(next?.times);
    systemFilter = next?.systemId ? String(next.systemId) : null;
    categoryTicks = Array.isArray(next?.categories) ? next.categories.map(String) : [];
    libraryComponents.setTerms(next?.components?.terms);
    libraryComponents.setMode(next?.components?.mode);
    resetList();
  }

  /** Filter to a single crafting system id, or clear it with a falsy value; its own ticks stay. */
  function setSystemFilter(systemId) {
    systemFilter = systemId ? String(systemId) : null;
    categoryTicks = ticksForSystem(categoryTicks, systemFilter);
    resetList();
  }

  /** The ticked category tree rows (starts the list over). */
  function setCategories(ids) {
    categoryTicks = (Array.isArray(ids) ? ids : []).map(String).filter(Boolean);
    resetList();
  }

  // Re-choosing keeps every choice; a switch keeps each set's picks, dropping the pool and chooser.
  function chooseIngredientSet(setId) {
    const unchanged = (setId ?? null) === (selectedSet?.id ?? null);
    selectedIngredientSetId = setId ?? null;
    if (!unchanged) resetRequirementSelection();
  }

  function writeSelectedOptions(options) {
    ingredientOptionsBySet = { ...ingredientOptionsBySet, [selectedSet?.id ?? '']: options };
  }

  /**
   * Toggle ONE chooser in the requirement rail.
   *
   * The key is stored scoped, so it stops matching (and the rail falls back to the
   * first unsatisfied slot) as soon as the set or step moves under it.
   *
   * Clicking the slot that is ALREADY open COLLAPSES it, which is what a control
   * reporting `aria-expanded="true"` promises. Clearing the remembered key cannot
   * express that: with nothing remembered the resolver re-opens the first unsatisfied
   * slot, which is usually the very slot just clicked, so the click read as a no-op.
   * Only the scoped CLOSED sentinel survives that re-validation.
   *
   * A nullish slot id is the distinct FORGET operation: it drops the player's choice
   * and lets the rail re-derive its own default, which is what a caller that is not
   * the tile (a reset, a programmatic clear) means.
   *
   * @param {string|null} slotId
   */
  function openSlot(slotId) {
    activeSlotKey = slotId
      ? composeSlotKey(essenceScopeKey, slotId === openSlotId ? CLOSED_SLOT_ID : slotId)
      : null;
    slotAnnouncement = '';
  }

  /**
   * Allocate `units` of one held item to the selected set's shared essence pool.
   *
   * The key is an index into the ledger the resolver already produced (the pool's
   * own `carriers[].itemKey`), never a uuid the engine would have to resolve, and a
   * zero clears the entry rather than storing a no-op. The whole map is reassigned
   * so `selectedCraftability` re-evaluates and the bars, the tiles and the
   * consumption plan all move together.
   *
   * The SCOPE's own entry is written either way, including when clearing the last
   * carrier leaves it `{}`: that entry is what records that the player has taken the
   * pool over, so an emptied pool stays empty instead of reverting to the suggestion.
   *
   * @param {string} itemKey
   * @param {number} units
   */
  function setEssenceAllocation(itemKey, units) {
    const scopeKey = essenceScopeKey;
    if (!scopeKey || !itemKey) return;
    const amount = Math.max(0, Math.trunc(Number(units) || 0));
    const scoped = { ...selectedEssenceAllocation[scopeKey] };
    if (amount > 0) scoped[itemKey] = amount;
    else delete scoped[itemKey];
    selectedEssenceAllocation = { ...selectedEssenceAllocation, [scopeKey]: scoped };
  }

  /**
   * "Pick for me": fill the set's unmade choices and adopt the resolver's suggested
   * essence allocation. Both halves are read off the resolver's craftability, never
   * recomputed in the UI; on an infeasible inventory its suggestion is the best partial one.
   *
   * @param {string} [announcement] pre-formatted live-region text (the component
   *   owns the i18n).
   */
  function pickForMe(announcement = '') {
    const current = selectedCraftability;
    const suggestedOptions = suggestChoiceOverrides(current);
    const options = { ...selectedIngredientOptions, ...suggestedOptions };
    if (Object.keys(suggestedOptions).length > 0) writeSelectedOptions(options);
    // Only a switch onto an essence alternative re-evaluates, to suggest the new pool.
    const setId = selectedSet?.id ?? null;
    const craftability =
      setId && switchesOntoEssence(current, suggestedOptions)
        ? (evaluateSet(setId, options, null) ?? current)
        : current;
    // Adopting the suggestion is an edit, so any pool writes the scope even when the
    // suggestion is empty; otherwise a later manual zeroing would revert to it.
    const pool = craftability?.essencePool ?? null;
    const scopeKey = essenceScopeKey;
    if (scopeKey && pool) {
      selectedEssenceAllocation = {
        ...selectedEssenceAllocation,
        [scopeKey]: { ...pool.suggested },
      };
    }
    slotAnnouncement = typeof announcement === 'string' ? announcement : '';
  }

  /**
   * Choose a specific option (and, for a tag option matching multiple held stacks,
   * a specific held item) for one ingredient group. Passing a nullish
   * `optionIndex` clears the group's override (back to the default resolution). The
   * whole map is reassigned so the `selectedCraftability` derive recomputes.
   *
   * @param {string} groupId
   * @param {{ optionIndex: number|null, heldItemId?: string|null }} [choice]
   */
  function chooseIngredientOption(groupId, choice = {}) {
    if (!groupId) return;
    const next = { ...selectedIngredientOptions };
    if (choice == null || choice.optionIndex == null) {
      delete next[groupId];
    } else {
      next[groupId] = {
        optionIndex: choice.optionIndex,
        heldItemId: choice.heldItemId ?? null,
      };
    }
    writeSelectedOptions(next);
  }

  /** Add (or bump) a recipe in the shopping list. */
  function addToShoppingList(recipeId, quantity = 1) {
    shoppingEntries = addToQueue(shoppingEntries, recipeId, quantity);
  }

  function setShoppingQuantity(recipeId, quantity) {
    shoppingEntries = setQueuedQuantity(shoppingEntries, recipeId, quantity);
  }

  function removeFromShoppingList(recipeId) {
    shoppingEntries = shoppingEntries.filter((entry) => entry.recipeId !== recipeId);
  }

  function clearShoppingList() {
    shoppingEntries = [];
  }

  /**
   * The scoped essence funding to send with a craft, or null when the player has not
   * funded this scope at all (which keeps today's behaviour byte-for-byte: the engine
   * allocates its own suggestion).
   *
   * An explicitly EMPTIED pool is `{}` and IS sent. The engine honours a short
   * allocation and never tops it up, so an empty one blocks the craft with the
   * missing-materials reason instead of silently drawing the full greedy allocation
   * the player had just cleared.
   *
   * It names the step and set it was authored against rather than being a bare map:
   * the ENGINE re-resolves the step from the active run and drops a payload naming a
   * different one. A store-side guard would check an index that is stale by
   * construction — a timed gate maturing or another owner advancing the run can move
   * it between this read and the click.
   *
   * @param {object|null} recipe
   * @private
   */
  function essenceAllocationPayload(recipe) {
    const allocation = currentEssenceAllocation;
    if (allocation === null) return null;
    return {
      stepId: selectedRecipe?.activeStepId ?? null,
      ingredientSetId: selectedIngredientSetId ?? recipe?.defaultSetId ?? null,
      allocation: { ...allocation },
    };
  }

  /**
   * Craft `recipe`, or the selection, guarded by `craftInFlight`, and answer the result or null.
   * It first lands the pending stage-order write, since the client sends the stored order with the
   * craft's start: a refused write, already reverted and announced, crafts nothing. A REFUSAL
   * (`success: false`, no resolved disposition) is notified and leaves the listing; a success or a
   * resolved failed check records the roll and refreshes it. A throw is notified generically.
   */
  async function craft(recipe) {
    if (craftInFlight) return null;
    const recipeId = recipe?.id ?? selectedRecipeId;
    if (!recipeId) return null;
    craftInFlight = true;
    try {
      if (order.pending && (await order.flush()).ok === false) return null;
      const result = await services?.craftRecipe?.({
        actorId: currentActorId(),
        recipeId,
        ingredientSetId: selectedIngredientSetId ?? recipe?.defaultSetId ?? null,
        // Per-group overrides: the engine consumes the option/stack the tiles show.
        ingredientOptionOverrides: selectedIngredientOptions,
        // The essence funding for the active step's set, as the pool bars showed.
        ingredientEssenceAllocation: essenceAllocationPayload(recipe),
        componentSourceActorIds: currentSourceIds(),
        // UI-triggered craft: an interactive roll posted to chat; macros omit this and stay silent.
        interactive: true,
      });
      const actor = resolveCraftingActorFrom(services?.getCraftingSourceActors?.() ?? []);
      notifyAdditionalDice(result, services, actor?.name);
      // A dismissal is a choice, not a failure: a cancelled result returns first and quietly.
      if (result?.cancelled === true) return result;
      // An authority refusal carries `reason` and NO `message`; refused dice already said why.
      if (result && result.success === false && !isResolvedFailureOutcome(result)) {
        if (!result.additionalDiceRefusal) {
          const generic = services?.craftErrorMessage?.();
          services?.notify?.(journalRefusalMessage(result, services?.localize, generic));
        }
        // A check that cannot roll shows its refusal, never the last attempt's facts.
        if (result.misconfigured === true || result.reason === 'roll-unavailable') {
          lastRollResult = Object.fromEntries(
            Object.entries(lastRollResult).filter(([id]) => id !== recipeId)
          );
        }
        // A GM may release a retained claim the refusal names; the release makes the listing stale.
        const outcome = await services?.offerReleaseForRefusal?.(result);
        if (outcome?.released) await load(true);
        return result;
      }
      // A resolved failure falls THROUGH: the check ran and may have spent materials, so the
      // listing is stale, and so is any stack another route's picks name.
      const failed = result?.success === false;
      const notice = failed ? resolvedFailureMessage(services?.localize) : '';
      if (notice) services?.notify?.(notice);
      lastRollResult = {
        ...lastRollResult,
        [recipeId]: failed ? { ...result, message: notice } : (result ?? null),
      };
      await load(true);
      ingredientOptionsBySet = { [selectedSet?.id ?? '']: selectedIngredientOptions };
      return result ?? null;
    } catch (error) {
      const message = services?.craftErrorMessage?.() ?? '';
      services?.notify?.(message);
      return { success: false, results: null, message: error?.message ?? String(error) };
    } finally {
      craftInFlight = false;
    }
  }

  /** Bump the world-time tick so calendar-aware derived labels recompute. */
  function tickWorldTime() {
    worldTimeTick += 1;
  }

  return {
    get listing() {
      return listing;
    },
    get loading() {
      return listingLoad.loading;
    },
    get error() {
      return listingLoad.error;
    },
    get loadedOnce() {
      return listingLoad.loadedOnce;
    },
    get selectedRecipeId() {
      return selectedRecipeId;
    },
    get search() {
      return search;
    },
    get listEpoch() {
      return listEpoch;
    },
    get renderedRows() {
      return renderedRows;
    },
    setRenderedRows,
    get selectedIngredientSetId() {
      return selectedIngredientSetId;
    },
    get selectedIngredientOptions() {
      return selectedIngredientOptions;
    },
    /** The whole scoped allocation map, keyed by composed scope key. */
    get selectedEssenceAllocation() {
      return selectedEssenceAllocation;
    },
    /** The selected set + active step's scope key, or null with no set. */
    get essenceScopeKey() {
      return essenceScopeKey;
    },
    /** The requirement rail's ordered slots for the selected set. */
    get railSlots() {
      return railSlots;
    },
    /** Which chooser is open, re-validated against the live slot list on read. */
    get openSlotId() {
      return openSlotId;
    },
    /** Live-region text for the rail (currently "Pick for me" only). */
    get slotAnnouncement() {
      return slotAnnouncement;
    },
    get shoppingEntries() {
      return shoppingEntries;
    },
    get craftInFlight() {
      return craftInFlight;
    },
    get lastRollResult() {
      return lastRollResult;
    },
    get worldTimeTick() {
      return worldTimeTick;
    },
    get favouriteIds() {
      return favourites.ids;
    },
    get canEditFavourites() {
      return favourites.canEdit;
    },
    /** The selected progressive recipe's stages in the player's chosen order. */
    get orderedProgressiveStages() {
      return order.orderedStages;
    },
    /** Whether the drawn stage order differs from the GM's, which offers "Use GM's order". */
    get stageOrderCustom() {
      return order.isCustom;
    },
    /** The raw stored order map, keyed `recipe:<id>`. */
    get progressiveOrders() {
      return order.orders;
    },
    /** Live-region text for the stage list (a move, or a revert). */
    get orderAnnouncement() {
      return order.announcement;
    },
    get show() {
      return show;
    },
    get timeBands() {
      return timeBands;
    },
    /** What each filter option would list if chosen, with the other filters kept. */
    get filterCounts() {
      return filterCounts;
    },
    get filtersActive() {
      return filtersActive(libraryFilters);
    },
    /** The search and filters as the list reads them, for the active tags. */
    get libraryFilters() {
      return libraryFilters;
    },
    /** How many filters narrow the list, for the narrow layout's button. */
    get filterCount() {
      return libraryFilterCount(libraryFilters);
    },
    /** What to take off to bring recipes back; worked out only when read, as the empty list does. */
    get filterSuggestions() {
      return filterSuggestions(summaries, libraryFilters, favourites.ids);
    },
    get systemFilter() {
      return activeSystem;
    },
    get availableSystems() {
      return availableSystems;
    },
    /** The ticked category rows the tree draws. */
    get categoryTicks() {
      return activeCategories;
    },
    get categoryShape() {
      return categoryShape;
    },
    /** The listing's component index and the By component page's ticks. */
    get components() {
      return Array.isArray(listing?.components) ? listing.components : [];
    },
    componentPicks,
    /** The library's component filter: its terms, Any or All, and its picker's search and folds. */
    libraryComponents,
    /** The recipes the library lists before its component filter, for the picker's counts. */
    get componentPool() {
      return componentPool;
    },
    /** The components a search might mean, offered as a filter: none once the text is short. */
    componentSuggestions: (query) =>
      suggestComponents(
        componentShape,
        libraryFilters.components.terms,
        libraryFilters.components.mode,
        query,
        suggestionPool
      ),
    /** Adds component `id` to the library's filter and empties the search that suggested it. */
    filterByComponent(id) {
      libraryComponents.setTerms(
        toggleComponent(componentShape, libraryFilters.components.terms, id)
      );
      setSearch('');
    },
    /** Whether the listing names component `id`, so recipes can be found by it. */
    namesComponent: (id) => componentShape.components.has(id),
    /** Opens By component with only component `id` ticked; false when the listing does not name it. */
    findRecipesWith(id) {
      const entry = componentShape.components.get(id);
      if (!entry) return false;
      componentPicks.tickOnly(id, entry.held ?? 0);
      this.openScreen('components');
      return true;
    },
    get categoryCounts() {
      return categoryCounts;
    },
    get categoryFolds() {
      return categoryFolds;
    },
    setCategoryFolded(id, open) {
      categoryFolds = { ...categoryFolds, [String(id)]: Boolean(open) };
    },
    get availableCategories() {
      return availableCategories;
    },
    get visibleRecipes() {
      return visibleRecipes;
    },
    /**
     * The selected ROW — the cheap summary the browser list highlights, and the identity
     * the detail was hydrated from. Read this (never `selectedRecipe`) for anything that
     * must survive a failed or pending hydration, such as which row is marked selected.
     */
    get selectedSummary() {
      return selectedSummary;
    },
    /** The selected recipe's exact, hydrated rich model. */
    get selectedRecipe() {
      return selectedRecipe;
    },
    get selectedSet() {
      return selectedSet;
    },
    get selectedCraftability() {
      return selectedCraftability;
    },
    get shoppingAggregate() {
      return shoppingAggregate;
    },
    get screen() {
      return screen;
    },
    setScreen(next) {
      screen = screenOrLibrary(next);
    },
    /** Opens a page from a link: a scope page starts over, with `search` in its field. */
    openScreen(next, { search = '' } = {}) {
      const target = screenOrLibrary(next);
      if (isScopeScreen(target) && (target !== screen || search)) {
        scopeOf(target).open(SCOPE_OPENING_SORT[scopeKeyOf(target)], search);
      }
      screen = target;
    },
    /** Opens the library with nothing narrowing it but the given system and Show ticks. */
    openLibrary({ systemId = null, show = [] } = {}) {
      clearFilters();
      setSystemFilter(systemId);
      setShow(show);
      screen = 'library';
    },
    load,
    select,
    setSearch,
    setShow,
    setTimeBands,
    clearFilters,
    setFilters,
    setSystemFilter,
    setCategories,
    toggleFavourite: favourites.toggle,
    favourites,
    collections,
    arrangement,
    /** The view of the open scope page: each scope keeps its own. */
    get scope() {
      return scopeOf(screen);
    },
    /** Starts every scope page's view over, as a change of character does. */
    reorderProgressiveStage: order.reorder,
    flushProgressiveOrder: order.flush,
    // "Use GM's order": the committing reset, which speaks `announcement` in the list's region.
    resetStageOrder: (announcement) => order.reset(announcement),
    chooseIngredientSet,
    chooseIngredientOption,
    openSlot,
    setEssenceAllocation,
    pickForMe,
    addToShoppingList,
    setShoppingQuantity,
    removeFromShoppingList,
    clearShoppingList,
    craft,
    tickWorldTime,
  };
}
