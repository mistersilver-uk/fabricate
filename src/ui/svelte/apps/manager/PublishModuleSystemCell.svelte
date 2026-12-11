<!-- Svelte 5 runes mode -->
<!--
  One cell of the Publish modal's systems table: the selection checkbox with the system's name and
  id, the Export Version field with its error line and hints, or a count.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `row` | a `systemRows` row | — | `{ id, name, selected, version, versionValid, suggestion, lastPublished, counts, problemCount }` |
  | `column` | a `systemColumns` column | — | `system`, `version`, or a count key |
  | `initialFocus` | boolean | `false` | marks the checkbox as the modal's `systems` initial focus |
  | `onToggle(checked)` / `onVersion(value)` | functions | — | the selection and the typed Export Version |

  Invariants: an invalid version on a selected row shows `FieldError.invalidVersion`, and the field
  is described by its hints and that line. The suggestion chip shows only its reason when the field
  already holds the suggested version.
-->
<script>
  import Chip from '../../components/Chip.svelte';
  import Field from '../../components/Field.svelte';
  import Checkbox from '../../components/SelectionCheckbox.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { PUBLISH_KEY, countKey } from '../../../model/publishModuleModel.js';

  let { row, column, initialFocus = false, onToggle, onVersion } = $props();

  const t = (suffix, data) => localize(`${PUBLISH_KEY}.${suffix}`, data);
  const uid = $props.id();
  const invalid = $derived(row.selected && !row.versionValid);
  const hintsId = $derived(`${uid}-hints`);
  const errorId = $derived(`${uid}-version-error`);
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
  <Field as="div" size="30" face="mono" {invalid} readOnly={!row.selected}>
    <input
      type="text"
      value={row.version}
      readonly={!row.selected}
      aria-label={t('Systems.VersionLabel', { system: row.name })}
      aria-invalid={invalid ? 'true' : undefined}
      aria-describedby={invalid ? `${hintsId} ${errorId}` : hintsId}
      data-publish-version={row.id}
      oninput={(event) => onVersion(event.currentTarget.value)}
    />
  </Field>
  {#if invalid}
    <p class="publish-module-error" id={errorId} data-publish-version-error={row.id}>
      {t('FieldError.invalidVersion')}
    </p>
  {/if}
  <span class="publish-module-hints" id={hintsId}>
    {#if row.suggestion}
      {@const reason = t(`Systems.Reason.${row.suggestion.reason}`)}
      <Chip tone="accent" density="row" data-publish-suggested={row.suggestion.reason}
        >{row.suggestion.version === row.version
          ? reason
          : t('Systems.Suggested', { version: row.suggestion.version, reason })}</Chip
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

<style>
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

  .publish-module-error {
    margin: var(--fab-space-2xs) 0 0;
    color: var(--fab-danger-text);
    font-size: 0.72rem;
  }
</style>
