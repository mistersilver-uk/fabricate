<!--
  The query-aware footer row standing alone, as the panel draws it under its list. `offer`,
  `onActivate`, `close` and `focusSearch` are functions, which a row's plain props cannot carry, so
  the fixture supplies them; the row passes the query and the template, and the row is always
  offered.
-->
<script>
  let { component: Specimen, props = {}, template = '' } = $props();

  function noop() {}
</script>

<Specimen
  {...props}
  action={{ template, offer: () => true, onActivate: noop }}
  close={noop}
  focusSearch={noop}
/>
