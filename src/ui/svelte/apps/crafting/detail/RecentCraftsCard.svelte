<!-- Svelte 5 runes mode -->
<!--
  The recipe detail's last card: the last few times this character finished the recipe, newest
  first, with a link to the Journal's full history for it. A recipe never crafted says so and
  offers no link.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `recentCrafts` | hydrated `recentCrafts` | `[]` | One row per finished craft. |
  | `recipeName` | string | `''` | Names the list for assistive tech. |
  | `worldClock` | `{ now, secondsPerDay }` | `null` | The clock the rows' times are counted from. |
  | `onOpenJournal` | `() => void` | `null` | Opens the Journal at this recipe's history. |
-->
<script>
  import Button from '../../../components/Button.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import KickerHeading from '../../../components/KickerHeading.svelte';
  import LogList from '../../../components/LogList.svelte';
  import { localize } from '../../../util/foundryBridge.js';
  import { recentCraftRows } from './recentCraftRows.js';

  let { recentCrafts = [], recipeName = '', worldClock = null, onOpenJournal = null } = $props();

  const title = localize('FABRICATE.App.Crafting.Detail.Recent.Title');
  const rows = $derived(
    recentCraftRows(recentCrafts, {
      localize,
      now: worldClock?.now ?? null,
      secondsPerDay: worldClock?.secondsPerDay ?? 86400,
    })
  );
</script>

<InspectorCard ariaLabel={title} data-recipe-section="recent-crafts">
  <div class="crafting-recent">
    <div class="crafting-recent-head">
      <KickerHeading label={title} />
      {#if rows.length > 0}
        <Button
          role="ghost"
          size="24"
          icon="fas fa-book-open"
          data-recent-crafts-journal=""
          onclick={() => onOpenJournal?.()}
          >{localize('FABRICATE.App.Crafting.Detail.Recent.FullHistory')}</Button
        >
      {/if}
    </div>
    {#if rows.length > 0}
      <LogList
        layout="divided"
        entries={rows}
        ariaLabel={localize('FABRICATE.App.Crafting.Detail.Recent.ListLabel', {
          name: recipeName,
        })}
        data-recent-crafts-list=""
      />
    {:else}
      <p class="crafting-recent-empty" data-recent-crafts-empty="">
        {localize('FABRICATE.App.Crafting.Detail.Recent.Empty')}
      </p>
    {/if}
  </div>
</InspectorCard>

<style>
  .crafting-recent {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  .crafting-recent-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
  }

  .crafting-recent-empty {
    margin: 0;
    color: var(--fab-text-muted);
    font-size: 12px;
  }
</style>
