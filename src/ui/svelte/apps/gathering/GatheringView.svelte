<!-- Svelte 5 runes mode -->
<!--
  GatheringView is the player gathering tab content. It fetches the actor's
  gathering listing on mount via services.listGatheringForActor() and renders
  one of: loading, error, empty (incl. no-actor), or the populated 3-column
  layout: the Environments list, the selected environment's detail, and the
  selected task's or event's inspector. Every selection is owned here.
-->
<script>
  import { tick } from 'svelte';
  import {
    localize,
    notifyWarn,
    isGameMaster,
    subscribeSceneChange,
    subscribeTravelMarkerMove,
    subscribeInventoryChange,
    subscribeCraftingDataChange,
    subscribeGatheringDataChange,
  } from '../../util/foundryBridge.js';
  import { INVALIDATION_STORES, STORE_DOMAINS } from '../../../../systems/invalidationDomains.js';
  import { describeBlockedReasons, reportRefusal } from './gatheringBlockedReasons.js';
  import { journalRefusalMessage } from '../../../presenters/journalRunReasons.js';
  import { offerReleaseForRefusal } from '../journal/runRecovery.js';
  import { notifyAdditionalDice } from '../../../presenters/additionalDicePrompt.js';
  import GatheringEnvironmentList from './GatheringEnvironmentList.svelte';
  import GatheringDetail from './GatheringDetail.svelte';
  import GatheringTaskDetail from './GatheringTaskDetail.svelte';
  import GatheringEventDetail from './GatheringEventDetail.svelte';
  import {
    resolveDefaultSelection,
    resolveDefaultTaskSelection,
    visibleTasksFor,
    resolveDefaultEventSelection,
    visibleEventsFor,
    resolveConditionVisibility,
  } from './selectionDefault.js';
  import { resolveScopedGatheringSelection } from './scopedSelection.js';
  import PlayerViewState from '../PlayerViewState.svelte';

  let {
    services = null,
    // A canvas gathering-task interactable's session, scoped to one environment + task: the INITIAL
    // selection, that place and that task's detail, not the first attemptable. Null on a manual open.
    scopedEnvironmentId = null,
    scopedTaskId = null,
    // The window's `show()` request; only its `taskId` is read here.
    startingSelection = null,
  } = $props();

  // The shared actor-selection store (services.actorBar). Existing tests mount
  // GatheringView with a `services` bag that has no `actorBar`, so EVERY access
  // goes through `store?.` optional chaining to stay green unmodified.
  const store = $derived(services?.actorBar ?? null);
  // Crafting's Component Sources, one selection with Crafting's: who pays with the gatherer.
  const sources = $derived(services?.craftingSources ?? null);

  let loading = $state(true);
  let error = $state(false);
  let listing = $state(null);
  let selectedId = $state(null);
  // The selected task: the center list's marked row and the right column's inspector.
  let selectedTaskId = $state(null);
  // The center tab ('tasks' | 'events'), lifted so the right column's inspector follows it.
  let activeTab = $state('tasks');
  let selectedEventId = $state(null);
  // Whether an attempt is in flight, for the blind attempt button and the inspector's Attempt.
  let busy = $state(false);
  // Whether the first-load backstop below has adopted the listing's actor.
  let backstopApplied = $state(false);
  // The interactable scope (`env|task`) last applied, so it applies once per distinct scope.
  let appliedScopeKey = $state(null);
  // The starting-task request last spent; a load spends it whether or not the task is offered.
  let appliedRequestId = null;
  const pendingStartingTaskId = () =>
    startingSelection?.taskId && startingSelection.requestId !== appliedRequestId
      ? startingSelection.taskId
      : null;
  // The starting task and its environment, for the lists of one draw to turn to and scroll to.
  let revealed = $state.raw(null);
  // A GM's refusal of a misconfigured task, kept per window for the actor, environment and task it
  // was refused on; another selection, Attempt or configuration drops it, and a late result too.
  let refused = $state.raw(null);
  const refusalKey = $derived(`${listing?.selectedActorId}|${selectedId}|${selectedTaskId}`);
  $effect(() => {
    if (refused && refused.key !== refusalKey) refused = null;
  });

  // A listing is "populated" only when an actor is selected and at least one environment is
  // present; anything else collapses to the empty state.
  const hasActor = $derived(Boolean(listing?.selectedActorId));
  const environments = $derived(Array.isArray(listing?.environments) ? listing.environments : []);
  const isEmpty = $derived(
    !listing || listing.visible === false || !hasActor || environments.length === 0
  );

  // The three branches this view can reach, in priority order, handed to the shared composition
  // as data. Gathering folds no-actor into `empty`, so it has no no-actor branch of its own.
  // The hook name and each value are the ones the smoke locators and the mounted suites read.
  const viewStates = $derived([
    {
      when: loading,
      kind: 'loading',
      hook: 'data-gathering-state',
      value: 'loading',
      icon: 'fas fa-spinner fa-spin',
      message: localize('FABRICATE.App.Gathering.Loading'),
    },
    {
      when: error,
      kind: 'error',
      hook: 'data-gathering-state',
      value: 'error',
      icon: 'fas fa-triangle-exclamation',
      message: localize('FABRICATE.App.Gathering.Error'),
    },
    {
      when: isEmpty,
      kind: 'empty',
      hook: 'data-gathering-state',
      value: 'empty',
      icon: 'fas fa-leaf',
      message: localize('FABRICATE.App.Gathering.Environments.Empty'),
    },
  ]);
  // The environment whose detail the center column renders; null until the
  // player picks a selectable card (or when the prior selection drops out).
  const selectedEnvironment = $derived(
    environments.find((environment) => environment?.id === selectedId) ?? null
  );
  // The tasks the player can pick for the selected environment (blind →
  // discovered, targeted → full list), and the currently selected task object.
  const visibleTasks = $derived(visibleTasksFor(selectedEnvironment));
  const selectedTask = $derived(
    visibleTasks.find((task) => String(task?.id) === String(selectedTaskId)) ?? null
  );
  // The events the player can inspect for the selected environment, and the
  // currently selected event object (drives the right-column event inspector
  // when the Events tab is active).
  const visibleEvents = $derived(visibleEventsFor(selectedEnvironment));
  const selectedEvent = $derived(
    visibleEvents.find((event) => String(event?.id) === String(selectedEventId)) ?? null
  );

  // `quiet` refreshes (e.g. on scene change) keep the populated grid on screen instead of
  // flashing the loading spinner, and preserve prior content if the re-fetch errors.
  async function load(quiet = false) {
    if (!quiet) loading = true;
    error = false;
    try {
      // Pass the live shared-store selection so a selection change re-drives the
      // listing; `null` lets `listGatheringForActor` fall back to the persisted
      // default for fresh loads.
      const result = await services?.listGatheringForActor?.({
        rememberedActorId: store?.selectedActorId ?? null,
        ...(sources && { componentSourceActorIds: sources.selectedSourceIds }),
      });
      listing = result ?? null;
      const listingEnvironments = Array.isArray(listing?.environments) ? listing.environments : [];

      // An interactable scope or a starting task picks the environment and task; the
      // decision, its once-per-scope gating and the locked-scope override, is pure.
      const startingTaskId = pendingStartingTaskId();
      if (startingTaskId) appliedRequestId = startingSelection.requestId;
      const scopeDecision = resolveScopedGatheringSelection({
        environments: listingEnvironments,
        scopedEnvironmentId,
        scopedTaskId,
        appliedScopeKey,
        currentSelectedId: selectedId,
        currentTaskId: selectedTaskId,
        defaultResolver: resolveDefaultSelection,
        startingTaskId,
      });
      appliedScopeKey = scopeDecision.appliedScopeKey;
      selectedId = scopeDecision.selectedEnvironmentId;
      if (scopeDecision.switchToTasksTab) activeTab = 'tasks';

      // Keep a task the selected environment still offers, else take its first attemptable one. A
      // scope or request just applied prefers its own task. Explicit, to avoid an $effect write-loop.
      const resolvedEnvironment =
        listingEnvironments.find((environment) => environment?.id === selectedId) ?? null;
      selectedTaskId = resolveDefaultTaskSelection(
        visibleTasksFor(resolvedEnvironment),
        scopeDecision.taskPreferenceId
      );
      if (startingTaskId && String(selectedTaskId) === String(startingTaskId)) {
        revealed = { environmentId: selectedId, taskId: selectedTaskId };
        // Spent once drawn, so a list mounted later does not turn back to it.
        void tick().then(() => (revealed = null));
      }
      // Resolve the event selection the same way (preserve a still-present pick,
      // else default to the first event) so the Events tab inspector is seeded.
      selectedEventId = resolveDefaultEventSelection(
        visibleEventsFor(resolvedEnvironment),
        selectedEventId
      );

      // First-load backstop: when the shared selection is still empty, adopt the
      // listing's resolved actor AT MOST ONCE and ONLY when it is a player
      // character present in the bar's selectable list. Otherwise leave the
      // store's own fallback in place (no ping-pong).
      if (store && !backstopApplied && !store.selectedActorId) {
        const resolvedId = listing?.selectedActorId ?? null;
        const isPlayerCharacter =
          Boolean(resolvedId) && store.selectableActors.some((actor) => actor?.id === resolvedId);
        if (isPlayerCharacter) {
          backstopApplied = true;
          store.selectActor(resolvedId);
        }
      }
    } catch (_err) {
      // On a quiet refresh keep the current content rather than dropping to the
      // error state; a foreground load surfaces the failure as before.
      if (!quiet) {
        error = true;
        listing = null;
      }
    } finally {
      loading = false;
    }
  }

  function onSelect(id) {
    if (id === selectedId) return;
    selectedId = id;
    // A new environment starts with its own default task selection (first
    // attemptable), rather than carrying over the previous env's task.
    const nextEnvironment = environments.find((environment) => environment?.id === id) ?? null;
    selectedTaskId = resolveDefaultTaskSelection(visibleTasksFor(nextEnvironment), null);
    // A new environment also resets to the default (Tasks) tab and its own
    // default event selection.
    activeTab = 'tasks';
    selectedEventId = resolveDefaultEventSelection(visibleEventsFor(nextEnvironment), null);
  }

  function onSelectTask(id) {
    selectedTaskId = id;
  }

  function onSelectEvent(id) {
    selectedEventId = id;
  }

  function onTabChange(tab) {
    activeTab = tab;
  }

  // The shared attempt handler of the inspector and the blind attempt button, lifted because they
  // live in sibling columns; refreshes the listing after. `order`, a Progressive start's, lands its
  // write and answers what it sends, or null. The bar's actor (the one the listing was computed
  // for, not the first-owned fallback), the sources and the selection are read at the press.
  async function attempt({ environmentId, taskId = null, order = null }) {
    if (busy || !environmentId) return;
    busy = true;
    const key = `${listing?.selectedActorId}|${environmentId}|${taskId}`;
    const rememberedActorId = store?.selectedActorId ?? null;
    const sourceIds = sources?.selectedSourceIds;
    const at = () => `${store?.selectedActorId ?? null}|${selectedId}|${selectedTaskId}`;
    const pressedAt = at();
    try {
      const sent = order ? await order() : {};
      if (!sent || at() !== pressedAt) return; // A refused write, or the player moved on, as salvage.
      refused = { key, reasons: null };
      const result = await services?.startGatheringAttempt?.({
        environmentId,
        taskId,
        rememberedActorId,
        ...(sources && { componentSourceActorIds: sourceIds }),
        interactive: true, // A player check (an untimed d100, routed or progressive task) prompts.
        ...sent,
      });
      // A rejected attempt says why; a dismissed roll prompt notifies only a refused additional-dice choice.
      notifyAdditionalDice(result, { notify: notifyWarn, localize }, store?.selectedActor?.name);
      if (result?.cancelled === true) return await load();
      if (result && result.accepted === false) {
        const reasons = reportRefusal(result.blockedReasons, localize, notifyWarn, isGameMaster());
        if (reasons && refused?.key === key) refused = { key, reasons };
      } else if (result && result.success === false && !result.additionalDiceRefusal) {
        // A versioned start's refusal is `{success:false, reason}` with no `accepted` or `message`.
        notifyWarn(journalRefusalMessage(result, localize, describeBlockedReasons(null, localize)));
      }
      await offerReleaseForRefusal({ result, services, localize });
      await load();
    } finally {
      busy = false;
    }
  }

  // The gatherer is the sources' required first member, as the crafter is on Crafting; both tabs
  // follow the one shared selected character, so this re-points nothing Crafting would not.
  $effect(() => {
    sources?.load();
    sources?.setCraftingActor(store?.selectedActorId ?? null);
  });

  // Re-fetch the listing on mount and whenever the selected actor or the sources change.
  $effect(() => {
    void store?.selectedActorId;
    void sources?.selectedSourceIds;
    load();
  });

  // A new interactable scope or starting task pushed onto the open window re-runs the
  // selection through a quiet load; a manual pick changes neither, so it never re-triggers.
  $effect(() => {
    const scopeKey =
      scopedEnvironmentId && scopedTaskId ? `${scopedEnvironmentId}|${scopedTaskId}` : null;
    if ((scopeKey && scopeKey !== appliedScopeKey) || pendingStartingTaskId()) {
      load(true);
    }
  });

  // Scene-linked environments unlock when the player navigates to the linked
  // scene; re-fetch (quietly) when Foundry redraws the canvas so the gate clears
  // without reopening the app. No-ops outside the Foundry runtime.
  $effect(() => subscribeSceneChange(() => load(true)));

  // A party's current Fabricate realm is derived live from its travel-marker
  // token position. When a travel marker moves, re-fetch (quietly) so the current
  // realm and any realm-gated availability update without reopening the app.
  // Filtered to travel markers BEFORE the move settles: other tokens never wait on animation.
  $effect(() =>
    subscribeTravelMarkerMove(() => load(true), {
      isMarker: (actorUuid) => Boolean(services?.isTravelMarkerActor?.(actorUuid)),
    })
  );

  // Present-tool availability is read live from the selected actor's items, so an
  // item added/removed/edited on that actor can change which tasks are attemptable.
  // Quietly re-fetch when the selected gathering actor's inventory changes.
  $effect(() =>
    subscribeInventoryChange(() => load(true), {
      isRelevantActor: (actorId) =>
        [store?.selectedActorId, ...(sources?.selectedSourceIds ?? [])]
          .filter(Boolean)
          .includes(String(actorId)),
    })
  );

  // A GM editing/saving a crafting system can change the gathering tasks, tools, or
  // drop tables surfaced here; quietly re-fetch. Cross-client via the updateSetting
  // bridge (see subscribeCraftingDataChange).
  // Scoped, through the derived transpose the player shell shares, to the gathering listing's five
  // invalidation domains: its own names, definitions and access, and the system-validity gate's
  // check formulas and alchemy signatures. `held-inventory` is absent: the item subscription
  // above already follows the gatherer and the sources, and would be subscribed twice.
  $effect(() =>
    subscribeCraftingDataChange(() => ((refused = null), load(true)), {
      domains: STORE_DOMAINS[INVALIDATION_STORES.GATHERING],
    })
  );

  // Resource-node counts live on the environment and are written by the active GM —
  // including the depletion caused by THIS player's own attempt, which lands after
  // the post-attempt `load()` above has already run. Quietly re-fetch when the
  // replicated environment setting reloads, so counts and the depleted-pool gate
  // reflect the world instead of a stale local snapshot.
  $effect(() => subscribeGatheringDataChange(() => load(true)));

  // Report the selected environment's stamina pool up to the shared store so the
  // header bar can render it; cleared when no environment is selected.
  // `staminaPool` is already null unless the system is in stamina mode and an
  // actor is selected (gated in the engine listing).
  $effect(() => {
    store?.setStaminaPool(selectedEnvironment?.staminaPool ?? null);
  });

  // Report whether weather / time-of-day are enabled for the active gathering
  // system so the header bar can hide the chip for a disabled condition.
  // The selected environment's flags drive it when one is selected. When none
  // is — every environment locked, or the empty/loading state — fall back to
  // the listing's environments (the engine sets these flags on every summary,
  // including locked teasers) so a system that disables a dimension still hides
  // its header chip rather than defaulting to shown. The chips read the selected
  // environment's own current conditions, the ones its tasks are gated on.
  const headerConditionVisibility = $derived({
    weather: resolveConditionVisibility(selectedEnvironment, environments, 'weatherEnabled'),
    timeOfDay: resolveConditionVisibility(selectedEnvironment, environments, 'timeOfDayEnabled'),
    labels: selectedEnvironment?.conditionLabels ?? null,
  });
  $effect(() => {
    store?.setConditionVisibility(headerConditionVisibility);
  });

  // The header's current realm: the listing's own context, shown even when every environment is
  // realm-locked, refined by a selected environment. No branch in the effect, so it tracks both.
  const headerRealmContext = $derived(
    selectedEnvironment
      ? {
          enabled: selectedEnvironment.realmsEnabled === true,
          realms: selectedEnvironment.currentRealms ?? [],
        }
      : (listing?.realmContext ?? { enabled: false, realms: [] })
  );
  $effect(() => {
    store?.setRealmContext(headerRealmContext);
  });
  // The header shows the Component Sources only while a task read by name consumes items.
  $effect(() => store?.setGatheringConsumes?.(listing?.consumesItems === true));
