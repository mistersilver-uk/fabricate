<!-- Svelte 5 runes mode -->
<!--
  The manager's navigation rail: the aside itself, its section label, the crafting-system scope
  card with the collapse toggle, and `NavSidebar`'s `labelled` nav, whose rows the system and
  world entry units render (issue 1717, extracted from the root; issue 1777).

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `navRail` | the `navRailModel` instance | — | the rail's own expansion, collapse and lock state; built by the root, which also writes to it |
  | `systems` | the selectable crafting systems | `[]` | the scope select's options, in the order the store publishes them |

  Every other prop is forwarded unchanged to `ManagerSystemNav` or `ManagerWorldNav`, with the
  sidebar's `rows` snippet.

  Invariants:
  - Every rail-toggle attribute reads `navRail.collapsedDisplay`, never the stored preference, so
    a locked-open rail does not un-collapse every other route — pinned by
    `tests/components/manager-downtime-mounted.js`.
  - The toggle is written once, in the card head both scope-card branches render, so every state
    attribute holds in each — pinned by `tests/components/manager-contract.test.js`.
  - The card is a `Well` only while the rail displays expanded; toggling the rail by keyboard keeps
    focus on the toggle — measured by `tests/components/manager-rail-ds-rendered.test.js`.
-->
<script>
  import { tick } from 'svelte';
  import Kicker from '../../components/Kicker.svelte';
  import ManagerSystemNav from './ManagerSystemNav.svelte';
  import NavSidebar from '../../components/NavSidebar.svelte';
  import Select from '../../components/Select.svelte';
  import ManagerWorldNav from './ManagerWorldNav.svelte';
  import Well from '../../components/Well.svelte';
  import { localize } from '../../util/foundryBridge.js';

  let {
    navRail,
    systems = [],
    selectedSystem = null,
    currentView = '',
    changeScopeSystem = () => {},
    backToSystemsBrowser = () => {},
    setView = () => {},
    editSystem = () => {},
    systemOverviewCount = 0,
    isCraftingRoute = false,
    activateCraftingParent = () => {},
    craftingNavCount = 0,
    craftingNavItems = [],
    activeCraftingTab = '',
    openCraftingSection = () => {},
    selectedCounts = {},
    tagCategoryCounts = {},
    canShowEssences = false,
    toolsNavCount = 0,
    isChecksRoute = false,
    activateChecksParent = () => {},
    checksNavCount = 0,
    checksNavItems = [],
    canShowEnvironments = false,
    isGatheringRoute = false,
    activateGatheringParent = () => {},
    gatheringNavCounts = {},
    visibleGatheringNavItems = [],
    displayedGatheringTab = '',
    openGatheringSection = () => {},
    experimentalFeaturesEnabled = false,
    worldScopedCounts = {},
    isWorldRoute = false,
    openWorldParties = () => {},
    travelParties = [],
    isWorldTravelRoute = false,
    activateWorldTravelParent = () => {},
    worldRealms = [],
    worldTravelTab = '',
    openWorldTravelDestination = () => {},
    isWorldRulesRoute = false,
    activateWorldRulesParent = () => {},
    selectedCurrencyUnits = [],
    selectedCharacterPrerequisites = [],
    selectedSystemModifiers = [],
    isWorldCurrencyRoute = false,
    isWorldPrerequisitesRoute = false,
    isWorldModifiersRoute = false,
    openWorldRulesDestination = () => {},
    isWorldDowntimeRoute = false,
    downtimeCoreFallback = true,
    downtimeTabs = [],
    downtimeNavTabBadges = null,
    downtimeTabText = () => '',
    downtimeNavLabelId = () => '',
    worldDowntimeTabId = '',
    openWorldDowntime = () => {},
    openWorldDowntimePreview = () => {},
  } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  // Every rail-toggle attribute reads the display value, never the stored one.
  const railToggleLabel = $derived(
    navRail.collapsedDisplay
      ? text('FABRICATE.Admin.Manager.Nav.ExpandRail', 'Expand navigation rail')
      : text('FABRICATE.Admin.Manager.Nav.CollapseRail', 'Collapse navigation rail')
  );
  // Its own string, not the group lock's: `Nav.LockedOpen` is section-worded and wrong for the
  // whole sidebar.
  const railToggleTitle = $derived(
    navRail.railLockedOpen
      ? text('FABRICATE.Admin.Manager.Nav.RailLockedOpen', 'The sidebar stays open on this page.')
      : railToggleLabel
  );
  const railToggleIcon = $derived(
    navRail.collapsedDisplay ? 'fas fa-angles-right' : 'fas fa-angles-left'
  );
  const systemOptions = $derived(systems.map(({ id, name }) => ({ value: id, label: name })));

  let railToggle = $state(null);

  // The card swaps between its Well and a plain box, so the toggle is redrawn; focus follows it.
  async function toggleRail() {
    const hadFocus = railToggle !== null && railToggle === railToggle.ownerDocument.activeElement;
    navRail.toggleRail();
    await tick();
    if (hadFocus) railToggle?.focus();
  }

  // The shared Select reports a pick of the ticked row too; the system in scope is not a change.
  function chooseScopeSystem(systemId) {
    if (systemId !== selectedSystem?.id) changeScopeSystem(systemId);
  }
