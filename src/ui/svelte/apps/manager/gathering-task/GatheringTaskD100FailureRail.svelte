<!-- Svelte 5 runes mode -->
<!--
  A d100 task's Failure rail body: what a failed attempt does, read from the draft and the system
  alone (`d100FailurePreview`): how it fails, what it awards, and each event tied to failing with
  its chance before and after the tie, or that its event is switched off. Nothing is rolled; the
  chances are the authored ones, before place, weather and time of day, and a tie works only where
  a place offers its event.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `preview` | `d100FailurePreview`'s answer | required | `{ failsOn, awards, ties, tiesRead, modeNote }`. |
-->
<script>
  import Caption from '../../../components/Caption.svelte';
  import FactList from '../../../components/FactList.svelte';
  import FactRow from '../../../components/FactRow.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';

  let { preview } = $props();

  const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
  const eventValue = (tie) => {
    if (tie.off) return localizeOr(`${KEY}TieOff`, 'Event switched off');
    return tie.forced
      ? localizeOr(`${KEY}TieAlways`, 'Always (own chance {base}%)', tie)
      : localizeOr(`${KEY}TieChance`, '{base}% → {after}%, {shift}', tie);
  };
</script>

<section class="fab-stack" data-gap="2" data-gathering-task-failure-rail>
  <div class="fab-stack" data-gap="1">
    <Kicker as="h3">{localizeOr(`${KEY}OnFailure`, 'A failed roll')}</Kicker>
    <Caption
      text={localizeOr(
        `${KEY}OnFailureCaption`,
        'What a failed attempt of this task does. Nothing is rolled, and event chances are the authored ones, before place, weather and time of day.'
      )}
    />
  </div>
  <FactList>
    <FactRow
      icon="fas fa-circle-xmark"
      label={localizeOr(`${KEY}FailsOn`, 'Fails on')}
      value={preview.failsOn}
      data-gathering-task-failure-fact="fails"
    />
    <FactRow
      icon="fas fa-box-open"
      label={localizeOr(`${KEY}Awards`, 'Awards')}
      value={preview.awards}
      data-gathering-task-failure-fact="awards"
    />
  </FactList>
  {#if preview.ties.length > 0}
    <div class="fab-stack" data-gap="1">
      <Kicker as="h3">{localizeOr(`${KEY}TiedEvents`, 'Events on failure')}</Kicker>
      {#if preview.tiesRead}
        <FactList>
          {#each preview.ties as tie (tie.id)}
            <FactRow
              icon="fas fa-masks-theater"
              label={tie.name}
              value={eventValue(tie)}
              danger={tie.off}
              data-gathering-task-failure-tie={tie.id}
            />
          {/each}
        </FactList>
        <Caption
          text={localizeOr(`${KEY}TiePlace`, 'A tie works only where a place offers its event.')}
        />
        <Caption text={preview.modeNote} />
      {:else}
        <Caption
          text={localizeOr(
            `${KEY}TiesUnread`,
            'Only an event fails this attempt, and that reads no tie, so these events keep their own chance.'
          )}
          data-gathering-task-failure-ties-unread=""
        />
      {/if}
    </div>
  {/if}
</section>
