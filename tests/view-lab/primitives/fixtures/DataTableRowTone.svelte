<!--
  A table whose caller tones its rows, as the Sessions table does: rows keyed by their `id`, and
  each row's `tone` answered as its `rowTone`, so a row with none is drawn as before.
-->
<script>
  let { component: Specimen, props = {} } = $props();
</script>

<Specimen {...props} rowKey={(row) => row.id} rowTone={(row) => row.tone ?? ''} />
