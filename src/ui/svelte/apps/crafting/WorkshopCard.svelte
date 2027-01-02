<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a shelf card is one screen's composition of published primitives (a frameless ListRow, a Medallion and a Chip) around a footer no other screen draws; it is not a control another screen could reuse -->
<!--
  WorkshopCard is the frame of one card on a workshop shelf: the art on the left with the name and
  a few lines of words beside it, and an optional footer under a divider. The whole card opens, the
  footer included, through the row's own open button.

  Props:
  | prop | contract |
  | --- | --- |
  | `name` | the card's name, which names its open button unless `label` says more |
  | `label` | what the open button is named for assistive technology; `name` when blank |
  | `selected` | the card is the open recipe: a raised edge and fill, and `aria-current` |
  | `onOpen` | pressing anywhere on the card |

  Snippets: `art` (the leading picture), `words` (under the name) and `foot` (under the divider).
  The rest spread lands on the frame.
-->
<script>
  import ListRow from '../../components/ListRow.svelte';

  let {
    name = '',
    label = '',
    selected = false,
    onOpen = null,
    art = null,
    words = null,
    foot = null,
    ...rest
  } = $props();
</script>

<div class={['workshop-card', { 'is-selected': selected }]} {...rest}>
  <ListRow
    frame="none"
    truncateName
    {name}
    current={selected ? true : undefined}
    {onOpen}
    openProps={{ class: 'workshop-card-open', 'aria-label': label || name }}
    leading={art}
    meta={words}
  />
  {#if foot}
    <div class="workshop-card-foot">{@render foot()}</div>
  {/if}
</div>

<style>
  /* The card fills its shelf slot, so every card on a shelf is as tall as the tallest. The open
     button's overlay is positioned against the card, so the footer opens it as well. */
  .workshop-card {
    position: relative;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    height: 100%;
    min-width: 0;
    border: 1px solid var(--fab-border);
    border-radius: 11px;
    background: var(--fab-bg-2);
  }

  .workshop-card.is-selected {
    border-color: var(--fab-accent-border);
    background: var(--fab-surface-active);
  }

  .workshop-card:hover:not(.is-selected) {
    background: var(--fab-surface-raised);
  }

  .workshop-card:has(:focus-visible) {
    outline: 2px solid var(--fab-accent);
    outline-offset: 2px;
  }

  .workshop-card > :global(.fabricate-list-row) {
    position: static;
    flex: 1 1 auto;
    align-items: flex-start;
    padding: var(--fab-space-3);
  }

  .workshop-card :global(.fabricate-list-row-open) {
    align-items: flex-start;
  }

  .workshop-card :global(.fabricate-list-row-open::after) {
    border-radius: 11px;
  }

  .workshop-card-foot {
    padding: var(--fab-space-2) var(--fab-space-3);
    border-top: 1px solid var(--fab-border);
  }
</style>