</script>

<PlayerViewState branches={viewStates}>
  <div class="gathering-view-container">
    <div class="gathering-view-grid" data-gathering-state="populated">
      <div class="gathering-view-column gathering-view-column-left">
        <GatheringEnvironmentList {environments} {selectedId} {onSelect} {services} {revealed} />
      </div>
      <section class="gathering-view-column gathering-view-column-center" data-gathering-detail>
        <GatheringDetail
          environment={selectedEnvironment}
          {services}
          onAttempt={attempt}
          {busy}
          {selectedTaskId}
          {onSelectTask}
          {revealed}
          {activeTab}
          {onTabChange}
          {selectedEventId}
          {onSelectEvent}
        />
      </section>
      <section
        class="gathering-view-column gathering-view-column-right"
        data-gathering-task-detail-column
      >
        {#if activeTab === 'events'}
          <GatheringEventDetail
            event={selectedEvent}
            hasEvents={visibleEvents.length > 0}
            {services}
          />
        {:else}
          <GatheringTaskDetail
            task={selectedTask}
            hasTasks={visibleTasks.length > 0}
            environmentId={selectedId}
            onAttempt={attempt}
            {busy}
            {services}
            rememberedActorId={store?.selectedActorId ?? null}
            refusedReasons={refused?.key === refusalKey ? refused.reasons : null}
          />
        {/if}
      </section>
    </div>
  </div>
</PlayerViewState>

<style>
  /* A container cannot query its own size, so the columns reflow against this wrapper's width. */
  .gathering-view-container {
    container-type: inline-size;
    container-name: fabricate-gathering;
    height: 100%;
    min-height: 0;
  }

  /* No padding or gap: the left column carries the padding and the others are square panes, so the
     environment pager is the browse column's footer (design-system, player screens). */
  .gathering-view-grid {
    display: grid;
    grid-template-columns: minmax(280px, 1fr) minmax(280px, 1.5fr) minmax(280px, 1fr);
    height: 100%;
    min-height: 0;
    box-sizing: border-box;
    background: var(--fab-surface);
    color: var(--fab-text);
  }

  .gathering-view-column {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .gathering-view-column-left {
    padding: var(--fab-space-4);
  }

  /* With no bar rendered, the column's padding stands. */
  .gathering-view-column-left :global(.gathering-env-pagination:has(> .fabricate-pagination)) {
    margin: 0 calc(-1 * var(--fab-space-4)) calc(-1 * var(--fab-space-4));
  }

  .gathering-view-column-center,
  .gathering-view-column-right {
    border-left: 1px solid var(--fab-border);
    background: var(--fab-surface-soft);
    overflow: hidden;
  }

  /* The 1024px window floor gives roughly 938px, so the shared 960px boundary is reachable.
     Stacked, each rule turns to the top; the grid scrolls and columns keep 220px minimums. */
  @container fabricate-gathering (max-width: 960px) {
    .gathering-view-grid {
      grid-template-columns: 1fr;
      grid-auto-rows: minmax(min-content, max-content);
      height: auto;
      min-height: 100%;
      overflow-y: auto;
    }

    .gathering-view-column {
      min-height: 220px;
    }

    .gathering-view-column-center,
    .gathering-view-column-right {
      border-top: 1px solid var(--fab-border);
      border-left: 0;
    }
  }
</style>
