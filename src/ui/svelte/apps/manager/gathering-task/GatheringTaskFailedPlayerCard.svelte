<!-- Svelte 5 runes mode -->
<!--
  "How players see it" on a d100 task's Failure rail: the failed-attempt card, what a failed
  attempt of the draft costs and gives under the system's failure rules (`failedAttemptCard`),
  drawn in the `<Card>` primitive's danger tone. It shows the task, what fails it, and the time,
  stamina and node the failure-cost policy spends. Then the player's own "On a fail" tier, through
  the `OutcomeLadder` the player's inspector draws, so its yields are the row's and "Awards
  nothing." stands where the policy or the set gives none. Each event a forced tie makes happen is
  named, a chance tie or a trigger's event only counted, and a note states the policy. In a card
  narrower than 360px the "Fails on" readout takes its own line under the title, label and value
  on the left edge. It is the GM's preview of the state after a failure, which the player sees
  only after an attempt; the GM's reading above it names every tie.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `card` | `failedAttemptCard`'s answer | required | `{ name, img, failsOn, chips, tier, events, note }`. |
-->
<script>
  import { DEFAULT_GATHERING_TASK_IMG } from '../../../../../gatheringImageDefaults.js';
  import Caption from '../../../components/Caption.svelte';
  import Chip from '../../../components/Chip.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import Medallion from '../../../components/Medallion.svelte';
  import OutcomeLadder from '../../../components/OutcomeLadder.svelte';
  import { localize } from '../../../util/foundryBridge.js';
  import { localizeOr } from '../../../util/localizeOr.js';

  let { card } = $props();
</script>

<section class="fab-stack" data-gap="2" data-gathering-task-failed-card>
  <div class="fab-stack" data-gap="1">
    <Kicker as="h3"
      >{localizeOr(
        'FABRICATE.Admin.Manager.Environment.Tasks.Preview.Heading',
        'How players see it'
      )}</Kicker
    >
    <Caption
      text={localizeOr(
        'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.Caption',
        "What a failed attempt costs and gives under this system's failure rules."
      )}
    />
  </div>
  <InspectorCard tone="danger"
    ><div class="manager-gathering-task-failed-card">
      <div class="manager-gathering-task-failed-card-head">
        <Medallion art={card.img || DEFAULT_GATHERING_TASK_IMG} alt="" size={38} />
        <div class="manager-gathering-task-failed-card-title">
          <p class="manager-gathering-task-failed-card-name">{card.name}</p>
          <div class="manager-gathering-task-failed-card-chips">
            {#each card.chips as chip (chip.id)}
              <Chip density="inspector" icon={chip.icon} data-gathering-task-failed-chip={chip.id}
                >{chip.label}</Chip
              >
            {/each}
          </div>
        </div>
        {#if card.failsOn.length > 0}
          <div class="manager-gathering-task-failed-card-fails" data-gathering-task-failed-fails>
            <Kicker as="p"
              >{localizeOr(
                'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.FailsOn',
                'Fails on'
              )}</Kicker
            >
            {#each card.failsOn as word (word)}
              <span class="manager-gathering-task-failed-card-route">{word}</span>
            {/each}
          </div>
        {/if}
      </div>
      <OutcomeLadder
        tiers={[card.tier]}
        emptyTierText={localize('FABRICATE.App.Gathering.Detail.OutcomeEmpty')}
        successLabel={localize('FABRICATE.Check.Evidence.Success')}
        failureLabel={localize('FABRICATE.Check.Evidence.Failure')}
        data-gathering-task-failed-yields=""
      />
      {#if card.events.named.length > 0 || card.events.more}
        <div class="fab-stack" data-gap="1" data-gathering-task-failed-events>
          <Kicker as="p"
            >{localizeOr(
              'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.Events',
              'Events'
            )}</Kicker
          >
          {#each card.events.named as event (event.id)}
            <p
              class="manager-gathering-task-failed-card-event"
              data-gathering-task-failed-event={event.id}
            >
              <i class="fas fa-masks-theater" aria-hidden="true"></i>
              <span class="manager-gathering-task-failed-card-event-name">{event.name}</span>
              <Chip density="inspector" tone="warning"
                >{localizeOr(
                  'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.Certain',
                  'Certain'
                )}</Chip
              >
            </p>
          {/each}
          {#if card.events.more}
            <Caption text={card.events.more} data-gathering-task-failed-chance="" />
          {/if}
        </div>
      {/if}
      {#if card.note}
        <Caption text={card.note} data-gathering-task-failed-note="" />
      {/if}
    </div></InspectorCard
  >
</section>

<style>
  .manager-gathering-task-failed-card {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    container: fabricate-failed-card / inline-size;
  }

  .manager-gathering-task-failed-card-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--fab-space-3);
  }

  .manager-gathering-task-failed-card-title {
    display: flex;
    flex: 1 1 10rem;
    flex-direction: column;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-gathering-task-failed-card-name {
    margin: 0;
    overflow-wrap: break-word;
    color: var(--fab-text);
    font-family: var(--fab-font-serif);
    font-size: 0.85rem;
    font-weight: 600;
    line-height: 1.2;
  }

  .manager-gathering-task-failed-card-chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-1);
  }

  .manager-gathering-task-failed-card-fails {
    display: flex;
    flex: 0 0 auto;
    flex-direction: column;
    align-items: flex-end;
    gap: var(--fab-space-1);
  }

  /* In a narrow card the readout takes its own line under the title, label and value on the
     left edge; the query, not a flex wrap, decides it, so the two never disagree. */
  @container fabricate-failed-card (max-width: 360px) {
    .manager-gathering-task-failed-card-fails {
      flex-basis: 100%;
      align-items: flex-start;
    }
  }

  .manager-gathering-task-failed-card-route {
    color: var(--fab-danger-text);
    font-family: var(--fab-font-mono);
    font-size: 0.8rem;
  }

  .manager-gathering-task-failed-card-event {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    margin: 0;
    color: var(--fab-text-secondary);
    font-size: 0.68rem;
    font-weight: 600;
  }

  .manager-gathering-task-failed-card-event > i {
    color: var(--fab-warning-text);
  }

  .manager-gathering-task-failed-card-event-name {
    flex: 1 1 auto;
    min-width: 0;
    overflow-wrap: break-word;
  }
</style>
