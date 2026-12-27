<!-- Svelte 5 runes mode -->
<!--
  A d100 task's drop rules with the chance each is read at, as one banded histogram: before a roll
  the authored chances, after one the engine's for the picked character. Either way the chances
  are before place, weather and time of day, as the caption says.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `rows` | `{ id, name, percent }[]` | `[]` | The rules in rank order; `percent` is 0–100. |
  | `caption` | string | `''` | Already localized: whose chances these are and what they leave out. |
-->
<script>
  import BandedBar from '../../../components/BandedBar.svelte';
  import Caption from '../../../components/Caption.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';

  let { rows = [], caption = '' } = $props();
</script>

<section class="fab-stack" data-gap="1" data-gathering-task-chances>
  <Kicker as="h3"
    >{localizeOr('FABRICATE.Admin.Manager.Environment.Tasks.Try.Chances', 'Chances')}</Kicker
  >
  {#if rows.length > 0}
    <BandedBar {rows} density="compact" />
  {:else}
    <Caption
      text={localizeOr(
        'FABRICATE.Admin.Manager.Environment.Tasks.Try.NoRules',
        'No drop rule is on, so an attempt finds nothing.'
      )}
    />
  {/if}
  <Caption text={caption} data-gathering-task-chances-caption="" />
</section>
