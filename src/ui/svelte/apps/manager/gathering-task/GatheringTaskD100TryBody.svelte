<!-- Svelte 5 runes mode -->
<!--
  A d100 task's try-out roll, read as the engine settled it: the drop rules, one row each, now
  with each rule's verdict and the least face that hits it on this roll, so the hits and the hits
  the Rewards rule kept read apart; then why a failed attempt fails and what it awards. The
  chances are the picked character's, before place, weather and time of day.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `reading` | `d100TryReading`'s answer | required | `{ rules, note, capNote }`; the chip is drawn by the shared roll. |
  | `actorName` | string | `''` | The picked character, whose chances the list reads; none names nobody. |
-->
<script>
  import Caption from '../../../components/Caption.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import GatheringTaskD100Chances from './GatheringTaskD100Chances.svelte';

  let { reading, actorName = '' } = $props();

  const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
  const caption = $derived(
    actorName
      ? localizeOr(
          `${KEY}ChancesFor`,
          'Chances for {actor}, before place, weather and time of day.',
          { actor: actorName }
        )
      : localizeOr(
          `${KEY}ChancesNobody`,
          'Chances with no character, before place, weather and time of day.'
        )
  );
</script>

<GatheringTaskD100Chances rows={reading.rules} {caption} capNote={reading.capNote} />
{#if reading.note}
  <Caption text={reading.note} data-gathering-task-try-note="" />
{/if}
