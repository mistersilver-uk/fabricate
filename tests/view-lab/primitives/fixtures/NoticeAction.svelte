<!-- A notice's actions as a caller wires them: the row's `action` and `secondAction` labels, with the
     handlers they need. -->
<script>
  let { component: Specimen, props = {} } = $props();

  function ignore() {}
</script>

<Specimen {...props} onAction={ignore} onSecondAction={ignore} />
