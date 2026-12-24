<!-- Svelte 5 runes mode -->
<!--
  A column of `<FactRow>`s (`<FactList>`, `library.html`), at `--fab-space-2xs` apart. It owns the
  list gap and nothing else; each row owns its own layout. `class` joins the column's own, and the
  rest spread lands on it, for a caller's test or screenshot hook.
-->
<script>
  let { children = undefined, class: className = '', ...rest } = $props();
</script>

<div class={['fact-list', className]} {...rest}>
  {@render children?.()}
</div>

<style>
  .fact-list {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2xs);
    min-width: 0;
  }
</style>