</script>

<aside
  class="manager-rail"
  aria-label={text('FABRICATE.Admin.Manager.Navigation', 'Crafting manager navigation')}
>
  <!--
    Name the workspace before its scope controls. Every manager route.
  -->
  <div class="manager-rail-title" data-manager-rail-section>
    <Kicker>{text('FABRICATE.Admin.Manager.Nav.SectionLabel', 'GM management')}</Kicker>
  </div>

  <!--
    The rail's crafting-system card.
  -->
  <section
    class="manager-rail-block"
    aria-label={text('FABRICATE.Admin.Manager.ManagerScope', 'Manager scope')}
  >
    {#snippet cardHead(label)}
      <div class="manager-scope-card-head">
        <Kicker>{label}</Kicker>
        <button
          bind:this={railToggle}
          type="button"
          class="manager-rail-toggle manager-scope-collapse"
          data-manager-rail-toggle
          aria-pressed={navRail.collapsedDisplay}
          aria-label={railToggleLabel}
          title={railToggleTitle}
          disabled={navRail.railLockedOpen}
          aria-disabled={navRail.railLockedOpen}
          onclick={toggleRail}
        >
          <i class={railToggleIcon} aria-hidden="true"></i>
        </button>
      </div>
    {/snippet}

    {#snippet cardBody()}
      {#if selectedSystem}
        {@render cardHead(text('FABRICATE.Admin.Manager.CraftingSystem', 'Crafting system'))}
        <Select
          class="manager-scope-select"
          size="inline"
          value={selectedSystem.id}
          options={systemOptions}
          ariaLabel={text('FABRICATE.Admin.Manager.SelectSystem', 'Select a system')}
          triggerProps={{ 'data-manager-scope-select': '' }}
          onChange={chooseScopeSystem}
        />
        <!--
          The systems browser IS the destination this link returns to.
        -->
        <button
          type="button"
          class={`manager-scope-return ${currentView === 'systems' ? 'is-disabled' : ''}`}
          disabled={currentView === 'systems'}
          aria-disabled={currentView === 'systems'}
          aria-label={text(
            'FABRICATE.Admin.Manager.ReturnToSystemLibrary',
            'Return to System Library'
          )}
          title={text('FABRICATE.Admin.Manager.ReturnToSystemLibrary', 'Return to System Library')}
          onclick={backToSystemsBrowser}
        >
          <i class="fas fa-arrow-left-long" aria-hidden="true"></i>
          <span>{text('FABRICATE.Admin.Manager.AllCraftingSystems', 'All crafting systems')}</span>
        </button>
      {:else}
        {@render cardHead(text('FABRICATE.Admin.Manager.Product', 'Fabricate'))}
        <h2 class="manager-title">
          {text('FABRICATE.Admin.Manager.Nav.Systems', 'Crafting Systems')}
        </h2>
      {/if}
    {/snippet}

    {#if navRail.collapsedDisplay}
      <div class="manager-scope-card">{@render cardBody()}</div>
    {:else}
      <Well class="manager-scope-card">{@render cardBody()}</Well>
    {/if}
  </section>

  <NavSidebar
    variant="labelled"
    label={text('FABRICATE.Admin.Manager.ManagerSections', 'Manager sections')}
  >
    {#snippet content(rows)}
      <ManagerSystemNav
        {rows}
        {navRail}
        {selectedSystem}
        {currentView}
        {setView}
        {editSystem}
        {systemOverviewCount}
        {isCraftingRoute}
        {activateCraftingParent}
        {craftingNavCount}
        {craftingNavItems}
        {activeCraftingTab}
        {openCraftingSection}
        {selectedCounts}
        {tagCategoryCounts}
        {canShowEssences}
        {toolsNavCount}
        {isChecksRoute}
        {activateChecksParent}
        {checksNavCount}
        {checksNavItems}
        {canShowEnvironments}
        {isGatheringRoute}
        {activateGatheringParent}
        {gatheringNavCounts}
        {visibleGatheringNavItems}
        {displayedGatheringTab}
        {openGatheringSection}
        {experimentalFeaturesEnabled}
      />
      <ManagerWorldNav
        {rows}
        {navRail}
        {currentView}
        {setView}
        {worldScopedCounts}
        {isWorldRoute}
        {openWorldParties}
        {travelParties}
        {isWorldTravelRoute}
        {activateWorldTravelParent}
        {worldRealms}
        {worldTravelTab}
        {openWorldTravelDestination}
        {isWorldRulesRoute}
        {activateWorldRulesParent}
        {selectedCurrencyUnits}
        {selectedCharacterPrerequisites}
        {selectedSystemModifiers}
        {isWorldCurrencyRoute}
        {isWorldPrerequisitesRoute}
        {isWorldModifiersRoute}
        {openWorldRulesDestination}
        {isWorldDowntimeRoute}
        {downtimeCoreFallback}
        {downtimeTabs}
        {downtimeNavTabBadges}
        {downtimeTabText}
        {downtimeNavLabelId}
        {worldDowntimeTabId}
        {openWorldDowntime}
        {openWorldDowntimePreview}
      />
    {/snippet}
  </NavSidebar>
</aside>
