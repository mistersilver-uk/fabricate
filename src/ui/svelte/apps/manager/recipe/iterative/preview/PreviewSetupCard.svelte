<!-- Svelte 5 runes mode -->
<!--
  The Preview's Setup card: who the dry run is for, the recipe's requirements, what its check rolls,
  Restart, and the notice that a terms change started the simulation over.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `actors` / `actorId` | `listPreviewActors()` rows / id \| `NO_ACTOR_ID` | `[]` / `NO_ACTOR_ID` | The roster and the chosen character. |
  | `checkSentence` | string | `''` | `previewCheckSentence`'s reading of the check. |
  | `checkOff` | boolean | `false` | The run's terms have the check off, so the sentence is the check-off one. |
  | `prerequisites` | `previewPrerequisites()` output \| `null` | `null` | The Requirements row, its gate hint and any fault; `null` draws none. |
  | `resetNotice` / `disabled` | booleans | `false` | Draws the reset notice; disables Restart, the picker and each toggle while a press is pending. |
  | `text` | `(key, fallback) => string` | required | The editor's localizer. |

  Callbacks:
  - `onChooseActor(id)` and `onRestart()` — the controller's character change and Restart.
  - `onTreatAsMet(id, on)` — an unmet requirement treated as met, or no longer.
-->
<script>
  import Button from '../../../../../components/Button.svelte';
  import InspectorCard from '../../../../../components/InspectorCard.svelte';
  import Notice from '../../../../../components/Notice.svelte';
  import StatusToggle from '../../../../../components/StatusToggle.svelte';
  import PreviewAsPicker from '../../../checks/PreviewAsPicker.svelte';
  import FaultLine from '../../../iterative/FaultLine.svelte';
  import PrerequisiteGlyph from '../PrerequisiteGlyph.svelte';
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
    onTreatAsMet = () => {},
  } = $props();

  const uid = $props.id();
  const prerequisitesId = `${uid}-requirements`;
  const characterLabel = $derived(
    text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Character', 'Character')
  );
</script>

<InspectorCard class="iterative-preview-setup-card" data-iterative-preview-setup="">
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
      class="iterative-preview-restart"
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
              <div
                class="iterative-preview-setup-requirement"
                data-iterative-preview-requirement={row.id}
                data-met={String(row.met)}
                data-treated={row.treated ? '' : undefined}
              >
                <PrerequisiteGlyph met={row.met} verdict={row.verdict} />
                <span class="iterative-preview-setup-requirement-name">{row.name}</span>
                {#if row.toggle}
                  {#snippet treatName()}{row.toggle.label}{/snippet}
                  <StatusToggle
                    as={row.toggle.as}
                    on={row.toggle.on}
                    label={treatName}
                    ariaLabel={row.toggle.name}
                    {disabled}
                    onclick={() => onTreatAsMet(row.id, !row.toggle.on)}
                    data-iterative-preview-treat={row.toggle.as}
                  />
                {/if}
              </div>
            {/each}
          </div>
        {/if}
        {#if prerequisites.hint}<p
            class="iterative-preview-setup-hint"
            data-iterative-preview-requirements-hint=""
          >
            {prerequisites.hint}
          </p>{/if}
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
    grid-template-columns: 100px minmax(0, 1fr);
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
  .iterative-preview-setup-requirements {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
    min-width: 0;
  }
  .iterative-preview-setup-requirement {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
    box-sizing: border-box;
    /* As tall as the Character select (its 26px portrait, 4px inset and border), and so as tall with the switch as without it: a met row never moves its neighbours. */
    min-height: 36px;
    padding: var(--fab-space-1) var(--fab-space-3);
    border: 1px solid var(--fab-border);
    border-radius: 9px;
    background: var(--fab-bg-1);
    color: var(--fab-text-secondary);
    font-size: 11.5px;
  }
  .iterative-preview-setup-requirement-name {
    flex: 1 1 auto;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .iterative-preview-setup-check,
  .iterative-preview-setup-hint {
    margin: 0;
    font-size: 11px;
    line-height: 1.5;
  }
  .iterative-preview-setup-check {
    color: var(--fab-text-secondary);
  }
  .iterative-preview-setup-hint {
    color: var(--fab-text-muted);
  }
</style>
