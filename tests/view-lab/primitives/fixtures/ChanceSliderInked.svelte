<!--
  A chance slider's call site with the ink its caller resolves: `below` under zero and `above`
  from it, as a signed shift is inked, or one `ink` for a chance. Each move writes back.
-->
<script>
  import { untrack } from 'svelte';

  let { component: Specimen, props = {}, ink = null, below = null, above = null } = $props();

  let value = $state(untrack(() => props.value) ?? 0);
  const resolveColor = (next) => (next < 0 ? (below ?? ink) : (above ?? ink));
</script>

<Specimen {...props} {value} {resolveColor} onChange={(next) => (value = next)} />
