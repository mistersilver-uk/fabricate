<!-- Svelte 5 runes mode -->
<!--
  The task editor rail's try-out roll, shared by every mode that draws one: the character it is
  previewed as, the formula, Roll, and once rolled the total with one short chip and the line
  that says how. The mode's `body` then says what the attempt awards. The roll is the engine's own
  sandbox attempt of the unsaved draft, which writes nothing to the world; a held roll is dropped
  when the draft, the check, the mode or the character moves.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `studio` | the task studio | required | Reads `editing`, `mode`, `system` and `trySandbox`. |
  | `chipOf` | `(result) => { label, tone } \| null` | `() => null` | The mode's one chip beside the total. |
  | `body` | snippet `(result)` | none | The mode's own reading of a rolled attempt, drawn under the line. |
  | `actors` | `[{ id, name, img }]` | the world's player characters | The Preview-as roster. |
-->
<script>
  import Button from '../../../components/Button.svelte';
  import Caption from '../../../components/Caption.svelte';
  import Chip from '../../../components/Chip.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { listPreviewActors, resolvePreviewActor } from '../checks/checkPreview.js';
  import PreviewAsPicker from '../checks/PreviewAsPicker.svelte';
  import { NO_ACTOR_ID } from '../checks/previewActorId.js';
  import { tryFormula, tryMaths, tryRefusal, tryTotal } from './gatheringTaskTryModel.js';

  let { studio, chipOf = () => null, body = undefined, actors = listPreviewActors() } = $props();

  let actorId = $state(NO_ACTOR_ID);
  let rolling = $state(false);
  // Replaced whole, never edited: the attempt's documents need no deep proxy.
  let held = $state.raw(null);

  const task = $derived(studio.editing);
  const formula = $derived(tryFormula(studio.system, studio.mode));
  const signature = $derived(
    JSON.stringify([
      $state.snapshot(task),
      studio.mode,
      $state.snapshot(studio.system?.gatheringCraftingCheck ?? null),
      actorId,
    ])
  );
  const result = $derived(held?.signature === signature ? held.value : null);
  const actorName = $derived(actors.find((actor) => actor.id === actorId)?.name ?? '');
  const refusal = $derived(result ? tryRefusal(result, localizeOr) : '');
  const total = $derived(tryTotal(result));
  const chip = $derived(result ? chipOf(result) : null);

  async function roll() {
    if (rolling || !task) return;
    const rolledFor = signature;
    rolling = true;
    try {
      const value = await studio.trySandbox({
        system: $state.snapshot(studio.system),
        taskId: task.id,
        mode: studio.mode,
        actor: resolvePreviewActor(actorId),
        draft: $state.snapshot(task),
      });
      if (value?.refusal !== 'cancelled' && rolledFor === signature) {
        held = { signature: rolledFor, value };
      }
    } finally {
      rolling = false;
    }
  }
</script>

<section class="fab-stack" data-gap="2" data-gathering-task-try>
  <div class="fab-stack" data-gap="1">
    <Kicker as="h3"
      >{localizeOr('FABRICATE.Admin.Manager.Environment.Tasks.Try.Heading', 'Try a roll')}</Kicker
    >
    <p class="manager-gathering-task-try-caption">
      {localizeOr(
        'FABRICATE.Admin.Manager.Environment.Tasks.Try.Caption',
        'Rolls this task as it stands, for the character you pick. Nothing is spent, awarded or saved.'
      )}
    </p>
  </div>
  <div class="manager-gathering-task-try-controls">
    <PreviewAsPicker
      {actors}
      value={actorId}
      triggerData={{ 'data-gathering-task-try-actor': '' }}
      label={localizeOr('FABRICATE.Admin.Manager.Environment.Tasks.Try.PreviewAs', 'Preview as')}
      onChoose={(id) => (actorId = id)}
    />
    <Button
      icon="fas fa-dice-d20"
      busy={rolling}
      disabled={!task}
      onclick={roll}
      data-gathering-task-try-roll=""
      >{localizeOr('FABRICATE.Admin.Manager.Environment.Tasks.Try.Roll', 'Roll')}</Button
    >
  </div>
  {#if formula}
    <p class="manager-gathering-task-try-formula" data-gathering-task-try-formula>{formula}</p>
  {/if}
  {#if refusal}
    <Caption tone="danger" text={refusal} data-gathering-task-try-refusal="" />
  {:else if result && total !== null}
    <div class="manager-gathering-task-try-total" data-gathering-task-try-result>
      <strong data-gathering-task-try-total>{total}</strong>
      {#if chip}
        <Chip tone={chip.tone} data-gathering-task-try-chip={chip.tone}>{chip.label}</Chip>
      {/if}
    </div>
    <Caption text={tryMaths(result, actorName, localizeOr)} data-gathering-task-try-maths="" />
    {@render body?.(result)}
  {/if}
</section>

<style>
  .manager-gathering-task-try-caption {
    margin: 0;
    color: var(--fab-text-muted);
    font-size: 0.72rem;
    line-height: 1.5;
  }

  .manager-gathering-task-try-controls {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
    align-items: center;
  }

  .manager-gathering-task-try-controls > :global(:first-child) {
    flex: 1 1 10rem;
    min-width: 0;
  }

  .manager-gathering-task-try-formula {
    margin: 0;
    font-family: var(--fab-font-mono);
    font-size: 0.72rem;
    color: var(--fab-text-muted);
    overflow-wrap: anywhere;
  }

  .manager-gathering-task-try-total {
    display: flex;
    gap: var(--fab-space-2);
    align-items: center;
  }

  .manager-gathering-task-try-total strong {
    font-family: var(--fab-font-mono);
    font-size: 1.6rem;
    font-weight: 500;
    line-height: 1;
  }
</style>
