<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a picture or glyph inside an identity tile its caller owns; it draws no surface, size or control of its own -->
<!--
  A crafting system's picture inside an identity tile, or the system glyph when it has none or the
  picture fails to load. Decorative: the system's name is always beside it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `img` | image path or `null` | `null` | The system's picture. |
-->
<script>
  let { img = null } = $props();

  // The path that failed, not a flag, so a newly chosen picture is tried.
  let failed = $state(null);
</script>

{#if img && img !== failed}
  <img class="manager-system-art" src={img} alt="" data-system-art onerror={() => (failed = img)} />
{:else}
  <i class="fas fa-layer-group"></i>
{/if}
