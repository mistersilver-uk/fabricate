<!-- Svelte 5 runes mode -->
<!--
  CraftingView is the player Crafting tab content. It reads the shared
  services.crafting store and renders one of: loading, error, no-actor, empty, or
  the populated 3-column layout (browser | recipe detail | shopping-list/run
  summary).

  All browse/craft state lives in the store; this view threads store getters down
  into the prop-driven child components and routes their callbacks back to store
  actions. It refetches the listing on mount, on a shared actor-selection change,
  on a scene change, and on world-time advancement (so calendar-aware durations
  stay current).
-->
<script>
  import { localize, subscribeSceneChange, subscribeWorldTime } from '../../util/foundryBridge.js';
  import { journalRunReasonMessage } from '../../../presenters/journalRunReasons.js';
  import RecipeBrowser from './RecipeBrowser.svelte';
  import RecipeDetail from './RecipeDetail.svelte';
  import ShoppingList from './ShoppingList.svelte';
  import RunSummaryPanel from './RunSummaryPanel.svelte';
  import ItemDetailsProvider from './ItemDetailsProvider.svelte';
  import PlayerViewState from '../PlayerViewState.svelte';
  import { openStartingRecipe } from './startingRecipe.js';
  import { revealRow } from '../../util/revealRow.js';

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
  let craftingActorId = null;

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

  // The four branches this view can reach, in priority order, handed to the shared composition
  // as data. The hook name and each value are the ones the smoke locators and the mounted
  // suites already read, so neither is derived from `kind`.
  const viewStates = $derived([
    {
      when: isLoading,
      kind: 'loading',
      hook: 'data-crafting-state',
      value: 'loading',
      icon: 'fas fa-spinner fa-spin',
      message: localize('FABRICATE.App.Crafting.Loading'),
    },
    {
      when: isError,
      kind: 'error',
      hook: 'data-crafting-state',
      value: 'error',
      icon: 'fas fa-triangle-exclamation',
      message: localize('FABRICATE.App.Crafting.Error'),
    },
    {
      when: isNoActor,
      kind: 'empty',
      hook: 'data-crafting-state',
      value: 'no-actor',
      icon: 'fas fa-user-slash',
      message: localize('FABRICATE.App.Crafting.NoActor'),
    },
    {
      when: isEmpty,
      kind: 'empty',
      hook: 'data-crafting-state',
      value: 'empty',
      icon: 'fas fa-hammer',
      message: localize('FABRICATE.App.Crafting.Empty'),
    },
  ]);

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

  // Resolve the per-recipe last roll outcome for the current selection.
  const rollResult = $derived(
    selectedRecipe?.id ? (store?.lastRollResult?.[selectedRecipe.id] ?? null) : null
  );
  // The run summary is for the selection, or for the recipe just crafted once the selection has
  // moved off it. An iterative recipe's outcome is the Journal's, so a start never shows one.
  const runRecipe = $derived(
    craftedRecipe && craftedRecipe.id !== selectedRecipe?.id ? craftedRecipe : selectedRecipe
  );
  const runResult = $derived(
    runRecipe?.id ? (store?.lastRollResult?.[runRecipe.id] ?? null) : null
  );
  const showRunSummary = $derived(
    Boolean(runResult) && dismissedRunFor !== runRecipe?.id && runRecipe?.modeToken !== 'iterative'
  );
  // A recipe the listing no longer holds, or that is not the selection "Craft another" would craft,
  // cannot be crafted from the summary.
  const runRecipeGone = $derived(
    Boolean(runRecipe?.id) && !summaries.some((item) => item?.id === runRecipe.id)
  );
  // A crafting run belongs to the crafting actor, which the Journal switches to when it lists another.
  const openInJournal = (runId) =>
    services?.navigateToJournalRun?.(runId, services?.getSelectedCraftingActorId?.() || null);
  // A reward the outcome left to pick, until this client settles it in the Journal.
  const awardPending = $derived(
    runResult?.awardChoicePending === true &&
      services?.journal?.awardChoiceSettled?.(runResult.runId) !== true
  );

  // Shopping-list entries enriched with display name/img from the listing.
  const shoppingEntries = $derived(
    (store?.shoppingEntries ?? []).map((entry) => {
      const recipe = summaries.find((item) => item?.id === entry.recipeId) ?? null;
      return {
        recipeId: entry.recipeId,
        quantity: entry.quantity,
        name: recipe?.name ?? entry.recipeId,
        img: recipe?.img ?? null,
      };
    })
  );

  function onSelect(id) {
    craftedRecipe = null;
    store?.select(id);
  }
  function onSearch(value) {
    store?.setSearch(value);
  }
  function onAddToShoppingList(id) {
    store?.addToShoppingList(id, 1);
  }
  function onToggleFavourite(id) {
    store?.toggleFavourite(id);
  }
  function onToggleFavourites() {
    store?.setFavouritesOnly(!(store?.favouritesOnly === true));
  }
  function onToggleCraftable() {
    store?.setCraftableOnly(!(store?.craftableOnly === true));
  }
  function onSystemChange(systemId) {
    store?.setSystemFilter(systemId);
  }
  function onCategoryChange(category) {
    store?.setCategoryFilter(category);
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
    const result = await store?.craft(started);
    // An iterative recipe's outcome lives in the Journal, so a started run opens there at once,
    // on the run the start just created, rather than leaving a Continue button to press.
    if (started?.modeToken === 'iterative' && result?.success === true && result.runId) {
      await services?.journal?.load?.(true);
      openInJournal(result.runId);
    }
  }
  function onDismissRun() {
    dismissedRunFor = runRecipe?.id ?? null;
    craftedRecipe = null;
  }

  // Refetch on mount and whenever the shared actor selection changes. The shared
  // top bar is the single source of truth for the selected character, so persist
  // its selection into the crafting setting (LAST_CRAFTING_ACTOR) BEFORE loading —
  // the listing resolves its crafting actor from that setting, so persist-before-
  // load keeps the browse list pinned to the same actor the bar shows. Re-point the
  // required component source to that actor too so its inventory is included.
  $effect(() => {
    const actorId = actorBar?.selectedActorId ?? null;
    // A run summary belongs to the actor that crafted it.
    if (actorId !== craftingActorId) craftedRecipe = null;
    craftingActorId = actorId;
    services?.setSelectedCraftingActorId?.(actorId ?? '');
    sourcesStore?.load();
    sourcesStore?.setCraftingActor(actorId);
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
  <ItemDetailsProvider recipe={selectedRecipe} actorName={actorBar?.selectedActor?.name ?? ''}>
    <div class="crafting-view-container" bind:this={container}>
      <div class="crafting-view-grid" data-crafting-state="populated">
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
            {onSearch}
            {onAddToShoppingList}
            {onToggleFavourite}
            {onToggleFavourites}
            {onToggleCraftable}
            {onSystemChange}
            {onCategoryChange}
            onPageChange={(index) => store?.setPage(index)}
            onPageSizeChange={(size) => store?.setPageSize(size)}
          />
        </div>

        <section class="crafting-view-column crafting-view-column-center" data-crafting-detail>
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
        </section>

        <section class="crafting-view-column crafting-view-column-right" data-crafting-right>
          {#if showRunSummary}
            <RunSummaryPanel
              recipe={runRecipe}
              rollResult={runResult}
              {awardPending}
              gone={runRecipeGone || runRecipe?.id !== selectedRecipe?.id}
              canCraft={craftability?.canCraft === true}
              busy={craftInFlight}
              onCraftAnother={onCraft}
              onDismiss={onDismissRun}
              onOpenRun={openInJournal}
            />
          {:else}
            <ShoppingList
              aggregate={store?.shoppingAggregate ?? null}
              entries={shoppingEntries}
              onIncrement={(id) => store?.addToShoppingList(id, 1)}
              onDecrement={(id) => store?.decrementShoppingList(id)}
              onRemove={(id) => store?.removeFromShoppingList(id)}
              onClear={() => store?.clearShoppingList()}
            />
          {/if}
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

  /* No padding and no gap of its own: the left column carries the view's padding and the other two
     are square pane sections flush to the content area's edges, so the recipe pager can run to the
     centre pane's rule as the browse column's footer (design-system, player screens). */
  .crafting-view-grid {
    display: grid;
    /* The centre column carries the denser minimum so it scales down with the side
       columns instead of collapsing first; below the breakpoint the three columns
       reflow into a single vertical stack. */
    grid-template-columns: minmax(280px, 1fr) minmax(280px, 1.5fr) minmax(280px, 1fr);
    height: 100%;
    min-height: 0;
    box-sizing: border-box;
    background: var(--fab-surface);
    color: var(--fab-text);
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
    .crafting-view-grid {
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
