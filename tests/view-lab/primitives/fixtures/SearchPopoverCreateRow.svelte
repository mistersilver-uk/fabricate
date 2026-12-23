<!--
  The list form with a query typed that no catalogue entry matches, so the query-aware footer
  offers its create row. `offer` and `onActivate` are functions, which a row's plain props cannot
  carry; the act opens the panel and types `data.typed`, and the template is the row's own word.
-->
<script module>
  import { click, type, waitFor } from '../fixtureActs.js';

  const searchOf = (root) => root.querySelector('.fabricate-picker-popover input');

  export async function act(root, data) {
    await click(root.querySelector('.fabricate-picker > button'));
    await waitFor(() => searchOf(root), 'the open panel');
    await type(searchOf(root), data.typed);
    await waitFor(() => reached(root), 'the create row');
  }

  export function reached(root) {
    return Boolean(
      searchOf(root)?.value &&
      root.querySelector('.fabricate-picker-popover .fabricate-picker-footer-offer button')
    );
  }
</script>

<script>
  // `typed` is the act's query: declared so the row may pass it, and read by `act` from `data`.
  let { component: Specimen, props = {}, template = '', typed: _typed } = $props();

  const taken = (query) =>
    (props.options ?? []).some((option) => option.label.toLowerCase() === query.toLowerCase());

  function activate() {}
</script>

<Specimen
  {...props}
  footerAction={{ template, offer: (query) => !taken(query), onActivate: activate }}
/>
