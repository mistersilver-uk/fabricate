<!-- An ingredient group handed `optionDetail`, as an iterative recipe's set card draws each row's line. -->
<script>
  import Kicker from '../../../../src/ui/svelte/components/Kicker.svelte';

  let { component: Specimen, props = {}, detail = '' } = $props();

  function change() {}

  function remove() {}
</script>

<Specimen {...props} onChange={change} onRemove={remove}>
  {#snippet optionDetail()}
    <Kicker>{detail}</Kicker>
  {/snippet}
</Specimen>
