<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): the met or unmet glyph and its hidden verdict for a Character Prerequisite, shared by the recipe editor's Requirements tab and the recipe Preview's Requirements row rather than offered as a vocabulary member -->
<!--
  A Character Prerequisite's verdict glyph: a success check when met, else a danger cross, with an
  optional verdict read only by assistive technology, so the state is never colour and shape alone.
  Shared by the recipe editor's Requirements tab and the Preview's Requirements row.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `met` | boolean | `false` | The check when true, the cross otherwise. |
  | `verdict` | pre-localized string | `''` | Drawn visually hidden after the glyph; blank draws none. |
-->
<script>
  let { met = false, verdict = '' } = $props();
</script>

<i
  class={met
    ? 'fas fa-circle-check prerequisite-glyph is-met'
    : 'fas fa-circle-xmark prerequisite-glyph is-unmet'}
  aria-hidden="true"
></i>{#if verdict}<span class="visually-hidden" data-prerequisite-verdict="">{verdict}</span>{/if}

<style>
  .prerequisite-glyph.is-met {
    color: var(--fab-success-text);
  }
  .prerequisite-glyph.is-unmet {
    color: var(--fab-danger-text);
  }
</style>
