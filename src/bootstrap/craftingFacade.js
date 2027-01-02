/**
 * The crafting, inventory and alchemy half of the `game.fabricate` facade. Method shorthand, for
 * the reason `./gatheringFacade.js` states.
 */

import { isGatheringActorSelectableByUser } from '../config/preferencesCleanup.js';
import { getSetting, setSetting, SETTING_KEYS } from '../config/settings.js';
import { resolveAdvanceSources } from '../systems/advanceCraftingSources.js';
import { postCheckRollHandoff, resolveCheckFormulaDisplay } from '../systems/checkRoll.js';
import { withCraftDiscoveries } from '../systems/discoveredResults.js';
import { craftingGroupCommand } from '../systems/groupCheck/craftingGroupCommand.js';
import { executePublicCraft } from '../systems/journalRunCommands.js';
import {
  canEditRecipeLists,
  changeCollectionRecipes,
  createCollection,
  deleteCollection,
  orderCollectionRecipes,
  readCollections,
  readFavouriteRecipeIds,
  reorderCollections,
  restoreCollection,
  setFavouriteRecipe,
  updateCollection,
  writeFavouriteRecipes,
} from '../systems/playerRecipeLists.js';
import { executePublicBrew } from '../systems/publicAlchemyBrew.js';
import { withCraftRewards } from '../systems/resultKindAward.js';
import { resolveRunRecipe } from '../systems/runTerms.js';
import { resolvedComponentsFor } from '../systems/scopedEntityReads.js';
import { withStationPresence } from '../systems/stationPresence.js';
import {
  activeRunStepState,
  buildStepRecipeView,
  resolveStepIngredientSet,
} from '../systems/stepRecipeView.js';
import { AlchemyListingBuilder } from '../ui/presenters/AlchemyListingBuilder.js';
import { CraftingListingBuilder } from '../ui/presenters/CraftingListingBuilder.js';
import { InventoryListingBuilder } from '../ui/presenters/InventoryListingBuilder.js';
import {
  projectRecentlyCraftedIds,
  recordedOutcomeIds,
  withRecentCrafts,
} from '../ui/presenters/recentCraftsProjection.js';
import { resolveAlchemySubmissions } from '../utils/alchemySubmissions.js';
import { findMatchingComponent } from '../utils/essenceResolver.js';

import { advancePinnedCraftingRun } from './craftingRunAdvance.js';
import { localizeGathering } from './gatheringRuntime.js';

/** One redaction-safe projection for GM and player viewers; Foundry globals are injected here. */
function createCraftingListingBuilder(facade, recipeManager) {
  return new CraftingListingBuilder({
    recipeManager,
    recipeVisibility: facade.recipeVisibilityService,
    resolutionModeService: facade.resolutionModeService,
    craftingSystemManager: facade.craftingSystemManager,
    // Read only to name the step a run is parked on; the field is never reassigned.
    craftingRunManager: facade.craftingRunManager,
    localize: (key, data) =>
      data === undefined
        ? (game.i18n?.localize?.(key) ?? key)
        : (game.i18n?.format?.(key, data) ?? key),
    nowWorldTime: () => game.time?.worldTime ?? 0,
    resolveCheckFormula: (formula, actor, craftingModifier, evaluation) =>
      resolveCheckFormulaDisplay(formula, actor, craftingModifier, undefined, evaluation),
    // The resolver `InventoryListingBuilder` uses, so "looks makeable" and the owned count
    // cannot disagree.
    resolveComponentForItem: findMatchingComponent,
  });
}

/** The cached builder, or one built for this call over the station's presence view. */
function craftingBuilderFor(facade, presentTools) {
  const recipeManager = withStationPresence(facade.recipeManager, presentTools);
  return recipeManager === facade.recipeManager
    ? facade._getCraftingListingBuilder()
    : createCraftingListingBuilder(facade, recipeManager);
}

