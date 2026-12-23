<!-- Svelte 5 runes mode -->
<!--
  Publish as module: choose crafting systems, set each Export Version and the module details, read
  what the build will package or report, and download the module ZIP. Mounted only while open, so
  every open starts from the Publication Record's prefill.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `environment` | `{ gameSystem: { id, title }, worldTitle, installedPackageIds }` | — | the publish controller's environment |
  | `systems` | `{ id, name }[]` | `[]` | every system of the world, in table order |
  | `records` | Publication Records | `{}` | normalized, keyed by module id |
  | `onPlan(request)` | async function | — | answers `{ summary, versions }`; never writes |
  | `onPublish(request)` | async function | — | answers `{ ok, summary, filename }`, or `{ ok: false, downloaded: true, stage }` when a write after the download failed; throws on a build failure |
  | `onClose()` | function | — | closes with no question asked |
  | `confirmDiscard()` | async function | — | `true` to dismiss with edits |
  | `notify(message)` | function | — | the success notification |
  | `copy(text)` | function or `null` | `null` | the References table's copy action |
  | `planDelay` | milliseconds | `250` | the pause after an edit before it is planned |

  Invariants:
  - Download runs only when `downloadBlock` answers null; otherwise it is `unavailable`, and the
    footer status states that reason, or is empty while the blocked Notice, which Download is then
    described by, stands. At most one Notice stands, outside the scroll region.
  - The systems table opens on the page holding the first selected system, so the initial focus
    target is mounted; the selection holds across its pages.
  - An unticked project URL publishes none; its typed value is kept for the session.
  - An untouched Export Version takes the plan's suggestion; a typed one is kept.
  - Only the selection, the module id, the typed Export Versions and Check again re-plan; the
    summary's live headline changes only when a plan settles.
  - Editing the id re-prefills from another Publication Record entry only when the edit is
    committed (`change`), never per keystroke.
