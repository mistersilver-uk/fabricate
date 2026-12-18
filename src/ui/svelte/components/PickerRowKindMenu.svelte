<!-- Svelte 5 runes mode -->
<!--
  The requirement row's `or…` control: a dashed, text-only trigger over the shared `ActionMenu`,
  headed by the caller's eyebrow and listing `kindMenuItems(kinds)`, or appending the one kind directly when only one is offered (the Tools tab). A part of `PickerRow`, whose
  `allowAny` or `allowAllOf`, `kinds`, `disabled` and `onSelect(kind)` it receives.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `heading` / `hint` | localized strings | `''` | The panel's eyebrow, which the trigger's name holds after its visible word, and the trigger's tooltip; empty reads the ingredient side's "Accept instead" and its hint, and a result row passes "Add an alternative". |
  | `word` / `kindLabels` | localized string / `{ [kind]: string }` | `''` / `{}` | The trigger's visible word, empty reading "or…", and the caller's word per kind. |
  | `ariaLabel` | localized string | `''` | The trigger's accessible name, empty reading the visible word and the eyebrow; the `and` form names the row it adds to. |
-->
<script>
  import ActionMenu from './ActionMenu.svelte';
  import { getContext } from 'svelte';

  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';
  import { kindMenuItems } from './pickerRowKinds.js';

  let {
    kinds = [],
    disabled = false,
    heading = '',
    hint = '',
    word = '',
    ariaLabel = '',
    kindLabels = {},
    onSelect = () => {},
  } = $props();

  const text = localizeOrWith(getContext(APP_LOCALIZER));

  const items = $derived(kindMenuItems(kinds, text, 'alternative', kindLabels));

  const eyebrow = $derived(
    heading || text('FABRICATE.Admin.Manager.Recipe.AcceptInstead', 'Accept instead')
  );
  const shown = $derived(word || text('FABRICATE.Admin.Manager.Recipe.OrTrigger', 'or…'));
  // The name holds the visible word first (WCAG 2.2 success criterion 2.5.3), then the eyebrow.
  const name = $derived(
    text('FABRICATE.Admin.Manager.Recipe.OrTriggerName', '{word} {heading}', {
      word: shown,
      heading: eyebrow,
    })
  );
</script>

{#snippet orTrigger(attributes)}
  <button
    type="button"
    class="manager-recipe-or-trigger"
    data-keyboard-focus="true"
    aria-label={ariaLabel || name}
    title={hint ||
      text(
        'FABRICATE.Admin.Manager.Recipe.OrTriggerHint',
        'Accept another kind of ingredient in place of this one.'
      )}
    {disabled}
    {...attributes}><span>{shown}</span></button
  >
{/snippet}

<!-- A Tool requirement offers only Tools, so its trigger appends one; any other row keeps the menu, which also names a lone kind. -->
{#if kinds.length === 1 && kinds[0] === 'tool'}
  {@render orTrigger({ onclick: () => onSelect(kinds[0]) })}
{:else}
  <ActionMenu {items} heading={eyebrow} menuClass="manager-recipe-or-menu" {disabled} {onSelect}>
    {#snippet trigger({ attributes })}
      {@render orTrigger(attributes)}
    {/snippet}
  </ActionMenu>
{/if}
