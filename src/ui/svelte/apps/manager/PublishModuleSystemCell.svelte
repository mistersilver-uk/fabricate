<!-- Svelte 5 runes mode -->
<!--
  One cell of the Publish modal's systems table: the selection checkbox with the system's name over
  its id, the Export Version field with its error line and hints, or a count.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `row` | a `systemRows` row | — | `{ id, name, selected, version, versionValid, suggestion, lastPublished, counts, problemCount }` |
  | `column` | a `systemColumns` column | — | `system`, `version`, or a count key |
  | `initialFocus` | boolean | `false` | marks the checkbox as the modal's `systems` initial focus |
  | `onToggle(checked)` / `onVersion(value)` / `onRestore()` | functions | — | the selection, the typed Export Version, and the return to the suggestion |

  Invariants: an invalid version on a selected row shows `FieldError.invalidVersion`, and the field
  is described by its hints and that line. An unselected row's version draws the read-only face on
  a natively disabled input, so it is no tab stop and takes no typing. A selected row whose version differs from the
  suggestion offers the restore control in place of the reason chip.
-->
<script>
  import Button from '../../components/Button.svelte';
  import Chip from '../../components/Chip.svelte';
  import Field from '../../components/Field.svelte';
  import Checkbox from '../../components/SelectionCheckbox.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { PUBLISH_KEY, countKey, versionHints } from '../../../model/publishModuleModel.js';

  import PublishModuleFieldError from './PublishModuleFieldError.svelte';

  let { row, column, initialFocus = false, onToggle, onVersion, onRestore } = $props();

  const t = (suffix, data) => localize(`${PUBLISH_KEY}.${suffix}`, data);
  const uid = $props.id();
  const invalid = $derived(row.selected && !row.versionValid);
  const hintsId = $derived(`${uid}-hints`);
  const errorId = $derived(`${uid}-version-error`);
  const hints = $derived(versionHints(row));
</script>

{#if column.key === 'system'}
  <span class="publish-module-system">
    <Checkbox
      checked={row.selected}
      ariaLabel={t('Systems.Select', { system: row.name })}
      data-publish-select={row.id}
      data-initial-focus={initialFocus ? 'systems' : undefined}
      onChange={onToggle}
    >
      {#snippet label()}
        <span class="publish-module-system-name" class:is-unselected={!row.selected}
          >{row.name}</span
        >
      {/snippet}
    </Checkbox>
    <span class="publish-module-system-id">
      <span class="publish-module-mono">{row.id}</span>
      {#if row.problemCount > 0}
        <Chip tone="danger" density="row" mono data-publish-row-problems
          >{t(countKey('Systems.Problems', row.problemCount), { count: row.problemCount })}</Chip
        >
      {/if}
    </span>
  </span>
{:else if column.key === 'version'}
  <Field as="div" size="30" face="mono" {invalid} readOnly={!row.selected}>
    <input
      type="text"
      value={row.version}
      readonly={!row.selected}
      disabled={!row.selected}
      aria-label={t('Systems.VersionLabel', { system: row.name })}
      aria-invalid={invalid ? 'true' : undefined}
      aria-describedby={invalid ? `${hintsId} ${errorId}` : hintsId}
      data-publish-version={row.id}
      oninput={(event) => onVersion(event.currentTarget.value)}
    />
  </Field>
  {#if invalid}
    <PublishModuleFieldError
      id={errorId}
      message={t('FieldError.invalidVersion')}
      data-publish-version-error={row.id}
    />
  {/if}
  <span class="publish-module-hints" id={hintsId}>
    {#if hints.restore}
      <Button
        role="ghost"
        size="24"
        icon="fas fa-rotate-left"
        ariaLabel={t('Systems.Restore', { version: hints.restore })}
        data-publish-restore={row.id}
        onclick={onRestore}>{hints.restore}</Button
      >
    {:else if hints.reason}
      <Chip tone={hints.reason.tone} density="row" data-publish-suggested={hints.reason.reason}
        >{t(`Systems.Reason.${hints.reason.reason}`)}</Chip
      >
    {/if}
    {#if hints.last}
      <span class="publish-module-muted">{t(hints.last.key, { version: hints.last.version })}</span>
    {/if}
  </span>
{:else}
  {row.counts?.[column.key] ?? t('Systems.NotPlanned')}
{/if}

<style>
  .publish-module-system {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2xs);
    min-width: 0;
  }

  .publish-module-system-id,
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

  .publish-module-system-name.is-unselected {
    color: var(--fab-text-muted);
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
</style>
