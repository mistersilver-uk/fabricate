<!-- Svelte 5 runes mode -->
<!--
  Post-import reference report. It uses the same `Modal` chrome the
  folder-mapping step uses, which is the other dialog in the very same import flow —
  one implementation of "manager modal dialog", not two technologies side by side.

  This component is a pure PRESENTER. Everything it renders comes pre-assembled and
  pre-localized from `buildImportReportContent` (`src/ui/presenters/importReportContent.js`);
  it holds no import knowledge and performs no lookups, which keeps report assembly
  unit-testable without a Foundry runtime and keeps the rendering testable without an
  importer.

  Every reported reference is one row of the shared `ReferenceTable`: its kind as the Issue, its
  owner over the owner's type as the Item, and the raw reference value, with `copy` as its copy
  action. Each row keeps its kind as `data-import-report-group`. A change the import made that
  needs no attention, a converted gathering task, is listed in a second table under it.
-->
<script>
  import EmptyState from '../../components/EmptyState.svelte';
  import Button from '../../components/Button.svelte';
  import Modal from '../../components/Modal.svelte';
  import ReferenceTable from './ReferenceTable.svelte';
  import { localize } from '../../util/foundryBridge.js';

  let {
    open = false,
    // The `buildImportReportContent` output; see that module for the shape.
    content = null,
    onClose = () => {},
    // Copies one reference value; `null` draws no copy action.
    copy = null,
  } = $props();

  function text(key, fallback) {
    if (!key) return fallback ?? '';
    const translated = localize(key);
    return translated && translated !== key ? translated : (fallback ?? key);
  }

  const groups = $derived(Array.isArray(content?.groups) ? content.groups : []);
  const changedGroups = $derived(
    Array.isArray(content?.changedGroups) ? content.changedGroups : []
  );
  const hasReported = $derived(content?.hasReported === true);
  const handledCount = $derived(Number(content?.handledCount) || 0);

  // The owner's name over its type; an unnamed owner, a drop row or an anonymous definition, is
  // named by its type alone.
  const tableRows = (list, kindTone) =>
    list.flatMap((group) =>
      (group.rows ?? []).map((row, index) => ({
        key: `${group.kind}-${index}`,
        kindLabel: group.issueLabel ?? group.kindLabel,
        kindTone,
        owner: row.ownerName || row.ownerTypeLabel || '',
        context: row.ownerName ? row.ownerTypeLabel || '' : '',
        reference: row.referenceValue,
        sentence: row.sentence === true,
        data: { 'data-import-report-group': group.kind },
      }))
    );
  const rows = $derived(tableRows(groups, 'warning'));
  const changedRows = $derived(tableRows(changedGroups, 'info'));
</script>

<Modal
  {open}
  title={content?.title || text('FABRICATE.Admin.ImportReport.Title', 'Import report')}
  subtitle={content?.headline || ''}
  closeLabel={text('FABRICATE.Admin.ImportReport.Close', 'Close')}
  width="620px"
  dialogProps={{ 'data-import-report': '' }}
  trapFocus
  {onClose}
>
  {#snippet body()}
    {#if hasReported || changedRows.length > 0}
      <div class="manager-import-report-list">
        {#if hasReported}
          <ReferenceTable
            {rows}
            heading={text('FABRICATE.Admin.ImportReport.TableHeading', 'References')}
            count={rows.length}
            {copy}
            data-import-report-references
          />
        {/if}
        {#if changedRows.length > 0}
          <ReferenceTable
            rows={changedRows}
            heading={content?.changedHeading || ''}
            count={changedRows.length}
            {copy}
            data-import-report-changed
          />
        {/if}
      </div>
    {:else}
      <EmptyState
        compact
        icon="fas fa-circle-check"
        title={text('FABRICATE.Admin.ImportReport.EmptyStateTitle', 'Nothing needs attention')}
        hint={content?.emptyStateLabel || ''}
        data-import-report-empty
      />
    {/if}

    {#if handledCount > 0}
      <p class="manager-muted manager-import-report-handled" data-import-report-handled>
        {content?.handledLine || ''}
      </p>
    {/if}
  {/snippet}

  {#snippet footer()}
    <Button role="primary" data-import-report-close onclick={() => onClose()}>
      {text('FABRICATE.Admin.ImportReport.Close', 'Close')}
    </Button>
  {/snippet}
</Modal>

<style>
  .manager-import-report-list {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    overflow-y: auto;
    min-height: 0;
    flex: 1;
  }

  .manager-import-report-handled {
    margin: 0;
  }
</style>
