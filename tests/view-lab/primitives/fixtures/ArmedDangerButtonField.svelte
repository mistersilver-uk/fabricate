<!--
  An ArmedDangerButton drawn as a confirm row, as the Extend ending draws it: the row's `data` gives the duration chip's
  words, drawn through `Button` in the `field` slot as the companion's duration field draws its
  trigger, at the rung the row's `data` names.
-->
<script>
  import Button from '../../../../src/ui/svelte/components/Button.svelte';

  let { component: Specimen, props = {}, fieldLabel, fieldIcon, fieldSize } = $props();
</script>

<Specimen {...props}>
  {#snippet field()}<Button size={fieldSize} icon={fieldIcon}>{fieldLabel}</Button>{/snippet}
</Specimen>
