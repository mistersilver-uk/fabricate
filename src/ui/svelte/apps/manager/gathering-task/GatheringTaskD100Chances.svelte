<!-- Svelte 5 runes mode -->
<!--
  A d100 task's drop rules, one row each: the rule's whole name, which wraps and is never cut, its
  chance at the row's end and a meter under it. After a roll the same row adds its verdict, with
  its own glyph and word, and the least face that hits it on that roll. Chances are before place,
  weather and time of day, as the caption says.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `rows` | `{ id, name, percent, needs, verdict }[]` | `[]` | The rules in rank order; `percent` is 0–100, `needs` the least face or null, `verdict` `granted`, `unkept`, `missed` or null before a roll. |
  | `caption` | string | `''` | Already localized: whose chances these are and what they leave out. |
  | `capNote` | string | `''` | Already localized: why no chance tops the failure rule's cap, drawn where one is capped. |
-->
<!-- ratchet-exempt(design-system): one gathering task rail's drop rule list, drawn before a roll and after it. -->
<script>
  import Caption from '../../../components/Caption.svelte';
  import Chip from '../../../components/Chip.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import ListRow from '../../../components/ListRow.svelte';
  import Meter from '../../../components/Meter.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';

  let { rows = [], caption = '', capNote = '' } = $props();

  const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
  const VERDICTS = {
    granted: ['fas fa-circle-check', 'Granted', 'Granted'],
    unkept: ['fas fa-circle-minus', 'NotKept', 'Not kept'],
    missed: ['fas fa-circle-xmark', 'Missed', 'Missed'],
  };
  const verdictWord = (verdict) =>
    localizeOr(`${KEY}${VERDICTS[verdict][1]}`, VERDICTS[verdict][2]);
  const percentText = (row) => localizeOr(`${KEY}ChancePercent`, '{percent}%', row);
</script>

<section class="fab-stack" data-gap="1" data-gathering-task-chances>
  <Kicker as="h3">{localizeOr(`${KEY}Chances`, 'Chances')}</Kicker>
  {#if rows.length > 0}
    <div class="fab-stack" data-gap="1" data-gathering-task-d100-rules>
      {#each rows as row (row.id)}
        {#snippet glyph()}
          <i class={VERDICTS[row.verdict][0]} aria-hidden="true"></i>
        {/snippet}
        {#snippet verdictLine()}
          <!-- Two items of the meta's wrapping line, so it breaks between them, never inside. -->
          <span data-gathering-task-try-verdict>{verdictWord(row.verdict)}</span>
          {#if row.needs !== null}
            <span data-gathering-task-try-needs
              >{localizeOr(`${KEY}HitsOn`, 'hits on {needs}+', row)}</span
            >
          {/if}
        {/snippet}
        {#snippet chance()}
          <Chip density="list" emphasis="bare" mono data-gathering-task-chance-percent=""
            >{percentText(row)}</Chip
          >
        {/snippet}
        {#snippet meter()}
          <Meter value={row.percent} label={row.name} valueText={percentText(row)} />
        {/snippet}
        <ListRow
          name={row.name}
          markSize={row.verdict ? 22 : 0}
          bodyBasis="fill"
          tone={row.verdict === 'granted' ? 'positive' : 'neutral'}
          muted={row.verdict === 'missed'}
          leading={row.verdict ? glyph : null}
          meta={row.verdict ? verdictLine : null}
          trailing={chance}
          aside={meter}
          data-gathering-task-chance={row.id}
          data-gathering-task-try-rule={row.verdict ?? undefined}
        />
      {/each}
    </div>
  {:else}
    <Caption
      text={localizeOr(`${KEY}NoRules`, 'No drop rule is on, so an attempt finds nothing.')}
      data-gathering-task-no-rules=""
    />
  {/if}
  <Caption text={caption} data-gathering-task-chances-caption="" />
  {#if capNote}
    <Caption text={capNote} data-gathering-task-chances-cap="" />
  {/if}
</section>
