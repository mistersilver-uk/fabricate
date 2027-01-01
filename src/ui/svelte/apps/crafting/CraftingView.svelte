<!-- Svelte 5 runes mode -->
<!--
  CraftingView is the player Crafting tab content. It reads the shared
  services.crafting store and renders one of: loading, error, no-actor, empty, or
  the populated layout: the recipe browser and the shopping list, with a closable details pane
  (the run summary, then the recipe detail) between them while a recipe is selected or a run
  summary is showing.

  All browse/craft state lives in the store; this view threads store getters down
  into the prop-driven child components and routes their callbacks back to store
  actions. It refetches the listing on mount, on a shared actor-selection change,
  on a scene change, and on world-time advancement (so calendar-aware durations
  stay current).
-->
<script>
  import { tick } from 'svelte';
  import { localize, subscribeSceneChange, subscribeWorldTime } from '../../util/foundryBridge.js';
  import { journalRunReasonMessage } from '../../../presenters/journalRunReasons.js';
  import RecipeBrowser from './RecipeBrowser.svelte';
  import RecipeDetail from './RecipeDetail.svelte';
  import CraftingDetailPane from './CraftingDetailPane.svelte';
  import ShoppingList from './ShoppingList.svelte';
  import RunSummaryPanel from './RunSummaryPanel.svelte';
  import ItemDetailsProvider from './ItemDetailsProvider.svelte';
  import PlayerViewState from '../PlayerViewState.svelte';
  import { openStartingRecipe } from './startingRecipe.js';
  import { revealRow } from '../../util/revealRow.js';
  import { buildViewStates, enrichShoppingEntries } from './craftingViewStates.js';
  import { beginCraft, landCraft, resultShownTo } from './craftResultOwners.js';
  import {
    escapeIsFree,
    focusPaneControl,
    focusRowOrSearch,
    revealPane,
  } from './detailPaneDismiss.js';

  // `startingSelection` is the window's `show()` request; only its `recipeId` is read here.
  let { services = null, startingSelection = null } = $props();

  const store = $derived(services?.crafting ?? null);
  const sourcesStore = $derived(services?.craftingSources ?? null);
  const actorBar = $derived(services?.actorBar ?? null);

  // The selected recipe id the run summary was last dismissed for, so dismissing a
  // run returns the right column to the shopping list without losing the recorded
  // outcome (and a later craft of the same recipe re-opens the summary).
  let dismissedRunFor = $state(null);
  // The recipe the player just crafted, kept so its run summary outlives the recipe: a one-use
  // scroll leaves the listing when it is spent, and the selection moves on without the player.
  // Cleared when the player dismisses the summary or picks another recipe.
  let craftedRecipe = $state(null);
  // A summary belongs to the character who crafted it, so the selected character decides which show.
  const actorId = $derived(actorBar?.selectedActorId ?? listing?.selectedActorId ?? null);

  const selectedRecipe = $derived(store?.selectedRecipe ?? null);
  const listing = $derived(store?.listing ?? null);
  const hasActor = $derived(Boolean(listing?.selectedActorId));
  // The cheap summary rows. The rich model for the selected recipe is
  // hydrated separately by the store and read through `selectedRecipe` below.
  const summaries = $derived(Array.isArray(listing?.summaries) ? listing.summaries : []);

  const isLoading = $derived(Boolean(store?.loading) && !store?.loadedOnce);
  const isError = $derived(Boolean(store?.error));
  const isNoActor = $derived(Boolean(store?.loadedOnce) && !hasActor);
  // A spent scroll can empty the listing; the run summary it just made still stands.
  const isEmpty = $derived(
    Boolean(store?.loadedOnce) && hasActor && summaries.length === 0 && !showRunSummary
  );

  const viewStates = $derived(
    buildViewStates({ isLoading, isError, isNoActor, isEmpty }, localize)
  );

  // The hydrated rich model, and the row it was hydrated from. The browser list highlights
  // the ROW, so a hydration that answers nothing leaves the selection visible rather than
  // silently clearing it.
  const selectedSummary = $derived(store?.selectedSummary ?? null);
  const selectedSetId = $derived(
    store?.selectedIngredientSetId ?? selectedRecipe?.defaultSetId ?? null
  );
  const craftability = $derived(store?.selectedCraftability ?? null);
  const craftInFlight = $derived(Boolean(store?.craftInFlight));

  // Why the header can refuse a recipe the listing calls available: the authority gates every
  // versioned start, and its availability is a CACHE the boot/journal hooks refresh, so it is
  // re-read whenever the listing reloads, and when a craft ends, rather than subscribed to.
  //
  // It FAILS CLOSED on a code it cannot word. This used to answer '' and leave the green
  // Ready-to-craft chip standing — for an AVAILABILITY answer that is backwards, and it is
  // exactly what hid `authority-unavailable` while that code was unmapped. `available === false`
  // means the craft WILL be refused whatever the code says, so an unwordable one falls back to
  // the generic sentence rather than to silence.
  const authorityRefusal = $derived.by(() => {
    void listing;
    void craftInFlight;
    const availability = services?.getJournalRunAuthorityAvailability?.();
    if (availability?.available !== false) return '';
    return (
      journalRunReasonMessage(availability.reason, localize) ||
      localize('FABRICATE.App.Journal.Actions.AuthorityUnavailable')
    );
  });

  // Progressive stage list. The order is applied in the store, not here —
  // this view only threads getters down and routes callbacks back.
  const progressiveStages = $derived(store?.orderedProgressiveStages ?? []);
  const canReorderStages = $derived(selectedRecipe?.allowPlayerResultReorder !== false);
  const stageAnnouncement = $derived(store?.orderAnnouncement ?? '');

  // The step the engine would execute next, and the step the model's top-level
  // projection (`ingredientSets`, and so `craftability` above) was built from. They
  // coincide until a run is parked past the first step; read as one pair here because
  // the detail needs BOTH — one decides which rail is interactive, the other decides
  // which step block the recomputed craftability describes.
  const activeStepId = $derived(selectedRecipe?.activeStepId ?? null);
  const displayedStepId = $derived(selectedRecipe?.displayedStepId ?? null);

  // The requirement rail is interactive only for the step the engine would execute
  // next, and only while that step's time gate is unarmed. A later step's
  // rail would drive a craft it does not describe — and the engine drops any
  // allocation naming the wrong step — while an armed gate means the inputs were
  // already consumed and the finish path never re-resolves ingredients. On a listing
  // that predates `activeStepTimeGateArmed` and `displayedStepId`, both fields are absent, so
  // they compare equal and the rail stays interactive.
  const railReadOnly = $derived(
    selectedRecipe?.activeStepTimeGateArmed === true || activeStepId !== displayedStepId
  );

  const rail = $derived({
    chosenGroupIds: Object.keys(store?.selectedIngredientOptions ?? {}),
    openSlotId: railReadOnly ? null : (store?.openSlotId ?? null),
    readOnly: railReadOnly,
    // The step list marks its own active step; this rail marks only an armed gate on the active step.
    inProgress:
      selectedRecipe?.activeStepTimeGateArmed === true && activeStepId === displayedStepId,
    announcement: store?.slotAnnouncement ?? '',
    setId: store?.selectedSet?.id ?? '',
    onChooseOption,
    onOpenSlot,
    onPickForMe,
    onAllocateEssence,
  });

  // The selected character's result for a recipe, or null while another character's stands there.
  const resultFor = (recipeId) => {
    const result = recipeId ? (store?.lastRollResult?.[recipeId] ?? null) : null;
    return resultShownTo(recipeId, result, actorId) ? result : null;
  };
  const rollResult = $derived(resultFor(selectedRecipe?.id));
  // The run summary is for the selection, or for the recipe just crafted once the selection has
  // moved off it. An iterative recipe's outcome is the Journal's, so a start never shows one.
  const pinnedRecipe = $derived(
    craftedRecipe && craftedRecipe.id !== selectedRecipe?.id && resultFor(craftedRecipe.id)
      ? craftedRecipe
      : null
  );
  const runRecipe = $derived(pinnedRecipe ?? selectedRecipe);
  const runResult = $derived(resultFor(runRecipe?.id));
  const showRunSummary = $derived(
    Boolean(runResult) && dismissedRunFor !== runRecipe?.id && runRecipe?.modeToken !== 'iterative'
  );
  // The pane holds the selection, or a summary that outlived it (a spent one-use recipe, or a
  // pane closed while its craft was still running).
  const showPane = $derived(Boolean(selectedRecipe) || showRunSummary);
  // A crafting run belongs to the crafting actor, which the Journal switches to when it lists another.
  const openInJournal = (runId) =>
    services?.navigateToJournalRun?.(runId, services?.getSelectedCraftingActorId?.() || null);
  // A reward the outcome left to pick, until this client settles it in the Journal.
  const awardPending = $derived(
    runResult?.awardChoicePending === true &&
      services?.journal?.awardChoiceSettled?.(runResult.runId) !== true
  );

  const shoppingEntries = $derived(enrichShoppingEntries(store?.shoppingEntries, summaries));

  // The recipe a player's own click is opening, so the stacked layout scrolls to it once it draws.
  let requestedOpenId = null;
  function onSelect(id) {
    craftedRecipe = null;
    if (id && id !== selectedRecipe?.id) requestedOpenId = id;
    store?.select(id);
  }
  function onChoose(setId) {
    store?.chooseIngredientSet(setId);
  }
  function onChooseOption(groupId, choice) {
    store?.chooseIngredientOption(groupId, choice);
  }
  function onOpenSlot(slotId) {
    store?.openSlot(slotId);
  }
  function onAllocateEssence(itemKey, units) {
    store?.setEssenceAllocation(itemKey, units);
  }
  function onPickForMe() {
    // The component owns the i18n and the store owns the state: the localized sentence is passed in.
    store?.pickForMe(localize('FABRICATE.App.Crafting.Slots.PickedForYou'));
  }
  function onReorderStage(index, target) {
    store?.reorderProgressiveStage(index, target);
  }
  function onReorderStageSettled() {
    void store?.flushProgressiveOrder();
  }
  function onResetStageOrder() {
    void store?.resetStageOrder?.(
      localize('FABRICATE.App.Crafting.Detail.StageOrderResetAnnouncement')
    );
  }
  async function onCraft() {
    if (!selectedRecipe) return;
    // A fresh craft re-opens the run summary for this recipe.
    dismissedRunFor = null;
    const started = selectedRecipe;
    craftedRecipe = started;
    const startedBy = actorId;
    beginCraft(started.id, startedBy);
    let result = null;
    try {
      result = await store?.craft(started);
    } finally {
      landCraft(started.id, [result, store?.lastRollResult?.[started.id]], startedBy);
    }
    // An iterative recipe's outcome lives in the Journal, so a started run opens there at once,
    // on the run the start just created, rather than leaving a Continue button to press.
    if (started?.modeToken === 'iterative' && result?.success === true && result.runId) {
      await services?.journal?.load?.(true);
      openInJournal(result.runId);
    }
  }
  function dismissSummary() {
    dismissedRunFor = runRecipe?.id ?? null;
    craftedRecipe = null;
  }
  // Dismissing leaves the pane on its recipe, whose Craft button is the next stop, or closes a pane
  // that held only the summary, which hands focus to that recipe's row.
  function onDismissRun() {
    const crafted = runRecipe?.id ?? null;
    dismissSummary();
    void tick().then(() =>
      selectedRecipe ? focusPaneControl(container) : focusRowOrSearch(container, crafted)
    );
  }
  // Closing clears the selection and hands focus back to its row. A summary still showing is
  // dismissed with it, except while its craft is running: that one lands when the craft does.
  function onClosePane() {
    const closedId = selectedSummary?.id ?? runRecipe?.id ?? null;
    if (showRunSummary && !craftInFlight) dismissSummary();
    store?.select(null);
    void tick().then(() => focusRowOrSearch(container, closedId));
  }
  // Escape steps back one layer: an open requirement first, then the pane. Either stops the key,
  // or Foundry's own Escape would close the window as well.
  function onViewKeydown(event) {
    if (!showPane || !escapeIsFree(event, { search: store?.search ?? '', root: container })) return;
    event.preventDefault();
    event.stopPropagation();
    if (rail.openSlotId) store?.openSlot(rail.openSlotId);
    else onClosePane();
  }

  // A selection the listing no longer holds, and no summary pins, is cleared so it is never
  // silently reselected; a recipe a filter merely hides stays selected.
  $effect(() => {
    const id = store?.selectedRecipeId ?? null;
    if (!id || !store?.loadedOnce || store.loading) return;
    if (summaries.some((item) => item?.id === id)) return;
    if (showRunSummary && runRecipe?.id === id) return;
    store.select(null);
  });

  // Stacked, the pane sits below the list, so a recipe the player opens scrolls it into view.
  $effect(() => {
    const id = selectedRecipe?.id ?? null;
    if (!id || id !== requestedOpenId) return;
    requestedOpenId = null;
    void tick().then(() => revealPane(container));
  });

  // Refetch on mount and whenever the shared actor selection changes. The shared
  // top bar is the single source of truth for the selected character, so persist
  // its selection into the crafting setting (LAST_CRAFTING_ACTOR) BEFORE loading —
  // the listing resolves its crafting actor from that setting, so persist-before-
  // load keeps the browse list pinned to the same actor the bar shows. Re-point the
  // required component source to that actor too so its inventory is included.
  $effect(() => {
    const selectedId = actorBar?.selectedActorId ?? null;
    services?.setSelectedCraftingActorId?.(selectedId ?? '');
    sourcesStore?.load();
    sourcesStore?.setCraftingActor(selectedId);
    store?.load();
  });

  // A starting recipe applies once per request, against a settled listing, and only when the
  // listing carries it; the request is spent either way, so a later load never applies it.
  let appliedRequestId = null;
  let container = $state(null);
  $effect(() => {
    const requestId = startingSelection?.requestId ?? null;
    if (!startingSelection?.recipeId || requestId === appliedRequestId) return;
    if (!store?.loadedOnce || store.loading) return;
    appliedRequestId = requestId;
    craftedRecipe = null;
    const start = openStartingRecipe(store, { recipeId: startingSelection.recipeId, summaries });
    const isRow = (row) => row.dataset.recipeId === start?.recipeId;
    if (start) revealRow(() => container, '[data-recipe-id]', isRow);
  });

  // Scene-linked availability can change when the player navigates scenes.
  $effect(() => subscribeSceneChange(() => store?.load(true)));

  // The GM advancing the clock changes calendar-aware durations / regen windows;
  // bump the store's world-time tick and quietly re-fetch.
  $effect(() =>
    subscribeWorldTime(() => {
      store?.tickWorldTime();
      store?.load(true);
    })
  );
