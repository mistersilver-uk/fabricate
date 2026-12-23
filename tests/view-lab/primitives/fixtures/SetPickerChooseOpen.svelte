<!--
  The session set picker with its panel open: `choose`, no token run, a count and Done in the
  footer. The act opens Add and nothing more, so the footer reads the committed count.
-->
<script module>
  import { click, waitFor } from '../fixtureActs.js';

  const doneOf = (root) =>
    root.querySelector('.fabricate-set-picker-popover [data-set-picker-done]');

  export async function act(root) {
    await click(root.querySelector('button[aria-haspopup]'));
    await waitFor(() => reached(root), 'the open panel with its footer');
  }

  export function reached(root) {
    return Boolean(doneOf(root));
  }
</script>

<script>
  let { component: Specimen, props = {} } = $props();

  function change() {}
</script>

<Specimen {...props} onChange={change} />
