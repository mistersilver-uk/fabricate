<!-- Svelte 5 runes mode -->
<!--
  The Preview's Setup card: who the dry run is for, the recipe's requirements (met or unmet chips that
  only inform), what its check rolls, Restart, and the notice that a terms change started the simulation over.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `actors` / `actorId` | `listPreviewActors()` rows / id \| `NO_ACTOR_ID` | `[]` / `NO_ACTOR_ID` | The roster and the chosen character. |
  | `checkSentence` | string | `''` | `previewCheckSentence`'s reading of the check. |
  | `checkOff` | boolean | `false` | The run's terms have the check off, so the sentence is the check-off one. |
  | `prerequisites` | `previewPrerequisites()` output \| `null` | `null` | The Requirements row and any fault; `null` draws none. Each requirement is a met or unmet chip, three to a row. |
  | `resetNotice` / `disabled` | booleans | `false` | Draws the reset notice; disables Restart and the picker while a press is pending. |
  | `text` | `(key, fallback) => string` | required | The editor's localizer. |

  Callbacks:
  - `onChooseActor(id)` and `onRestart()` — the controller's character change and Restart.
-->
<script>
  import Button from '../../../../../components/Button.svelte';
  import Chip from '../../../../../components/Chip.svelte';
  import InspectorCard from '../../../../../components/InspectorCard.svelte';
  import Notice from '../../../../../components/Notice.svelte';
  import PreviewAsPicker from '../../../checks/PreviewAsPicker.svelte';
  import FaultLine from '../../../iterative/FaultLine.svelte';
  import { NO_ACTOR_ID } from '../../../checks/previewActorId.js';

  let {
    actors = [],
    actorId = NO_ACTOR_ID,
    checkSentence = '',
    checkOff = false,
    prerequisites = null,
    resetNotice = false,
    disabled = false,
    text,
    onChooseActor = () => {},
    onRestart = () => {},
  } = $props();

  const uid = $props.id();
  const prerequisitesId = `${uid}-requirements`;
  const characterLabel = $derived(
    text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Character', 'Character')
  );
</script>

<InspectorCard noteInline data-iterative-preview-setup="">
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
      role="ghost"
      size="28"
      icon="fas fa-rotate-left"
      {disabled}
      onclick={onRestart}
      data-iterative-preview-restart=""
      >{text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Restart', 'Restart')}</Button
    >
  {/snippet}
  <div class="iterative-preview-setup">
    <span class="iterative-preview-setup-label">{characterLabel}</span>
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
    {#if prerequisites}
      <span class="iterative-preview-setup-label is-top" id={prerequisitesId}
        >{prerequisites.label}</span
      >
      <div class="iterative-preview-setup-value">
        {#if prerequisites.fault}
          <div data-iterative-preview-requirements="fault">
            <FaultLine faults={[{ message: prerequisites.fault }]} {text} />
          </div>
        {:else if prerequisites.rows.length === 0}
          <p class="iterative-preview-setup-check" data-iterative-preview-requirements="none">
            {prerequisites.none}
          </p>
        {:else}
          <div
            class="iterative-preview-setup-requirements"
            role="group"
            aria-labelledby={prerequisitesId}
            data-iterative-preview-requirements=""
          >
            {#each prerequisites.rows as row (row.id)}
              <Chip
                tone={row.met ? 'positive' : 'danger'}
                icon={row.met ? 'fas fa-circle-check' : 'fas fa-triangle-exclamation'}
                density="row"
                truncate
                title={row.name}
                data-iterative-preview-requirement={row.id}
                data-met={String(row.met)}
              >
                {row.name}<span class="visually-hidden" data-prerequisite-verdict=""
                  >, {row.verdict}</span
                >
              </Chip>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
    <span class="iterative-preview-setup-label"
      >{text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Check', 'Check')}</span
    >
    <p
      class="iterative-preview-setup-check"
      data-iterative-preview-check-sentence
      data-iterative-preview-check={checkOff ? 'off' : undefined}
    >
      {checkSentence}
    </p>
    {#if resetNotice}
      <div class="iterative-preview-setup-wide">
        <Notice
          tone="info"
          title={text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ResetNotice',
            'The recipe changed, so the simulation started over.'
          )}
          data-iterative-preview-reset=""
        />
      </div>
    {/if}
  </div>
</InspectorCard>

<style>
  /* The prototype's grid: a label column, then the value, one row per setup fact. */
  .iterative-preview-setup {
    display: grid;
    grid-template-columns: var(--iterative-preview-label-column) minmax(0, 1fr);
    align-items: center;
    gap: var(--fab-space-2) var(--fab-space-3);
    min-width: 0;
  }
  .iterative-preview-setup-label {
    color: var(--fab-text-secondary);
    font-size: 11px;
    font-weight: 600;
  }
  .iterative-preview-setup-label.is-top {
    align-self: start;
    padding-top: var(--fab-space-1);
  }
  .iterative-preview-setup-wide {
    grid-column: 1 / -1;
    min-width: 0;
  }
  .iterative-preview-setup-picker {
    justify-self: start;
    max-width: 100%;
    min-width: 0;
  }
  .iterative-preview-setup-value {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
    min-width: 0;
  }
  /* Three to a row, each chip held to a 12rem column so a long name ends in an ellipsis. */
  .iterative-preview-setup-requirements {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 12rem));
    gap: var(--fab-space-chip);
    min-width: 0;
  }
  .iterative-preview-setup-check {
    margin: 0;
    font-size: 11px;
    line-height: 1.5;
    color: var(--fab-text-secondary);
  }
</style>
