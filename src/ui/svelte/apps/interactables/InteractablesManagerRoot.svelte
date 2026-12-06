<!-- Svelte 5 runes mode -->
<!--
  InteractablesManagerRoot — the GM "Manage Interactables" scene panel body.

  Two surfaces, both driven through the injected `services` bag (pure helpers
  behind the shell):

    1. LIST — every `fabricate.interactable` on the current scene as a row with
       name, type (tool / gathering task), source label, state (enabled / locked /
       consumed), and marker status (Tile / Drawing / Token / region-only /
       missing). Each row offers: open rich config, jump to region, delete (delete
       routed through services.confirmDialog → DialogV2.confirm at the shell edge).

    2. PROMOTE — pick an existing drawn region of ANY shape and a Tool / Gathering
       Task source, then build the behaviour via the SHARED builder and attach it
       to that region (with an optional Tile/Drawing marker, or region-only).

  All decisions (scan → rows, promote → spawn request) are pure helpers in the
  shell; this component is the thin view that renders them and calls the seams.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import {
    buildSystemLabelMap,
    systemDisplayLabel,
    pickDefaultSystemId,
  } from '../../util/systemDisambiguation.js';
  import EmptyState from '../../components/EmptyState.svelte';
  import Field from '../../components/Field.svelte';
  import IconButton from '../../components/IconButton.svelte';
  import InspectorCard from '../../components/InspectorCard.svelte';
  import Button from '../../components/Button.svelte';
  import Select from '../../components/Select.svelte';
  import SegmentedControl from '../../components/SegmentedControl.svelte';
  import InteractableRowChips from './InteractableRowChips.svelte';

  let { services = null } = $props();

  /**
   * The widest an option panel in this window may open, in px.
   *
   * An option list is never narrower than the control it drops from. The shared select's
   * `form` rung caps its panel at 340px — the primitive's own band — and the rule below gives
   * these three triggers the promote card's full column, so without this the panel would hang
   * short under every one of them.
   *
   * The number is this window's declared width rather than the trigger's measured one, which
   * says the thing the cap is for: in this window the cap never binds, and the trigger's own box
   * decides. `iconPickerPopover` computes `clamp(max(triggerWidth, minWidth), minWidth,
   * maxWidth)` and floors `maxWidth` at the available viewport width, so raising it cannot push
   * a panel off screen. The config panel states the same constant for the same reason.
   */
  const OPTION_PANEL_MAX_WIDTH = 560;

  // A render tick lets list-mutating actions (promote / delete) re-pull the rows
  // after the shell re-renders the app (which re-runs _prepareSvelteProps).
  let tick = $state(0);

  function text(key, fallback = key) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  const sceneName = $derived(services?.sceneName?.() ?? '');

  const rows = $derived.by(() => {
    void tick;
    return services?.listRows?.() ?? [];
  });

  function openConfig(ref) {
    services?.openConfig?.(ref);
  }

  function jump(ref) {
    services?.jumpToRegion?.(ref);
  }

  async function remove(ref) {
    const deleted = await services?.deleteInteractable?.(ref);
    if (deleted) tick += 1;
  }

  // --- Promote panel state -------------------------------------------------
  let showPromote = $state(false);

  const systems = $derived(
    (services?.listSystems?.() ?? []).map((system) => ({
      id: String(system?.id ?? ''),
      name: String(system?.name ?? system?.id ?? ''),
    }))
  );

  // Same-named systems are indistinguishable in the picker; build a label map that
  // appends a short id disambiguator only to colliding names.
  const systemLabels = $derived(buildSystemLabelMap(systems));

  // 'tool' | 'gatheringTask'
  let sourceType = $state('tool');

  // True when a system has a selectable source of the CURRENT source type, so the
  // default selection prefers a source-bearing system over an empty same-named
  // duplicate (the "No sources in this system." state).
  function systemHasSources(systemId) {
    if (!systemId) return false;
    const list =
      sourceType === 'tool'
        ? (services?.listToolsForSystem?.(systemId) ?? [])
        : (services?.listTasksForSystem?.(systemId) ?? []);
    return list.length > 0;
  }

  let selectedSystemId = $state('');
  $effect(() => {
    if (!selectedSystemId && systems.length > 0) {
      selectedSystemId = pickDefaultSystemId(systems, systemHasSources);
    }
  });
  let selectedReferenceId = $state('');
  let selectedRegionId = $state('');
  let promoteName = $state('');
  let visualMode = $state('marker'); // 'marker' | 'none'
  let markerKind = $state('Tile'); // 'Tile' | 'Drawing'

  const regions = $derived.by(() => {
    void tick;
    void showPromote;
    return services?.listRegions?.() ?? [];
  });

  const sources = $derived(
    sourceType === 'tool'
      ? (services?.listToolsForSystem?.(selectedSystemId) ?? [])
      : (services?.listTasksForSystem?.(selectedSystemId) ?? [])
  );

  // The shared select's option vocabulary. `Select` takes an `options` array rather than
  // `<option>` children, so each list is built here from the window's own sources. The region
  // list keeps its leading empty row rather than
  // expressing it as the component's `placeholder`: it is a real selectable row, because
  // clearing the region is how a GM abandons a half-built promotion, and a placeholder is only
  // ever shown.
  const regionSelectOptions = $derived([
    {
      value: '',
      label: text('FABRICATE.Canvas.Manage.PromoteRegionPlaceholder', 'Choose a region…'),
    },
    ...regions.map((region) => ({
      value: region.id,
      label:
        (region.name || region.id) +
        (region.hasInteractable
          ? ' (' +
            text('FABRICATE.Canvas.Manage.RegionAlreadyInteractable', 'already an interactable') +
            ')'
          : ''),
    })),
  ]);

  const systemSelectOptions = $derived(
    systems.map((system) => ({ value: system.id, label: systemDisplayLabel(system, systemLabels) }))
  );

  // The empty-system row is CONDITIONAL here, exactly as the native `<select>`'s `{#if
  // sources.length === 0}` option was: it is a report that this system has nothing to offer,
  // not a way to choose nothing.
  const sourceSelectOptions = $derived(
    sources.length === 0
      ? [
          {
            value: '',
            label: text('FABRICATE.Canvas.Manage.PromoteNoSources', 'No sources in this system.'),
          },
        ]
      : sources.map((source) => ({ value: source.id, label: source.name }))
  );

  const sourceTypeOptions = $derived([
    { value: 'tool', label: text('FABRICATE.Canvas.Manage.TypeTool', 'Tool') },
    {
      value: 'gatheringTask',
      label: text('FABRICATE.Canvas.Manage.TypeGatheringTask', 'Gathering task'),
    },
  ]);

  const visualModeOptions = $derived([
    {
      value: 'marker',
      label: text('FABRICATE.Canvas.Manage.PromoteMarkerVisible', 'Visible marker'),
    },
    {
      value: 'none',
      label: text('FABRICATE.Canvas.Manage.PromoteMarkerNone', 'Region only (no marker)'),
    },
  ]);

  const markerKindOptions = $derived([
    { value: 'Tile', label: text('FABRICATE.Canvas.Manage.MarkerTile', 'Tile') },
    { value: 'Drawing', label: text('FABRICATE.Canvas.Manage.MarkerDrawing', 'Drawing') },
  ]);

  // Reset the picked source when the system or the type changes so we never carry
  // a stale reference across systems.
  $effect(() => {
    void selectedSystemId;
    void sourceType;
    const ids = (sources ?? []).map((s) => String(s.id));
    if (!ids.includes(selectedReferenceId)) {
      selectedReferenceId = ids[0] ?? '';
    }
  });

  const canPromote = $derived(
    Boolean(selectedRegionId) && Boolean(selectedReferenceId) && Boolean(selectedSystemId)
  );

  async function confirmPromote() {
    if (!canPromote) return;
    const ok = await services?.promote?.({
      regionId: selectedRegionId,
      source: {
        interactableType: sourceType,
        systemId: selectedSystemId,
        referenceId: selectedReferenceId,
      },
      name: promoteName,
      visualMode,
      markerKind,
    });
    if (ok) {
      // Reset + collapse the promote panel and refresh the list.
      promoteName = '';
      selectedRegionId = '';
      showPromote = false;
      tick += 1;
    }
  }
