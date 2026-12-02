<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): the connective word (from, by, to, Check) between controls on an iterative editor row, sharing one rung rule across the action editor and the Sessions screen rather than offered as a vocabulary member -->
<!--
  The connective word ("from", "by", "to", "Check") between controls on an iterative editor row. It sits
  on the 30px control rung rather than centred on a field's token row. Its one rule is here, so the
  action editor and the Sessions screen share it.
-->
<script>
  let { children } = $props();
</script>

<span class="manager-iterative-word">{@render children?.()}</span>

<style>
  .manager-iterative-word {
    display: inline-flex;
    align-self: flex-start;
    align-items: center;
    min-height: 30px;
    color: var(--fab-text-secondary);
    font-size: 0.72rem;
  }
</style>
