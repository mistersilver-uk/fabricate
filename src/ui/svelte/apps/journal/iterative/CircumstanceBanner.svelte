<!-- Svelte 5 runes mode -->
<!--
  The Circumstance a workpiece's session is worked in (issue 3090): a `Well` with a `Chip` in its
  tint, its description and what follows, or the ended, resting or due step as the well's title
  (issue 3212). Drawn only while the run's circumstances are on with one listed.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `iterative` | the run's iterative view | — | read by `circumstanceBanner` |
  | `rest` | a `restReading` or `null` | `null` | the journal's reading of the pending rest |
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import Chip from '../../../components/Chip.svelte';
  import Well from '../../../components/Well.svelte';
  import { circumstanceBanner } from '../../../../presenters/iterative/iterativeCircumstance.js';

  let { iterative, rest = null } = $props();

  const banner = $derived(circumstanceBanner(iterative, rest, localize));
  const hasBody = $derived(Boolean(banner?.badge || banner?.note || banner?.follow));
</script>

{#if banner}
  <Well
    label={banner.label}
    title={banner.title}
    role="group"
    aria-label={banner.ariaLabel || banner.label}
    data-iterative-circumstance={banner.id ?? undefined}
    data-iterative-circumstance-state={banner.state}
    data-iterative-circumstance-next={banner.next ?? undefined}
  >
    {#if hasBody}
      <div class="circumstance-body">
        {#if banner.badge}
          <Chip tone={banner.badge.tone} tint={banner.badge.tint}>{banner.badge.label}</Chip>
        {/if}
        {#if banner.note}<p class="circumstance-line">{banner.note}</p>{/if}
        {#if banner.follow}<p class="circumstance-line">{banner.follow}</p>{/if}
      </div>
    {/if}
  </Well>
{/if}

<style>
  .circumstance-body {
    display: grid;
    gap: var(--fab-space-2);
    justify-items: start;
    min-width: 0;
  }
  .circumstance-line {
    margin: 0;
    min-width: 0;
    overflow-wrap: anywhere;
    color: var(--fab-text-muted);
    font-size: 12px;
    line-height: 1.45;
  }
</style>
