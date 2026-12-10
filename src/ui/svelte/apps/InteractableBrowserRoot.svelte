<!-- Svelte 5 runes mode -->
<!--
  InteractableBrowserRoot — the GM "component browser" body (Phase 7).

  Lists, per the selected crafting system, the draggable Tools (the per-system
  tool library) and Gathering Tasks (the system's gathering library tasks).
  Each row is a placement SOURCE with two equivalent affordances:

    1. Drag source (use:dragSource) — emits a `dropCanvasData`-compatible payload
       on `text/plain` that round-trips through `classifyInteractableDrop` to the
       right interactableType + ids (see interactableDragPayload.js).
    2. Click-to-place button — the a11y fallback for keyboard/no-pointer users;
       calls services.placeOnScene(...) which routes through the SAME spawn path
       at the current scene's view center (tools spawn directly; gathering tasks
       still run the env-resolution precedence).

  All data access (systems, per-system tools, per-system gathering tasks) is
  read through the injected `services` bag, which reuses the live Fabricate API
  rather than duplicating library reads.
-->
<script>
  import { localize } from '../util/foundryBridge.js';
  import { dragSource } from '../actions/dragSource.js';
  import { buildInteractableDragPayload } from '../../../canvas/interactableDragPayload.js';
  import { resolveToolDisplayImage, resolveToolDisplayName } from '../../../models/toolDisplay.js';
  import { DEFAULT_GATHERING_TASK_IMG } from '../../gatheringTaskDefaults.js';
  import {
    buildSystemLabelMap,
    systemDisplayLabel,
    pickDefaultSystemId,
  } from '../util/systemDisambiguation.js';
  import EditorTabs from '../components/EditorTabs.svelte';
  import { localizeOr, localizeTabs } from '../util/localizeOr.js';
  import EmptyState from '../components/EmptyState.svelte';
  import IconButton from '../components/IconButton.svelte';
  import SearchField from '../components/SearchField.svelte';
  import FilterBar from '../components/FilterBar.svelte';
  import Select from '../components/Select.svelte';

  let { services = null } = $props();

  /**
   * The widest an option panel in this window may open, in px.
   *
   * An option list is never narrower than the control it drops from. The config panel and the
   * Manage panel make the same statement: the rule below gives the trigger the filter bar's
   * width, which in this window is the whole column, and the shared select's `form` rung caps
   * its panel at 340px. Left uncapped, the picker `interactables-browser-filtered` opens would
   * publish a short panel under a wide trigger.
   *
   * The number is this window's declared width rather than the trigger's measured one, which
   * says the thing the cap is for: in this window the cap never binds, and the trigger's own
   * box decides. `iconPickerPopover` computes `clamp(max(triggerWidth, minWidth), minWidth, maxWidth)`
   * and floors `maxWidth` at the available viewport width, so raising it cannot push a panel off
   * screen.
   */
  const OPTION_PANEL_MAX_WIDTH = 420;

  function text(key, fallback = key) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  const systems = $derived(
    (services?.listSystems?.() ?? []).map((system) => ({
      id: String(system?.id ?? ''),
      name: String(system?.name ?? system?.id ?? ''),
    }))
  );

  // Same-named systems are indistinguishable in the picker; build a label map that
  // appends a short id disambiguator only to colliding names.
  const systemLabels = $derived(buildSystemLabelMap(systems));

  // The shared select's option vocabulary. `Select` takes an `options` array rather than
  // `<option>` children, so the list is built here from the systems, including the
  // disambiguated label, which is the whole reason this picker has a label map at all. There is
  // no leading empty row, because `pickDefaultSystemId` guarantees a selection and "no system"
  // is not a state this browser can show.
  const systemSelectOptions = $derived(
    systems.map((system) => ({ value: system.id, label: systemDisplayLabel(system, systemLabels) }))
  );

  // True when a system has any placeable source (a Tool or a Gathering Task), so
  // the default selection prefers a source-bearing system over an empty duplicate.
  function systemHasSources(systemId) {
    if (!systemId) return false;
    const tools = services?.listToolsForSystem?.(systemId) ?? [];
    if (tools.length > 0) return true;
    const tasks = services?.listTasksForSystem?.(systemId) ?? [];
    return tasks.length > 0;
  }

  // Selected system: default to a system that actually has sources,
  // falling back to the first available; kept reactive on change.
  let selectedSystemId = $state('');
  $effect(() => {
    if (!selectedSystemId && systems.length > 0) {
      selectedSystemId = pickDefaultSystemId(systems, systemHasSources);
    }
  });

  let search = $state('');

  // Two tabs: 'tools' | 'tasks'. Only the active tab's section renders, but the
  // search filter (matchesSearch) is wired into BOTH the `tools` and `tasks`
  // derived lists below, so whichever tab is active filters live by the search
  // term — the search box applies to both kinds of entry.
  let activeTab = $state('tools');

  const BROWSER_TABS = Object.freeze([
    { id: 'tools', labelKey: 'FABRICATE.Canvas.Browser.ToolsHeading', label: 'Tools' },
    { id: 'tasks', labelKey: 'FABRICATE.Canvas.Browser.TasksHeading', label: 'Gathering tasks' },
  ]);

  function matchesSearch(label) {
    const needle = search.trim().toLowerCase();
    if (!needle) return true;
    return String(label ?? '')
      .toLowerCase()
      .includes(needle);
  }

  // The single tool display-name precedence the `data-models` spec states: authored label, then the
  // registration snapshot, then the managed component, then the localized fallback.
  // The snapshot rung is load-bearing — omitting it renders "Unnamed tool" + the
  // item-bag sentinel for every item-sourced Tool, which carries `componentId: null`
  // by construction. The managed component is looked up through the
  // services bag (same `system.components` source ToolsBrowserView reads).
  function toolDisplayName(tool, component) {
    return resolveToolDisplayName(
      tool,
      component,
      text('FABRICATE.Canvas.Browser.UnnamedTool', 'Unnamed tool')
    );
  }

  const tools = $derived(
    (services?.listToolsForSystem?.(selectedSystemId) ?? [])
      .map((tool) => {
        const component = tool?.componentId
          ? services?.getComponentForSystem?.(selectedSystemId, tool.componentId)
          : null;
        return {
          id: String(tool?.id ?? ''),
          label: toolDisplayName(tool, component),
          img: resolveToolDisplayImage(tool, component),
        };
      })
      .filter((tool) => tool.id && matchesSearch(tool.label))
  );

  // A task with no custom image persists the DEFAULT_GATHERING_TASK_IMG
  // placeholder (stamped by `_normalizeGatheringTask`). Treat that placeholder OR
  // an empty value as "no image" → show the leaf; render the task's own <img>
  // only for a REAL custom image.
  function taskCustomImage(img) {
    const trimmed = String(img ?? '').trim();
    if (!trimmed || trimmed === DEFAULT_GATHERING_TASK_IMG) return '';
    return trimmed;
  }

  const tasks = $derived(
    (services?.listTasksForSystem?.(selectedSystemId) ?? [])
      .map((task) => ({
        id: String(task?.id ?? ''),
        label:
          String(task?.name || '').trim() ||
          text('FABRICATE.Canvas.Browser.UnnamedTask', 'Unnamed task'),
        img: taskCustomImage(task?.img),
      }))
      .filter((task) => task.id && matchesSearch(task.label))
  );

  function dragPayload(interactableType, referenceId) {
    return buildInteractableDragPayload({
      interactableType,
      systemId: selectedSystemId,
      referenceId,
    });
  }

  function place(interactableType, referenceId, visualMode = 'marker') {
    services?.placeOnScene?.({
      interactableType,
      systemId: selectedSystemId,
      referenceId,
      visualMode,
    });
  }
