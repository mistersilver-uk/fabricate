<!-- An ingredient group handed `optionDetail`, as an iterative recipe's set card draws each row's line. -->
<script>
  let { component: Specimen, props = {}, detail = '' } = $props();

  function change() {}

  function remove() {}
</script>

<Specimen {...props} onChange={change} onRemove={remove}>
  {#snippet optionDetail()}
    <p class="manager-muted">{detail}</p>
  {/snippet}
</Specimen>
