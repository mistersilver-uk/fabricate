<!-- Svelte 5 runes mode -->
<script>
  import { gc } from '../../gc/gc.js';
  import { asGroupRun, journalView } from '../../gc/groupViews.js';
  import GcDetail from '../../gc/GcDetail.svelte';
  import GcListSection from '../../gc/GcListSection.svelte';

  import { localize, subscribeSceneChange, subscribeWorldTime } from '../../util/foundryBridge.js';
  import SearchField from '../../components/SearchField.svelte';
  import Notice from '../../components/Notice.svelte';
  import SegmentedControl from '../../components/SegmentedControl.svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import { RUN_KINDS } from '../../util/journalRunKinds.js';
  import PlayerViewState from '../PlayerViewState.svelte';
  import ActiveRunsList from './ActiveRunsList.svelte';
  import HistoryList from './HistoryList.svelte';
  import JournalKindFilter from './JournalKindFilter.svelte';
  import RunDetail from './RunDetail.svelte';

  let { services = null } = $props();
  const journal = $derived(services?.journal ?? null);
  const loading = $derived(journal?.loading === true);
  const error = $derived(journal?.error === true);
  const hasActor = $derived(Boolean(journal?.listing?.selectedActorId));
  const now = $derived(Number(journal?.worldTime ?? 0));
  const activeRuns = $derived(
    Array.isArray(journal?.activePageItems)
      ? journal.activePageItems
      : Array.isArray(journal?.activeRuns)
        ? journal.activeRuns
        : []
  );
  const historyRuns = $derived(
    Array.isArray(journal?.historyPageItems) ? journal.historyPageItems : []
  );
  const selectedRun = $derived(journal?.selectedRun ?? null);
  const selectedRunKey = $derived(
    String(
      selectedRun?.key || journal?.selectedRunKey || selectedRun?.id || journal?.selectedRunId || ''
    )
  );
  const counts = $derived(
    journal?.activeCounts ?? {
      all: journal?.activeCount ?? activeRuns.length,
      ready: 0,
      inProgress: 0,
      paused: 0,
    }
  );

  // The store holds the shown kind set and owns the union; the filter only flips one kind.
  const shownKinds = $derived(Array.isArray(journal?.kindFilter) ? journal.kindFilter : RUN_KINDS);
  const kindFiltered = $derived(RUN_KINDS.some((kind) => !shownKinds.includes(kind)));
  const listedRuns = $derived([
    ...(journal?.listing?.activeRuns ?? []),
    ...(journal?.listing?.history ?? []),
  ]);
  const statusOptions = $derived([
    {
      value: 'all',
      label: localize('FABRICATE.App.Journal.Filters.Status.All'),
      badge: (counts.all ?? 0) + (group?.mine?.length ?? 0),
    },
    {
      value: 'ready',
      label: localize('FABRICATE.App.Journal.Filters.Status.Ready'),
      badge: counts.ready ?? 0,
    },
    {
      value: 'inProgress',
      label: localize('FABRICATE.App.Journal.Filters.Status.InProgress'),
      badge: (counts.inProgress ?? 0) + (group?.mine?.length ?? 0),
    },
    {
      value: 'paused',
      label: localize('FABRICATE.App.Journal.Filters.Status.Paused'),
      badge: counts.paused ?? 0,
    },
  ]);

  const viewStates = $derived([
    {
      when: loading,
      kind: 'loading',
      hook: 'data-journal-state',
      value: 'loading',
      icon: 'fas fa-spinner fa-spin',
      message: localize('FABRICATE.App.Journal.Loading'),
    },
    {
      when: !hasActor,
      kind: 'empty',
      hook: 'data-journal-state',
      value: 'empty',
      icon: 'fas fa-book-open',
      message: localize('FABRICATE.App.Journal.Empty.NoActor'),
    },
  ]);

  // A group check still open is not a run yet, so it has its own selection beside the Journal's.
  const group = $derived(journalView(journal));
  const pickRun = (run) => {
    gc.sel = 'run';
    journal?.select?.(run);
  };

  $effect(() => {
    void services?.actorBar?.selectedActorId;
    journal?.load?.();
  });
  $effect(() => subscribeSceneChange(() => journal?.load?.(true)));
  $effect(() =>
    subscribeWorldTime(() => {
      journal?.load?.(true);
      journal?.tickWorldTime?.();
    })
  );
