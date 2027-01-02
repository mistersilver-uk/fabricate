<!-- Svelte 5 runes mode -->
<!--
  The recipe detail's "What you get" section: each result as a full row with its art, name and
  amount, opening the item's details when the recipe holds an entry for it.
  A choice group is a labelled well over its alternatives.
  A group the player chooses from that is the only result asks its question in the heading, and
  draws its alternatives with no well of its own.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `outputs` | the result's `items` | `[]` | An empty list draws no section. |
  | `nested` | boolean | `false` | True inside a step's card. |
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import IoSection from './IoSection.svelte';
  import ResultItem from './ResultItem.svelte';

  let { outputs = [], nested = false } = $props();

  const sole = $derived(
    outputs.length === 1 && outputs[0].kind === 'group' && outputs[0].chooser === 'playerChooses'
      ? outputs[0]
      : null
  );
  const label = $derived(
    sole?.strategy === 'upTo'
      ? localize('FABRICATE.App.Crafting.Io.OutputChooseUpTo', { count: sole.count })
      : localize(
          sole ? 'FABRICATE.App.Crafting.Io.OutputChooseOne' : 'FABRICATE.App.Crafting.Io.Output'
        )
  );
</script>

{#if outputs.length > 0}
  <IoSection {label} {nested} group="outputs">
    <ul class="crafting-io-outputs">
      {#each outputs as item, index (item.detailsKey || `${item.name}-${index}`)}
        <li>
          <ResultItem {item} solo={item === sole} />
        </li>
      {/each}
    </ul>
  </IoSection>
{/if}

<style>
  .crafting-io-outputs {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }
</style>