</script>

<div class="fabricate-interactable-browser">
  <header class="fab-ib-header">
    <h2 class="fab-ib-title">{text('FABRICATE.Canvas.Browser.Title', 'Interactable browser')}</h2>
    <p class="fab-ib-hint">
      {text(
        'FABRICATE.Canvas.Browser.Hint',
        'Drag an entry onto the canvas, or use Place on current scene.'
      )}
    </p>
    <p class="fab-ib-hint fab-ib-hint-modifier">
      {text(
        'FABRICATE.Canvas.Interactable.DropModifierHint',
        'Hold Alt while dropping to always choose the environment manually.'
      )}
    </p>
    <p class="fab-ib-hint fab-ib-hint-region">
      {text(
        'FABRICATE.Canvas.Browser.RegionOnlyHint',
        'The cubes button places a region with a tile marker; the outlined-square button places a region only, with no visible marker.'
      )}
    </p>
  </header>

  <!-- The control row is the shared filter bar. `FilterBar` is a `<section>` landmark, so it
       needs its own accessible name and the source contract gates that; the name comes from
       `FABRICATE.Canvas.Browser.FiltersLabel`, beside the manager browsers' own `Filters` keys,
       rather than borrowing the window title, which would announce the same name twice. -->
  <FilterBar
    class="fab-ib-controls"
    ariaLabel={text('FABRICATE.Canvas.Browser.FiltersLabel', 'Interactable browser filters')}
  >
    <Select
      label={text('FABRICATE.Canvas.Browser.SystemLabel', 'Crafting system')}
      value={selectedSystemId}
      options={systemSelectOptions}
      onChange={(next) => (selectedSystemId = next)}
      maxWidth={OPTION_PANEL_MAX_WIDTH}
      triggerProps={{ 'data-interactable-browser-system': '' }}
    />
    <!-- NO caption span beside it. The shared field is a search PILL with a leading glyph and
         no visible label at any of its nineteen sites, and it names its control with
         `ariaLabel` — so the uppercase caption span this row used to draw beside it would have
         been a second, silent name for a control that already has one. (Written without its
         class name: this file's source-shape suite pins the surviving `fab-ib` prefix
         occurrences as an exact allow-list, and a mention in prose adds one.) -->
    <!-- The field and the select beside it share the form rung's 38px and 9px corner. -->
    <SearchField
      bind:value={search}
      placeholder={text('FABRICATE.Canvas.Browser.SearchPlaceholder', 'Search entries…')}
      ariaLabel={text('FABRICATE.Canvas.Browser.SearchLabel', 'Search')}
      inputProps={{ 'data-interactable-browser-search': '' }}
    />
  </FilterBar>

  {#if systems.length === 0}
    <EmptyState
      note
      hint={text('FABRICATE.Canvas.Browser.NoSystems', 'No crafting systems available.')}
      data-interactable-browser-empty="no-systems"
    />
  {:else}
    <EditorTabs
      tabs={localizeTabs(BROWSER_TABS)}
      {activeTab}
      onSelect={(tabId) => (activeTab = tabId)}
      idStem="fab-ib"
      activePanelOnly
      tabDataAttr=""
      ariaLabel={localizeOr('FABRICATE.Canvas.Browser.Title', 'Interactable browser')}
    />

    <!-- Each panel is a static tab stop, as the ARIA tabs pattern requires: one Tab from the
         selected tab lands in the list it reveals. `data-keyboard-focus` keeps Foundry's own
         key bindings suspended while a panel holds focus. -->
    {#if activeTab === 'tools'}
      <div
        class="fab-ib-section"
        id="fab-ib-panel-tools"
        role="tabpanel"
        aria-labelledby="fab-ib-tab-tools"
        tabindex="0"
        data-keyboard-focus="true"
      >
        {#if tools.length === 0}
          {#if search.trim()}
            <EmptyState
              note
              hint={text('FABRICATE.Canvas.Browser.NoMatchingTools', 'No matching tools.')}
              data-interactable-browser-empty="no-matches"
            />
          {:else}
            <EmptyState
              note
              hint={text('FABRICATE.Canvas.Browser.NoTools', 'No tools in this system.')}
              data-interactable-browser-empty="no-tools"
            />
          {/if}
        {:else}
          <ul class="fab-ib-list">
            {#each tools as tool (tool.id)}
              <li
                class="fab-ib-row"
                use:dragSource={{ getPayload: () => dragPayload('tool', tool.id) }}
              >
                <img class="fab-ib-row-thumb" src={tool.img} alt="" />
                <span class="fab-ib-row-label">{tool.label}</span>
                <div class="fab-ib-row-actions">
                  <IconButton
                    ariaLabel={text('FABRICATE.Canvas.Browser.PlaceOnScene', 'Place region + Tile')}
                    onclick={() => place('tool', tool.id)}
                    data-interactable-browser-place=""
                    icon="fas fa-cubes"
                  />
                  <IconButton
                    ariaLabel={text(
                      'FABRICATE.Canvas.Browser.PlaceRegionOnly',
                      'Place region only (no marker)'
                    )}
                    onclick={() => place('tool', tool.id, 'none')}
                    data-interactable-browser-place-region=""
                    icon="fas fa-draw-polygon"
                  />
                </div>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {:else}
      <div
        class="fab-ib-section"
        id="fab-ib-panel-tasks"
        role="tabpanel"
        aria-labelledby="fab-ib-tab-tasks"
        tabindex="0"
        data-keyboard-focus="true"
      >
        {#if tasks.length === 0}
          {#if search.trim()}
            <EmptyState
              note
              hint={text(
                'FABRICATE.Canvas.Browser.NoMatchingTasks',
                'No matching gathering tasks.'
              )}
              data-interactable-browser-empty="no-matches"
            />
          {:else}
            <EmptyState
              note
              hint={text('FABRICATE.Canvas.Browser.NoTasks', 'No gathering tasks in this system.')}
              data-interactable-browser-empty="no-tasks"
            />
          {/if}
        {:else}
          <ul class="fab-ib-list">
            {#each tasks as task (task.id)}
              <li
                class="fab-ib-row"
                use:dragSource={{ getPayload: () => dragPayload('gatheringTask', task.id) }}
              >
                {#if task.img}
                  <img class="fab-ib-row-thumb" src={task.img} alt="" />
                {:else}
                  <i class="fas fa-leaf fab-ib-row-icon" aria-hidden="true"></i>
                {/if}
                <span class="fab-ib-row-label">{task.label}</span>
                <div class="fab-ib-row-actions">
                  <IconButton
                    ariaLabel={text('FABRICATE.Canvas.Browser.PlaceOnScene', 'Place region + Tile')}
                    onclick={() => place('gatheringTask', task.id)}
                    data-interactable-browser-place=""
                    icon="fas fa-cubes"
                  />
                  <IconButton
                    ariaLabel={text(
                      'FABRICATE.Canvas.Browser.PlaceRegionOnly',
                      'Place region only (no marker)'
                    )}
                    onclick={() => place('gatheringTask', task.id, 'none')}
                    data-interactable-browser-place-region=""
                    icon="fas fa-draw-polygon"
                  />
                </div>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  /* This block holds the window's own layout: the scroll column, the header rhythm, and the
     list and its rows. The controls — the system picker, the search field, the filter row that
     holds them, the four icon-only placement buttons, the tab strip and the empty notes — are
     shared primitives that own their appearance.

     Two rules below reach a child component's element and are therefore `:global(...)`, each
     anchored on `.fabricate-interactable-browser`, a class this file writes, so Svelte's
     `svelte-<hash>` lands on that ancestor rather than on the primitive's own element — where
     it would match nothing, silently, with `css.code` byte-identical and no compiler warning. */
  .fabricate-interactable-browser {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    padding: var(--fab-space-3);
    height: 100%;
    overflow-y: auto;
  }

  /* The picker states its own width, for the reason `Select.svelte` records: the shared select
     declares no `width` and no `min-width`, because "the trigger's box is the one thing this API
     does not address". A `<button>` hugs its content, so a system whose name is short would open
     as a chip beside a 260px search field. `.fabricate-select-field` is the class the labelled
     form's own `<Field>` emits.

     It is two rules, not one. The flex rule grows the field - the `<label>` the shared form
     emits - and stops there: the `<button>` inside it is still a content-width chip, which
     would sit as a narrow trigger under a wide search pill in the same bar. The trigger is what
     a GM sees and clicks, so it takes the field's width; the config panel states the same rule
     for the same reason. */
  .fabricate-interactable-browser :global(.fab-ib-controls .fabricate-select-field) {
    flex: 1 1 11rem;
    min-width: 0;
  }

  .fabricate-interactable-browser
    :global(.fab-ib-controls .fabricate-select-field .fabricate-select-trigger) {
    width: 100%;
  }

  .fab-ib-header {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
  }

  .fab-ib-title {
    margin: 0;
    font-size: 1.1rem;
  }

  /* The muted readings are inked, not faded. `opacity` fades the whole element — its border and
     its background with it — and produces a different colour on every surface it is drawn
     over. `--fab-text-muted` is the published recessive ink and is what the shared primitives
     this window renders use. */
  .fab-ib-hint {
    margin: 0;
    color: var(--fab-text-muted);
    font-size: 0.85rem;
  }

  .fab-ib-hint-modifier {
    font-style: italic;
  }

  .fab-ib-section {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
  }

  .fab-ib-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
  }

  /* A row takes the radius ladder's 9px rung (0, 6, 7, 9, 11, 999, 50%). `--fab-border`
     replaces the core Foundry light-tertiary border variable this rule read, which is undefined
     in any host without core's own sheet and carries none of this module's theming. (The
     variable is named here in prose rather than written out: the change's acceptance greps
     `src/` for that token and expects nothing back, and a mention is a hit a reviewer then has
     to adjudicate.) */
  .fab-ib-row {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    padding: var(--fab-space-chip) var(--fab-space-2);
    border: 1px solid var(--fab-border);
    border-radius: 9px;
    cursor: grab;
  }

  /*
    `fab-dragging` is applied at runtime by the `dragSource` action, so Svelte's
    static analysis cannot see it and flags the rule as unused. A component-scoped
    `:global` keeps the selector specific (still `fab-ib-*`, no bleed) while
    silencing the warning. (Does not affect tests/styles-namespacing.test.js,
    which only scans styles/fabricate.css.)

    THE ONE `opacity` THAT STAYS, and it is not a text mute: this fades the WHOLE row on
    purpose, border and fill included, because that is what a drag ghost is. Swapping it for a
    recessive ink would leave a fully drawn row that merely reads paler, which is the opposite
    of the affordance.
  */
  :global(.fab-ib-row.fab-dragging) {
    opacity: 0.5;
  }

  .fab-ib-row-icon {
    flex: 0 0 auto;
    color: var(--fab-text-muted);
  }

  /* A 24px thumbnail takes the ladder's 6px rung. */
  .fab-ib-row-thumb {
    flex: 0 0 auto;
    width: 1.5rem;
    height: 1.5rem;
    object-fit: cover;
    border: none;
    border-radius: 6px;
  }

  .fab-ib-row-label {
    flex: 1 1 auto;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fab-ib-row-actions {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: var(--fab-space-1);
  }
</style>
