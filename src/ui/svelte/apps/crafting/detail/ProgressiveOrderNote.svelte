<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of Callout and Button for the three player stage lists -->
<!--
  The note under a player's progressive stage list, shared by crafting's recipe body, salvage's
  progressive body and gathering's award steps. Where the order is fixed it is one muted line
  saying why. Where the player may re-order it is a neutral `Callout` naming the affordance, the
  grip being a small glyph, with "Use GM's order" as its ghost action: an order a player can
  rearrange is one they can get lost in, and the GM's is the one they cannot rebuild from what is
  on screen.

  The button is `Button`'s `unavailable`, never `disabled`, while the list already shows the GM's
  order or a craft, salvage or Attempt is starting: it keeps its tab stop and focus, so pressing it
  leaves focus where it was while the list's live region speaks the reset, and its description says
  why it does nothing. It stays drawn in the GM's order, so the note's shape never changes under a
  drag. The caller decides when the list is empty or hidden and draws no note then.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `canReorder` | boolean | `false` | Only `true` draws the callout and the button; otherwise the fixed note. |
  | `isCustom` | boolean | `false` | Whether the drawn order differs from the GM's; `false` makes the button unavailable. |
  | `busy` | boolean | `false` | A craft, salvage or Attempt is starting; `true` makes the button unavailable. |
  | `text` | string | `''` | The callout's sentence, already localized, naming what the player may arrange. |
  | `fixedNoteKey` / `fixedNoteFallback` | lang key / string | `StageOrderFixed` / `'Order set by your GM.'` | Why the rows are fixed. |
  | `onReset` | `() => void` | `null` | Called on a press of the offered button, never while it is unavailable. |
  | `actionsPlacement` | `'inline'` / `'below'` | `'inline'` | `Callout`'s own placement; `'below'` for a narrow column, such as gathering's rail. |
-->
<script>
  import Button from '../../../components/Button.svelte';
  import Callout from '../../../components/Callout.svelte';
  import { localize } from '../../../util/foundryBridge.js';
  import { localizeOr } from '../../../util/localizeOr.js';

  let {
    canReorder = false,
    isCustom = false,
    busy = false,
    text = '',
    fixedNoteKey = 'FABRICATE.App.Crafting.Detail.StageOrderFixed',
    fixedNoteFallback = 'Order set by your GM.',
    onReset = null,
    actionsPlacement = 'inline',
  } = $props();

  const unavailable = $derived(!isCustom || busy);
  const reason = $derived.by(() => {
    if (busy) return localize('FABRICATE.App.Crafting.Detail.StageOrderBusy');
    return isCustom ? '' : localize('FABRICATE.App.Crafting.Detail.StageOrderAlreadyGms');
  });
</script>

{#if !canReorder}
  <p class="progressive-stage-fixed-note" data-progressive-stage-fixed-note>
    {localizeOr(fixedNoteKey, fixedNoteFallback)}
  </p>
{:else}
  <Callout
    tone="neutral"
    icon="fas fa-hand-pointer"
    {text}
    {actionsPlacement}
    data-progressive-order-note=""
  >
    {#snippet actions()}
      <Button
        role="ghost"
        {unavailable}
        description={reason}
        data-progressive-order-reset=""
        onclick={() => {
          if (!unavailable) onReset?.();
        }}
      >
        {localize('FABRICATE.App.Crafting.Detail.StageOrderUseGms')}
      </Button>
    {/snippet}
  </Callout>
{/if}
