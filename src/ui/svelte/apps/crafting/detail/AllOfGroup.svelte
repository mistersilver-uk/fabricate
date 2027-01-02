<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of Well and the layer glyph shared by the crafting detail's tools and results; the rest spread carries only the caller's data-* hooks -->
<!--
  The "All of these together" well: a header row with the layer glyph, the fixed caption and an
  optional trailing state, over the rows that are needed or awarded together.
  Tools and results share it, so an all-of reads alike in both.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `label` | localized string | the caption | The well's accessible name. |

  Snippets:
  - `trailing` — the state drawn at the header's end, such as a Have or Missing chip.
  - `children` — the rows.

  The rest spread lands on the well, so a caller's `data-*` hooks land there.
-->
<script>
  import Well from '../../../components/Well.svelte';
  import { ALL_OF_GLYPH } from '../../../../presenters/allOfJoin.js';
  import { localize } from '../../../util/foundryBridge.js';

  let { label = '', trailing = undefined, children = undefined, ...rest } = $props();

  const caption = $derived(localize('FABRICATE.App.Crafting.Io.AllOfTogether'));
</script>

<!-- ratchet-exempt(design-system): the rest spread carries only the caller's data-* hooks -->
<Well role="group" aria-label={label || caption} {...rest}>
  <div class="crafting-all-of-head">
    <i class={ALL_OF_GLYPH} aria-hidden="true"></i>
    <span>{caption}</span>
    {#if trailing}<span class="crafting-all-of-state">{@render trailing()}</span>{/if}
  </div>
  {@render children?.()}
</Well>

<style>
  .crafting-all-of-head {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    margin-bottom: var(--fab-space-2);
    font-size: 11px;
    color: var(--fab-text-secondary);
  }

  .crafting-all-of-head > i {
    font-size: 10px;
  }

  .crafting-all-of-state {
    margin-inline-start: auto;
  }
</style>
