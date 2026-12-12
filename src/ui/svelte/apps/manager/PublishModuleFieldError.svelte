<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): the Publish modal's own error line, one paragraph its module fields and systems rows share so the two never drift, rather than a vocabulary member -->
<!--
  The Publish modal's error line under a field: one sentence in the danger ink at the caption rung.

  Props: `id` (what the field's `aria-describedby` names), `message` (already localized); the rest
  spread lands on the line and carries its `data-*` hook.
-->
<script>
  let { id, message, ...rest } = $props();
</script>

<p class="publish-module-error" {id} {...rest}>{message}</p>

<style>
  .publish-module-error {
    margin: var(--fab-space-2xs) 0 0;
    color: var(--fab-danger-text);
    font-size: 11px;
  }
</style>