</script>

<div class="fabricate-interactables-manager-body">
  <header class="fab-im-header">
    <h2 class="fab-im-title">{text('FABRICATE.Canvas.Manage.Title', 'Manage interactables')}</h2>
    <p class="fab-im-subtitle">
      {sceneName
        ? text('FABRICATE.Canvas.Manage.SceneLabel', 'Scene') + ': ' + sceneName
        : text('FABRICATE.Canvas.Manage.NoScene', 'No active scene.')}
    </p>
  </header>

  <div class="fab-im-toolbar">
    <!-- The open state rides `aria-expanded`, not a class. `Button`'s role vocabulary is about
         what a verb means, not about whether its disclosure is open, so the accent edge is
         drawn below against the attribute that already announces the state — a hook that cannot
         drift from the behaviour it describes. -->
    <Button
      aria-expanded={showPromote}
      onclick={() => (showPromote = !showPromote)}
      data-interactable-manager-promote-toggle=""
    >
      <i class="fas fa-plus" aria-hidden="true"></i>
      <span>{text('FABRICATE.Canvas.Manage.PromoteToggle', 'Promote region to interactable')}</span>
    </Button>
  </div>

  {#if showPromote}
    <InspectorCard
      class="fab-im-promote"
      aria-label={text('FABRICATE.Canvas.Manage.PromoteToggle', 'Promote region to interactable')}
      data-interactable-manager-promote=""
    >
      <p class="fab-im-promote-hint">
        {text(
          'FABRICATE.Canvas.Manage.PromoteHint',
          'Pick a region you already drew (any shape) and a Tool or Gathering Task source. The region becomes a working interactable.'
        )}
      </p>

      <Select
        label={text('FABRICATE.Canvas.Manage.PromoteRegion', 'Region')}
        value={selectedRegionId}
        options={regionSelectOptions}
        onChange={(next) => (selectedRegionId = next)}
        maxWidth={OPTION_PANEL_MAX_WIDTH}
        triggerProps={{ 'data-interactable-manager-region': '' }}
      />

      <Select
        label={text('FABRICATE.Canvas.Manage.PromoteSystem', 'Crafting system')}
        value={selectedSystemId}
        options={systemSelectOptions}
        onChange={(next) => (selectedSystemId = next)}
        maxWidth={OPTION_PANEL_MAX_WIDTH}
        triggerProps={{ 'data-interactable-manager-system': '' }}
      />

      <!-- The three radio fieldsets are segmented tracks. Each is a closed set of two named
           alternatives with no sentence to explain either, which the library routes to
           `Segmented` rather than to the option-card group — that entry's own canonical spec
           requires a description per option, "one sentence, always present", and none of these
           three has one.

           `<Field as="div">` supplies the visible caption. The control names itself through
           `ariaLabel`, so the field is a `div` rather than a `label`: a
           `<label>` around a radiogroup names nothing, because a radiogroup is not a labelable
           element.

           The `name` attributes are carried across byte for byte — `fab-im-source-type`,
           `fab-im-visual-mode`, `fab-im-marker-kind` — because they are DOM group identities
           rather than class names, and renaming them would move the Foundry smoke's own radio
           locator for no gain. -->
      <Field as="div">
        <span>{text('FABRICATE.Canvas.Manage.PromoteSourceType', 'Source type')}</span>
        <SegmentedControl
          options={sourceTypeOptions}
          value={sourceType}
          onChange={(next) => (sourceType = next)}
          groupName="fab-im-source-type"
          ariaLabel={text('FABRICATE.Canvas.Manage.PromoteSourceType', 'Source type')}
          fill
          data-interactable-manager-source-type
          optionDataAttr="data-interactable-manager-source-type-option"
        />
      </Field>

      <Select
        label={text('FABRICATE.Canvas.Manage.PromoteSource', 'Source')}
        value={selectedReferenceId}
        options={sourceSelectOptions}
        onChange={(next) => (selectedReferenceId = next)}
        maxWidth={OPTION_PANEL_MAX_WIDTH}
        triggerProps={{ 'data-interactable-manager-source': '' }}
      />

      <Field as="label">
        <span>{text('FABRICATE.Canvas.Manage.PromoteName', 'Name (optional)')}</span>
        <input
          type="text"
          bind:value={promoteName}
          placeholder={text(
            'FABRICATE.Canvas.Manage.PromoteNamePlaceholder',
            'Defaults to the source name'
          )}
          data-interactable-manager-name
        />
      </Field>

      <Field as="div">
        <span>{text('FABRICATE.Canvas.Manage.PromoteMarker', 'Marker')}</span>
        <SegmentedControl
          options={visualModeOptions}
          value={visualMode}
          onChange={(next) => (visualMode = next)}
          groupName="fab-im-visual-mode"
          ariaLabel={text('FABRICATE.Canvas.Manage.PromoteMarker', 'Marker')}
          fill
          data-interactable-manager-visual-mode
          optionDataAttr="data-interactable-manager-visual-mode-option"
        />
      </Field>

      {#if visualMode === 'marker'}
        <Field as="div">
          <span>{text('FABRICATE.Canvas.Manage.PromoteMarkerKind', 'Marker kind')}</span>
          <SegmentedControl
            options={markerKindOptions}
            value={markerKind}
            onChange={(next) => (markerKind = next)}
            groupName="fab-im-marker-kind"
            ariaLabel={text('FABRICATE.Canvas.Manage.PromoteMarkerKind', 'Marker kind')}
            fill
            data-interactable-manager-marker-kind
            optionDataAttr="data-interactable-manager-marker-kind-option"
          />
        </Field>
      {/if}

      <div class="fab-im-promote-actions">
        <Button
          role="primary"
          disabled={!canPromote}
          onclick={confirmPromote}
          data-interactable-manager-promote-confirm=""
        >
          {text('FABRICATE.Canvas.Manage.PromoteConfirm', 'Promote region')}
        </Button>
        <Button onclick={() => (showPromote = false)} data-interactable-manager-promote-cancel="">
          {text('FABRICATE.Canvas.Manage.PromoteCancel', 'Cancel')}
        </Button>
      </div>
    </InspectorCard>
  {/if}

  <section
    class="fab-im-list-section"
    aria-label={text('FABRICATE.Canvas.Manage.ListLabel', 'Interactables on this scene')}
  >
    {#if rows.length === 0}
      <EmptyState
        hint={text(
          'FABRICATE.Canvas.Manage.Empty',
          'No interactables on this scene yet. Promote a region above, or drag one from the Interactable browser.'
        )}
        data-interactable-manager-empty=""
      />
    {:else}
      <ul class="fab-im-list">
        {#each rows as row (row.ref.regionId + '.' + row.ref.behaviorId)}
          <li class="fab-im-row">
            <div class="fab-im-row-main">
              <span class="fab-im-row-name"
                >{row.name ||
                  text(
                    'FABRICATE.Canvas.Interactable.Config.Untitled',
                    'Untitled interactable'
                  )}</span
              >
              <div class="fab-im-row-meta">
                <InteractableRowChips {row} />
              </div>
            </div>
            <div class="fab-im-row-actions">
              <IconButton
                ariaLabel={text('FABRICATE.Canvas.Manage.OpenConfig', 'Open configuration')}
                onclick={() => openConfig(row.ref)}
                data-interactable-manager-open-config=""
                icon="fas fa-sliders"
              />
              <IconButton
                ariaLabel={text('FABRICATE.Canvas.Manage.JumpToRegion', 'Jump to region')}
                onclick={() => jump(row.ref)}
                data-interactable-manager-jump=""
                icon="fas fa-location-crosshairs"
              />
              <IconButton
                role="danger"
                ariaLabel={text('FABRICATE.Canvas.Manage.Delete', 'Delete interactable')}
                onclick={() => remove(row.ref)}
                data-interactable-manager-delete=""
                icon="fas fa-trash"
              />
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</div>

<style>
  /* This window's layout is written here rather than in `styles/fabricate.css`.

     Every control family the panel draws — the button, the field, the three radio fieldsets,
     the row chips, the icon-only row actions and the promote card — is a shared primitive's, so
     what is left is this window's own layout. A scoped block travels with the markup, which is
     what makes the window host-independent in the same sense the config panel already is.

     `.fabricate-interactables-manager-body`'s own scroll containment stays in the sheet, at
     `.fabricate-interactables-manager .fabricate-interactables-manager-body`, because it is the
     window's frame contract rather than its content layout — and deleting it would remove the
     panel's scrolling.

     Two rules below reach a CHILD COMPONENT's element and are therefore `:global(...)`, each
     anchored on a class this file DOES write, so Svelte's `svelte-<hash>` lands on the ancestor
     compound rather than on the primitive's element — where it would match nothing, silently,
     with `css.code` byte-identical and no compiler warning. */
  .fab-im-header {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
  }

  .fab-im-title {
    margin: 0;
    font-size: 1.1rem;
  }

  /* The muted readings are inked, not faded. `opacity` fades the whole element — border and
     background with it — and produces a different colour on every surface it is drawn over.
     `--fab-text-muted` is the published recessive ink the shared primitives this panel renders
     already use. */
  .fab-im-subtitle {
    margin: 0;
    color: var(--fab-text-muted);
    font-size: 0.85rem;
  }

  .fab-im-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
  }

  /* The open disclosure's accent edge is drawn against `aria-expanded`, the attribute that is
     the behaviour's own and that assistive technology reads. `:global(...)`
     because the element is `Button`'s; anchored on `.fab-im-toolbar`, which this file
     writes, so the hash lands there. */
  .fab-im-toolbar :global(.fabricate-button[aria-expanded='true']) {
    border-color: var(--fab-accent);
  }

  /* The picker triggers fill the column they sit in. The shared select declares no `width` and
     no `min-width` — `Select.svelte` records that "the trigger's box is the one thing this API
     does not address" — and a `<button>` hugs its content, so without this rule the three
     pickers would sit at three different widths between four full-width controls.

     `:global(...)` because the element is `Select`'s, anchored on the root `<div>` this file
     writes rather than on `.fab-im-promote` — that name is a `class` PROP handed to
     `InspectorCard`, so Svelte stamps no hash on it and a rule rooted there would match nothing.
     `.fabricate-select-field` is the class the labelled form's own `<Field>` emits, so this
     reaches the primitive's element without minting a class for it. The promote card holds every
     select in this window, so anchoring at the root reaches the same three controls. Both the
     browser and the config panel state the same rule for the same reason. */
  .fabricate-interactables-manager-body :global(.fabricate-select-field .fabricate-select-trigger) {
    width: 100%;
  }

  /* The promote card's contents are a column of labelled controls, which is the shell's own
     `flex-direction: column` — so the card states nothing here. Only the hint's ink and the
     action row's wrapping are this caller's. */
  .fab-im-promote-hint {
    margin: 0;
    color: var(--fab-text-muted);
    font-size: 0.85rem;
  }

  .fab-im-promote-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
    margin-top: var(--fab-space-1);
  }

  /* The action row is `flex-wrap: wrap` and the shared button declares `min-width: 0`, so
     without this a converted button squashes below its own label instead of wrapping to the next
     line. It is POSITION rather than appearance, which is the half a caller keeps. */
  .fab-im-promote-actions :global(.fabricate-button) {
    flex: 0 0 auto;
    white-space: nowrap;
  }

  .fab-im-list-section {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  .fab-im-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  /* A row takes the radius ladder's 9px rung (0, 6, 7, 9, 11, 999, 50%). `--fab-border` is the
     same hairline every shared primitive in this window draws. */
  .fab-im-row {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    padding: var(--fab-space-2) var(--fab-space-3);
    border: 1px solid var(--fab-border);
    border-radius: 9px;
  }

  .fab-im-row-main {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
  }

  .fab-im-row-name {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fab-im-row-meta {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-1);
  }

  .fab-im-row-actions {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: var(--fab-space-1);
  }
</style>
