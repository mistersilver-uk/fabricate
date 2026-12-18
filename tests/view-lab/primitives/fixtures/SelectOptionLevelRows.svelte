<!--
  The select's tree level standing alone, in the two list rows `Select` draws around it: a guild
  at level 0 with its glyph, then a craft at level 1 under it, so the part's indent shows against
  the parent's label. The rows are drawn as the select's list draws them, with the tick column
  kept; the part is mounted only in the nested row, where it draws.
-->
<script>
  let { component: Specimen, props = {}, parent = '', parentIcon = '', child = '' } = $props();
</script>

<div class="fabricate-picker-popover fabricate-select-popover fabricate-select-specimen">
  <div class="manager-travel-option fabricate-select-option">
    <span class="fabricate-select-tick" aria-hidden="true"></span>
    <i class={`fabricate-select-icon ${parentIcon}`} aria-hidden="true"></i>
    <span class="fabricate-select-label">{parent}</span>
  </div>
  <div class="manager-travel-option fabricate-select-option">
    <span class="fabricate-select-tick" aria-hidden="true"></span>
    <Specimen {...props} />
    <span class="fabricate-select-label">{child}</span>
  </div>
</div>

<style>
  .fabricate-select-specimen {
    position: static;
    display: grid;
    gap: 2px;
    width: 240px;
  }
</style>
