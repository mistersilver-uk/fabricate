<!-- Svelte 5 runes mode -->
<!--
  The Preview's Setup card: who the dry run is for, what its check rolls, Restart, and the notice
  that a terms change started the simulation over.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `actors` / `actorId` | `listPreviewActors()` rows / id \| `NO_ACTOR_ID` | `[]` / `NO_ACTOR_ID` | The roster and the chosen character. |
  | `checkSentence` | string | `''` | `previewCheckSentence`'s reading of the check. |
  | `checkOff` | boolean | `false` | The run's terms have the check off, so the sentence is the check-off one. |
  | `resetNotice` / `disabled` | booleans | `false` | Draws the reset notice; disables Restart and the picker while a press is pending. |
  | `text` | `(key, fallback) => string` | required | The editor's localizer. |

  Callbacks:
  - `onChooseActor(id)` and `onRestart()` — the controller's character change and Restart.
-->
<script>
  import Button from '../../../../../components/Button.svelte';
  import Field from '../../../../../components/Field.svelte';
  import InspectorCard from '../../../../../components/InspectorCard.svelte';
  import Notice from '../../../../../components/Notice.svelte';
  import PreviewAsPicker from '../../../checks/PreviewAsPicker.svelte';
  import { NO_ACTOR_ID } from '../../../checks/previewActorId.js';

  let {
    actors = [],
    actorId = NO_ACTOR_ID,
    checkSentence = '',
    checkOff = false,
    resetNotice = false,
    disabled = false,
    text,
    onChooseActor = () => {},
    onRestart = () => {},
  } = $props();

  const characterLabel = $derived(
    text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Character', 'Character')
  );
</script>

<InspectorCard data-iterative-preview-setup="">
  {#snippet title()}{text(
      'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.SetupTitle',
      'Simulate this recipe'
    )}{/snippet}
  {#snippet note()}{text(
      'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.SetupNote',
      'A dry run for one character. Nothing is rolled in the world or saved.'
    )}{/snippet}
  {#snippet trailing()}
    <Button
      icon="fas fa-rotate-left"
      {disabled}
      onclick={onRestart}
      data-iterative-preview-restart=""
      >{text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Restart', 'Restart')}</Button
    >
  {/snippet}
  <div class="iterative-preview-setup">
    <Field as="div">
      <span>{characterLabel}</span>
      <div class="iterative-preview-setup-picker">
        <PreviewAsPicker
          {actors}
          value={actorId}
          label={characterLabel}
          {disabled}
          triggerData={{ 'data-iterative-preview-character': '' }}
          onChoose={onChooseActor}
        />
      </div>
    </Field>
    <Field as="div">
      <span>{text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Check', 'Check')}</span>
      <p
        class="iterative-preview-setup-check"
        data-iterative-preview-check-sentence
        data-iterative-preview-check={checkOff ? 'off' : undefined}
      >
        {checkSentence}
      </p>
    </Field>
    {#if resetNotice}
      <Notice
        tone="info"
        title={text(
          'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ResetNotice',
          'The recipe changed, so the simulation started over.'
        )}
        data-iterative-preview-reset=""
      />
    {/if}
  </div>
</InspectorCard>

<style>
  .iterative-preview-setup {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }
  .iterative-preview-setup-picker {
    align-self: flex-start;
    max-width: 100%;
    min-width: 0;
  }
  .iterative-preview-setup-check {
    margin: 0;
    font-size: 11px;
    line-height: 1.5;
    color: var(--fab-text-secondary);
  }
</style>