/** The world actor whose lists are read or written: the named one, else the selected one. */
function recipeListsActor(facade, actorId) {
  const id = actorId || facade.getSelectedCraftingActorId() || null;
  return id ? (game.actors?.get?.(id) ?? null) : null;
}

const COLLECTION_WRITES = Object.freeze({
  create: createCollection,
  update: updateCollection,
  delete: deleteCollection,
  orderRecipes: orderCollectionRecipes,
  changeRecipes: changeCollectionRecipes,
  reorder: reorderCollections,
  restore: restoreCollection,
});

// One warning per session: the card draws nothing while the Journal cannot be read.
let recentCraftsWarned = false;

/**
 * The recipes `actor` has crafted, latest first, from one read of the Journal's runs through its
 * own builder so its redaction applies. Empty when they could not be read.
 */
function recentlyCraftedIdsOf(facade, actor, presentTools) {
  if (!actor) return [];
  try {
    const listing = facade._journalBuilderFor(presentTools).buildListing({
      actor,
      viewer: game.user,
      includeDismissed: true,
    });
    return projectRecentlyCraftedIds(listing.history, listing.activeRuns);
  } catch (error) {
    if (!recentCraftsWarned) console.warn('Fabricate | Recent crafts could not be read', error);
    recentCraftsWarned = true;
    return [];
  }
}

