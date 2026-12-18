<!--
  `Select`'s tree level inside one option row, a sibling of `SearchablePopoverPanel` so the level
  is drawn without growing the panel. A level-1 row draws its indent and the hidden text its
  `aria-describedby` points at, the label of the level-0 option above it; a level-0 row draws
  nothing. The indent also spans the glyph column when the parent draws a glyph, so the nested
  row's leading content, its own glyph or else its label, sits one step past its parent's label. An internal part with one caller; `Select`'s docblock owns the option shape.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `option` | `{ level, parentId, parentLabel, parentGlyph }` | — | `level` is 0 or 1; `parentId` is the id the row's `aria-describedby` names; a truthy `parentGlyph` widens the indent by the glyph column. |
-->
<script>
  let { option } = $props();
</script>

{#if option.level === 1}
  <span
    class={['fabricate-select-indent', option.parentGlyph && 'fabricate-select-indent-past-glyph']}
    aria-hidden="true"
  ></span>
  <span id={option.parentId} hidden>{option.parentLabel}</span>
{/if}
