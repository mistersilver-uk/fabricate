<!-- ratchet-exempt(file-size): the shell root is where Back's composable call, status region, focus sink and width container attach; the shell's existing subscriptions keep it past the limit -->
<!-- Svelte 5 runes mode -->
<!--
  FabricateAppRoot is the shell for the unified Fabricate window. It renders a
  full-height left navigation and the active tab's implemented consumer surface:
  Crafting, Gathering, Journal, Inventory, and the conditional Alchemy tab (five
  tabs when Alchemy is available, four otherwise), plus every tab contributed by a
  registered player navigation provider.

  The active tab is owned by the host application (SvelteFabricateApp); nav
  clicks call `onSelectTab` and the host pushes the new tab back down via
  `activeTab`, so this component stays a pure projection of host state. That is
  also why this shell SUBSCRIBES TO NOTHING: `SvelteFabricateApp` is the player
  window's single registry subscriber and pushes `extensionSurfaces` down as a
  prop, exactly as `WorldDowntimeExtensionHost` takes `provider` as a prop.
-->
<script>
  import { journalView } from '../gc/groupViews.js';
  import GcOverlay from '../gc/GcOverlay.svelte';

  import { onDestroy, tick, untrack } from 'svelte';
  import {
    isGameMaster,
    localize,
    subscribeSceneChange,
    subscribeWorldTime,
    subscribeInventoryChange,
    subscribeCraftingDataChange,
    subscribeSelectedActorRunFlagChanges,
    subscribeJournalAuthorityRestored,
    subscribeJournalDismissalsChange,
  } from '../util/foundryBridge.js';
  import GatheringView from './gathering/GatheringView.svelte';
  import CraftingView from './crafting/CraftingView.svelte';
  import AlchemyView from './alchemy/AlchemyView.svelte';
  import JournalView from './journal/JournalView.svelte';
  import JournalTopBarChips from './journal/JournalTopBarChips.svelte';
  import InventoryView from './inventory/InventoryView.svelte';
  import ActorSelectTopBar from './ActorSelectTopBar.svelte';
  import PlayerExtensionHost from './PlayerExtensionHost.svelte';
  import NavSidebar from '../components/NavSidebar.svelte';
  import Notice from '../components/Notice.svelte';
  import { createPlayerBackNavigation } from './playerBackNavigation.svelte.js';
  import { craftingBackScreens } from './crafting/craftingBackScreens.js';
  import { buildPlayerNavItems, buildPlayerNavTabs, parseRouteKey } from '../../playerNavModel.js';
  import {
    DOMAIN_CONSUMERS,
    INVALIDATION_DOMAINS,
    STORE_DOMAINS,
  } from '../../../systems/invalidationDomains.js';

  let {
    activeTab = 'crafting',
    showAlchemy = false,
    onSelectTab = null,
    services = null,
    activeCanvasTool = null,
    scopedEnvironmentId = null,
    scopedTaskId = null,
    scopedActorId = null,
    // The host's `show()` starting selection for Crafting or Gathering, or null.
    startingSelection = null,
    // The frozen `[{ surfaceId, provider }]` snapshot the application host derives on every
    // registry publication, and the registry itself — carried only so the mount host emits
    // its surface hooks through the same injectable edge the registry's own hooks use.
    extensionSurfaces = [],
    // The registry's runtime badge layer; a change re-renders the rail and remounts nothing.
    extensionNavTabBadges = null,
    playerExtensions = null,
  } = $props();

  // The scoped interacting actor most recently applied to the selection, so an
  // interactable-granted actor seeds the bar once per distinct value (re-applied
  // when the window re-opens for a different actor) without clobbering a later
  // manual pick within the session.
  let appliedScopedActorId = $state(null);

  // Load the shared actor-selection state and current gathering conditions once
  // the shell mounts. The store guards its own one-time load (re-entry guard).
  // When an interactable activation supplied a scoped actor, seed it as the
  // default selection AFTER the selectable list has loaded. A pre effect, so the list is loaded
  // before a companion's first mount and that mount's context already names the selection.
  $effect.pre(() => {
    const bar = services?.actorBar;
    if (!bar) return;
    bar.loadSelectableActors();
    bar.refreshConditions();
    if (scopedActorId && scopedActorId !== appliedScopedActorId) {
      appliedScopedActorId = scopedActorId;
      bar.selectScopedActor(scopedActorId);
    }
  });

  // The Alchemy tab is only shown when an enabled alchemy system has recipes.
  const CORE_PLAYER_TABS = [
    { id: 'crafting', icon: 'fa-hammer', label: 'FABRICATE.App.Nav.Crafting' },
    { id: 'alchemy', icon: 'fa-flask', label: 'FABRICATE.App.Nav.Alchemy', requires: 'alchemy' },
    { id: 'gathering', icon: 'fa-leaf', label: 'FABRICATE.App.Nav.Gathering' },
    { id: 'journal', icon: 'fa-book-open', label: 'FABRICATE.App.Nav.Journal' },
    { id: 'inventory', icon: 'fa-boxes-stacked', label: 'FABRICATE.App.Nav.Inventory' },
  ];

  // The Journal nav entry carries a live active-run count badge fed by the shared
  // journal store's reactive `navCount` rune getter.
  const journalNavCount = $derived(Number(services?.journal?.navCount ?? 0));
  // ONE derivation, three callers: this rail, the application host that owns the active tab,
  // and the View Lab's mount harness all read `playerNavModel.js` rather than each computing
  // its own answer. Its projection is an explicit allowlist, never a spread, so a field Core
  // does not read — a provider-declared `count`, say — cannot reach the rendered rail.
  const tabs = $derived(
    buildPlayerNavTabs({
      coreTabs: CORE_PLAYER_TABS,
      showAlchemy,
      journalNavCount,
      extensionSurfaces,
      extensionNavTabBadges,
      localize,
    })
  );
  const activeNavTab = $derived(tabs.find((tab) => tab.routeKey === activeTab) ?? null);
  const navItems = $derived.by(() => {
    const items = buildPlayerNavItems(tabs, activeTab).map((item) => {
      const more = item.id === 'journal' ? (journalView(null)?.count ?? 0) : 0;
      const count = more ? journalNavCount + more : undefined;
      if (count === undefined) return item;
      return { ...item, markers: count ? [{ kind: 'count', value: count, hooks: {} }] : [] };
    });
    return items;
  });
  // One character selector per window: a tab that owns the selection draws its own.
  const showActorBar = $derived(activeNavTab?.ownsActorSelection !== true);

  // ---------------------------------------------------------------------------------------
  // Companion surfaces
  // ---------------------------------------------------------------------------------------

  const activeRoute = $derived(parseRouteKey(activeTab));
  const activeSurface = $derived(
    activeRoute
      ? (extensionSurfaces.find((surface) => surface.surfaceId === activeRoute.surfaceId) ?? null)
      : null
  );
  // THE HOST IS FED THESE, never `activeSurface.surface{Id}`/`.provider` directly, and that is
  // load-bearing rather than tidiness. `deriveExtensionSurfaces` allocates a FRESH frozen
  // `{ surfaceId, provider }` wrapper on every call, so a value-identical republication gives
  // `activeSurface` a new identity. A prop is a getter, so a child effect reading
  // `activeSurface.provider` depends on the `activeSurface` SIGNAL rather than on the value it
  // yields, and Svelte re-runs that effect whenever the signal's value changes — remounting a
  // live companion for a snapshot that said nothing new. Projecting through `$derived`, which
  // compares with `===`, republishes the same string and the same provider object and so
  // propagates nothing. This is the shape `worldDowntimeContext` has on the Manager side.
  const activeSurfaceId = $derived(activeSurface?.surfaceId ?? null);
  const activeProvider = $derived(activeSurface?.provider ?? null);
  // A provider whose mount threw is set ASIDE, never unregistered: its registration (and its
  // unregister handle) stays the companion's, its rail entries stay in the rail, and the
  // active tab does not move. The faulted PROVIDER identity is recorded rather than the
  // surface id, which is what stops a replacement provider being pre-blamed for the previous
  // one's fault — a new snapshot is a new chance.
  //
  // `$state.raw`, NOT `$state`. A deep `$state` array proxies everything put into it, so the
  // recorded provider would be a PROXY of the companion's object and `entry.provider ===
  // activeSurface.provider` would be permanently false — the fault would be recorded, never
  // take effect, and the host would re-mount the throwing provider forever. Svelte says so out
  // loud (`state_proxy_equality_mismatch`) and then aborts with `effect_update_depth_exceeded`.
  // The array is replaced wholesale on every write, so raw is also all it ever needed.
  let faultedProviders = $state.raw([]);
  const activeProviderFaulted = $derived(
    Boolean(activeSurface) &&
      faultedProviders.some(
        (entry) =>
          entry.surfaceId === activeSurface.surfaceId && entry.provider === activeSurface.provider
      )
  );

  // A STABLE identity, never an inline arrow at the call site, and self-contained under
  // `untrack`. The host calls this from INSIDE its mount effect, so both a fresh function
  // identity per shell render and a tracked read of the values below would make the effect
  // depend on its own fault report: it re-runs, the mount throws again, and the pair diverge.
  // The Manager host is handed a stable named function for the same reason.
  function noteProviderFault(provider) {
    untrack(() => {
      const surfaceId = activeSurfaceId;
      if (!surfaceId) return;
      faultedProviders = [
        ...faultedProviders.filter((entry) => entry.surfaceId !== surfaceId),
        { surfaceId, provider },
      ];
    });
  }

  // Bumped by `context.requestRemount()`. The host's mount effect keys on the frozen context
  // object, so a new identity is the whole re-render mechanism.
  let contextRevision = $state(0);
  function requestRemount() {
    contextRevision += 1;
  }

  // Writes the shared Actor selection, which reaches the companion as `actorId` through the
  // remount. `false` for an actor this user may not select, and from a context whose mount ended.
  function selectActorFor(caller, id) {
    return untrack(
      () =>
        !shellDisposed &&
        caller === playerExtensionContext &&
        typeof id === 'string' &&
        services?.actorBar?.selectScopedActor?.(id) === true
    );
  }

  // The context's VARYING keys, in the order the contract lists them. `schemaVersion` and
  // `surface` are constants, `requestRemount` is stable, and `selectActor` is bound to its own
  // context, so none of them is compared. Named
  // once because a key the projection below sets but this list omits would be a value change
  // the memoization silently swallowed.
  const CONTEXT_VALUE_KEYS = ['surfaceId', 'tabId', 'actorId', 'isGM', 'revision'];

  // A plain local, deliberately not `$state`: it records what was last PUBLISHED, so making
  // it reactive would make the derivation below its own dependency.
  let publishedContext = null;

  // THE CONTEXT IS MEMOIZED ON ITS VALUES, and that is load-bearing. This object is the host's
  // remount key, `$derived` compares with `===`, and `deriveExtensionSurfaces` allocates a fresh
  // `{ surfaceId, provider }` wrapper on every call, so without this a value-identical
  // republication remounted a live companion: opening the window (the seeded snapshot, then the
  // registry's replay) and any other companion registering both did, losing scroll position,
  // focus and in-flight state. It makes the documented promise true: "a new context object is
  // created whenever one of its VALUES changes". The Manager's `worldDowntimeContext` reads only
  // primitives and the stable provider object, so it never needed this.
  const playerExtensionContext = $derived.by(() => {
    // Read the revision so `requestRemount()` yields a NEW frozen identity.
    const revision = contextRevision;
    if (!activeSurface || !activeRoute) {
      publishedContext = null;
      return null;
    }
    const next = Object.freeze({
      schemaVersion: 1,
      surface: 'player',
      surfaceId: activeSurfaceId,
      // The provider's own BARE tab id, never the composed route key.
      tabId: activeRoute.tabId,
      // A LOGICAL-OR, not a nullish-coalesce: `createActorBarStore` initialises and clears
      // this to the empty string, so `??` would publish `''` where the contract says `null`
      // — and, because the frozen context is the remount key, would also fire one spurious
      // remount the moment anything normalised it. The seam beneath it is named for
      // gathering, but `ActorSelectTopBar` renders above EVERY tab, so this is the
      // window-wide selection.
      actorId: services?.actorBar?.selectedActorId || null,
      // PRESENTATION, never authorization. It is true for assistant GMs too, and this window
      // has no role gate at all, so a companion showing GM affordances off it still needs its
      // own gate on any privileged write.
      isGM: isGameMaster(),
      revision,
      requestRemount,
      selectActor: (id) => selectActorFor(next, id),
    });
    const unchanged =
      publishedContext !== null &&
      CONTEXT_VALUE_KEYS.every((key) => publishedContext[key] === next[key]);
    if (unchanged) return publishedContext;
    publishedContext = next;
    return next;
  });

  // A recipe request opens on the library page. Turning there before Back reads the screens
  // makes the request one step, so Back returns to where the player was and not to a shopping
  // page they never chose.
  let turnedRequestId = null;
  $effect.pre(() => {
    const request = startingSelection;
    if (!request?.recipeId || request.tab !== 'crafting' || request.requestId === turnedRequestId) {
      return;
    }
    turnedRequestId = request.requestId;
    untrack(() => {
      const crafting = services?.crafting;
      if (crafting && crafting.screen !== 'library') crafting.setScreen?.('library');
    });
  });

  let shell = $state(null);
  let content = $state(null);
  const back = createPlayerBackNavigation(() => ({
    activeTab,
    tabs,
    selectTab: onSelectTab,
    shell,
    content,
    ...craftingBackScreens(services?.crafting, activeTab),
  }));
  let extensionHost = $state(null);

  // The ApplicationV2 shell calls this before it unmounts the Svelte root, while a companion
  // target is still connected. It covers WINDOW CLOSE only; the surface `$effect.pre` below
  // covers the three paths on which the template destroys the host instead. `onDestroy`
  // remains the safety net for direct Svelte teardown paths, which necessarily run against an
  // already-detached tree.
  let shellDisposed = false;
  export function disposePlayerProvidersBeforeRemoval() {
    shellDisposed = true;
    extensionHost?.disposeBeforeRemoval?.();
  }

  onDestroy(disposePlayerProvidersBeforeRemoval);

  // Plain locals, deliberately not `$state`: they record what has already been OBSERVED, so
  // making them reactive would make the effect below its own dependency.
  let observedSurfaceId;
  let surfaceIdObserved = false;

  // CLOSING THE OTHER THREE REMOVAL PATHS. Window close is the only one that reaches the
  // export above; the template destroys the host outright when the active tab leaves a
  // companion route (`{#if activeRoute}` flips), when it moves to a DIFFERENT companion
  // surface (`{#key activeSurfaceId}` re-creates), and when the active provider
  // unregisters while its tab is live (`{:else if activeSurface}` flips). Svelte's
  // `destroy_effect` removes the effect's DOM BEFORE running its teardowns, and `onDestroy`
  // is itself a teardown, so every one of those three ran the companion's cleanup against an
  // ALREADY-DETACHED target — a companion unbinding a listener, flushing a draft or reading a
  // measurement on the way out saw a node with no document.
  //
  // `$effect.pre` runs before the DOM is updated, which is the same ordering the focus
  // recovery below relies on and the same guarantee the Manager seam gets from
  // `WorldDowntimeExtensionHost.selectTab()` disposing before it assigns `activeTabId`. So
  // when the live surface id is about to become a different id or `null`, dispose first.
  // `disposeActiveMount` is idempotent, so the host's own teardown running afterwards is a
  // no-op and the "exactly once" count is unaffected. `untrack` because this must not take a
  // dependency on the `bind:this` handle it is reaching through.
  $effect.pre(() => {
    const nextSurfaceId = activeSurfaceId;
    if (surfaceIdObserved && nextSurfaceId === observedSurfaceId) return;
    const hadSurface = surfaceIdObserved && observedSurfaceId !== null;
    surfaceIdObserved = true;
    observedSurfaceId = nextSurfaceId;
    if (hadSurface) untrack(() => extensionHost?.disposeBeforeRemoval?.());
  });

  function railButton(routeKey) {
    // Selection is by ATTRIBUTE, never by id: a route key contains colons, and an id selector
    // containing a colon is invalid CSS and throws `SyntaxError` rather than returning null.
    // The `id` exists only as an IDREF target, where no CSS parse happens.
    return shell?.querySelector?.(`[data-player-nav-tab="${routeKey}"]`) ?? null;
  }

  // Plain locals, deliberately not `$state`: they record what has already been OBSERVED, so
  // making them reactive would make this effect its own dependency.
  let observedFaultKey;
  let faultKeyObserved = false;
  const faultKey = $derived(activeProviderFaulted ? activeTab : null);

  /**
   * Should focus be recovered onto the rail, given where it is right now?
   *
   * A mount fault CLEARS the companion's subtree imperatively, from inside the host's own
   * effect, before this shell re-renders at all — so by the time the transition is observed
   * the focused companion control is already gone and focus has dropped to the document body.
   * That IS the loss D8 describes, so a body (or absent) `activeElement` counts. The check
   * still refuses to steal focus that something outside this window now holds.
   *
   * @returns {boolean} True when the rail should take focus.
   */
  function focusIsRecoverable() {
    const active = document.activeElement;
    return active == null || active === document.body || shell?.contains?.(active) === true;
  }

  // `$effect.pre` runs BEFORE the DOM is updated, mirroring `WorldDowntimeExtensionHost`'s
  // focus recovery — but as ONE effect rather than that host's capture/restore pair.
  //
  // The pair cannot work here and the reason is ordering, not taste. The fault is written from
  // a CHILD component's effect, which runs after this component's own effects in the same
  // flush, so a sibling `$effect` restoring focus would run before the `$effect.pre` that set
  // its flag — and, having already read the new `faultKey`, would never re-run. It was
  // silently a no-op until `fabricate-app-root-mounted.test.js` asked where focus actually
  // landed. Scheduling the restore on `tick()` from the pre-effect itself removes the ordering
  // question: the DOM is updated by the time the microtask runs.
  $effect.pre(() => {
    const nextKey = faultKey;
    if (faultKeyObserved && nextKey === observedFaultKey) return;
    const hadKey = faultKeyObserved;
    faultKeyObserved = true;
    observedFaultKey = nextKey;
    if (!hadKey || nextKey === null || !focusIsRecoverable()) return;
    tick().then(() => railButton(nextKey)?.focus?.());
  });

  // Shell-level Journal refresh: keep the store (and thus the nav badge) fresh
  // even while the Journal tab is closed. A scene change or world-time advance
  // quietly re-fetches; the store guards its own one-time initial load via
  // `loadedOnce`. JournalView registers its own (tab-open) effects too; the extra
  // quiet loads are harmless. READ-only — no side effects published here.
  $effect(() => {
    const store = services?.journal;
    if (store && !store.loadedOnce) store.load();
  });
  $effect(() => subscribeWorldTime(() => services?.journal?.load?.(true)));
  $effect(() => subscribeSceneChange(() => services?.journal?.load?.(true)));
  // The listing captures the run authority's availability as it builds, so a refusal captured
  // while a command held the execution claim outlives that claim in the rendered view. The
  // authority announces the lift and this re-derives on it.
  //
  // The hook is LOCAL — `Hooks.callAll` never crosses the socket. A remote client re-derives
  // because the core `deleteJournalEntryPage` hook fires its own refresh, which is correct only
  // because the collection delete precedes the `callAll`. The player side of that depends on the
  // ledger being in `game.journal` at all; see `.agents/docs/foundry-and-architecture.md`.
  $effect(() => subscribeJournalAuthorityRestored(() => services?.journal?.load?.(true)));
  // Dismissals live in a user setting, not actor run flags. The shell owns this
  // subscription across tabs; payload-free replicated changes refresh the viewer's
  // own listing, while local actor-scoped changes use the selection at fire time.
  $effect(() =>
    subscribeJournalDismissalsChange(() => services?.journal?.load?.(true), {
      isRelevantActor: (actorUuid) => {
        const selected = services?.getSelectedActorId?.() || null;
        return Boolean(selected) && actorUuid === `Actor.${selected}`;
      },
    })
  );
  // Cross-client run refresh: another client (or the primary-GM world-time resume) writes the
  // selected actor's run flags. main.js drops the stale run-manager cache on the same updateActor
  // hook, so this quiet re-fetch reads the fresh runs. Gated to each store's selected actor. The
  // Crafting tab reads a workpiece from those runs, and the Inventory tab what a character
  // discovered, which names what a recipe makes.
  $effect(() =>
    subscribeSelectedActorRunFlagChanges([
      [() => services?.journal?.load?.(true), () => services?.getSelectedActorId?.()],
      [() => services?.crafting?.load?.(true), () => services?.getSelectedCraftingActorId?.()],
      [() => storeReloads.inventory(), () => services?.getSelectedCraftingActorId?.()],
    ])
  );

  // Is the actor whose items just changed one this app's crafting/inventory views
  // read from? Membership in the selected crafting actor + the component-source
  // actors, read at fire time so it tracks the live selection. Filters out
  // unrelated actors' item churn so we don't reload on every world item edit.
  function isRelevantCraftingActor(actorId) {
    if (!actorId) return false;
    const selected = services?.getSelectedCraftingActorId?.() || null;
    if (selected && String(selected) === String(actorId)) return true;
    const sources = services?.getCraftingComponentSourceIds?.() ?? [];
    return Array.isArray(sources) && sources.some((id) => String(id) === String(actorId));
  }

  // One reload per shared store, addressed by the store name the invalidation-domain taxonomy
  // uses. Both shell subscriptions below route through this map from the
  // shipped `DOMAIN_CONSUMERS` / `STORE_DOMAINS` constants rather than listing stores inline,
  // so a change to which stores consume a domain moves the shell with it.
  //
  // `craftingSources` rides with `crafting` and is deliberately NOT a taxonomy store: it holds
  // the selectable component-source ACTORS rather than a definition-derived read model, so it
  // has no fact class to subscribe to. Keeping it here reloads it whenever the `crafting` store reloads.
  //
  // The inventory listing goes through `reloadOnDocumentChange`, never `load(true)`.
  // That store method is the bulk-run suppression: item mutations arrive
  // one hook fire per document, and a bulk run's burst — each row taking a roll, a
  // message create, item CRUD and up to three flag writes — coalesces into nothing
  // inside the subscription's trailing debounce, so a direct load here rebuilds the
  // listing under the open panel roughly once per queued row. The guard DROPS the
  // reload while a run is in flight; the run's own terminal `load(true)` picks it up,
  // which is what makes the drop safe. Calling `load(true)` from here is the bypass
  // that makes the guard dead code, so `fabricate-app-shell.test.js` pins its absence.
  const storeReloads = {
    crafting: () => {
      services?.craftingSources?.load?.(true);
      services?.crafting?.load?.(true);
    },
    inventory: () => services?.inventory?.reloadOnDocumentChange?.(),
    alchemy: () => services?.alchemy?.load?.(true),
    journal: () => services?.journal?.load?.(true),
  };

  /**
   * Reload every shell-owned store that consumes at least one of the named domains.
   *
   * @param {readonly string[]} domains
   * @returns {void}
   */
  function reloadStoresFor(domains) {
    for (const [store, reload] of Object.entries(storeReloads)) {
      if (domains.some((domain) => DOMAIN_CONSUMERS[domain]?.includes(store))) reload();
    }
  }

  // Shell-level inventory-change refresh: adding/removing a component or editing an
  // item quantity on a relevant actor invalidates owned counts and recipe
  // craftability. An actor's held items ARE the `held-inventory` domain, so the stores
  // that reload are exactly that domain's consumers — which is what brought the journal
  // into this handler, since a run's redaction reads the owned-copy branch.
  // The Gathering tab owns its own subscription (its listing is view-local).
  $effect(() =>
    subscribeInventoryChange(() => reloadStoresFor([INVALIDATION_DOMAINS.HELD_INVENTORY]), {
      isRelevantActor: (actorId) => isRelevantCraftingActor(actorId),
    })
  );

  // Shell-level crafting-data refresh: a GM editing/saving a crafting system or
  // recipe can change definitions surfaced on any tab (recipe names in Journal runs,
  // component metadata, availability), so quietly reload the stores that depend on the
  // classes of fact that actually moved — one subscription per store, each carrying its
  // own derived domain set. Works cross-client via main.js's updateSetting bridge (see
  // subscribeCraftingDataChange).
  //
  // The inventory listing goes through the same bulk-run guard as the item-change
  // hook above. This one is not a per-document burst, so it is not the reload the
  // guard was added for — but rebuilding the listing under a live bulk panel is
  // exactly as wrong here, and the run's terminal reload covers the dropped refresh
  // identically. One rule for every shell-driven listing reload, no exceptions to
  // remember.
  $effect(() => {
    const unsubscribes = Object.entries(storeReloads).map(([store, reload]) =>
      subscribeCraftingDataChange(reload, { domains: STORE_DOMAINS[store] })
    );
    return () => {
      for (const unsubscribe of unsubscribes) unsubscribe();
    };
  });