export const craftingFacade = {
  _getCraftingListingBuilder() {
    this._craftingListingBuilder ??= createCraftingListingBuilder(this, this.recipeManager);
    return this._craftingListingBuilder;
  },

  /** Null for a stale id or, for a non-GM, an actor failing the gathering ownership predicate. */
  _resolveCraftingActor(actorId) {
    const actor = actorId ? (game.actors?.get?.(actorId) ?? null) : null;
    if (!actor) return null;
    if (game.user?.isGM === true) return actor;
    return isGatheringActorSelectableByUser(actor, game.user) ? actor : null;
  },

  /** A truthy `rememberedActorId` overrides the persisted default; stale ids resolve to nothing. */
  _resolveCraftingSources({ rememberedActorId = null, componentSourceActorIds = null } = {}) {
    const actorId = rememberedActorId || this.getSelectedCraftingActorId() || null;
    const craftingActor = this._resolveCraftingActor(actorId);
    const sourceIds = Array.isArray(componentSourceActorIds)
      ? componentSourceActorIds
      : this.getCraftingComponentSourceIds();
    const componentSourceActors = sourceIds
      .map((id) => this._resolveCraftingActor(id))
      .filter(Boolean);
    return { craftingActor, componentSourceActors };
  },

  /**
   * The current user is always the viewer; the visibility service honours the GM bypass.
   * `presentTools` is the Active Canvas Tool's payload, or null, so a row's Tool verdict agrees
   * with `hydrateCraftingRecipe`'s.
   */
  listCraftingForActor({ presentTools = null, ...options } = {}) {
    this._requireReady();
    const { craftingActor, componentSourceActors } = this._resolveCraftingSources(options);
    const listing = craftingBuilderFor(this, presentTools).buildListing({
      craftingActor,
      componentSourceActors,
      viewer: game.user,
    });
    // The Journal may still name a recipe this listing withholds, so only rows shown in full count.
    const shown = new Set(
      listing.summaries.filter((row) => row.redaction?.redacted !== true).map((row) => row.id)
    );
    const crafted = recentlyCraftedIdsOf(this, craftingActor, presentTools);
    return { ...listing, recentlyCraftedIds: crafted.filter((id) => shown.has(id)) };
  },

  /**
   * The rich model for one recipe beside `listCraftingForActor`'s summary rows.
   * `recipeId` is untrusted: sources and visibility are re-evaluated; a hidden id answers `null`.
   * `presentTools` is the Active Canvas Tool's payload, or null.
   */
  hydrateCraftingRecipe({
    recipeId = null,
    actorId = null,
    componentSourceActorIds = null,
    presentTools = null,
  } = {}) {
    this._requireReady();
    if (!recipeId) return null;
    const { craftingActor, componentSourceActors } = this._resolveCraftingSources({
      rememberedActorId: actorId,
      componentSourceActorIds,
    });
    const detail = craftingBuilderFor(this, presentTools).buildRecipeDetail({
      recipeId,
      craftingActor,
      componentSourceActors,
      viewer: game.user,
    });
    return withRecentCrafts(detail, (id) => this._journalRunsFor(craftingActor, id, presentTools));
  },

  /**
   * The Journal's runs of `recipeId` for `actor`, read through its own builder so its redaction and
   * entitlement apply, dismissed runs included, with the outcome each finished run recorded.
   * `null` when they could not be read.
   */
  _journalRunsFor(actor, recipeId, presentTools = null) {
    if (!actor) return { history: [], active: [], now: null, outcomeIds: {} };
    try {
      const listing = this._journalBuilderFor(presentTools).buildListing({
        actor,
        viewer: game.user,
        includeDismissed: true,
        recipeId,
      });
      const recorded = this.craftingRunManager?.getRunHistory?.(actor) ?? [];
      return {
        history: listing.history,
        active: listing.activeRuns,
        now: listing.worldTime,
        outcomeIds: recordedOutcomeIds([...recorded].filter((run) => run?.recipeId === recipeId)),
      };
    } catch (error) {
      if (!recentCraftsWarned) console.warn('Fabricate | Recent crafts could not be read', error);
      recentCraftsWarned = true;
      return null;
    }
  },

  /** `recipeVisibility` keeps a teaser recipe out of a non-GM viewer's used-by list. */
  _getInventoryListingBuilder() {
    if (this._inventoryListingBuilder) return this._inventoryListingBuilder;
    this._inventoryListingBuilder = new InventoryListingBuilder({
      recipeManager: this.recipeManager,
      craftingSystemManager: this.craftingSystemManager,
      recipeVisibility: this.recipeVisibilityService,
      localize: (key, data) =>
        data === undefined
          ? (game.i18n?.localize?.(key) ?? key)
          : (game.i18n?.format?.(key, data) ?? key),
      nowWorldTime: () => game.time?.worldTime ?? 0,
      // Tasks live in the `gatheringConfig` setting, not on the system, so they are passed in.
      getGatheringTasksForSystem: (systemId) => {
        const config = getSetting(SETTING_KEYS.GATHERING_CONFIG);
        const tasks = config?.systems?.[systemId]?.tasks;
        return Array.isArray(tasks) ? tasks : [];
      },
    });
    return this._inventoryListingBuilder;
  },

  /** Reuses the crafting selection so both tabs agree on what is owned; the user is the viewer. */
  listInventoryForActor(options = {}) {
    this._requireReady();
    const { craftingActor, componentSourceActors } = this._resolveCraftingSources(options);
    return this._getInventoryListingBuilder().buildListing({
      craftingActor,
      componentSourceActors,
      viewer: game.user,
    });
  },

  /** The visibility service enforces the per-document learn budget for capped systems. */
  async learnRecipeFromInventory({
    actorId = null,
    recipeId = null,
    componentSourceActorIds = null,
  } = {}) {
    this._requireReady();
    const recipe = this.recipeManager?.getRecipe?.(recipeId);
    if (!recipe) {
      return { success: false, message: 'FABRICATE.Knowledge.NoMatchingItem' };
    }
    const { craftingActor, componentSourceActors } = this._resolveCraftingSources({
      rememberedActorId: actorId,
      componentSourceActorIds,
    });
    return this.recipeVisibilityService.learnRecipeFromOwnedBook({
      recipe,
      craftingActor,
      componentSourceActors,
    });
  },

  /**
   * {@link Fabricate#craft} by actor ids, against the listing's inventory scope. A stale
   * `ingredientEssenceAllocation` blocks versioned execution until repaired. Versioned required
   * checks prompt whatever `interactive` says; a cancelled prompt leaves the stage unexecuted.
   */
  async craftRecipe({
    actorId = null,
    recipeId,
    ingredientSetId = null,
    ingredientOptionOverrides = null,
    ingredientEssenceAllocation = null,
    componentSourceActorIds = null,
    interactive = false,
    presentTools = null,
  } = {}) {
    this._requireReady();
    const { craftingActor, componentSourceActors } = this._resolveCraftingSources({
      rememberedActorId: actorId,
      componentSourceActorIds,
    });
    if (!craftingActor) {
      return { success: false, results: null, message: 'No crafting actor selected' };
    }
    const sources = componentSourceActors.length > 0 ? componentSourceActors : [craftingActor];
    const reply = await this.craft(craftingActor, recipeId, {
      componentSourceActors: sources,
      lifecycleVersion: 1,
      ingredientSetId,
      // Null keeps default resolution and the allocator's suggestion.
      ingredientOptionOverrides,
      ingredientEssenceAllocation,
      interactive,
      presentTools,
    });
    return withCraftRewards(withCraftDiscoveries(reply));
  },

  /**
   * Takes an `actorId`, never a uuid: `CraftingEngine.salvage` checks no ownership, so
   * `_resolveCraftingActor` is the only gate, and a uuid would reach `fromUuid()` and throw.
   */
  async salvageComponent({ actorId = null, systemId, componentId, interactive = false } = {}) {
    this._requireReady();
    const { craftingActor } = this._resolveCraftingSources({ rememberedActorId: actorId });
    if (!craftingActor) {
      return { success: false, results: null, message: 'No crafting actor selected' };
    }
    return await this.craftingEngine.salvage(craftingActor.uuid, systemId, componentId, {
      interactive,
    });
  },

  /**
   * One ingredient set's craftability under in-session overrides, through the engine's
   * `evaluateCraftability` seam. Synchronous, for a `$derived`.
   */
  evaluateSelectedSet({
    recipeId = null,
    setId = null,
    optionOverrides = null,
    essenceAllocation = null,
    stepId = null,
    actorId = null,
    componentSourceActorIds = null,
    presentTools = null,
  } = {}) {
    this._requireReady();
    const liveRecipe = this.recipeManager?.getRecipe?.(recipeId);
    if (!liveRecipe) return null;
    const { craftingActor, componentSourceActors } = this._resolveCraftingSources({
      rememberedActorId: actorId,
      componentSourceActorIds,
    });
    // A begun run is judged against the terms it accepted, as the engine resolves it.
    const run = craftingActor
      ? this.craftingRunManager?.findActiveRunForRecipe?.(craftingActor, liveRecipe.id)
      : null;
    const recipe = (run && resolveRunRecipe(run, this.recipeManager)) ?? liveRecipe;
    const sources =
      componentSourceActors.length > 0
        ? componentSourceActors
        : craftingActor
          ? [craftingActor]
          : [];
    if (sources.length === 0) return null;
    // Via the steps: `recipe.ingredientSets` is empty for an explicit multi-step recipe.
    const resolved = resolveStepIngredientSet({
      steps: this.resolutionModeService?.getExecutionSteps?.(recipe) ?? [],
      stepId,
      activeStepIndex: activeRunStepState(this.craftingRunManager, craftingActor, recipe.id).index,
      setId,
    });
    if (!resolved) return null;
    // The engine's step view, so the step's tool union applies and IngredientSet methods survive.
    const singleSetRecipe = {
      ...buildStepRecipeView(recipe, resolved.step),
      ingredientSets: [resolved.set],
    };
    return (
      this.recipeManager.evaluateCraftability(sources, singleSetRecipe, {
        craftingActor,
        optionOverrides,
        essenceAllocation,
        presentTools,
      }) ?? null
    );
  },

  _getAlchemyListingBuilder() {
    if (this._alchemyListingBuilder) return this._alchemyListingBuilder;
    this._alchemyListingBuilder = new AlchemyListingBuilder({
      recipeManager: this.recipeManager,
      craftingSystemManager: this.craftingSystemManager,
      recipeVisibility: this.recipeVisibilityService,
      localize: (key, data) =>
        data === undefined
          ? (game.i18n?.localize?.(key) ?? key)
          : (game.i18n?.format?.(key, data) ?? key),
      // Unread by the workbench, but its snapshot must match every other pass's.
      resolveComponentForItem: findMatchingComponent,
    });
    return this._alchemyListingBuilder;
  },

  /** Through crafting's owner gate, so a non-owner viewer gets a denied, empty listing. */
  listAlchemyForActor({
    actorId = null,
    craftingSystemId = null,
    componentSourceActorIds = null,
  } = {}) {
    this._requireReady();
    const { craftingActor, componentSourceActors } = this._resolveCraftingSources({
      rememberedActorId: actorId,
      componentSourceActorIds,
    });
    return this._getAlchemyListingBuilder().buildListing({
      craftingActor,
      componentSourceActors,
      viewer: game.user,
      craftingSystemId,
    });
  },

  /**
   * Owner-scoped like `craftRecipe`; `CraftingEngine#craftAlchemy` matches every enabled recipe,
   * known or not, and otherwise fizzles with no roll. `interactive` prompts on a matched brew only.
   * A matched brew whose stage can execute now resolves in this call, as `craftRecipe` does.
   */
  async submitAlchemyAttempt({
    actorId = null,
    craftingSystemId = null,
    submittedComponentIds = [],
    componentSourceActorIds = null,
    interactive = false,
    presentTools = null,
  } = {}) {
    this._requireReady();
    const { craftingActor, componentSourceActors } = this._resolveCraftingSources({
      rememberedActorId: actorId,
      componentSourceActorIds,
    });
    if (!craftingActor) {
      return {
        success: false,
        results: null,
        message: 'No crafting actor selected',
        disposition: 'error',
      };
    }
    const sources = componentSourceActors.length > 0 ? componentSourceActors : [craftingActor];
    const system = this.craftingSystemManager?.getSystem?.(craftingSystemId) ?? null;
    const components = resolvedComponentsFor(system);
    const submittedItems = resolveAlchemySubmissions(
      sources,
      components,
      submittedComponentIds,
      craftingSystemId
    );
    if (submittedItems.length === 0) {
      return {
        success: false,
        results: null,
        message: 'FABRICATE.App.Alchemy.NoIngredients',
        disposition: 'error',
      };
    }
    return executePublicBrew({
      requestStart: () =>
        this.craftingEngine.craftAlchemy(craftingActor, sources, submittedItems, {
          craftingSystemId,
          lifecycleVersion: 1,
          interactive,
          presentTools,
        }),
      actor: craftingActor,
      sourceActors: sources,
      // The start stored the run's stage order, and a brew has none (`craftingRunOrder.js`).
      executeCommand: (command, options) =>
        this.executeJournalRunCommand(command, { ...options, sendOrder: false }),
      interactive,
      presentTools,
    });
  },

  setSelectedAlchemySystemId: (id) => setSetting(SETTING_KEYS.LAST_ALCHEMY_SYSTEM, id ?? ''),

  setSelectedCraftingActorId: (id) => setSetting(SETTING_KEYS.LAST_CRAFTING_ACTOR, id ?? ''),

  setCraftingComponentSourceIds: (ids) =>
    setSetting(SETTING_KEYS.LAST_COMPONENT_SOURCES, Array.isArray(ids) ? ids : []),

  /**
   * The favourite recipe ids of a character (default the selected crafting actor), stored on the
   * actor. A non-GM owner also sees their client `favouriteRecipes` until their first change.
   * Reading never writes.
   * @param {string|null} [actorId]
   * @returns {string[]}
   */
  getFavouriteRecipeIds(actorId = null) {
    return readFavouriteRecipeIds(recipeListsActor(this, actorId), {
      user: game.user,
      clientIds: getSetting(SETTING_KEYS.FAVOURITE_RECIPES),
    });
  },

  /**
   * Whether the current user may change the character's favourites: a GM, or an owner.
   * @param {string|null} [actorId]
   * @returns {boolean}
   */
  canEditFavouriteRecipes(actorId = null) {
    return canEditRecipeLists(recipeListsActor(this, actorId), game.user);
  },

  /**
   * Set or toggle one favourite on the character's actor. `options.favourite` names the wanted
   * state (omitted toggles) and `options.actorId` the character (default the selected one).
   * Resolves the new list, or `null` when the user may not edit the character.
   * @param {string} recipeId
   * @param {{ actorId?: string|null, favourite?: boolean }} [options]
   * @returns {Promise<string[]|null>}
   */
  toggleFavouriteRecipe(recipeId, options = {}) {
    return setFavouriteRecipe(recipeListsActor(this, options?.actorId), {
      user: game.user,
      clientIds: getSetting(SETTING_KEYS.FAVOURITE_RECIPES),
      recipeId,
      favourite: options?.favourite,
    });
  },

  /**
   * Replace the character's favourites with `recipeIds`, in that order: the way a reorder or an
   * undo is saved. Resolves the new list, or `null` when the user may not edit the character.
   * @param {string[]} recipeIds
   * @param {{ actorId?: string|null }} [options]
   * @returns {Promise<string[]|null>}
   */
  writeFavouriteRecipes(recipeIds, options = {}) {
    return writeFavouriteRecipes(recipeListsActor(this, options?.actorId), {
      user: game.user,
      recipeIds,
    });
  },

  /**
   * The character's recipe collections (default the selected crafting actor) as display copies:
   * `{ id, name, note, icon, colour, recipeIds }` in stored order.
   * @param {string|null} [actorId]
   * @returns {object[]}
   */
  getRecipeCollections(actorId = null) {
    return readCollections(recipeListsActor(this, actorId));
  },

  /**
   * One collection write on the character's actor. `operation` is `create`, `update`, `delete`,
   * `orderRecipes`, `changeRecipes`, `reorder` or `restore`, and `input` carries that operation's
   * fields (see `playerRecipeLists.js`). Resolves `null` when the user may not edit the character,
   * else `{ ok, reason, changed, collection, collections }` where `reason` is a code.
   * @param {string} operation
   * @param {object} [input]
   * @param {{ actorId?: string|null }} [options]
   * @returns {Promise<object|null>}
   */
  writeRecipeCollection(operation, input = {}, options = {}) {
    if (!Object.hasOwn(COLLECTION_WRITES, operation)) return Promise.resolve(null);
    return COLLECTION_WRITES[operation](recipeListsActor(this, options?.actorId), {
      ...input,
      user: game.user,
    });
  },

  /** Must be awaited: a user-scoped `set` is a replicated write that can reject. */
  async setProgressiveResultOrder(key, orderedIds) {
    const current = this.getProgressiveResultOrder();
    if (!key) return current;
    const next = { ...current, [key]: Array.isArray(orderedIds) ? orderedIds : [] };
    await setSetting(SETTING_KEYS.PROGRESSIVE_RESULT_ORDER, next);
    return next;
  },

  /** Client-scoped and view-only: no saved data, engine listing or GM configuration changes. */
  setHideUnavailableEnvironments: (value) =>
    setSetting(SETTING_KEYS.GATHERING_HIDE_UNAVAILABLE, value === true),

  /**
   * The one player-triggerable advance boundary. A non-owner gets a "needs owner" message, not a
   * throw. The recipe comes from the resolved run, never the caller. A supplied `expectedRevision`
   * pins the stage it resolves and adds an `outcome`; see `./craftingRunAdvance.js`.
   */
  async advanceCraftingRun({
    actorId,
    runId,
    expectedRevision,
    interactive = false,
    presentTools = null,
  } = {}) {
    if (expectedRevision !== undefined) {
      const pinned = { actorId, runId, expectedRevision, interactive, presentTools };
      return advancePinnedCraftingRun(this, pinned);
    }
    this._requireReady();
    const actor = game.actors?.get(actorId);
    const run = actor ? (this.craftingRunManager?.getActiveRun(actor, runId) ?? null) : null;
    const resolved = resolveAdvanceSources({ actor, run, fromUuid: globalThis.fromUuidSync });
    if (resolved.blocked) {
      return {
        success: false,
        message: localizeGathering('FABRICATE.App.Journal.Actions.NeedsOwner'),
      };
    }
    // A run gone since render must not fall through to `craft()` as a fresh craft.
    if (!run?.recipeId) {
      return { success: false, message: localizeGathering('FABRICATE.App.Journal.Actions.NoRun') };
    }
    return this.craft(actor, run.recipeId, {
      runId,
      componentSourceActors: resolved.componentSourceActors,
      interactive,
      presentTools,
    });
  },

  /**
   * One Iterative Attempt through the active-GM authority, owner-scoped as `cancelCraftingRun` is.
   * A retry resends the same `attemptId` with its original `expectedRevision`, which a supplied id
   * requires, and is answered from the run's log without paying twice. With `interactive: false`
   * this call posts a checked non-terminal attempt's roll itself. `materialChoices` picks the
   * option each Action Material uses.
   */
  async takeCraftingAction({
    actorId,
    runId,
    actionId,
    expectedRevision,
    attemptId,
    interactive = false,
    presentTools = null,
    materialChoices,
  } = {}) {
    this._requireReady();
    const actor = game.actors?.get(actorId);
    const run = actor ? (this.craftingRunManager?.getActiveRun(actor, runId) ?? null) : null;
    if (resolveAdvanceSources({ actor, run, fromUuid: globalThis.fromUuidSync }).blocked) {
      return {
        success: false,
        message: localizeGathering('FABRICATE.App.Journal.Actions.NeedsOwner'),
      };
    }
    const supplied = attemptId !== undefined;
    if (!run && !supplied) {
      return { success: false, message: localizeGathering('FABRICATE.App.Journal.Actions.NoRun') };
    }
    const validId = typeof attemptId === 'string' && attemptId.length > 0 && attemptId.length <= 64;
    if (supplied && (!validId || !Number.isInteger(expectedRevision))) {
      return { success: false, reason: 'invalid-command' };
    }
    const id = supplied ? attemptId : foundry.utils.randomID();
    const reply = await this.executeJournalRunCommand(
      {
        action: 'takeAction',
        runType: 'crafting',
        actorUuid: actor.uuid,
        runId,
        expectedRevision: Number.isInteger(expectedRevision)
          ? expectedRevision
          : (run.runRevision ?? 0),
        payload: {
          actionId,
          attemptId: id,
          ...(presentTools && { presentTools }),
          ...(materialChoices !== undefined && { materialChoices }),
        },
      },
      { interactive }
    );
    if (!interactive && reply?.rollHandoff) await postCheckRollHandoff(reply.rollHandoff);
    return { ...reply, attemptId: id };
  },

  /**
   * GM only: add each signed `delta` to an actor's Session Supply for `systemId`, through the active
   * GM. A Retry sends the answer's `retry`: the same `requestId` when nothing answered, the failed
   * rows under a fresh one once rows were answered. See `docs/api/index.md`.
   */
  async adjustCraftingSessions({ systemId, requestId, adjustments } = {}) {
    this._requireReady();
    return this.sessionAdjustments.submit({ systemId, requestId, adjustments });
  },

  /** `advanceCraftingRun`'s ownership guard: the refund writes to the source actors. */
  async cancelCraftingRun({ actorId, runId } = {}) {
    this._requireReady();
    const actor = game.actors?.get(actorId);
    const run = actor ? (this.craftingRunManager?.getActiveRun(actor, runId) ?? null) : null;
    const resolved = resolveAdvanceSources({ actor, run, fromUuid: globalThis.fromUuidSync });
    if (resolved.blocked) {
      return {
        success: false,
        message: localizeGathering('FABRICATE.App.Journal.Actions.NeedsOwner'),
      };
    }
    const result = await this.craftingEngine.cancelCraft(
      actor,
      resolved.componentSourceActors,
      runId
    );
    if (result?.success && result.cancelled) {
      let key = 'FABRICATE.App.Journal.Actions.Cancelled';
      if (result.refunded) {
        key = 'FABRICATE.App.Journal.Actions.CancelledRefunded';
      } else if (result.partialRefund) {
        // Some inputs, or the currency refund, could not be restored.
        key = 'FABRICATE.App.Journal.Actions.CancelledPartial';
      }
      return { ...result, message: localizeGathering(key) };
    }
    return result;
  },

  /**
   * One Open Group Check command on a crafting run, through the active GM (`craftingGroupCommand`):
   * `actorId` acts, on the host run `runId` of `hostActorId`. See `docs/api/index.md`.
   */
  async craftingGroupCheck(
    action,
    { actorId, hostActorId = actorId, runId = '', componentSourceActorIds = null, ...options } = {}
  ) {
    this._requireReady();
    const opened =
      action === 'open'
        ? this._resolveCraftingSources({ rememberedActorId: actorId, componentSourceActorIds })
        : null;
    const actor = opened ? opened.craftingActor : game.actors?.get(actorId);
    const host = opened ? actor : game.actors?.get(hostActorId);
    if (!actor || !host) return { success: false, reason: 'host-not-found' };
    const hostRun = this.craftingRunManager?.getActiveRun(host, runId) ?? null;
    const sources = opened?.componentSourceActors;
    const command = craftingGroupCommand(action, { actor, host, hostRun, runId, sources, options });
    return this.executeJournalRunCommand(command, { interactive: options.interactive === true });
  },

  /**
   * Craft for an Actor document, never an id; {@link Fabricate#craftRecipe} takes ids. A ready,
   * fully supplied stage runs in one call; new starts use version 1 through active-GM authority,
   * and waiting or unresolved stages stay in the Journal without spending editable materials.
   * Resuming an unversioned run keeps its legacy contract. A secret check uses a generic prompt and
   * GM private posting with no player roll-data handoff; Foundry's whisper is not confidential.
   */
  async craft(actor, recipe, options = {}) {
    if (!this.ready) {
      throw new Error('Fabricate not initialized');
    }

    let resolvedRecipe = recipe;
    if (typeof recipe === 'string') {
      resolvedRecipe = this.recipeManager.getRecipe(recipe);
      if (!resolvedRecipe) {
        throw new Error(`Recipe ${recipe} not found`);
      }
    }

    const componentSourceActors = Array.isArray(options.componentSourceActors)
      ? options.componentSourceActors.filter(Boolean)
      : [actor];

    const ingredientSetId = options.ingredientSetId || null;

    return executePublicCraft({
      engine: this.craftingEngine,
      runManager: this.craftingRunManager,
      actor,
      sourceActors: componentSourceActors,
      recipe: resolvedRecipe,
      ingredientSetId,
      options,
      // The start stored the run's stage order, so this sends none (`craftingRunOrder.js`).
      executeCommand: (command, options) =>
        this.executeJournalRunCommand(command, { ...options, sendOrder: false }),
      resolveUuid: (uuid) => globalThis.fromUuid?.(uuid),
    });
  },

  /** Through `deleteRecipes`, so this API and the GM studio reach the same things. */
  async deleteRecipe(recipeId) {
    if (!this.ready) {
      throw new Error('Fabricate not initialized');
    }

    const recipe = this.recipeManager.getRecipe(recipeId);
    if (!recipe) {
      throw new Error(`Recipe ${recipeId} not found`);
    }

    return await this.craftingSystemManager.deleteRecipes(recipe.craftingSystemId, [recipeId]);
  },
};
