<!--
  An empty requirement row that lists its catalogue on focus, as the d100 drop rule wires it. The
  act focuses the search and types nothing, so every offered entry opens beneath it.
-->
<script module>
  import { focus, waitFor } from '../fixtureActs.js';

  const searchOf = (root) => root.querySelector('.manager-recipe-option-search input');

  export async function act(root) {
    await focus(searchOf(root));
    await waitFor(() => reached(root), 'the whole catalogue');
  }

  export function reached(root) {
    return root.querySelectorAll('.manager-recipe-option-suggestions [role="option"]').length === 3;
  }
</script>

<script>
  let { component: Specimen, props = {} } = $props();

  function change() {}

  function remove() {}

  function select() {}
</script>

<Specimen {...props} onChange={change} onRemove={remove} onSelect={select} />
