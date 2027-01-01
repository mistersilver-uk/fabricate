<!-- Svelte 5 runes mode -->
<!--
  The recipe detail's "What you get" section: each result as a full row with its art, name and
  amount, opening the item's details when the recipe holds an entry for it. A choice group is a
  labelled well over its alternatives, and an all-of whose parts open is drawn as those parts.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `outputs` | the result's `items` | `[]` | An empty list draws no section. |
  | `noCheck` | boolean | `false` | Forwarded to the details source. |
  | `nested` | boolean | `false` | True inside a step's card. |
-->
<script>
  import ListRow from '../../../components/ListRow.svelte';
  import Well from '../../../components/Well.svelte';
  import { resolveCraftingArt } from '../../../util/craftingArtResolution.js';
  import { localize } from '../../../util/foundryBridge.js';
  import { detailsOpener, getItemDetailsHost, resultSource } from '../itemDetailsContext.js';
  import AwardPill from './AwardPill.svelte';
  import IoSection from './IoSection.svelte';

  let { outputs = [], nested = false } = $props();

  const host = getItemDetailsHost();
  const amountOf = (item) => item.amountText ?? `×${item.qty ?? 1}`;

  // An All-of whose parts open is drawn as those parts, so each part is its own openable row.
  const openableParts = (item) =>
    item.kind === 'allOf' && (item.parts ?? []).some((part) => host?.has(part.detailsKey));

  function rowProps(item) {
    const open = detailsOpener(host, item.detailsKey, {
      name: item.name,
      state: amountOf(item),
      source: () => resultSource({ choice: false, amount: amountOf(item), noCheck: host?.noCheck }),
    });
    return {
      name: item.name,
      ...resolveCraftingArt(item.img, item.glyph),
      markSize: 30,
      quantity: amountOf(item),
      onOpen: open ? open.open : null,
      ariaLabel: open?.label ?? '',
      openProps: open ? { 'data-details-key': item.detailsKey } : {},
      nameClass: 'crafting-io-output-name',
    };
  }
</script>

{#if outputs.length > 0}
  <IoSection label={localize('FABRICATE.App.Crafting.Io.Output')} {nested} data-io-group="outputs">
    <ul class="crafting-io-outputs">
      {#each outputs as item, index (item.detailsKey || `${item.name}-${index}`)}
        <li data-io-output={item.kind ?? 'component'}>
          {#if item.kind === 'group'}
            <!-- A choice group: who chooses and how many, over its alternatives. -->
            <Well label={item.name}>
              <ul class="crafting-io-outputs is-members">
                {#each item.members as member, memberIndex (member.detailsKey || member.name + memberIndex)}
                  <AwardPill item={member} variant="output" choice />
                {/each}
              </ul>
            </Well>
          {:else if openableParts(item)}
            <ul class="crafting-io-outputs is-members">
              {#each item.parts as part, partIndex (part.detailsKey || part.name + partIndex)}
                <AwardPill item={part} variant="output" />
              {/each}
            </ul>
          {:else}
            <ListRow {...rowProps(item)} />
          {/if}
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
    gap: var(--fab-space-chip);
  }

  .crafting-io-outputs.is-members {
    flex-direction: row;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
  }
</style>
