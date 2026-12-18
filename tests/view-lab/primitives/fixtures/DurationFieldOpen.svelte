<!--
  A duration field's popover form with its panel open. The act presses the chip trigger and
  nothing more, so the shared popover draws the unit columns beneath it; each step writes back, as
  a caller does.
-->
<script module>
  import { click, waitFor } from '../fixtureActs.js';

  export async function act(root) {
    await click(root.querySelector('[data-recipe-duration-trigger]'));
    await waitFor(() => reached(root), 'the open duration panel');
  }

  export function reached(root) {
    return Boolean(root.querySelector('[data-recipe-duration-panel]'));
  }
</script>

<script>
  import { untrack } from 'svelte';

  let { component: Specimen, props = {} } = $props();

  // The row's value seeds the field once; each step then writes back here.
  let value = $state(untrack(() => props.value) ?? null);
</script>

<Specimen {...props} {value} onChange={(next) => (value = next)} />
