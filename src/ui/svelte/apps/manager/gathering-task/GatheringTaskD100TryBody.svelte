<!-- Svelte 5 runes mode -->
<!--
  A d100 task's try-out roll, read as the engine settled it: each drop rule with the face it hits
  on, then the rules the one d100 hit, the hits the Rewards rule kept apart from them, and why a
  failed attempt fails and what it awards. The chances are the engine's for the picked character.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `reading` | `d100TryReading`'s answer | required | `{ rules, note }`; the chip is drawn by the shared roll. |
  | `actorName` | string | `''` | The picked character, whose chances the list reads; none names nobody. |
-->
<script>
  import Caption from '../../../components/Caption.svelte';
  import FactList from '../../../components/FactList.svelte';
  import FactRow from '../../../components/FactRow.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import GatheringTaskD100Chances from './GatheringTaskD100Chances.svelte';

  let { reading, actorName = '' } = $props();

  const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
  const VERDICTS = {
    granted: ['fas fa-circle-check', 'Granted', 'Granted'],
    unkept: ['fas fa-circle-minus', 'NotKept', 'Not kept'],
    missed: ['fas fa-circle-xmark', 'Missed', 'Missed'],
  };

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
  const valueOf = (rule) => {
    const [, key, fallback] = VERDICTS[rule.verdict];
    const verdict = localizeOr(`${KEY}${key}`, fallback);
    return rule.needs === null
      ? verdict
      : localizeOr(`${KEY}VerdictNeeds`, '{verdict} · hits on {needs}+', {
          verdict,
          needs: rule.needs,
        });
  };
</script>

<GatheringTaskD100Chances
  rows={reading.rules.map(({ id, name, percent }) => ({ id, name, percent }))}
  {caption}
/>
{#if reading.rules.some((rule) => rule.verdict)}
  <FactList data-gathering-task-try-d100="">
    {#each reading.rules as rule (rule.id)}
      <FactRow
        icon={VERDICTS[rule.verdict][0]}
        label={rule.name}
        value={valueOf(rule)}
        data-gathering-task-try-rule={rule.verdict}
      />
    {/each}
  </FactList>
{/if}
{#if reading.note}
  <Caption text={reading.note} data-gathering-task-try-note="" />
{/if}
