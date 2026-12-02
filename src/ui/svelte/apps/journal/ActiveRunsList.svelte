<!-- Svelte 5 runes mode -->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import Pagination from '../../components/Pagination.svelte';
  import JournalListShell from './JournalListShell.svelte';
  import RunCard from './RunCard.svelte';
  import SessionSupplyStatus from './iterative/SessionSupplyStatus.svelte';
  import { supplyRows } from '../../../presenters/iterative/iterativeSupply.js';

  let {
    runs = [],
    totalCount = 0,
    filtered = false,
    selectedRunKey = '',
    onSelect = null,
    now = 0,
    services = null,
    supplyRuns = [],
    sort = 'soonestReady',
    onSortChange = null,
    pageIndex = 0,
    pageSize = 4,
    pageSizeOptions = [4, 6, 12, 25],
    onPageChange = null,
    onPageSizeChange = null,
  } = $props();

  const sortOptions = $derived([
    {
      value: 'soonestReady',
      label: localize('FABRICATE.App.Journal.ActiveRuns.Sort.SoonestReady'),
    },
    { value: 'newest', label: localize('FABRICATE.App.Journal.ActiveRuns.Sort.Newest') },
  ]);
  const keyOf = (run) => String(run?.key ?? run?.id ?? '');
  // The pool chip states the character's supply from the whole active list, whatever the page or
  // filter, so it leads the shell and survives an empty filtered body.
  const supply = $derived(supplyRows(supplyRuns, now, localize));
</script>

<JournalListShell
  titleId="journal-active-runs-title"
  kind="active"
  listName="active"
  title={localize('FABRICATE.App.Journal.ActiveRuns.Title')}
  count={localize('FABRICATE.App.Journal.ActiveRuns.Count', { count: totalCount })}
  sortLabel={localize('FABRICATE.App.Journal.ActiveRuns.Sort.Label')}
  sortValue={sort}
  {sortOptions}
  {onSortChange}
  isEmpty={totalCount === 0}
  emptyIcon="fa-hourglass-start"
  emptyText={localize(
    filtered ? 'FABRICATE.App.Journal.Empty.MatchingActive' : 'FABRICATE.App.Journal.Empty.Active'
  )}
>
  <div class="journal-run-list" role="list">
    {#each runs as run (keyOf(run))}
      <div role="listitem">
        <RunCard {run} {now} {services} selected={keyOf(run) === selectedRunKey} {onSelect} />
      </div>
    {/each}
  </div>
  {#snippet lead()}
    {#if supply.length > 0}<SessionSupplyStatus rows={supply} />{/if}
  {/snippet}
  {#snippet footer()}
    <Pagination
      {totalCount}
      {pageSize}
      {pageIndex}
      {pageSizeOptions}
      persistent
      density="compact"
      edge
      ariaLabel={localize('FABRICATE.App.Journal.ActiveRuns.Title')}
      navLabel={localize('FABRICATE.App.Journal.ActiveRuns.Title')}
      onPageChange={(index) => onPageChange?.(index)}
      onPageSizeChange={(size) => onPageSizeChange?.(size)}
    />
  {/snippet}
</JournalListShell>

<style>
  .journal-run-list {
    display: grid;
    min-width: 0;
    gap: var(--fab-space-1);
  }
  .journal-run-list > div {
    min-width: 0;
  }
</style>
