<!-- Svelte 5 runes mode -->
<!--
  The Publish modal's module details: the id, title, version and authors in two columns, the
  opt-in project URL in a well, then the description.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `fields` | `{ id, title, version, authors, url, description }` | — | the typed module fields |
  | `errors` | `{ [field]: { code } }` | `{}` | each field's error, drawn under it |
  | `urlEnabled` | boolean | `false` | whether the project URL is ticked |
  | `onField(field, value)` / `onCommitId(value)` / `onUrlToggle(checked)` | functions | — | a typed field, a committed id, and the project URL's box |

  Invariants: the URL field is natively disabled while unticked, keeps its typed value, and draws
  no error line; the box and the field are both described by the well's hint, and the box controls
  the field. The hint and the field share the box label's start edge.
-->
<script>
  import Chip from '../../components/Chip.svelte';
  import Field from '../../components/Field.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import Checkbox from '../../components/SelectionCheckbox.svelte';
  import Well from '../../components/Well.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { PUBLISH_KEY, DETAIL_FIELDS } from '../../../model/publishModuleModel.js';

  import PublishModuleFieldError from './PublishModuleFieldError.svelte';

  let { fields, errors = {}, urlEnabled = false, onField, onCommitId, onUrlToggle } = $props();

  const t = (suffix, data) => localize(`${PUBLISH_KEY}.${suffix}`, data);
  const uid = $props.id();
  const errorId = (field) => `${uid}-${field}-error`;
  const urlError = $derived(urlEnabled ? errors.url : null);
  const urlHintId = `${uid}-url-hint`;
  const urlFieldId = `${uid}-url`;
</script>

{#snippet errorLine(field, error)}
  <PublishModuleFieldError
    id={errorId(field)}
    message={t(`FieldError.${error.code}`)}
    data-publish-field-error={field}
  />
{/snippet}

<section class="publish-module-section" aria-label={t('Details.Heading')}>
  <Kicker as="h3">{t('Details.Heading')}</Kicker>
  <div class="publish-module-details">
    {#each DETAIL_FIELDS as detail (detail.field)}
      {@const error = errors[detail.field]}
      <div
        class="publish-module-detail"
        data-initial-focus={detail.field === 'id' ? 'module-id' : undefined}
      >
        <Field as="label" size="34" face={detail.face} invalid={Boolean(error)}>
          <span>{t(`Details.${detail.label}`)}</span>
          <input
            type="text"
            value={fields[detail.field]}
            placeholder={t(`Details.${detail.label}Placeholder`)}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? errorId(detail.field) : undefined}
            data-publish-field={detail.field}
            oninput={(event) => onField(detail.field, event.currentTarget.value)}
            onchange={detail.field === 'id'
              ? (event) => onCommitId(event.currentTarget.value)
              : undefined}
          />
        </Field>
        {#if error}{@render errorLine(detail.field, error)}{/if}
      </div>
    {/each}
    <Well class="publish-module-detail is-wide" data-publish-url>
      <div class="publish-module-url-head">
        <Checkbox
          checked={urlEnabled}
          aria-controls={urlFieldId}
          aria-describedby={urlHintId}
          data-publish-url-toggle
          onChange={onUrlToggle}
        >
          {#snippet label()}{t('Details.UrlToggle')}{/snippet}
        </Checkbox>
        <Chip tone="subtle" density="row">{t('Details.UrlOptional')}</Chip>
      </div>
      <div class="publish-module-url-body">
        <p class="publish-module-url-hint" id={urlHintId}>{t('Details.UrlHint')}</p>
        <Field as="label" size="34" invalid={Boolean(urlError)}>
          <span>{t('Details.Url')}</span>
          <input
            id={urlFieldId}
            type="text"
            value={fields.url}
            disabled={!urlEnabled}
            placeholder={t('Details.UrlPlaceholder')}
            aria-invalid={urlError ? 'true' : undefined}
            aria-describedby={urlError ? `${urlHintId} ${errorId('url')}` : urlHintId}
            data-publish-field="url"
            oninput={(event) => onField('url', event.currentTarget.value)}
          />
        </Field>
        {#if urlError}{@render errorLine('url', urlError)}{/if}
      </div>
    </Well>
    <div class="publish-module-detail is-wide">
      <Field as="label" face="sans">
        <span>{t('Details.Description')}</span>
        <textarea
          rows="2"
          value={fields.description}
          placeholder={t('Details.DescriptionPlaceholder')}
          data-publish-field="description"
          oninput={(event) => onField('description', event.currentTarget.value)}></textarea>
      </Field>
    </div>
  </div>
</section>

<style>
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

  .publish-module-detail.is-wide,
  .publish-module-details > :global(.publish-module-detail.is-wide) {
    grid-column: 1 / -1;
  }

  .publish-module-url-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .publish-module-url-body {
    /* ratchet-exempt(design-system): a derived alignment, the default SelectionCheckbox box's 20px and its label gap, so the hint and the field start under the box's label */
    padding-inline-start: calc(20px + var(--fab-space-2));
  }

  .publish-module-url-hint {
    margin: var(--fab-space-1) 0 var(--fab-space-2);
    color: var(--fab-text-muted);
    font-size: 11px;
  }
</style>
