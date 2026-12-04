<!-- Svelte 5 runes mode -->
<!-- The Circumstance a workpiece's session is worked in (issue 3090, D-5): one InfoStrip naming
     this session's circumstance in its tint, its description and what follows, or the ended or
     resting step on its badge. Drawn only while the run's circumstances are on with one listed;
     the reading comes from `circumstanceBanner`, and `now` is the journal's world time. -->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import { worldTimeLabel } from '../../../../presenters/worldTimeLabel.js';
  import InfoStrip from '../../../components/InfoStrip.svelte';
  import { circumstanceBanner } from '../../../../presenters/iterative/iterativeCircumstance.js';

  let { iterative, services = null, now = NaN } = $props();

  const when = $derived(
    iterative.rest
      ? worldTimeLabel(services?.getWorldTimeComponents?.(iterative.rest.readyAt) ?? null, {
          localize,
        })
      : ''
  );
  const banner = $derived(circumstanceBanner(iterative, now, localize, when));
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
