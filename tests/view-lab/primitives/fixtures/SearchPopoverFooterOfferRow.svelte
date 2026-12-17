<!--
  The query-aware footer row standing alone, as the panel draws it under its list. `offer`,
  `onActivate`, `close` and `focusSearch` are functions, which a row's plain props cannot carry, so
  the fixture supplies them; the row passes the query and the template, and the row is always
  offered. The wrapper carries the popover class the footer's own rules are scoped to, and the
  panel's padding and ground, so the hairline and the button sit where the panel draws them.
-->
<script>
  let { component: Specimen, props = {}, template = '' } = $props();

  function noop() {}
</script>

<div
  class="fabricate-picker-popover"
  style="padding: var(--fab-space-chip); background: var(--fab-bg-0)"
>
  <Specimen
    {...props}
    action={{ template, offer: () => true, onActivate: noop }}
    close={noop}
    focusSearch={noop}
  />
</div>
