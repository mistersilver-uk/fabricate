<!-- Svelte 5 runes mode -->
<!--
  The Preview's result-macro lines (issue 3020): after an ended step's items, one standing note per
  distinct macro its produced items run. A line waits for its macro's name, so no raw uuid shows,
  and a macro that no longer resolves reads its missing form in a warning note. The name follows a rename
  of the linked Macro (`watchMacroName`), so the line never keeps a stale name. The dry run runs no macro.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `lines` | `previewMacroLines` output | `[]` | One entry per distinct macro: `uuid`, `items`, `counters`, `ran(name)` and `missing`. The component reads `uuid`, `ran` and `missing`. |
-->
<script>
  import { watchMacroName } from '../../../../../../model/macroReference.js';
  import Callout from '../../../../../components/Callout.svelte';

  let { lines = [] } = $props();

  // One string, so a recompute that keeps the same links does not refetch every name.
  const uuidKey = $derived([...new Set(lines.map((line) => line.uuid))].join('\n'));

  // uuid -> `{ name, missing }`, filled as each lookup resolves.
  let resolved = $state({});

  $effect(() => {
    const cancels = (uuidKey ? uuidKey.split('\n') : []).map((uuid) =>
      watchMacroName(uuid, (answer) => {
        resolved[uuid] = answer;
      })
    );
    return () => cancels.forEach((cancel) => cancel());
  });
</script>

{#each lines as line (line.uuid)}
  {@const result = resolved[line.uuid]}
  {#if result?.missing}
    <Callout
      tone="warning"
      class="iterative-preview-macro-line"
      text={line.missing}
      data-iterative-preview-macro-line=""
      data-iterative-preview-macro-missing=""
    />
  {:else if result}
    <Callout
      tone="neutral"
      icon="fas fa-code"
      class="iterative-preview-macro-line"
      text={line.ran(result.name)}
      data-iterative-preview-macro-line=""
    />
  {/if}
{/each}

<style>
  /* A long unbroken macro name wraps; the property inherits into the Callout's text. */
  :global(.iterative-preview-macro-line) {
    overflow-wrap: anywhere;
  }
</style>
