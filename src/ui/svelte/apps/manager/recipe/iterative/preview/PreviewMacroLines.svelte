<!-- Svelte 5 runes mode -->
<!--
  The Preview's result-macro lines (issue 3020): after an ended step's items, one standing note per
  distinct macro its produced items run. A line waits for its macro's name, so no raw uuid shows,
  and a macro that no longer resolves reads its missing form. The dry run runs no macro.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `lines` | `previewMacroLines` output | `[]` | One entry per distinct macro: `uuid`, `ran(name)` and `missing`. |
-->
<script>
  import { resolveMacroName } from '../../../../../../model/macroReference.js';
  import Callout from '../../../../../components/Callout.svelte';

  let { lines = [] } = $props();

  // uuid -> `{ name, missing }`, filled as each lookup resolves.
  let resolved = $state({});

  $effect(() => {
    const cancels = lines.map(({ uuid }) =>
      resolveMacroName(uuid, (result) => {
        resolved = { ...resolved, [uuid]: result };
      })
    );
    return () => {
      for (const cancel of cancels) cancel();
    };
  });
</script>

{#each lines as line (line.uuid)}
  {@const result = resolved[line.uuid]}
  {#if result?.missing}
    <Callout
      tone="neutral"
      icon="fas fa-code"
      text={line.missing}
      data-iterative-preview-macro-line=""
      data-iterative-preview-macro-missing=""
    />
  {:else if result}
    <Callout
      tone="neutral"
      icon="fas fa-code"
      text={line.ran(result.name)}
      data-iterative-preview-macro-line=""
    />
  {/if}
{/each}
