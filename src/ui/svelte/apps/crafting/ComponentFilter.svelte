<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): the crafting library's own Uses component filter, not a primitive for other screens -->
<!--
  ComponentFilter is "Uses component" in the library's filters: each component or category chosen
  as a row with its picture, its name and a remove button of its own, Any of these / All of these
  once two are chosen, and "Choose components" (then "Add another"), which opens the By component
  tree as a picker over the listing's components. The choices are the library's own, apart from
  the By component page's ticks. A removal hands focus to the next row's remove button, else to
  the choose button, and closing the picker leaves it to `Popover`, which returns focus to that button.

  Props:
  | prop | contract |
  | --- | --- |
  | `store` | the crafting store: the component index, the library's own ticks and the recipes the picker counts over |
  | `summaries` | every recipe the library lists |
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../components/Button.svelte';
  import IconButton from '../../components/IconButton.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import ListRow from '../../components/ListRow.svelte';
  import Popover from '../../components/Popover.svelte';
  import SegmentedControl from '../../components/SegmentedControl.svelte';
  import { resolveCraftingArt } from '../../util/craftingArtResolution.js';
  import { localize } from '../../util/foundryBridge.js';
  import {
    componentTreeShape,
    liveTerms,
    termKey,
    toggleComponent,
  } from '../../../model/componentTerms.js';
  import ByComponentColumn from './ByComponentColumn.svelte';
  import { termName } from './componentTermWords.js';

  let { store, summaries = [] } = $props();

  const K = 'FABRICATE.App.Crafting.Components';
  const uid = $props.id();
  const triggerId = `${uid}-choose`;
  let root = $state(null);
  let open = $state(false);

  const picks = $derived(store.libraryComponents);
  const shape = $derived(componentTreeShape(store.components));
  const terms = $derived(liveTerms(shape, picks.terms));
  const rows = $derived(
    terms.map((term) => {
      const name = termName(shape, term, localize);
      const img = term.kind === 'component' ? shape.components.get(term.id)?.img : null;
      return { key: termKey(term), term, name, art: resolveCraftingArt(img, 'fas fa-folder-open') };
    })
  );
  const modeOptions = $derived([
    { value: 'any', label: localize(`${K}.Any`) },
    { value: 'all', label: localize(`${K}.Every`) },
  ]);

  const removeButtons = () => [...(root?.querySelectorAll('[data-component-filter-remove]') ?? [])];
  const chooseButton = () => root?.querySelector('[data-component-filter-choose]');

  async function remove(index) {
    const { term } = rows[index];
    picks.setTerms(
      term.kind === 'component'
        ? toggleComponent(shape, terms, term.id)
        : terms.filter((entry) => entry !== term)
    );
    await tick();
    const left = removeButtons();
    (left[Math.min(index, left.length - 1)] ?? chooseButton())?.focus();
  }

  const close = () => (open = false);

  // A press on Done leaves focus on nothing once the picker is gone, so it goes to the button that
  // opened it, as Enter and Escape leave it.
  async function done() {
    close();
    await tick();
    chooseButton()?.focus();
  }
</script>

<div
  class="crafting-component-filter"
  role="group"
  aria-label={localize('FABRICATE.App.Crafting.Filters.Component.Label')}
  data-component-filter
  bind:this={root}
>
  <Kicker as="p">{localize('FABRICATE.App.Crafting.Filters.Component.Label')}</Kicker>
  {#each rows as row, index (row.key)}
    <ListRow
      class="crafting-component-row"
      name={row.name}
      art={row.art.art}
      icon={row.art.icon}
      truncateName
    >
      {#snippet trailing()}
        <IconButton
          role="ghost"
          size="24"
          icon="fas fa-xmark"
          ariaLabel={localize('FABRICATE.App.Crafting.Filters.Component.Remove', {
            name: row.name,
          })}
          data-component-filter-remove=""
          onclick={() => remove(index)}
        />
      {/snippet}
    </ListRow>
  {/each}
  {#if terms.length > 1}
    <SegmentedControl
      fill
      options={modeOptions}
      value={picks.mode}
      ariaLabel={localize(`${K}.MatchLabel`)}
      optionDataAttr="data-component-filter-mode"
      onChange={(value) => picks.setMode(value)}
    />
  {/if}
  <Button
    id={triggerId}
    size="28"
    fullWidth
    icon="fas fa-plus"
    aria-haspopup="dialog"
    aria-expanded={open}
    data-component-filter-choose=""
    onclick={() => (open = !open)}
  >
    {localize(
      terms.length > 0
        ? 'FABRICATE.App.Crafting.Filters.Component.Another'
        : 'FABRICATE.App.Crafting.Filters.Component.Choose'
    )}
  </Button>
</div>

<Popover
  {open}
  anchorId={triggerId}
  placement="bottom-start"
  ariaLabel={localize('FABRICATE.App.Crafting.Filters.Component.Picker')}
  onClose={close}
>
  {#snippet body()}
    <div class="crafting-component-picker" data-component-filter-picker>
      <ByComponentColumn {store} {summaries} {picks} pool={store.componentPool} picker />
      <Button size="28" data-component-filter-done="" onclick={done}>
        {localize('FABRICATE.App.Crafting.Scope.Done')}
      </Button>
    </div>
  {/snippet}
</Popover>

<style>
  .crafting-component-filter {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  /* A chosen row is as tall as its 24px remove target and the row's border, so five still leave the categories on screen. */
  .crafting-component-filter :global(.crafting-component-row) {
    padding-block: var(--fab-space-1);
  }

  .crafting-component-picker {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    width: 256px;
    max-width: 100%;
  }
</style>
