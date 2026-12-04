<!-- Svelte 5 runes mode -->
<!--
  The Circumstance a workpiece's session is worked in (issue 3090, D-5): one InfoStrip naming
  this session's circumstance in its tint, its description and what follows, or the ended or
  resting step on its badge. Drawn only while the run's circumstances are on with one listed.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `iterative` | the run's iterative view | — | read by `circumstanceBanner` |
  | `rest` | a `restReading` or `null` | `null` | the journal's reading of the pending rest |
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import InfoStrip from '../../../components/InfoStrip.svelte';
  import { circumstanceBanner } from '../../../../presenters/iterative/iterativeCircumstance.js';

  let { iterative, rest = null } = $props();

  const banner = $derived(circumstanceBanner(iterative, rest, localize));
</script>

{#if banner}
  <InfoStrip
    label={banner.label}
    ariaLabel={banner.ariaLabel}
    badge={banner.badge}
    note={banner.note}
    facts={banner.facts}
    data-iterative-circumstance={banner.id ?? undefined}
    data-iterative-circumstance-state={banner.state}
    data-iterative-circumstance-next={banner.next ?? undefined}
  />
{/if}