</script>

<!-- `data-active-tab` publishes the route, mirroring what the manager root already does with
     `data-manager-view`. It is a zero-behaviour attribute: nothing reads it at runtime, no style
     binds to it, and removing it would change nothing a user sees.

     It exists because the screenshot harness had no way to tell which tab a captured frame is
     showing. Every player case shared one readiness selector — this element's class — which is
     present on every tab in every state, so a case whose navigation silently no-oped still
     published a frame and still passed. The manager half has been held to its route from the
     start; this gives the player half the same footing. -->
<!-- ratchet-exempt(design-system): a focus sink so Alt+Left is heard after a click on empty space; it must not declare keyboard focus, which would silence Escape, Space and movement keys -->
<div class="fabricate-app-shell" data-active-tab={activeTab} tabindex="-1" bind:this={shell}>
  <span class="visually-hidden" role="status">{back.status}</span>
  <NavSidebar
    variant="icon"
    label={localize('FABRICATE.App.Nav.Tablist')}
    items={navItems}
    panelId="player-nav-panel"
    onSelect={(routeKey) => onSelectTab?.(routeKey)}
  />

  <div class="fabricate-app-main">
    <!-- The active station-tool chip rides in the shared header bar's right-side
         context cluster (next to the gathering weather/time/region info). It is
         passed down so ActorSelectTopBar can render it adjacent to those
         conditions; see ActorSelectTopBar for the chip markup + aria-live. -->
    {#if showActorBar}
      <div class="fabricate-app-topbar" class:has-journal-clock={activeTab === 'journal'}>
        <ActorSelectTopBar
          store={services?.actorBar}
          {services}
          {activeTab}
          {activeCanvasTool}
          canGoBack={back.canGoBack}
          backScreen={back.screen}
          onBack={back.goBack}
          sharedSurface={activeTab === 'journal'}
        />
        {#if activeTab === 'journal'}<JournalTopBarChips {services} />{/if}
      </div>
    {/if}

    <!-- A `div`, not the `section` this used to be. Naming the panel is what makes it a
         labelled `region` landmark by implication, and a landmark cannot also be a tabpanel:
         the compiler warning gate catches it, and the Manager's own downtime panels already
         use a plain `div` with exactly this attribute set. -->
    <div
      class="fabricate-app-content"
      bind:this={content}
      id="player-nav-panel"
      role="tabpanel"
      tabindex="0"
      aria-labelledby={activeNavTab ? `player-nav-tab-${activeNavTab.routeKey}` : undefined}
    >
      {#if activeRoute}
        <!-- A companion route. The host is keyed on the SURFACE rather than sitting inside
             the per-tab each-block above, so it survives a tab change within one surface —
             which is what lets it report `surfaceTabChanged` at all — and is recreated when
             the user moves to a different companion's surface. -->
        {#if activeSurface && activeProviderFaulted}
          <!-- The shared `Notice`, blocking. `blocking` keeps the `role="alert"` this state
               carries; a non-blocking notice would demote it to `status`. The wrapper below
               owns the `max-width` and the `margin`, because the primitive forwards no class
               and no style. -->
          <div class="fabricate-app-extension-fault">
            <Notice
              blocking
              tone="danger"
              icon="fas fa-triangle-exclamation"
              title={localize('FABRICATE.App.Extension.FaultTitle')}
              detail={localize('FABRICATE.App.Extension.FaultDescription', {
                providerId: activeSurface.provider.id,
              })}
              data-player-extension-fault={activeSurface.surfaceId}
            />
          </div>
        {:else if activeSurface}
          {#key activeSurfaceId}
            <PlayerExtensionHost
              bind:this={extensionHost}
              provider={activeProvider}
              surfaceId={activeSurfaceId}
              tabId={activeRoute.tabId}
              context={playerExtensionContext}
              emitHook={playerExtensions?.emitHook}
              onProviderFault={noteProviderFault}
            />
          {/key}
        {/if}
      {:else}
        {#each tabs as tab (tab.routeKey)}
          {#if activeTab === tab.routeKey}
            {#if tab.tabId === 'crafting'}
              <CraftingView {services} {startingSelection} />
            {:else if tab.tabId === 'alchemy'}
              <!-- The station-tool chip rides the shared ActorSelectTopBar until Alchemy
                   has a context bar of its own, and then moves to that bar's right side. -->
              <AlchemyView {services} />
            {:else if tab.tabId === 'gathering'}
              <GatheringView {services} {scopedEnvironmentId} {scopedTaskId} {startingSelection} />
            {:else if tab.tabId === 'journal'}
              <JournalView {services} />
            {:else if tab.tabId === 'inventory'}
              <InventoryView {services} />
            {/if}
          {/if}
        {/each}
      {/if}
    </div>
  </div>
  <GcOverlay />
</div>

<style>
  .fabricate-app-shell {
    display: flex;
    height: 100%;
    min-height: 0;
    color: var(--fab-text);
    background: var(--fab-surface);
    container: fabricate-app-shell / inline-size;
    outline: none;
  }

  .fabricate-app-main {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .fabricate-app-main :global(.fabricate-app-actor-bar) {
    flex: 0 0 auto;
  }

  .fabricate-app-topbar {
    position: relative;
    flex: 0 0 auto;
    min-width: 0;
  }

  .fabricate-app-topbar.has-journal-clock {
    display: grid;
    grid-template-columns: minmax(0, max-content) minmax(min-content, 1fr);
    align-items: center;
    background: var(--fab-bg-1);
    border-bottom: 1px solid var(--fab-border);
  }

  .fabricate-app-topbar.has-journal-clock :global(.fabricate-app-actor-bar) {
    border-bottom: 0;
  }

  .fabricate-app-content {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    overflow: auto;
  }

  /* Core's own diagnostic for a companion whose mount threw. It is DIAGNOSTIC, not
     promotional: it names the provider that failed and says nothing about products,
     offers or subscriptions.

     The strip is `components/Notice.svelte`, not `components/Callout.svelte`. A callout is a
     standing statement that stays put, whereas this is a `role="alert"` error state announced
     when it replaces the companion's panel, and `Callout` emits `role="note"` or nothing.
     `Notice` is the primitive that owns that meaning, and `blocking` is the prop that keeps
     the role.

     What is left here is layout. `max-width` because the copy is ~650px of text: full-bleed
     across the ~1140px panel at the default window size it reads as a sparse band with a long
     empty tail. The margin separates it from the panel edge. The primitive forwards no class
     and no style, so both stay on this caller-owned wrapper; everything else — the edge, the fill,
     the corner, the glyph and both type scales — is the
     notice's own. */
  .fabricate-app-extension-fault {
    max-width: 560px;
    margin: var(--fab-space-5);
  }
</style>
