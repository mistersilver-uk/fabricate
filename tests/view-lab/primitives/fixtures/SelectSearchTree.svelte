<!--
  The searchable select opened on a two-level tree with a query typed, so the panel draws the
  count, the nested rows and the create row. `onChange` and `onCreate` are functions, which a
  row's plain props cannot carry; the act opens the trigger and types `data.typed`.
-->
<script module>
  import { click, type, waitFor } from '../fixtureActs.js';

  const searchOf = (root) => root.querySelector('.fabricate-select-popover input');

  export async function act(root, data) {
    await click(root.querySelector('.fabricate-select-trigger'));
    await waitFor(() => searchOf(root), 'the open panel');
    await type(searchOf(root), data.typed);
    await waitFor(() => reached(root), 'the create row');
  }

  export function reached(root) {
    return Boolean(
      searchOf(root)?.value &&
      root.querySelector('.fabricate-select-popover [data-popover-offer="create"]')
    );
  }
</script>

<script>
  // `typed` is the act's query: declared so the row may pass it, and read by `act` from `data`.
  let { component: Specimen, props = {}, typed: _typed } = $props();

  function change() {}
  function create() {}
</script>

<Specimen {...props} onChange={change} onCreate={create} />
