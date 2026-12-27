<!-- Svelte 5 runes mode -->
<!--
  The task editor rail's try-out roll, shared by every mode that draws one: the character it is
  previewed as, the formula, Roll, and once rolled the total with one short chip and the line
  that says how. The mode's `body` then says what the attempt awards. The roll is the engine's own
  sandbox attempt of the unsaved draft, with no place, which writes nothing to the world; a held
  roll is dropped when the draft, the check, the mode, the character or the mode's `holdOn` moves. A polite live region
  says each roll in one sentence, focus stays on Roll, and the result is scrolled into view in a
  docked rail.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `studio` | the task studio | required | Reads `editing`, `mode`, `system` and `trySandbox`. |
  | `read` | `(result) => { chip, reached, summary } \| null` | `() => null` | The mode's reading: its one chip (`{ label, tone, state }`) beside the total, the band the total `reached` (`{ name, band, meets }`) for the line, and the `summary` the live region says after the chip. |
  | `body` | snippet `(result, actorName)` | none | The mode's own reading of a rolled attempt for the picked character, drawn under the line. |
  | `idle` | snippet | none | What the mode draws in the result's place before a roll, once a held roll is dropped, or after a roll that drew no total. |
  | `holdOn` | JSON-able value | `null` | What else the mode's reading of a held roll depends on beyond the draft, such as its step components' DCs; a change drops the roll. |
  | `empty` | string | `''` | Already localized: what the live region says after a roll that drew no total, such as a d100 task with no drop rule on. |
  | `actors` | `[{ id, name, img }]` | the world's player characters | The Preview-as roster. |
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../components/Button.svelte';
  import Caption from '../../../components/Caption.svelte';
  import Chip from '../../../components/Chip.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { listPreviewActors, resolvePreviewActor } from '../checks/checkPreview.js';
  import PreviewAsPicker from '../checks/PreviewAsPicker.svelte';
  import { NO_ACTOR_ID } from '../checks/previewActorId.js';
  import {
    tryAnnouncement,
    tryFormula,
    tryMaths,
    tryRefusal,
    tryTotal,
  } from './gatheringTaskTryModel.js';

  let {
    studio,
    read = () => null,
    body = undefined,
    idle = undefined,
    empty = '',
    holdOn = null,
    actors = listPreviewActors(),
  } = $props();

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
      $state.snapshot(holdOn),
    ])
  );
  const result = $derived(held?.signature === signature ? held.value : null);
  const actorName = $derived(actors.find((actor) => actor.id === actorId)?.name ?? '');
  const refusal = $derived(result ? tryRefusal(result, localizeOr) : '');
  const total = $derived(tryTotal(result));
  const reading = $derived(result ? read(result) : null);
  const chip = $derived(reading?.chip ?? null);
  // A roll that drew no total says the mode's empty sentence, so a press is never met by silence.
  const announcement = $derived.by(() => {
    if (!result) return '';
    if (!refusal && total === null) return empty;
    return tryAnnouncement({ total, chip, summary: reading?.summary, refusal }, localizeOr);
  });
  let resultElement = $state(null);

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
        // A docked rail scrolls on its own: bring the result into it, leaving focus on Roll.
        await tick();
        resultElement?.scrollIntoView?.({ block: 'nearest' });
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
        'Rolls this task as it stands, for the character you pick, with no place, so no event or place modifier. Nothing is spent, awarded or saved.'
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
  <p class="visually-hidden" role="status" aria-live="polite" data-gathering-task-try-status>
    {announcement}
  </p>
  {#if refusal}
    <div bind:this={resultElement}>
      <Caption tone="danger" text={refusal} data-gathering-task-try-refusal="" />
    </div>
  {:else if result && total !== null}
    <div class="fab-stack" data-gap="2" bind:this={resultElement} data-gathering-task-try-result>
      <div class="manager-gathering-task-try-total">
        <strong data-gathering-task-try-total>{total}</strong>
        {#if chip}
          <Chip tone={chip.tone} data-gathering-task-try-chip={chip.state ?? chip.tone}
            >{chip.label}</Chip
          >
        {/if}
      </div>
      <Caption
        text={tryMaths(result, actorName, localizeOr, reading?.reached)}
        data-gathering-task-try-maths=""
      />
      {@render body?.(result, actorName)}
    </div>
  {:else}
    {@render idle?.()}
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
