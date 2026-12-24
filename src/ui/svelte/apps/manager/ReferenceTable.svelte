<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the DataTable, Chip and IconButton members that the import report and the Publish modal share, rather than a vocabulary member -->
<!--
  The manager's References table: each reported reference as an Issue chip, the Item that holds it
  over a muted context line, and the reference itself in mono text that wraps anywhere, with a copy
  action when `copy` is given. A row whose reference is a sentence (`sentence: true`) draws it as
  the table's own text, wrapped between words, with no copy action. The import report and the
  Publish modal both list references here.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `rows` | `{ key, kindLabel, kindTone, owner, context, reference, sentence?, data? }[]` | `[]` | already localized; `key` unique; `data` spreads on the row |
  | `heading` / `count` / `hint` | strings or a number | `''` / `null` / `''` | the caption |
  | `copy(text)` | function or `null` | `null` | copies a reference; `null` draws no copy action |
  | `rowTone(row)` | function | none | the row's `DataTable` tone |
  | `page` / `perPage` | bindable numbers | `0` / `8` | the page shown and its size, of 8, 16 or 32; a size change returns to the first page |

  Invariants: each row carries `data-reference-row`, its reference `data-reference-ref` and its
  copy action `data-reference-copy`. The rest spread lands on the table's root.
-->
<script>
  import Chip from '../../components/Chip.svelte';
  import DataTable from '../../components/DataTable.svelte';
  import { withRowData } from '../../util/dataTableCells.js';
  import IconButton from '../../components/IconButton.svelte';
  import { localize } from '../../util/foundryBridge.js';

  const PAGE_SIZES = [8, 16, 32];

  let {
    rows = [],
    heading = '',
    count = null,
    hint = '',
    copy = null,
    rowTone = undefined,
    page = $bindable(0),
    perPage = $bindable(PAGE_SIZES[0]),
    ...rest
  } = $props();

  const columns = [
    {
      key: 'issue',
      label: localize('FABRICATE.Admin.Manager.Reference.Column.Issue'),
      width: '30%',
    },
    {
      key: 'item',
      label: localize('FABRICATE.Admin.Manager.Reference.Column.Item'),
      rowHeader: true,
    },
    {
      key: 'reference',
      label: localize('FABRICATE.Admin.Manager.Reference.Column.Reference'),
      width: '38%',
    },
  ];
  const paginationLabels = {
    ariaLabel: localize('FABRICATE.Admin.Manager.Reference.Pagination'),
    navLabel: localize('FABRICATE.Admin.Manager.Reference.PageNavigation'),
    perPageAriaLabel: localize('FABRICATE.Admin.Manager.Reference.PerPage'),
  };
  const lastPage = $derived(Math.max(0, Math.ceil(rows.length / perPage) - 1));
  const shown = $derived(Math.min(page, lastPage));
  const pageRows = $derived(rows.slice(shown * perPage, (shown + 1) * perPage));
</script>

{#snippet cell(row, column)}
  {#if column.key === 'issue'}
    <Chip tone={row.kindTone ?? ''} density="row" data-reference-kind>{row.kindLabel}</Chip>
  {:else if column.key === 'item'}
    <span class="manager-reference-owner">{row.owner}</span>
    {#if row.context}<span class="manager-reference-context">{row.context}</span>{/if}
  {:else}
    <span class="manager-reference-value">
      <span class="manager-reference-ref" class:is-sentence={row.sentence} data-reference-ref>
        {row.reference}
      </span>
      {#if copy && !row.sentence}
        <IconButton
          role="ghost"
          size="24"
          icon="fas fa-copy"
          ariaLabel={localize('FABRICATE.Admin.Manager.Reference.Copy', {
            reference: row.reference,
          })}
          data-reference-copy=""
          onclick={() => copy(row.reference)}
        />
      {/if}
    </span>
  {/if}
{/snippet}

<!-- ratchet-exempt(design-system): the rest spread carries only the caller's root hooks, a data-* marker, role, tabindex and aria-label, onto the DataTable root -->
<DataTable
  {columns}
  rows={withRowData(pageRows, () => ({ 'data-reference-row': '' }))}
  rowKey={(row) => row.key}
  {heading}
  count={count ?? rows.length}
  total={rows.length}
  {hint}
  {cell}
  {rowTone}
  page={shown}
  {perPage}
  perPageOptions={PAGE_SIZES}
  {paginationLabels}
  onPageChange={(next) => (page = next)}
  onPerPageChange={(size) => {
    perPage = size;
    page = 0;
  }}
  {...rest}
/>

<style>
  .manager-reference-owner,
  .manager-reference-context {
    display: block;
    overflow-wrap: anywhere;
  }

  .manager-reference-context {
    color: var(--fab-text-muted);
    font-size: 11px;
    font-weight: 400;
  }

  .manager-reference-value {
    display: flex;
    align-items: flex-start;
    gap: var(--fab-space-1);
    min-width: 0;
  }

  .manager-reference-ref {
    flex: 1 1 auto;
    min-width: 0;
    font-family: var(--fab-font-mono);
    font-size: 11px;
    overflow-wrap: anywhere;
    word-break: break-all;
  }

  .manager-reference-ref.is-sentence {
    font: inherit;
    overflow-wrap: break-word;
    word-break: normal;
  }
</style>