-->
<script>
  import { tick, untrack } from 'svelte';

  import Button from '../../components/Button.svelte';
  import DataTable from '../../components/DataTable.svelte';
  import { withRowData } from '../../util/dataTableCells.js';
  import InfoStrip from '../../components/InfoStrip.svelte';
  import Modal from '../../components/Modal.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { moduleZipFilename } from '../../../../publishing/moduleZipFilename.js';
  import {
    PAGE_SIZES,
    PUBLISH_KEY,
    countKey,
    downloadBlock,
    fieldsForModuleId,
    footerStatus,
    initialModuleFields,
    initialSelection,
    mergePlannedRows,
    moduleFieldErrors,
    pageOf,
    publishedUrl,
    splitAtSlot,
    summaryHeadline,
    systemColumns,
    systemRows,
    warningCount,
  } from '../../../model/publishModuleModel.js';

  import PublishModuleDetails from './PublishModuleDetails.svelte';
  import PublishModuleGuidance from './PublishModuleGuidance.svelte';
  import PublishModuleNotice from './PublishModuleNotice.svelte';
  import PublishModuleSummary from './PublishModuleSummary.svelte';
  import PublishModuleSystemCell from './PublishModuleSystemCell.svelte';

  let {
    environment,
    systems = [],
    records = {},
    onPlan,
    onPublish,
    onClose,
    confirmDiscard,
    notify = () => {},
    copy = null,
    planDelay = 250,
  } = $props();

  const t = (suffix, data) => localize(`${PUBLISH_KEY}.${suffix}`, data);
  const uid = $props.id();

  let fields = $state(untrack(() => initialModuleFields(records, environment?.worldTitle)));
  let urlEnabled = $state(untrack(() => fields.url !== ''));
  let selected = $state(untrack(() => initialSelection(systems, records)));
  const hasEntry = untrack(() => Object.keys(records ?? {}).length > 0);
  const firstSelected = untrack(() => systems.find(({ id }) => selected.includes(id))?.id ?? '');
  let systemsPerPage = $state(PAGE_SIZES[0]);
  let systemsPage = $state(
    untrack(() =>
      pageOf(
        systems.map(({ id }) => id),
        firstSelected,
        PAGE_SIZES[0]
      )
    )
  );
  let referencePage = $state(0);
  // The entry the module fields were last filled from, so a change back to it keeps the typing.
  let prefilledFrom = untrack(() => (records?.[fields.id] ? fields.id : ''));
  let versionInputs = $state({});
  let plannedVersions = $state({});
  let planned = $state({});
  let summary = $state(null);
  let planning = $state(false);
  let planFailed = $state(false);
  // Consecutive failed plans, so a repeated failure is announced as a new line.
  let failedAttempts = 0;
  let building = $state(false);
  let buildFailed = $state(false);
  let failureCount = $state(0);
  let afterDownload = $state('');
  let retry = $state(0);
  let settled = $state(null);
  let dirty = $state(false);
  let findingsElement = $state(null);
  let sequence = 0;

  const versions = $derived(
    Object.fromEntries(
      systems.map(({ id }) => [id, versionInputs[id] ?? plannedVersions[id] ?? ''])
    )
  );
  const request = $derived({
    module: { ...fields, url: publishedUrl(fields, urlEnabled) },
    selections: selected.map((systemId) => ({
      systemId,
      exportVersion: versionInputs[systemId] ?? null,
    })),
    sharedPackLabel: t('SharedPack'),
  });
  const fieldErrors = $derived(
    moduleFieldErrors(fields, {
      gameSystemId: environment?.gameSystem?.id ?? '',
      installedPackageIds: environment?.installedPackageIds ?? [],
      records,
      urlEnabled,
    })
  );
  const rows = $derived(systemRows(systems, { selected, versions, planned }));
  const pageRows = $derived(
    rows.slice(systemsPage * systemsPerPage, (systemsPage + 1) * systemsPerPage)
  );
  const problemCount = $derived(summary?.problemCount ?? 0);
  const block = $derived(
    downloadBlock({
      planning,
      planFailed,
      selectedCount: selected.length,
      problemCount,
      fieldErrorCount: Object.keys(fieldErrors).length,
    })
  );
  const showBlocked = $derived(!planning && problemCount > 0);
  const blockedTitle = $derived(
    t(countKey('Blocked.Title', problemCount), { count: problemCount })
  );
  const filename = $derived(moduleZipFilename(fields));
  const status = $derived(footerStatus({ building, block, blocked: showBlocked, planFailed }));
  const statusParts = $derived(
    status.kind === 'saves' || status.kind === 'building'
      ? splitAtSlot(
          localize(`${PUBLISH_KEY}.Footer.${status.kind === 'saves' ? 'Saves' : 'Building'}`),
          'filename'
        )
      : [status.kind === 'reason' ? localize(status.key, status.data) : '', '']
  );
  const headline = $derived.by(() => {
    if (!settled) return '';
    const line = summaryHeadline({ planning: false, ...settled });
    const ready = localize(line.key, line.data);
    return line.warnings ? `${ready} ${localize(line.warnings.key, line.warnings.data)}` : ready;
  });
  // What a plan reads; a string, so an edit elsewhere in the fields leaves it equal.
  const planKey = $derived(
    JSON.stringify({
      selected,
      id: fields.id,
      typed: selected.map((systemId) => versionInputs[systemId] ?? null),
      retry,
    })
  );
  const columns = systemColumns(localize);

  $effect(() => {
    const { selected: planned } = JSON.parse(planKey);
    const next = untrack(() => $state.snapshot(request));
    if (planned.length === 0) {
      sequence += 1;
      summary = null;
      planning = false;
      planFailed = false;
      failedAttempts = 0;
      settled = { planFailed: false, selectedCount: 0, problemCount: 0 };
      return undefined;
    }
    planning = true;
    const id = (sequence += 1);
    const timer = setTimeout(() => runPlan(next, id), planDelay);
    return () => clearTimeout(timer);
  });

  async function runPlan(next, id) {
    try {
      const result = await onPlan(next);
      if (id !== sequence) return;
      const retried = planFailed && retryHasFocus();
      summary = result.summary;
      planned = mergePlannedRows(planned, result.summary);
      plannedVersions = { ...plannedVersions, ...result.versions };
      planFailed = false;
      failedAttempts = 0;
      if (retried) tick().then(focusDownload);
      settled = {
        planFailed: false,
        selectedCount: next.selections.length,
        problemCount: result.summary.problemCount,
        warningCount: warningCount(result.summary),
      };
    } catch (error) {
      if (id !== sequence) return;
      console.error('Fabricate | Publish references could not be checked', error);
      summary = null;
      planFailed = true;
      failedAttempts += 1;
      settled = {
        planFailed: true,
        failedAttempts,
        selectedCount: next.selections.length,
        problemCount: 0,
      };
    } finally {
      if (id === sequence) planning = false;
    }
  }

  function toggleSystem(systemId, checked) {
    dirty = true;
    selected = checked
      ? systems.map(({ id }) => id).filter((id) => id === systemId || selected.includes(id))
      : selected.filter((id) => id !== systemId);
  }

  function setVersion(systemId, value) {
    dirty = true;
    versionInputs = { ...versionInputs, [systemId]: value };
  }

  /** Drops the typed version, so the next plan's suggestion fills the field again. */
  function clearVersion(systemId) {
    dirty = true;
    const rest = { ...versionInputs };
    delete rest[systemId];
    versionInputs = rest;
    plannedVersions = { ...plannedVersions, [systemId]: planned[systemId]?.suggestion?.version };
  }

  function setUrlEnabled(checked) {
    dirty = true;
    urlEnabled = checked;
  }

  function setField(field, value) {
    dirty = true;
    fields = { ...fields, [field]: value };
  }

  /** A committed id that another entry holds fills the fields from that entry. */
  function commitModuleId(value) {
    if (!Object.hasOwn(records ?? {}, value) || value === prefilledFrom) return;
    fields = fieldsForModuleId(records, fields, value);
    urlEnabled = fields.url !== '';
    prefilledFrom = value;
  }

  // Check again keeps its Notice mounted while it plans, so focus stays on its action; a retry that
  // succeeds removes the Notice, and focus moves on to Download.
  function retryHasFocus() {
    return Boolean(globalThis.document?.activeElement?.closest?.('[data-publish-failed="plan"]'));
  }

  function focusDownload() {
    globalThis.document?.querySelector('[data-publish-module] [data-publish-download]')?.focus();
  }

  function checkAgain() {
    if (!planning) retry += 1;
  }

  async function showProblems() {
    referencePage = 0;
    const blocked = rows.find((row) => row.selected && (row.problemCount > 0 || !row.versionValid));
    if (blocked)
      systemsPage = pageOf(
        rows.map(({ id }) => id),
        blocked.id,
        systemsPerPage
      );
    await tick();
    findingsElement?.scrollIntoView?.({ block: 'start' });
    findingsElement?.focus();
  }

  async function requestClose() {
    if (building) return;
    if (dirty && !(await confirmDiscard())) return;
    onClose();
  }

  async function download() {
    // A second press while building never reaches here: Download is `busy`, which swallows it.
    if (block) return;
    building = true;
    buildFailed = false;
    afterDownload = '';
    try {
      const outcome = await onPublish({
        ...$state.snapshot(request),
        selections: selected.map((systemId) => ({ systemId, exportVersion: versions[systemId] })),
      });
      if (outcome?.ok) {
        notify(t('Published', { filename: outcome.filename }));
        onClose();
        return;
      }
      if (outcome?.downloaded) {
        afterDownload = outcome.stage;
        failureCount += 1;
        return;
      }
      summary = outcome?.summary ?? summary;
    } catch (error) {
      console.error('Fabricate | Publishing the module failed', error);
      buildFailed = true;
      failureCount += 1;
    } finally {
      building = false;
    }
  }