</script>

<PlayerViewState branches={viewStates}>
  <!-- The detail pane's rows and the run summary open item details through this provider's host. -->
  <ItemDetailsProvider
    recipe={selectedRecipe ?? (showRunSummary ? runRecipe : null)}
    actorName={actorBar?.selectedActor?.name ?? ''}
  >
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="crafting-view-container" bind:this={container} onkeydown={onViewKeydown}>
      <div class="crafting-view-grid" class:has-pane={showPane} data-crafting-state="populated">
        <div class="crafting-view-column crafting-view-column-left">
          <RecipeBrowser
            recipes={store?.pageItems ?? []}
            search={store?.search ?? ''}
            selectedRecipeId={selectedSummary?.id ?? null}
            totalCount={store?.visibleRecipes?.length ?? 0}
            pageIndex={store?.page ?? 0}
            pageSize={store?.pageSize ?? 12}
            favouritesOnly={store?.favouritesOnly ?? false}
            craftableOnly={store?.craftableOnly ?? false}
            systemFilter={store?.systemFilter ?? null}
            systems={store?.availableSystems ?? []}
            categoryFilter={store?.categoryFilter ?? null}
            categories={store?.availableCategories ?? []}
            favouriteIds={store?.favouriteIds ?? []}
            {onSelect}
            onSearch={(value) => store?.setSearch(value)}
            onAddToShoppingList={(id) => store?.addToShoppingList(id, 1)}
            onToggleFavourite={(id) => store?.toggleFavourite(id)}
            onToggleFavourites={() => store?.setFavouritesOnly(!(store?.favouritesOnly === true))}
            onToggleCraftable={() => store?.setCraftableOnly(!(store?.craftableOnly === true))}
            onSystemChange={(systemId) => store?.setSystemFilter(systemId)}
            onCategoryChange={(category) => store?.setCategoryFilter(category)}
            onPageChange={(index) => store?.setPage(index)}
            onPageSizeChange={(size) => store?.setPageSize(size)}
          />
        </div>

        {#if showPane}
          <section class="crafting-view-column crafting-view-column-center" data-crafting-detail>
            <CraftingDetailPane
              name={selectedRecipe?.name ?? runRecipe?.name ?? ''}
              onClose={onClosePane}
              hasSummary={showRunSummary}
            >
              {#snippet summary()}
                {#if showRunSummary}
                  <RunSummaryPanel
                    recipe={runRecipe}
                    rollResult={runResult}
                    {awardPending}
                    showRecipe={runRecipe?.id !== selectedRecipe?.id}
                    onDismiss={onDismissRun}
                    onOpenRun={openInJournal}
                  />
                {/if}
              {/snippet}
              {#if selectedRecipe}
                <RecipeDetail
                  recipe={selectedRecipe}
                  {selectedSetId}
                  {craftability}
                  {rollResult}
                  busy={craftInFlight}
                  {onChoose}
                  {onChooseOption}
                  {onCraft}
                  onContinue={openInJournal}
                  {progressiveStages}
                  {canReorderStages}
                  {stageAnnouncement}
                  {onReorderStage}
                  {onReorderStageSettled}
                  stageOrderCustom={store?.stageOrderCustom ?? false}
                  {onResetStageOrder}
                  steps={selectedRecipe?.steps ?? []}
                  {rail}
                  {activeStepId}
                  {displayedStepId}
                  {authorityRefusal}
                />
              {/if}
            </CraftingDetailPane>
          </section>
        {/if}

        <section class="crafting-view-column crafting-view-column-right" data-crafting-right>
          <ShoppingList
            aggregate={store?.shoppingAggregate ?? null}
            entries={shoppingEntries}
            onIncrement={(id) => store?.addToShoppingList(id, 1)}
            onDecrement={(id) => store?.decrementShoppingList(id)}
            onRemove={(id) => store?.removeFromShoppingList(id)}
            onClear={() => store?.clearShoppingList()}
          />
        </section>
      </div>
    </div>
  </ItemDetailsProvider>
</PlayerViewState>

<style>
  /* The grid wrapper is the size container so columns reflow against the Fabricate
     window width (the app docks/resizes at any width), matching the gathering
     view's parent-container pattern. */
  .crafting-view-container {
    container-type: inline-size;
    container-name: fabricate-crafting;
    height: 100%;
    min-height: 0;
  }

  /* No padding and no gap of its own: the left column carries the view's padding and the other
     columns are square pane sections flush to the content area's edges, so the recipe pager can run to the
     centre pane's rule as the browse column's footer (design-system, player screens). */
  .crafting-view-grid {
    display: grid;
    /* With nothing selected the list takes the free width beside the shopping list. */
    grid-template-columns: minmax(280px, 2.5fr) minmax(280px, 1fr);
    height: 100%;
    min-height: 0;
    box-sizing: border-box;
    background: var(--fab-surface);
    color: var(--fab-text);
  }

  /* The details pane carries the denser minimum so it scales down with the side columns instead of
     collapsing first; below the breakpoint the columns reflow into a single vertical stack. */
  .crafting-view-grid.has-pane {
    grid-template-columns: minmax(280px, 1fr) minmax(280px, 1.5fr) minmax(280px, 1fr);
  }

  .crafting-view-column {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .crafting-view-column-left {
    padding: var(--fab-space-4);
  }

  /* The recipe pager bleeds through the column's padding to the nav rail, the window's bottom edge
     and the centre pane's rule; with no bar rendered, the padding stands. */
  .crafting-view-column-left :global(.crafting-browser-pagination:has(> .fabricate-pagination)) {
    margin: 0 calc(-1 * var(--fab-space-4)) calc(-1 * var(--fab-space-4));
  }

  .crafting-view-column-center,
  .crafting-view-column-right {
    border-left: 1px solid var(--fab-border);
    background: var(--fab-surface-soft);
    overflow: hidden;
  }

  /* At the supported 1024px window floor this container's content box is roughly
     938px wide, so the shared 960px boundary is deliberately reachable. Stacked, each
     pane runs the window's width with its rule turned to the top. */
  @container fabricate-crafting (max-width: 960px) {
    .crafting-view-grid,
    .crafting-view-grid.has-pane {
      grid-template-columns: 1fr;
      grid-auto-rows: minmax(min-content, max-content);
      height: auto;
      min-height: 100%;
      overflow-y: auto;
    }

    .crafting-view-column {
      min-height: 220px;
    }

    .crafting-view-column-center,
    .crafting-view-column-right {
      border-top: 1px solid var(--fab-border);
      border-left: 0;
    }
  }
</style>
