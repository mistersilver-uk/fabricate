<!--
  The replacement Component control at both Tool scopes: a kicker, a sentence, and one of two faces,
  a `<DropTarget>` holding a search trigger, or a `<Well>` tile carrying the chosen Component's art,
  name and source beside an unlink.

  Invariants:
  - `.manager-tool-replacement-component-trigger` is drawn in both faces and contains the chosen
    name: the Foundry smoke clicks it, picks an option and reads the label back from it.
  - The unlink is the trigger's sibling, never its child, so no button nests in a button.
  - A drop resolves against the option list the caller passed (`resolveDroppedComponentId`), and a
    payload this scope cannot address writes nothing.
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import DropTarget from '../../../components/DropTarget.svelte';
  import IconButton from '../../../components/IconButton.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import SearchablePopover from '../../../components/SearchablePopover.svelte';
  import Well from '../../../components/Well.svelte';
  import { resolveDroppedComponentId } from './toolStudio.js';

  let {
    // `{id, name, img, registeredItemUuid?, originItemUuid?}` per addressable Component.
    componentOptions = [],
    // The authored `onBreak.replacementTarget.componentId`, or `''`.
    componentId = '',
    disabled = false,
    // Where the chosen Component lives, under its name: the caller's one sentence, because the
    // two scopes have genuinely different answers and neither is derivable in here.
    sourceText = '',
    onChoose = () => {},
    onClear = () => {},
  } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  let dragOver = $state(false);

  const options = $derived(Array.isArray(componentOptions) ? componentOptions : []);
  const selected = $derived(options.find((option) => option?.id === componentId) ?? null);
  const pickerOptions = $derived(
    options.map((option) => ({ id: option.id, label: option.name, img: option.img }))
  );

  /** Choose the Component a parsed drag payload names, if this scope has one. */
  function handleDrop(data) {
    const resolved = resolveDroppedComponentId(data, options);
    if (resolved) onChoose(resolved);
  }
</script>

<!-- `manager-tool-replacement-card` is the hook the sheet and suites reach the trigger by. -->
<section
  class="manager-tool-replacement manager-tool-replacement-card"
  data-tool-replacement-target
