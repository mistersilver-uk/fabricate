<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the DataTable and Chip members, shared by the live workpiece and its closed record rather than offered as a vocabulary member -->
<!-- The live step's Iterative Attempts, newest first, five a page: each one's
     session, action, circumstance, check, what it paid and changed, then what every session changed.
     The page returns to the first on a new session or a change of run or step; a compacted log says
     how many are not listed. -->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import { attemptCheckKind } from '../../../../presenters/iterative/attemptCheckKind.js';
  import Chip from '../../../components/Chip.svelte';
  import DataTable from '../../../components/DataTable.svelte';
  import { withRowData } from '../../../util/dataTableCells.js';

  const K = Object.freeze({
    heading: 'FABRICATE.App.Journal.Iterative.Attempts.Heading',
    number: 'FABRICATE.App.Journal.Iterative.Attempts.Number',
    action: 'FABRICATE.App.Journal.Iterative.Attempts.Action',
    check: 'FABRICATE.App.Journal.Iterative.Attempts.CheckColumn',
    paid: 'FABRICATE.App.Journal.Iterative.Attempts.Paid',
    changed: 'FABRICATE.App.Journal.Iterative.Attempts.Changed',
    free: 'FABRICATE.App.Journal.Iterative.Attempts.Free',
    other: 'FABRICATE.App.Journal.Iterative.Attempts.OtherWindow',
    empty: 'FABRICATE.App.Journal.Iterative.Attempts.Empty',
    earlierOne: 'FABRICATE.App.Journal.Iterative.Attempts.EarlierOne',
    earlierMany: 'FABRICATE.App.Journal.Iterative.Attempts.EarlierMany',
    circumstance: 'FABRICATE.App.Journal.Iterative.Attempts.Circumstance',
    circumstanceOther: 'FABRICATE.App.Journal.Iterative.Attempts.CircumstanceOtherWindow',
  });
  const PAGE_SIZES = [5, 10, 15];

  /**
   * `scope` names the run and step the rows belong to; `isOtherWindow(row)` marks a foreign one.
   * `empty` replaces the Workpiece view's own words, as the recipe Preview's does.
   */
  let {
    attempts = [],
    compacted = 0,
    scope = '',
    isOtherWindow = () => false,
    empty = '',
  } = $props();

  let perPage = $state(PAGE_SIZES[0]);
  let paged = $state({ scope: '', newest: null, page: 0 });

  const newest = $derived(attempts[0]?.attempt ?? null);
  const page = $derived(paged.scope === scope && paged.newest === newest ? paged.page : 0);
  const rows = $derived(attempts.slice(page * perPage, (page + 1) * perPage));
  const columns = $derived([
    { key: 'session', label: localize(K.number), mono: true, width: '44px' },
    { key: 'action', label: localize(K.action), rowHeader: true },
    { key: 'check', label: localize(K.check) },
    { key: 'paid', label: localize(K.paid), mono: true },
    { key: 'changed', label: localize(K.changed), mono: true },
  ]);

  /** The row's action, marked when another window took it. */
  function actionText(row) {
    return isOtherWindow(row) ? localize(K.other, { action: row.action }) : row.action;
  }

  function turnTo(next) {
    paged = { scope, newest, page: next };
  }
</script>

{#snippet cell(row, column)}
  {#if column.key === 'session'}{row.sessionNumber ?? localize(K.free)}
  {:else if column.key === 'action'}{#if row.circumstance}<span
        data-iterative-session-circumstance={row.circumstance.id}
        >{localize(isOtherWindow(row) ? K.circumstanceOther : K.circumstance, {
          action: row.action,
          circumstance: row.circumstance.label,
        })}</span
      >{:else}{actionText(row)}{/if}
  {:else if column.key === 'check'}<Chip
      density="row"
      mono
      tone={row.check?.tone ?? ''}
      data-iterative-session-check={attemptCheckKind(row.check)}>{row.check?.text ?? ''}</Chip
    >
  {:else if column.key === 'paid'}{row.paidText}
  {:else}{row.changedText}{/if}
{/snippet}

{#snippet earlier()}
  <span class="workpiece-attempts-earlier"
    >{localize(compacted === 1 ? K.earlierOne : K.earlierMany, { n: compacted })}</span
  >
{/snippet}

<DataTable
  {columns}
  rows={withRowData(rows, (row) => ({
    'data-iterative-session-then': row.everySessionChips?.length ? '' : undefined,
    'data-iterative-session-other-window': isOtherWindow(row) ? '' : undefined,
  }))}
  rowKey={(row) => row.attempt}
  heading={localize(K.heading)}
  count={attempts.length}
  {cell}
  {page}
  {perPage}
  perPageOptions={PAGE_SIZES}
  pagerDensity="compact"
  onPageChange={turnTo}
  onPerPageChange={(size) => {
    perPage = size;
    turnTo(0);
  }}
  empty={{ icon: 'fas fa-list-check', hint: empty || localize(K.empty) }}
  footer={compacted > 0 ? earlier : undefined}
  data-iterative-sessions=""
  data-iterative-rows={attempts.length}
/>

<style>
  .workpiece-attempts-earlier {
    font-size: 10.5px;
    color: var(--fab-text-muted);
  }
</style>
