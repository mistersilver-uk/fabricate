<!--
  A row of a single-select list: the row's `content` arrives as a bare glyph in `leading`, so the
  mark is drawn without its tile, and the row opens, so `selected` presses its button.
-->
<script>
  let { component: Specimen, props = {}, children } = $props();

  function open() {}
</script>

{#snippet glyph()}
  {@render children?.()}
{/snippet}

<Specimen {...props} onOpen={open} leading={glyph} />
