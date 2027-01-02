<!-- Svelte 5 runes mode -->
<!--
  GatheringRollSummary is the outcome of the player's last attempt, under the task header, built as
  salvage's `SalvageRollSummary` is: the verdict as its head, then the cause sentence, the roll,
  the check's evidence rows and what came back as award pills. Below them is what the attempt
  spent and used up, the events that fired and the tools that broke, each on one line. A timed
  start's head says when its run is ready, then that it is ready to finish. A hidden place's
  outcome names the place, so it is not read as the selected task's. Every fact comes from the Journal's record of the run,
  through `gatheringOutcomeView`. A withheld record keeps its verdict and Open in Journal. A wait
  that ran out says the result is not here yet, beside Open in Journal. Only the head and the
  message are a polite live region; focus stays where it was and nothing scrolls. There is no Back
  button: another selection, attempt or character clears it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `view` | `gatheringOutcomeView(...)`, or `null` | `null` | Nothing is drawn for null. |
  | `onOpenJournal` | `() => void`, or `null` | `null` | Open in Journal is drawn only with it. |
-->
<script>
  import AwardPill from '../crafting/detail/AwardPill.svelte';
  import CheckEvidenceRows from '../crafting/detail/CheckEvidenceRows.svelte';
  import Button from '../../components/Button.svelte';
  import FactRow from '../../components/FactRow.svelte';
  import InspectorCard from '../../components/InspectorCard.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import { localize } from '../../util/foundryBridge.js';

  let { view = null, onOpenJournal = null } = $props();
  // The hook names the phase a reader tells apart: a success whatever it found, or its own.
  const SUCCESS = new Set(['gathered', 'nothing', 'succeeded']);
  const phase = $derived(SUCCESS.has(view?.verdict) ? 'succeeded' : view?.verdict);
  const tone = $derived(view?.verdict === 'waiting' || view?.verdict === 'busy' ? 'info' : '');
  const awarded = $derived(view?.awarded ?? []);
  const usedUp = $derived(view?.usedUp ?? []);
  const pill = (item) => ({ name: item.name, img: item.img, qty: item.quantity ?? null });
</script>

{#snippet fact(hook, icon, label, value)}
  <div {...{ [hook]: '' }}><FactRow {icon} {label} {value} /></div>
{/snippet}

{#if view}
  <InspectorCard
    {tone}
    data-gathering-outcome={phase}
    data-gathering-outcome-hidden={view.hidden ? '' : undefined}
  >
    <div class="gathering-outcome is-{view.verdict}">
      <!-- The polite region is the head and the message alone; focus stays on Attempt. -->
      <div
        class="gathering-outcome-live"
        role="status"
        aria-live="polite"
        aria-busy={view.verdict === 'busy' ? 'true' : undefined}
        data-gathering-outcome-live
      >
        <p
          class="gathering-outcome-head"
          data-gathering-outcome-ready-at={view.readyAt || undefined}
        >
          <i class={view.icon} aria-hidden="true"></i><span>{view.title}</span>
        </p>
        {#if view.place}<p class="gathering-outcome-text" data-gathering-outcome-place>
            {view.place}
          </p>{/if}
        {#if view.message}<p class="gathering-outcome-text" data-gathering-outcome-message>
            {view.message}
          </p>{/if}
      </div>
      {#if view.roll != null}{@render fact(
          'data-gathering-outcome-roll',
          'fa-dice-d20',
          localize('FABRICATE.App.Gathering.Outcome.Roll'),
          String(view.roll)
        )}{/if}
      {#if view.rolled}{@render fact(
          'data-gathering-outcome-rolled',
          'fa-dice-d20',
          localize('FABRICATE.App.Gathering.Outcome.Roll'),
          view.rolled
        )}{/if}
      <CheckEvidenceRows check={view.check ?? null} />
      {#if awarded.length > 0}
        <ul class="gathering-outcome-pills" data-gathering-outcome-awarded>
          {#each awarded as item (item.id)}<AwardPill {item} variant="roll" />{/each}
        </ul>
      {/if}
      {#if view.spent}{@render fact(
          'data-gathering-outcome-spent',
          'fa-bolt',
          localize('FABRICATE.App.Journal.History.Spent'),
          view.spent
        )}{/if}
      {#if usedUp.length > 0}
        <div class="gathering-outcome-used" data-gathering-outcome-used-up>
          <Kicker as="span">{localize('FABRICATE.App.Journal.History.UsedUp')}</Kicker>
          <ul class="gathering-outcome-pills">
            {#each usedUp as item (item.id)}<AwardPill item={pill(item)} variant="roll" />{/each}
          </ul>
        </div>
      {/if}
      {#if view.events}{@render fact(
          'data-gathering-outcome-events',
          'fa-bolt-lightning',
          localize('FABRICATE.App.Journal.History.EventsFired'),
          view.events
        )}{/if}
      {#if view.broken}{@render fact(
          'data-gathering-outcome-tools',
          'fa-hammer',
          localize('FABRICATE.App.Gathering.Outcome.Broken'),
          view.broken
        )}{/if}
      {#if onOpenJournal && view.verdict !== 'busy'}
        <div class="gathering-outcome-actions">
          <Button size="26" onclick={onOpenJournal} data-gathering-outcome-journal=""
            >{localize('FABRICATE.App.Crafting.Run.OpenJournal')}</Button
          >
        </div>
      {/if}
    </div>
  </InspectorCard>
{/if}

<style>
  .gathering-outcome {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
  }

  /* SalvageRollSummary's head: a title beside its glyph, in the verdict's ink. */
  .gathering-outcome-head {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--fab-text);
  }

  .gathering-outcome.is-gathered .gathering-outcome-head,
  .gathering-outcome.is-succeeded .gathering-outcome-head {
    color: var(--fab-success-text);
  }

  .gathering-outcome.is-failed .gathering-outcome-head,
  .gathering-outcome.is-recovery .gathering-outcome-head {
    color: var(--fab-danger-text);
  }

  .gathering-outcome.is-waiting .gathering-outcome-head,
  .gathering-outcome.is-busy .gathering-outcome-head {
    color: var(--fab-info-text);
  }

  .gathering-outcome-text {
    margin: 0;
    font-size: 12px;
    color: var(--fab-text-muted);
  }

  .gathering-outcome-live {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
  }

  .gathering-outcome-used {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
  }

  .gathering-outcome-pills {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-chip);
    margin: 0;
    padding: 0;
  }

  .gathering-outcome-actions {
    display: flex;
    justify-content: flex-end;
  }
</style>