</script>

{#snippet systemCell(row, column)}
  <PublishModuleSystemCell
    {row}
    {column}
    initialFocus={row.id === firstSelected}
    onToggle={(checked) => toggleSystem(row.id, checked)}
    onVersion={(value) => setVersion(row.id, value)}
    onRestore={() => clearVersion(row.id)}
  />
{/snippet}

{#snippet statusLine()}
  <span id={`${uid}-status`} data-publish-footer-status data-tone={status.tone || undefined}
    >{statusParts[0]}{#if status.kind === 'saves' || status.kind === 'building'}<span
        class="publish-module-filename">{filename}</span
      >{/if}{statusParts[1]}</span
  >
{/snippet}

<Modal
  open
  size="lg"
  trapFocus
  closeOnOutsideClick={false}
  title={t('Title')}
  subtitle={t('Subtitle')}
  icon="fas fa-box-archive"
  closeLabel={t('Close')}
  footerStatus={statusLine}
  footerStatusTone={status.tone}
  initialFocus={hasEntry && firstSelected ? 'systems' : 'module-id'}
  dialogProps={{ 'data-publish-module': '' }}
  onClose={requestClose}
>
  {#snippet body()}
    <InfoStrip
      label={t('GameSystem.Label')}
      note={t('GameSystem.Note')}
      facts={[
        {
          icon: 'fas fa-dice-d20',
          label: environment?.gameSystem?.title ?? '',
          value: environment?.gameSystem?.id ?? '',
        },
      ]}
      data-publish-game-system
    />
    <div class="publish-module-scroll" data-publish-scroll>
      <div>
        <DataTable
          {columns}
          rows={withRowData(pageRows, (row) => ({ 'data-publish-system': row.id }))}
          rowKey={(row) => row.id}
          heading={t('Systems.Heading')}
          count={t('Systems.SelectedCount', { selected: selected.length, total: rows.length })}
          total={rows.length}
          hint={t('Systems.Hint')}
          page={systemsPage}
          perPage={systemsPerPage}
          perPageOptions={PAGE_SIZES}
          paginationLabels={{
            ariaLabel: t('Systems.Pagination'),
            navLabel: t('Systems.PageNavigation'),
            perPageAriaLabel: t('Systems.PerPage'),
          }}
          onPageChange={(next) => (systemsPage = next)}
          onPerPageChange={(size) => {
            systemsPerPage = size;
            systemsPage = 0;
          }}
          cell={systemCell}
          rowTone={(row) => (row.problemCount > 0 ? 'danger' : '')}
          data-publish-systems
          empty={{
            icon: 'fas fa-box-archive',
            title: t('Systems.EmptyTitle'),
            hint: t('Systems.EmptyHint'),
          }}
        />
      </div>

      <PublishModuleDetails
        {fields}
        errors={fieldErrors}
        {urlEnabled}
        onField={setField}
        onCommitId={commitModuleId}
        onUrlToggle={setUrlEnabled}
      />

      <PublishModuleSummary
        {summary}
        {headline}
        announce={building ? localize(`${PUBLISH_KEY}.Footer.Building`, { filename }) : ''}
        checking={planning}
        {copy}
        bind:findingsElement
        bind:referencePage
      />

      <PublishModuleGuidance />
    </div>

    <PublishModuleNotice
      blockedTitle={showBlocked ? blockedTitle : ''}
      {afterDownload}
      {planFailed}
      {planning}
      {buildFailed}
      {failureCount}
      onShowProblems={showProblems}
      onCheckAgain={checkAgain}
    />
  {/snippet}

  {#snippet footer()}
    <Button
      data-publish-cancel
      unavailable={building}
      description={building ? t('Building') : ''}
      onclick={requestClose}>{t('Cancel')}</Button
    >
    <Button
      role="primary"
      icon="fas fa-download"
      unavailable={Boolean(block)}
      busy={building}
      description={showBlocked ? blockedTitle : ''}
      aria-describedby={status.kind ? `${uid}-status` : undefined}
      data-publish-download
      onclick={download}>{building ? t('Building') : t('Download')}</Button
    >
  {/snippet}
</Modal>

<style>
  /* The gutter keeps its controls' focus rings inside the clip; the margin returns it, so the
     content keeps the body's edges. */
  .publish-module-scroll {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--fab-space-4);
    min-height: 0;
    margin: 0 calc(-1 * var(--fab-space-chip));
    padding: var(--fab-space-2xs) var(--fab-space-chip) var(--fab-space-1);
    overflow-y: auto;
  }

  .publish-module-filename {
    font-family: var(--fab-font-mono);
  }
</style>
