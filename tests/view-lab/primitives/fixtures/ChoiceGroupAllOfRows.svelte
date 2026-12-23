<!-- An All-of box handed its `row` snippet, as a recipe's ingredient set card draws each part. -->
<script>
  import PickerRow from '../../../../src/ui/svelte/components/PickerRow.svelte';

  let { component: Specimen, props = {}, catalogue = {} } = $props();

  // An ingredient part as the row value its set card hands `PickerRow`.
  const valueOf = (part) => ({
    kind: part.match.type,
    id: part.match.componentId,
    quantity: part.quantity,
  });

  function change() {}

  function remove() {}
</script>

<Specimen {...props} onAppend={change} onUngroup={remove} onRemove={remove}>
  {#snippet row(part, _index, empty)}
    <PickerRow
      value={valueOf(part)}
      kinds={['component']}
      {catalogue}
      invalid={{ name: empty }}
      onChange={change}
      onRemove={remove}
    />
  {/snippet}
</Specimen>
