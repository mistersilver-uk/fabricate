<!-- ratchet-exempt(file-size): the view is where the window's one undo notice meets each list it announces, so the favourites' announcement joins the shopping list's here, and each page's own wiring is in its page component -->
<!-- Svelte 5 runes mode -->
<!--
  CraftingView is the player Crafting tab content. It reads the shared
  services.crafting store and renders one of: loading, error, no-actor, empty, or
  the populated layout: a left column (the pages and the recipe filters), the open page (the
  recipe library or the shopping list) and a closable details pane (the run summary, then the
  recipe detail) beside it while a recipe is selected or a run summary is showing.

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
  import FavouritesPage from './FavouritesPage.svelte';
  import CollectionPage from './CollectionPage.svelte';
  import CollectionDialog from './CollectionDialog.svelte';
  import { collectionKey, createCollectionActions } from './collectionActions.js';
  import {
    collectionContentKey,
    collectionRows,
    collectionTiles,
    nextCollectionColour,
  } from '../../../model/recipeCollectionView.js';
  import NewlyLearnedPage from './NewlyLearnedPage.svelte';
  import RecentlyCraftedPage from './RecentlyCraftedPage.svelte';
  import ByComponentPage from './ByComponentPage.svelte';
  import SearchResultsPage from './SearchResultsPage.svelte';
  import WorkshopPage from './WorkshopPage.svelte';
  import CraftingColumn from './CraftingColumn.svelte';
  import CraftingLayout from './CraftingLayout.svelte';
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
    focusAfterNotice,
    focusPaneControl,
    focusOpenedPage,
    focusRowOrSearch,
    focusSearchOnSlash,
    pageIsCovered,
  } from './detailPaneDismiss.js';
  import { createUndoNotice } from '../../stores/undoNotice.svelte.js';
  import { createShoppingUndo } from './shoppingUndo.js';
  import { createFavouriteUndo, favouriteKey } from './favouriteUndo.js';
  import { activeFilterTags, withoutFilter } from '../../../model/craftingLibraryFilters.js';
  import { scopeSummaries } from '../../../model/recipeScopeList.js';
  import {
    collectionIdOf,
    collectionScreen,
    isScopeScreen,
    screenOrLibrary,
  } from '../../../model/craftingScreens.js';
  import {
    libraryCounts,
    newlyLearned,
    recentlyCrafted,
    workshopShelves,
  } from '../../../model/workshopShelves.js';
  import UndoNoticeHost from './UndoNoticeHost.svelte';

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
  // The cheap summary rows; the selected recipe's rich model is hydrated as `selectedRecipe` below.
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

  const shoppingIds = $derived((store?.shoppingEntries ?? []).map((entry) => entry.recipeId));
  const shoppingEntries = $derived(
    enrichShoppingEntries(store?.shoppingEntries, summaries, localize)
  );
  const screen = $derived(screenOrLibrary(store?.screen));
  // The favourites the character can see, in the order they set; an id the listing lacks is dropped.
  const favourited = $derived(scopeSummaries(summaries, store?.favouriteIds));
  // The pictures of the crafting systems the listing names, for the systems' glyphs on rows.
  const systemImages = $derived(
    Object.fromEntries(
      (listing?.systems ?? [])
        .filter((system) => system.img)
        .map((system) => [system.id, system.img])
    )
  );
  const filters = $derived({
    systemFilter: store?.systemFilter ?? null,
    systems: store?.availableSystems ?? [],
    categories: store?.availableCategories ?? [],
    categoryTree: store
      ? {
          shape: store.categoryShape,
          counts: store.categoryCounts,
          ticked: store.categoryTicks,
          folds: store.categoryFolds,
          systemImages,
          readinessCounted: !(store.show ?? []).some((key) => key !== 'favourites'),
        }
      : null,
    show: store?.show ?? [],
    timeBands: store?.timeBands ?? [],
    counts: store?.filterCounts ?? null,
    active: store?.filtersActive === true,
    onSystemChange: (systemId) => store?.setSystemFilter(systemId),
    onCategoriesChange: (ids) => store?.setCategories(ids),
    onCategoryFold: (id, open) => store?.setCategoryFolded(id, open),
    onShowChange: (keys) => store?.setShow(keys),
    onTimeChange: (bands) => store?.setTimeBands(bands),
    onClearAll: () => store?.clearFilters(),
  });

  // The library's removable tags, one per active filter value.
  const filterTags = $derived(activeFilterTags(store?.libraryFilters));
  const filterCount = $derived(store?.filterCount ?? 0);
  const browseLabel = $derived(
    screen === 'components'
      ? localize('FABRICATE.App.Crafting.Column.Components')
      : screen !== 'library'
        ? ''
        : filterCount > 0
          ? localize('FABRICATE.App.Crafting.Filters.OpenCount', { count: filterCount })
          : localize('FABRICATE.App.Crafting.Filters.Open')
  );
  const onRemoveFilter = (tag) => store?.setFilters(withoutFilter(store?.libraryFilters, tag));

  // One notice for the window. It describes this character's list at the moment it was made, so it
  // goes with the character, with the tab, and with any change to the list by another route.
  const undoNotice = createUndoNotice();
  const shoppingUndo = $derived(
    store
      ? createShoppingUndo({
          store,
          notice: undoNotice,
          localize,
          read: {
            screen: () => store.screen,
            nameOf: (id) =>
              summaries.find((item) => item?.id === id)?.name ??
              localize('FABRICATE.App.Crafting.Shopping.RecipeMissing'),
          },
          showList: () => {
            store.setScreen('shopping');
            if (pageIsCovered(container)) onClosePane();
          },
          focusAfter: (id, options) => focusAfterNotice(container, id, options),
        })
      : null
  );
  const favouriteUndo = $derived(
    store
      ? createFavouriteUndo({
          store,
          notice: undoNotice,
          localize,
          read: { nameOf: (id) => summaries.find((item) => item?.id === id)?.name ?? '' },
          focusAfter: (id, options) => focusAfterNotice(container, id, options),
        })
      : null
  );
  const noticeTokens = {
    favourites: () => favouriteKey(store?.favouriteIds),
    collections: () => collectionKey(store?.collections?.list),
    collectionRecipes: () => collectionContentKey(store?.collections?.list),
  };
  $effect(() =>
    undoNotice.keepWhile(noticeTokens[undoNotice.current?.list]?.() ?? store?.shoppingEntries)
  );

  // The character's collections: the open one, the column's rows and the dialog, `{ id }` or null.
  const collectionList = $derived(store?.collections?.list ?? []);
  const openCollection = $derived(
    collectionList.find((entry) => entry.id === collectionIdOf(screen)) ?? null
  );
  let collectionDialog = $state(null);
  // Set when a delete leaves the collection's page, so closing the dialog focuses the workshop.
  let focusPageOnClose = false;
  // A closed dialog hands focus back a frame later, to its window once its opener is gone, so the
  // page is focused in the frame after that.
  function focusPageAfterDialog() {
    void tick().then(() =>
      container?.ownerDocument?.defaultView?.requestAnimationFrame?.(() =>
        focusOpenedPage(container)
      )
    );
  }
  const editedCollection = $derived(
    collectionList.find((entry) => entry.id === collectionDialog?.id) ?? null
  );
  // An edit whose collection is gone ends, so restoring the collection never reopens the dialog.
  $effect(() => {
    if (collectionDialog?.id && !editedCollection) collectionDialog = null;
  });
  const collectionActions = $derived(
    store
      ? createCollectionActions({
          store,
          notice: undoNotice,
          localize,
          read: {
            screen: () => store.screen,
            nameOf: (id) => summaries.find((item) => item?.id === id)?.name ?? '',
          },
          // The page opens with focus on Add recipes, the next thing a new collection needs.
          openCollection: (id) => {
            store.openScreen(collectionScreen(id));
            void tick()
              .then(tick)
              .then(() =>
                container?.querySelector(':scope [data-crafting-collection-add]')?.focus()
              );
          },
          // The pencil that opened the dialog is gone with the page, so once the dialog has closed
          // focus lands as on any page opened from a control that no longer stands. The dialog may
          // have closed already, as the collection it edits left the list before the write settled.
          leave: () => {
            store.setScreen('workshop');
            if (collectionDialog) focusPageOnClose = true;
            else focusPageAfterDialog();
          },
          focusAfter: () => focusOpenedPage(container),
        })
      : null
  );
  // "Save to a collection" for every page's controls, offered only to a user who may edit them.
  const collectionSaver = $derived(
    store && store.collections?.canEdit !== false
      ? {
          list: collectionList,
          summaries,
          tick: (id, ids) => collectionActions?.tick(id, ids),
          create: (name, ids) => collectionActions?.quickCreate(name, ids),
        }
      : null
  );
  // A collection's page that no longer has its collection, deleted here or elsewhere, gives way.
  $effect(() => {
    if (collectionIdOf(screen) && !openCollection && store?.loadedOnce && !store.loading) {
      store.setScreen('workshop');
    }
  });
  $effect(() => {
    void actorId;
    undoNotice.clear();
  });
  $effect(() => () => undoNotice.clear());

  // The control the pane was opened from, which takes focus back when it closes.
  let opener = null;
  function onSelect(id) {
    craftedRecipe = null;
    opener = container?.ownerDocument?.activeElement ?? null;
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
    void tick().then(() => focusRowOrSearch(container, closedId, opener));
  }
  // Escape steps back one layer: an open requirement first, then the pane. Either stops the key,
  // or Foundry's own Escape would close the window as well.
  function onViewKeydown(event) {
    if (focusSearchOnSlash(event, container)) return;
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
  let browser = $state(null);
  $effect(() => {
    const requestId = startingSelection?.requestId ?? null;
    if (!startingSelection?.recipeId || requestId === appliedRequestId) return;
    if (!store?.loadedOnce || store.loading) return;
    appliedRequestId = requestId;
    craftedRecipe = null;
    const start = openStartingRecipe(store, { recipeId: startingSelection.recipeId, summaries });
    if (!start) return;
    // The row lives on the library page, so a request arriving on the shopping page turns to it.
    store.setScreen('library');
    const isRow = (row) => row.dataset.recipeId === start.recipeId;
    // Cleared filters start the list over once the update lands, so the row is drawn after it.
    void tick().then(() => {
      if (start.index !== null) browser?.ensureRendered(start.index);
      return revealRow(() => container, '[data-recipe-id]', isRow);
    });
  });

  // The clock the rows' "New" chip reads; the tick re-reads it as the GM advances time.
  const worldClock = $derived.by(() => {
    void store?.worldTimeTick;
    const now = services?.getWorldTime?.() ?? null;
    return { now, secondsPerDay: services?.getWorldTimeComponents?.(now)?.secondsPerDay };
  });

  const newly = $derived(newlyLearned(summaries, worldClock));
  const crafted = $derived(recentlyCrafted(summaries, listing?.recentlyCraftedIds));
  const libraryNumbers = $derived(libraryCounts(summaries, listing?.systems));
  const shelves = $derived(
    screen === 'workshop'
      ? workshopShelves({
          summaries,
          systems: listing?.systems,
          favouriteIds: store?.favouriteIds,
          shoppingIds,
          recentlyCraftedIds: listing?.recentlyCraftedIds,
          clock: worldClock,
        })
      : null
  );

  // A link opens a page: a scope page starts over, and the library opens with what it names.
  const openPage = (id) => (isScopeScreen(id) ? store?.openScreen(id) : store?.setScreen(id));
  function onViewAll(shelf) {
    if (shelf === 'shopping') store?.setScreen('shopping');
    else if (shelf === 'systems') store?.openLibrary();
    else if (shelf === 'craftable' || shelf === 'almost') store?.openLibrary({ show: [shelf] });
    else store?.openScreen(shelf);
    void tick().then(() => focusOpenedPage(container));
  }
  function onOpenSystem(systemId) {
    store?.openLibrary({ systemId });
    void tick().then(() => focusOpenedPage(container));
  }
  // The first text typed opens Search results, and focus follows it to that page's own field.
  function onFindRecipe(query) {
    store?.openScreen('search', { search: query });
    void tick().then(() => {
      const input = container?.querySelector(':scope [data-crafting-scope] input');
      input?.focus();
      input?.setSelectionRange?.(query.length, query.length);
    });
  }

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
    <CraftingLayout
      bind:element={container}
      {showPane}
      bleed={screen === 'workshop'}
      {browseLabel}
      browseIcon={screen === 'components' ? 'fas fa-bars' : ''}
      onkeydown={onViewKeydown}
    >
      {#snippet column(closeDrawer)}
        <CraftingColumn
          {screen}
          favouriteCount={favourited.length}
          shoppingCount={shoppingEntries.length}
          newlyCount={newly.length}
          craftedCount={crafted.length}
          collections={collectionRows(collectionList, summaries)}
          canAddCollection={store?.collections?.canEdit !== false}
          onNewCollection={async () => {
            // The drawer hands focus to Browse as it closes, so the dialog opens after and returns there.
            await closeDrawer();
            collectionDialog = { id: null };
          }}
          {filters}
          components={store ? { store, summaries } : null}
          library={libraryNumbers}
          onLibrary={(systemId) => {
            if (systemId === null) {
              store?.setSystemFilter(null);
              store?.setScreen('library');
            } else store?.openLibrary({ systemId });
            closeDrawer();
          }}
          onScreen={(id) => {
            openPage(id);
            closeDrawer();
          }}
        />
      {/snippet}

      {#snippet page(browse)}
        {#if screen === 'workshop'}
          <WorkshopPage
            name={actorBar?.selectedActor?.name ?? ''}
            {shelves}
            selectedRecipeId={selectedSummary?.id ?? null}
            collections={collectionTiles(collectionList, summaries)}
            canAddCollection={store?.collections?.canEdit !== false}
            onOpenCollection={(id) => {
              store?.openScreen(collectionScreen(id));
              void tick().then(() => focusOpenedPage(container));
            }}
            onNewCollection={() => (collectionDialog = { id: null })}
            {browse}
            onSearch={onFindRecipe}
            {onViewAll}
            {onOpenSystem}
            {onSelect}
          />
        {:else if screen === 'shopping'}
          <ShoppingList
            aggregate={store?.shoppingAggregate ?? null}
            entries={shoppingEntries}
            onQuantity={(id, quantity) => store?.setShoppingQuantity(id, quantity)}
            onRemove={(id) => shoppingUndo?.remove(id)}
            onOpen={onSelect}
            onClear={() => shoppingUndo?.clear()}
            onBrowse={() => store?.setScreen('library')}
          />
        {:else if openCollection}
          <CollectionPage
            {store}
            collection={openCollection}
            held={scopeSummaries(summaries, openCollection.recipeIds)}
            {summaries}
            {shoppingIds}
            selectedRecipeId={selectedSummary?.id ?? null}
            {worldClock}
            {systemImages}
            {onSelect}
            onEdit={() => (collectionDialog = { id: openCollection.id })}
            onShop={(ids) => shoppingUndo?.addAll(ids)}
            onAddToShoppingList={(id) => shoppingUndo?.add(id)}
            onRemoveFromShoppingList={(id) => shoppingUndo?.remove(id)}
            onToggleFavourite={(id) => favouriteUndo?.toggle(id)}
          />
        {:else if screen === 'favourites'}
          <FavouritesPage
            {store}
            held={favourited}
            {summaries}
            selectedRecipeId={selectedSummary?.id ?? null}
            {worldClock}
            {systemImages}
            {onSelect}
            onAddToShoppingList={(id) => shoppingUndo?.add(id)}
            onRemoveFromShoppingList={(id) => shoppingUndo?.remove(id)}
            onToggleFavourite={(id) => favouriteUndo?.toggle(id)}
          />
        {:else if screen === 'newly'}
          <NewlyLearnedPage
            {store}
            held={newly}
            {summaries}
            selectedRecipeId={selectedSummary?.id ?? null}
            {worldClock}
            {systemImages}
            {onSelect}
            onAddToShoppingList={(id) => shoppingUndo?.add(id)}
            onRemoveFromShoppingList={(id) => shoppingUndo?.remove(id)}
            onToggleFavourite={(id) => favouriteUndo?.toggle(id)}
          />
        {:else if screen === 'crafted'}
          <RecentlyCraftedPage
            {store}
            held={crafted}
            {summaries}
            selectedRecipeId={selectedSummary?.id ?? null}
            {worldClock}
            {systemImages}
            {onSelect}
            onAddToShoppingList={(id) => shoppingUndo?.add(id)}
            onRemoveFromShoppingList={(id) => shoppingUndo?.remove(id)}
            onToggleFavourite={(id) => favouriteUndo?.toggle(id)}
          />
        {:else if screen === 'components'}
          <ByComponentPage
            {store}
            {summaries}
            saver={collectionSaver}
            selectedRecipeId={selectedSummary?.id ?? null}
            {worldClock}
            {systemImages}
            {onSelect}
            onAddToShoppingList={(id) => shoppingUndo?.add(id)}
            onRemoveFromShoppingList={(id) => shoppingUndo?.remove(id)}
            onToggleFavourite={(id) => favouriteUndo?.toggle(id)}
          />
        {:else if screen === 'search'}
          <SearchResultsPage
            {store}
            held={summaries}
            {summaries}
            selectedRecipeId={selectedSummary?.id ?? null}
            {worldClock}
            {systemImages}
            {onSelect}
            onAddToShoppingList={(id) => shoppingUndo?.add(id)}
            onRemoveFromShoppingList={(id) => shoppingUndo?.remove(id)}
            onToggleFavourite={(id) => favouriteUndo?.toggle(id)}
          />
        {:else}
          <RecipeBrowser
            bind:this={browser}
            recipes={store?.visibleRecipes ?? []}
            search={store?.search ?? ''}
            selectedRecipeId={selectedSummary?.id ?? null}
            totalCount={summaries.length}
            resetToken={store?.listEpoch ?? 0}
            renderedRows={store?.renderedRows ?? 0}
            onRenderedChange={(count) => store?.setRenderedRows?.(count)}
            filtering={filters.active}
            tags={filterTags}
            tagSystems={filters.systems}
            tagCategories={filters.categories}
            tagCategoryShape={store?.categoryShape ?? null}
            arrangement={store?.arrangement ?? null}
            suggestions={store?.filterSuggestions ?? []}
            showTime={(store?.timeBands ?? []).length > 0}
            {onRemoveFilter}
            onClearFilters={() => store?.clearFilters()}
            favouriteIds={store?.favouriteIds ?? []}
            favouritesLocked={store?.canEditFavourites === false}
            {shoppingIds}
            {worldClock}
            {systemImages}
            saver={collectionSaver}
            {onSelect}
            onSearch={(value) => store?.setSearch(value)}
            onAddToShoppingList={(id) => shoppingUndo?.add(id)}
            onRemoveFromShoppingList={(id) => shoppingUndo?.remove(id)}
            onToggleFavourite={(id) => favouriteUndo?.toggle(id)}
          />
        {/if}
      {/snippet}

      {#snippet notice()}
        <UndoNoticeHost notice={undoNotice} root={container} />
        <CollectionDialog
          open={collectionDialog !== null && (!collectionDialog.id || Boolean(editedCollection))}
          collection={editedCollection}
          colour={nextCollectionColour(collectionList)}
          onSave={(draft) => collectionActions?.save(collectionDialog?.id ?? null, draft)}
          onDelete={() => collectionActions?.remove(collectionDialog?.id)}
          onClose={() => {
            collectionDialog = null;
            if (!focusPageOnClose) return;
            focusPageOnClose = false;
            focusPageAfterDialog();
          }}
        />
      {/snippet}

      {#snippet pane(narrow)}
        <CraftingDetailPane
          {narrow}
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
              summary={selectedSummary?.id === selectedRecipe.id ? selectedSummary : null}
              {worldClock}
              favourite={(store?.favouriteIds ?? []).includes(selectedRecipe.id)}
              favouriteLocked={store?.canEditFavourites === false}
              inShoppingList={shoppingIds.includes(selectedRecipe.id)}
              onToggleFavourite={(id) => favouriteUndo?.toggle(id)}
              onAddToShoppingList={(id) => shoppingUndo?.add(id)}
              onOpenShoppingList={() => shoppingUndo?.showList()}
              saver={collectionSaver}
              onOpenJournalHistory={() => services?.navigateToJournalHistory?.(selectedRecipe.name)}
            />
          {/if}
        </CraftingDetailPane>
      {/snippet}
    </CraftingLayout>
  </ItemDetailsProvider>
</PlayerViewState>
