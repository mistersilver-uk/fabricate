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
  | `onPublish(request)` | async function | — | answers `{ ok, summary, filename }`; throws on a build failure |
  | `onClose()` | function | — | closes with no question asked |
  | `confirmDiscard()` | async function | — | `true` to dismiss with edits |
  | `notify(message)` | function | — | the success notification |
  | `planDelay` | milliseconds | `250` | the pause after an edit before it is planned |

  Invariants:
  - Download runs only when `downloadBlock` answers null; otherwise it is `unavailable` and states
    that reason. At most one Notice stands, outside the scroll region.
  - An untouched Export Version takes the plan's suggestion; a typed one is kept.
-->
<script>
  import { untrack } from 'svelte';

  import Button from '../../components/Button.svelte';
  import Callout from '../../components/Callout.svelte';
  import Chip from '../../components/Chip.svelte';
  import DataTable from '../../components/DataTable.svelte';
  import Field from '../../components/Field.svelte';
  import InfoStrip from '../../components/InfoStrip.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import Modal from '../../components/Modal.svelte';
  import Notice from '../../components/Notice.svelte';
  import Checkbox from '../../components/SelectionCheckbox.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import {
    PUBLISH_KEY,
    DETAIL_FIELDS,
    countKey,
    downloadBlock,
    fieldsForModuleId,
    initialModuleFields,
    initialSelection,
    mergePlannedRows,
    moduleFieldErrors,
    summaryHeadline,
    systemColumns,
    systemRows,
  } from '../../../model/publishModuleModel.js';

  import PublishModuleSummary from './PublishModuleSummary.svelte';

  let {
    environment,
    systems = [],
    records = {},
    onPlan,
    onPublish,
    onClose,
    confirmDiscard,
    notify = () => {},
    planDelay = 250,
  } = $props();

  const t = (suffix, data) => localize(`${PUBLISH_KEY}.${suffix}`, data);
  const uid = $props.id();

  let fields = $state(untrack(() => initialModuleFields(records, environment?.worldTitle)));
  let selected = $state(untrack(() => initialSelection(systems, records)));
  const hasEntry = untrack(() => Object.keys(records ?? {}).length > 0);
  let versionInputs = $state({});
  let plannedVersions = $state({});
  let planned = $state({});
  let summary = $state(null);
  let planning = $state(false);
  let planFailed = $state(false);
  let building = $state(false);
  let buildFailed = $state(false);
  let failureCount = $state(0);
  let dirty = $state(false);
  let findingsElement = $state(null);
  let sequence = 0;

  const versions = $derived(
    Object.fromEntries(
      systems.map(({ id }) => [id, versionInputs[id] ?? plannedVersions[id] ?? ''])
    )
  );
  const request = $derived({
    module: { ...fields },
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
    })
  );
  const rows = $derived(systemRows(systems, { selected, versions, planned }));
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
  const blockReason = $derived(block ? localize(block.key, block.data) : '');
  const showBlocked = $derived(!planning && problemCount > 0);
  const headline = $derived.by(() => {
    const line = summaryHeadline({
      planning,
      planFailed,
      selectedCount: selected.length,
      problemCount,
    });
    return localize(line.key, line.data);
  });
  const columns = systemColumns(localize);

  $effect(() => {
    const next = $state.snapshot(request);
    if (next.selections.length === 0) {
      sequence += 1;
      summary = null;
      planning = false;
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
      summary = result.summary;
      planned = mergePlannedRows(planned, result.summary);
      plannedVersions = { ...plannedVersions, ...result.versions };
      planFailed = false;
    } catch (error) {
      if (id !== sequence) return;
      console.error('Fabricate | Publish references could not be checked', error);
      summary = null;
      planFailed = true;
      failureCount += 1;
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

  function setField(field, value) {
    dirty = true;
    fields =
      field === 'id' ? fieldsForModuleId(records, fields, value) : { ...fields, [field]: value };
  }

  function showProblems() {
    findingsElement?.scrollIntoView?.({ block: 'start' });
    findingsElement?.focus();
  }

  async function requestClose() {
    if (building) return;
    if (dirty && !(await confirmDiscard())) return;
    onClose();
  }

  async function download() {
    if (block || building) return;
    building = true;
    buildFailed = false;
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
  {#if column.key === 'system'}
    <span class="publish-module-system">
      <Checkbox
        checked={row.selected}
        data-publish-select={row.id}
        onChange={(checked) => toggleSystem(row.id, checked)}
      >
        {#snippet label()}
          <span class="publish-module-system-name">{row.name}</span>
          <span class="publish-module-mono">{row.id}</span>
        {/snippet}
      </Checkbox>
      {#if row.problemCount > 0}
        <Chip tone="danger" density="row" mono data-publish-row-problems
          >{t(countKey('Systems.Problems', row.problemCount), { count: row.problemCount })}</Chip
        >
      {/if}
    </span>
  {:else if column.key === 'version'}
    <Field
      as="div"
      size="30"
      face="mono"
      invalid={row.selected && !row.versionValid}
      readOnly={!row.selected}
    >
      <input
        type="text"
        value={row.version}
        readonly={!row.selected}
        aria-label={t('Systems.VersionLabel', { system: row.name })}
        aria-invalid={row.selected && !row.versionValid ? 'true' : undefined}
        data-publish-version={row.id}
        oninput={(event) => setVersion(row.id, event.currentTarget.value)}
      />
    </Field>
    <span class="publish-module-hints">
      {#if row.suggestion}
        <Chip tone="accent" density="row" data-publish-suggested={row.suggestion.reason}
          >{t('Systems.Suggested', { version: row.suggestion.version })}: {t(
            `Systems.Reason.${row.suggestion.reason}`
          )}</Chip
        >
      {/if}
      <span class="publish-module-muted"
        >{row.lastPublished
          ? t('Systems.LastPublished', { version: row.lastPublished })
          : t('Systems.NeverPublished')}</span
      >
    </span>
  {:else}
    {row.counts?.[column.key] ?? t('Systems.NotPlanned')}
  {/if}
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
  initialFocus={hasEntry ? 'systems' : 'module-id'}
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
      <div data-initial-focus="systems">
        <DataTable
          {columns}
          {rows}
          rowKey={(row) => row.id}
          heading={t('Systems.Heading')}
          count={rows.length}
          hint={t('Systems.Hint')}
          cell={systemCell}
          rowTone={(row) => (row.problemCount > 0 ? 'danger' : '')}
          rowData={(row) => ({ 'data-publish-system': row.id })}
          empty={{
            icon: 'fas fa-box-archive',
            title: t('Systems.EmptyTitle'),
            hint: t('Systems.EmptyHint'),
          }}
        />
      </div>

      <section class="publish-module-section" aria-label={t('Details.Heading')}>
        <Kicker as="h3">{t('Details.Heading')}</Kicker>
        <div class="publish-module-details">
          {#each DETAIL_FIELDS as detail (detail.field)}
            {@const error = fieldErrors[detail.field]}
            <div
              class="publish-module-detail"
              data-initial-focus={detail.field === 'id' ? 'module-id' : undefined}
            >
              <Field as="label" size="34" face={detail.face} invalid={Boolean(error)}>
                <span>{t(`Details.${detail.label}`)}</span>
                <input
                  type="text"
                  value={fields[detail.field]}
                  aria-invalid={error ? 'true' : undefined}
                  aria-describedby={error ? `${uid}-${detail.field}-error` : undefined}
                  data-publish-field={detail.field}
                  oninput={(event) => setField(detail.field, event.currentTarget.value)}
                />
              </Field>
              {#if error}
                <p
                  class="publish-module-error"
                  id={`${uid}-${detail.field}-error`}
                  data-publish-field-error={detail.field}
                >
                  {t(`FieldError.${error.code}`)}
                </p>
              {/if}
            </div>
          {/each}
          <div class="publish-module-detail is-wide">
            <Field as="label" face="sans">
              <span>{t('Details.Description')}</span>
              <textarea
                rows="3"
                value={fields.description}
                data-publish-field="description"
                oninput={(event) => setField('description', event.currentTarget.value)}></textarea>
            </Field>
          </div>
        </div>
      </section>

      <PublishModuleSummary {summary} {headline} bind:findingsElement />

      <Callout
        tone="neutral"
        icon="fas fa-scale-balanced"
        title={t('Rights.Title')}
        text={t('Rights.Text')}
        data-publish-rights
      />
    </div>

    {#if showBlocked}
      <Notice
        tone="danger"
        blocking
        title={t(countKey('Blocked.Title', problemCount), { count: problemCount })}
        action={{ label: t('Blocked.Show'), onClick: showProblems }}
        data-publish-blocked
      />
    {:else if buildFailed || planFailed}
      {#key failureCount}
        <Notice
          tone="danger"
          title={planFailed ? t('Summary.PlanFailed') : t('BuildFailed.Title')}
          detail={t('BuildFailed.Detail')}
          dismissable
          dismissLabel={t('BuildFailed.Dismiss')}
          data-publish-failed
        />
      {/key}
    {/if}
  {/snippet}

  {#snippet footer()}
    <Button data-publish-cancel onclick={requestClose}>{t('Cancel')}</Button>
    <Button
      role="primary"
      icon="fas fa-download"
      unavailable={Boolean(block)}
      busy={building}
      description={blockReason}
      data-publish-download
      onclick={download}>{building ? t('Building') : t('Download')}</Button
    >
  {/snippet}
</Modal>

<style>
  .publish-module-scroll {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--fab-space-4);
    min-height: 0;
    overflow-y: auto;
  }

  .publish-module-system,
  .publish-module-hints {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .publish-module-system-name {
    overflow-wrap: anywhere;
  }

  .publish-module-mono {
    color: var(--fab-text-muted);
    font-family: var(--fab-font-mono);
    font-size: 0.72rem;
    overflow-wrap: anywhere;
  }

  .publish-module-hints {
    margin-top: var(--fab-space-2xs);
  }

  .publish-module-muted {
    color: var(--fab-text-muted);
    font-size: 0.72rem;
  }

  .publish-module-section {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  .publish-module-details {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--fab-space-2) var(--fab-space-3);
  }

  .publish-module-detail.is-wide {
    grid-column: 1 / -1;
  }

  .publish-module-error {
    margin: var(--fab-space-2xs) 0 0;
    color: var(--fab-danger-text);
    font-size: 0.72rem;
  }
</style>