>
  <Kicker>
    {text('FABRICATE.Admin.Manager.Tools.Editor.ReplacementComponent', 'Replacement component')}
  </Kicker>
  <p class="manager-muted manager-tool-replacement-hint">
    {text(
      'FABRICATE.Admin.Manager.Tools.Editor.ReplacementComponentDropHint',
      'Drop a managed Component here, or search for one. It is produced in place of the Tool when it breaks.'
    )}
  </p>

  {#if selected}
    <Well class="manager-tool-replacement-tile" data-tool-replacement-tile={selected.id}>
      <SearchablePopover
        options={pickerOptions}
        value={selected.id}
        {disabled}
        showChevron={false}
        pickerClass="manager-tool-replacement-picker"
        triggerButton={{ role: 'neutral' }}
        triggerClass="manager-tool-replacement-component-trigger"
        triggerIcon="fas fa-cube"
        triggerImg={selected.img || ''}
        triggerLabel={selected.name}
        triggerMeta={sourceText}
        triggerProps={{ 'data-tool-replacement-source': sourceText || undefined }}
        valueClass="manager-tool-replacement-component-name"
        ariaLabel={text('FABRICATE.Admin.Manager.Tools.Editor.ChooseComponent', 'Choose component')}
        panelLabel={text(
          'FABRICATE.Admin.Manager.Tools.Editor.ChooseComponent',
          'Choose component'
        )}
        searchPlaceholder={text(
          'FABRICATE.Admin.Manager.Recipe.ComponentSearchPlaceholder',
          'Search components...'
        )}
        onSelect={onChoose}
      />
      <IconButton
        role="danger"
        {disabled}
        data-tool-replacement-unlink=""
        ariaLabel={text(
          'FABRICATE.Admin.Manager.Tools.Editor.UnlinkReplacement',
          'Unlink replacement component'
        )}
        onclick={() => onClear()}
        icon="fas fa-link-slash"
      />
    </Well>
  {:else}
    <DropTarget
      class="manager-tool-replacement-drop"
      layout="stack"
      {disabled}
      title={text(
        'FABRICATE.Admin.Manager.Tools.Editor.ReplacementDropLabel',
        'Drop a managed Component here'
      )}
      data-tool-replacement-drop={dragOver ? 'over' : 'idle'}
      onActiveChange={(active) => (dragOver = active)}
      onDrop={handleDrop}
    >
      <SearchablePopover
        options={pickerOptions}
        value=""
        {disabled}
        showChevron={false}
        pickerClass="manager-tool-replacement-picker"
        triggerButton={{ role: 'neutral' }}
        triggerClass="manager-tool-replacement-component-trigger"
        triggerIcon="fas fa-magnifying-glass"
        triggerLabel={text(
          'FABRICATE.Admin.Manager.Tools.Editor.ReplacementSearchLabel',
          'Click to search'
        )}
        valueClass="manager-tool-replacement-component-name"
        ariaLabel={text('FABRICATE.Admin.Manager.Tools.Editor.ChooseComponent', 'Choose component')}
        panelLabel={text(
          'FABRICATE.Admin.Manager.Tools.Editor.ChooseComponent',
          'Choose component'
        )}
        searchPlaceholder={text(
          'FABRICATE.Admin.Manager.Recipe.ComponentSearchPlaceholder',
          'Search components...'
        )}
        onSelect={onChoose}
      />
    </DropTarget>
  {/if}
</section>

<style>
  .manager-tool-replacement {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-tool-replacement-hint {
    margin: 0;
    font-size: 0.62rem;
    line-height: 1.5;
  }

  /* The tile lays its trigger and unlink out in one row; the well draws the box. */
  .manager-tool-replacement > :global(.manager-tool-replacement-tile) {
    display: flex;
    align-items: center;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  /* The trigger is chromeless inside the tile. `styles/fabricate.css` widens it and gives it the
     shared component-picker box, so each rule below anchors on two classes to outrank that sheet
     whatever the injection order. */
  .manager-tool-replacement
    :global(.manager-tool-replacement-tile)
    > :global(.manager-tool-replacement-picker) {
    flex: 1 1 auto;
    width: auto;
    min-width: 0;
  }

  .manager-tool-replacement
    :global(.manager-tool-replacement-tile)
    :global(.manager-tool-replacement-component-trigger) {
    display: flex;
    gap: var(--fab-space-3);
    width: auto;
    max-width: none;
    min-width: 0;
    height: auto;
    min-height: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: none;
    box-shadow: none;
  }

  /* The chip glyph at a published control-height rung, not the select's leading-icon size. */
  .manager-tool-replacement
    :global(.manager-tool-replacement-tile)
    :global(.manager-tool-replacement-component-trigger .manager-travel-portrait) {
    width: 34px;
    height: 34px;
    border-radius: 9px;
  }

  /* The source line under the name is `SearchablePopover`'s own `triggerMeta`. */
  .manager-tool-replacement
    :global(.manager-tool-replacement-tile)
    :global(.manager-tool-replacement-component-name) {
    color: var(--fab-text);
    font-size: 0.78rem;
    font-weight: 600;
  }

  /* The unlink in the danger treatment: `IconButton.is-danger` carries the edge and ink, and
     leaves the resting fill neutral, so the fill is what this adds. */
  .manager-tool-replacement
    :global(.manager-tool-replacement-tile)
    > :global(.fabricate-icon-button) {
    flex: 0 0 30px;
    width: 30px;
    height: 30px;
    border-radius: 7px;
    background: var(--fab-danger-soft);
    font-size: 0.68rem;
  }

  /* The search affordance is a pill, not a second select, one rung below the drop surface. */
  .manager-tool-replacement
    :global(.manager-tool-replacement-drop)
    > :global(.manager-tool-replacement-picker) {
    width: auto;
    max-width: 100%;
    min-width: 0;
  }

  .manager-tool-replacement
    :global(.manager-tool-replacement-drop)
    :global(.manager-tool-replacement-component-trigger) {
    gap: var(--fab-space-chip);
    width: auto;
    max-width: 100%;
    min-width: 0;
    height: 28px;
    min-height: 28px;
    padding: 0 var(--fab-space-3);
    border: 1px solid var(--fab-border-strong);
    border-radius: 7px;
    color: var(--fab-text-secondary);
    background: var(--fab-bg-0);
    font-size: 0.66rem;
    font-weight: 600;
  }
</style>
