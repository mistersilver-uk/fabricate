<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of ListRow, Well and Kicker for the crafting detail's results, shared by its results section and its outcome tiers -->
<!--
  One awarded result of a recipe or of an outcome tier, drawn the one way both places share: a full
  row with its art, name and amount, opening the item's details when the recipe holds an entry for
  it.
  A choice group is a labelled `Well` over a row per alternative, and an all-of alternative is one
  nested `AllOfGroup` of its parts, and no deeper.
  A group the player chooses from, when it is the only result, draws its alternatives alone: the
  section heading asks the question, or, inside a tier, a small heading does.
  A group the roll decides keeps its `Well` and its caption.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `item` | a result row | required | `kind` `group` carries `members`, `allOf` carries `parts`. |
  | `tier` | localized tier name | `''` | Names the outcome the row comes from, for its details. |
  | `solo` | boolean | `false` | True when a group the player chooses from is the only result. |
  | `titled` | boolean | `false` | True where the section's own heading does not ask the question, so a sole group draws its name as a small heading. |
-->
<script>
  import Kicker from '../../../components/Kicker.svelte';
  import ListRow from '../../../components/ListRow.svelte';
  import Well from '../../../components/Well.svelte';
  import { resolveCraftingArt } from '../../../util/craftingArtResolution.js';
  import { detailsOpener, getItemDetailsHost, resultSource } from '../itemDetailsContext.js';
  import AllOfGroup from './AllOfGroup.svelte';

  let { item, tier = '', solo = false, titled = false } = $props();

  const host = getItemDetailsHost();
  const isAllOf = (entry) => entry.kind === 'allOf';
  const amountOf = (entry) => entry.amountText ?? `×${entry.qty ?? 1}`;

  function opener(entry, choice) {
    const amount = amountOf(entry);
    return detailsOpener(host, entry.detailsKey, {
      name: entry.name,
      state: amount,
      source: () => resultSource({ tier, choice, amount, noCheck: host?.noCheck }),
    });
  }
</script>

{#snippet row(entry, choice)}
  {@const open = opener(entry, choice)}
  {@const mark = resolveCraftingArt(entry.img, entry.glyph)}
  <div data-award-kind={entry.kind ?? 'component'} data-io-output={entry.kind ?? 'component'}>
    <ListRow
      name={entry.name}
      art={mark.art}
      icon={mark.icon}
      markSize={30}
      quantity={amountOf(entry)}
      onOpen={open?.open ?? null}
      ariaLabel={open?.label ?? ''}
      openProps={{ 'data-details-key': open ? entry.detailsKey : undefined }}
      nameClass="crafting-io-output-name"
    />
  </div>
{/snippet}

{#snippet allOf(entry, choice)}
  <AllOfGroup label={entry.name} data-award-kind="allOf" data-io-output="allOf">
    <ul class="crafting-result-rows">
      {#each entry.parts as part, index (part.detailsKey || `${part.name}-${index}`)}
        <li>{@render row(part, choice)}</li>
      {/each}
    </ul>
  </AllOfGroup>
{/snippet}

{#snippet members()}
  <ul class="crafting-result-rows is-grid" class:is-one={item.members.some(isAllOf)}>
    {#each item.members as member, index (member.detailsKey || `${member.name}-${index}`)}
      <li>
        {#if isAllOf(member)}
          {@render allOf(member, true)}
        {:else}
          {@render row(member, true)}
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

{#if item.kind === 'group'}
  <div class="crafting-result-group" data-award-kind="group" data-io-output="group">
    {#if solo}
      {#if titled}<Kicker data-result-heading="">{item.name}</Kicker>{/if}
      {@render members()}
    {:else}
      <Well label={item.name}>
        {@render members()}
      </Well>
    {/if}
  </div>
{:else if item.kind === 'allOf'}
  {@render allOf(item, false)}
{:else}
  {@render row(item, false)}
{/if}

<style>
  .crafting-result-rows {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  /* Alternatives sit in columns, and one column once an All-of among them needs the width. */
  .crafting-result-rows.is-grid:not(.is-one) {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    align-content: start;
  }

  .crafting-result-group {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }
</style>
