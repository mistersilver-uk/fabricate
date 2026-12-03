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
  | `requirements` | `previewRequirements()` output \| `null` | `null` | The Requirements row, its gate hint and any fault; `null` draws none. |
  | `resetNotice` / `disabled` | booleans | `false` | Draws the reset notice; disables Restart, the picker and each toggle while a press is pending. |
  | `text` | `(key, fallback) => string` | required | The editor's localizer. |

  Callbacks:
  - `onChooseActor(id)` and `onRestart()` — the controller's character change and Restart.
  - `onTreatAsMet(id, on)` — an unmet requirement treated as met, or no longer.
-->
<script>
  import Button from '../../../../../components/Button.svelte';
  import Field from '../../../../../components/Field.svelte';
  import InspectorCard from '../../../../../components/InspectorCard.svelte';
  import ListRow from '../../../../../components/ListRow.svelte';
  import Notice from '../../../../../components/Notice.svelte';
  import StatusToggle from '../../../../../components/StatusToggle.svelte';
  import PreviewAsPicker from '../../../checks/PreviewAsPicker.svelte';
  import FaultLine from '../../../iterative/FaultLine.svelte';
  import RequirementGlyph from '../RequirementGlyph.svelte';
  import { NO_ACTOR_ID } from '../../../checks/previewActorId.js';

  let {
    actors = [],
    actorId = NO_ACTOR_ID,
    checkSentence = '',
    checkOff = false,
    requirements = null,
    resetNotice = false,
    disabled = false,
    text,
    onChooseActor = () => {},
    onRestart = () => {},
    onTreatAsMet = () => {},
  } = $props();

  const uid = $props.id();
  const requirementsId = `${uid}-requirements`;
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
    {#if requirements}
      <Field as="div">
        <span id={requirementsId}>{requirements.label}</span>
        {#if requirements.hint}<p
            class="iterative-preview-setup-check"
            data-iterative-preview-requirements-hint=""
          >
            {requirements.hint}
          </p>{/if}
        {#if requirements.fault}
          <div data-iterative-preview-requirements="fault">
            <FaultLine faults={[{ message: requirements.fault }]} {text} />
          </div>
        {:else if requirements.rows.length === 0}
          <p class="iterative-preview-setup-check" data-iterative-preview-requirements="none">
            {requirements.none}
          </p>
        {:else}
          <div
            class="iterative-preview-setup-requirements"
            role="group"
            aria-labelledby={requirementsId}
            data-iterative-preview-requirements=""
          >
            {#each requirements.rows as row (row.id)}
              <ListRow
                name={row.name}
                bodyBasis="fill"
                data-iterative-preview-requirement={row.id}
                data-met={String(row.met)}
                data-treated={row.treated ? '' : undefined}
              >
                {#snippet leading()}<RequirementGlyph
                    met={row.met}
                    verdict={row.verdict}
                  />{/snippet}
                {#snippet trailing()}{#if row.toggle}<StatusToggle
                      as={row.toggle.as}
                      on={row.toggle.on}
                      label={row.toggle.label}
                      ariaLabel={row.toggle.name}
                      {disabled}
                      onclick={() => onTreatAsMet(row.id, !row.toggle.on)}
                      data-iterative-preview-treat={row.toggle.as}
                    />{/if}{/snippet}
              </ListRow>
            {/each}
          </div>
        {/if}
      </Field>
    {/if}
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
  .iterative-preview-setup {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
    gap: var(--fab-space-3);
    min-width: 0;
  }
  .iterative-preview-setup-wide {
    grid-column: 1 / -1;
    min-width: 0;
  }
  .iterative-preview-setup-picker {
    align-self: flex-start;
    max-width: 100%;
    min-width: 0;
  }
  .iterative-preview-setup-requirements {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    min-width: 0;
  }
  .iterative-preview-setup-check {
    margin: 0;
    font-size: 11px;
    line-height: 1.5;
    color: var(--fab-text-secondary);
  }
</style>
