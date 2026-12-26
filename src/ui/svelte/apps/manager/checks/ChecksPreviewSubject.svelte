<!-- Svelte 5 runes mode -->
<!--
  The Checks rail's PREVIEW AS card body: who a check is previewed against, then what. Crafting and
  salvage preview against a record, or a progressive check's typed order of result difficulties;
  a gathering check is tried on one of the system's tasks, in a place that composes it, the place
  picker shown only when more than one does, and a muted line saying which place applies.
-->
<script>
  import { untrack } from 'svelte';
  import Field from '../../../components/Field.svelte';
  import Select from '../../../components/Select.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import PreviewAsPicker from './PreviewAsPicker.svelte';
  import { previewRecordSelectOptions } from './checksSelectOptions.js';
  import {
    formatPreviewDifficulties,
    parsePreviewDifficulties,
  } from '../../../../../systems/progressiveCheckSandbox.js';

  let {
    previewActors = [],
    previewActorId = '',
    previewActorSummary = '',
    previewRecords = [],
    previewRecordId = '',
    previewIsProgressive = false,
    previewDifficultiesText = '',
    // The gathering sandbox route, whose task and place choices replace the record.
    sandbox = null,
    onSelectPreviewActor = () => {},
    onSelectPreviewRecord = () => {},
    onEditPreviewDifficulties = () => {},
  } = $props();

  const recordCaptionId = $props.id();
  const taskCaptionId = `${recordCaptionId}-task`;
  const placeCaptionId = `${recordCaptionId}-place`;

  const previewRecordOptions = $derived(previewRecordSelectOptions(previewRecords));
  const choices = $derived(sandbox?.choices ?? null);

  // THE SANDBOX ORDER FIELD HOLDS THE GM'S OWN TEXT. The stored datum is `number[]`, so
  // echoing the field back through it REWRITES what was typed. It therefore keeps its raw
  // text and reseeds from upstream only when the two describe DIFFERENT ORDERS, so an order
  // from a route change, a discarded draft or a reload still lands. Seeded through `untrack`
  // and resynced by the effect, the shipped `InlineRenameField` idiom — but the guard is needed
  // here and is not there, this field committing on every keystroke rather than on blur.
  let sandboxText = $state(untrack(() => previewDifficultiesText));
  $effect(() => {
    const incoming = previewDifficultiesText;
    const localOrder = formatPreviewDifficulties(
      parsePreviewDifficulties(untrack(() => sandboxText))
    );
    if (localOrder === incoming) return;
    sandboxText = incoming;
  });

  function editSandbox(raw) {
    sandboxText = raw;
    onEditPreviewDifficulties(raw);
  }
</script>

<PreviewAsPicker
  actors={previewActors}
  value={previewActorId}
  onChoose={(id) => onSelectPreviewActor(id)}
/>
{#if previewActorSummary}
  <p class="manager-muted" data-checks-preview-actor-summary>{previewActorSummary}</p>
{/if}
{#if choices}
  <Field as="div">
    <span id={taskCaptionId}
      >{localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.Task', 'Task')}</span
    >
    <Select
      size="toolbar"
      class="manager-checks-preview-record-select"
      value={choices.task?.id ?? ''}
      options={choices.taskOptions}
      ariaLabelledBy={taskCaptionId}
      triggerProps={{ 'data-checks-sandbox-task': '' }}
      onChange={(id) => sandbox.chooseTask(id)}
    />
  </Field>
  {#if choices.placeOptions.length > 1}
    <Field as="div">
      <span id={placeCaptionId}
        >{localizeOr(
          'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.Environment',
          'Environment'
        )}</span
      >
      <Select
        size="toolbar"
        class="manager-checks-preview-record-select"
        value={choices.place?.id ?? ''}
        options={choices.placeOptions}
        ariaLabelledBy={placeCaptionId}
        triggerProps={{ 'data-checks-sandbox-environment': '' }}
        onChange={(id) => sandbox.chooseEnvironment(id)}
      />
    </Field>
  {/if}
  {#if choices.task && choices.placeLine}
    <p class="manager-muted" data-checks-sandbox-place={choices.place ? 'in' : 'none'}>
      {choices.placeLine}
    </p>
  {/if}
{:else if previewIsProgressive}
  <!-- THE SANDBOX ORDER, in the slot the record selector cannot fill: a progressive check
           has no DC, so its histogram needs an ORDERED list of result difficulties. -->
  <Field as="label">
    <span
      >{localizeOr(
        'FABRICATE.Admin.Manager.Checks.PreviewAs.Difficulties',
        'Result difficulties'
      )}</span
    >
    <input
      type="text"
      inputmode="numeric"
      data-checks-preview-difficulties
      placeholder={localizeOr(
        'FABRICATE.Admin.Manager.Checks.PreviewAs.DifficultiesPlaceholder',
        'e.g. 6, 9, 14, 40'
      )}
      value={sandboxText}
      oninput={(event) => editSandbox(event.currentTarget.value)}
    />
  </Field>
  <p class="manager-muted" data-checks-preview-difficulties-hint>
    {localizeOr(
      'FABRICATE.Admin.Manager.Checks.PreviewAs.DifficultiesHint',
      'A try-it-out order for this check only. The roll is spent down it in the order you type, and nothing else reads these numbers.'
    )}
  </p>
{:else}
  <!-- `class` rides the picker root, where the sheet hangs the rail's width. -->
  <Field as="div">
    <span id={recordCaptionId} data-checks-preview-record-caption=""
      >{localizeOr(
        'FABRICATE.Admin.Manager.Checks.Crafting.PreviewAgainst',
        'Preview against'
      )}</span
    >
    <Select
      size="toolbar"
      class="manager-checks-preview-record-select"
      value={previewRecordId}
      options={previewRecordOptions}
      ariaLabelledBy={recordCaptionId}
      triggerProps={{ 'data-checks-preview-record': '' }}
      onChange={onSelectPreviewRecord}
    />
  </Field>
{/if}