</script>

{#if error}
  <div class="journal-error-state" data-journal-state="error">
    <Notice
      tone="danger"
      title={localize('FABRICATE.App.Journal.Error')}
      action={{ label: localize('FABRICATE.App.Journal.Retry'), onClick: () => journal?.load?.() }}
    />
  </div>
{:else}
  <PlayerViewState branches={viewStates}>
    <div class="journal-view-container" data-journal-state="populated">
      <div class="journal-view-grid">
        <aside class="journal-browse" aria-label={localize('FABRICATE.App.Journal.Browse.Label')}>
          <div class="journal-browse-controls">
            <div class="journal-search-field">
              <SearchField
                class="journal-search-control"
                value={journal?.search ?? ''}
                onChange={(value) => journal?.setSearch?.(value)}
                placeholder={localize('FABRICATE.App.Journal.Filters.SearchPlaceholder')}
                ariaLabel={localize('FABRICATE.App.Journal.Filters.SearchLabel')}
                data-journal-search="true"
              />
            </div>
            <JournalKindFilter
              {shownKinds}
              runs={listedRuns}
              onToggle={(kind) => journal?.toggleKind?.(kind)}
            />
            <SegmentedControl
              options={statusOptions}
              value={journal?.activeStatusFilter ?? 'all'}
              onChange={(value) => journal?.setActiveStatusFilter?.(value)}
              groupName="journal-active-status"
              ariaLabel={localize('FABRICATE.App.Journal.Filters.Status.Label')}
              data-journal-status-filter
              fill
            />
          </div>

          {#if group?.wanted}<div class="gc-wanted"><GcListSection s={group.wanted} /></div>{/if}
          <div class="journal-browse-lists">
            <ActiveRunsList
              group={group?.mine}
              runs={activeRuns}
              filtered={Boolean(journal?.search?.trim()) ||
                kindFiltered ||
                (journal?.activeStatusFilter ?? 'all') !== 'all'}
              totalCount={journal?.activeCount ?? activeRuns.length}
              selectedRunKey={group?.sel ? '' : selectedRunKey}
              onSelect={pickRun}
              {now}
              {services}
              sort={journal?.activeSort ?? 'soonestReady'}
              onSortChange={(value) => journal?.setActiveSort?.(value)}
              pageIndex={journal?.activePage ?? 0}
              pageSize={journal?.activePageSize ?? 4}
              pageSizeOptions={journal?.pageSizes ?? [4, 6, 12, 25]}
              onPageChange={(value) => journal?.setActivePage?.(value)}
              onPageSizeChange={(value) => journal?.setActivePageSize?.(value)}
            />
            <HistoryList
              group={group?.done}
              runs={historyRuns}
              filtered={Boolean(journal?.search?.trim()) || kindFiltered}
              totalCount={journal?.historyCount ?? historyRuns.length}
              pageIndex={journal?.historyPage ?? 0}
              pageSize={journal?.historyPageSize ?? 4}
              pageSizeOptions={journal?.historyPageSizes ?? journal?.pageSizes ?? [4, 6, 12, 25]}
              onPageChange={(value) => journal?.setHistoryPage?.(value)}
              onPageSizeChange={(value) => journal?.setHistoryPageSize?.(value)}
              {selectedRunKey}
              onSelect={pickRun}
              onDismiss={(run) => journal?.dismiss?.(run)}
              sort={journal?.historySort ?? 'newest'}
              onSortChange={(value) => journal?.setHistorySort?.(value)}
              {now}
              secondsPerDay={services?.getWorldTimeComponents?.(now)?.secondsPerDay ?? 86400}
            />
          </div>
        </aside>

        <main class="journal-detail-pane">
          {#if group?.detail}<GcDetail d={group.detail} />
          {:else if selectedRun}
            <RunDetail run={asGroupRun(selectedRun)} {journal} {now} {services} />
          {:else}
            <EmptyState
              icon="fas fa-book-open"
              title={localize('FABRICATE.App.Journal.Empty.Detail')}
              data-journal-empty="detail"
            />
          {/if}
        </main>
      </div>
    </div>
  </PlayerViewState>
{/if}

<style>
  .gc-wanted { border-bottom: 1px solid var(--fab-border); }
  .journal-view-container {
    container: fabricate-journal / inline-size;
    height: 100%;
    min-height: 0;
    background: var(--fab-surface);
  }

  .journal-error-state {
    display: grid;
    height: 100%;
    padding: var(--fab-space-4);
    place-items: center;
    background: var(--fab-surface);
  }
  .journal-view-grid {
    display: grid;
    grid-template-columns: 336px minmax(0, 1fr);
    height: 100%;
    min-height: 0;
  }
  .journal-browse {
    display: flex;
    min-width: 0;
    min-height: 0;
    flex-direction: column;
    gap: var(--fab-space-2);
    padding: var(--fab-space-3) 0 0;
    border-right: 1px solid var(--fab-border);
    background: var(--fab-bg-1);
  }
  /* The column has no inline padding, so each list's pager can span it; its contents keep the
     inset themselves, and each section hands its own to its pager through `--fab-section-inset`. */
  .journal-browse-controls {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--fab-space-2);
    margin: 0 var(--fab-space-2);
  }
  .journal-search-field {
    display: grid;
    min-width: 0;
  }
  .journal-search-field > :global(.journal-search-control) {
    min-width: 0;
  }
  .journal-browse-lists {
    display: grid;
    /* Four 44px rows, row gaps, header, pager and separator remain allocated on every page. The
       pager is 47px: a rule, the 30px page-size track, and the section inset above and below. */
    grid-template-rows: minmax(0, 1fr) 284px;
    min-height: 0;
    flex: 1 1 auto;
    gap: 0;
  }
  .journal-browse-lists > :global(.journal-list-section) {
    --fab-section-inset: var(--fab-space-2);
  }
  .journal-browse-lists :global(:is(.journal-list-header, .journal-list-body)) {
    padding-inline: var(--fab-section-inset);
  }
  .journal-browse-lists > :global([data-journal-list='finished']) {
    padding-top: var(--fab-space-2);
    border-top: 1px solid var(--fab-border);
  }
  .journal-detail-pane {
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
    background: var(--fab-surface);
  }
  .journal-detail-pane > :global(.manager-empty) {
    min-height: 100%;
  }

  @container fabricate-journal (max-width: 960px) {
    .journal-view-grid {
      grid-template-columns: 1fr;
      height: auto;
    }
    .journal-browse {
      display: contents;
    }
    .journal-browse-controls {
      margin: var(--fab-space-3) var(--fab-space-3) 0;
    }
    /* Keeps the status filter's stacked 12px step from the kind filter. */
    .journal-browse-controls > :global([data-journal-status-filter]) {
      margin-top: var(--fab-space-1);
    }
    .journal-browse-lists {
      display: contents;
    }
    .journal-browse-lists > :global(.journal-list-section) {
      box-sizing: border-box;
      height: 360px;
      min-height: 360px;
      padding: var(--fab-space-3) 0 0;
      --fab-section-inset: var(--fab-space-3);
    }
    .journal-detail-pane {
      min-height: 220px;
      border-top: 1px solid var(--fab-border);
      overflow: visible;
    }
  }
</style>
