<!-- Svelte 5 runes mode -->
<!--
  The Publish modal's summary of a plan: a live headline, the reference-class chips, the required
  packages, the packs, and each system's blockers and warnings as `ReferenceRows` in a `Well`.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `summary` | the plan summary | `null` | `null` draws the headline alone |
  | `headline` | string | `''` | already localized: the last settled plan's line, announced politely; its live node renders even when empty |
  | `checking` | boolean | `false` | a plan is in flight: says so beside the headline, outside the live region |
  | `findingsElement` | bindable | `null` | the focusable findings group, for "Show problems" |
-->
<script>
  import Chip from '../../components/Chip.svelte';
  import InfoStrip from '../../components/InfoStrip.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import Well from '../../components/Well.svelte';
  import { formatList, localize } from '../../util/foundryBridge.js';
  import { PUBLISH_KEY, classChips, findingWells } from '../../../model/publishModuleModel.js';

  import ReferenceRows from './ReferenceRows.svelte';

  let {
    summary = null,
    headline = '',
    checking = false,
    findingsElement = $bindable(null),
  } = $props();

  const t = (suffix, data) => localize(`${PUBLISH_KEY}.${suffix}`, data);
  const chips = $derived(classChips(summary, localize));
  const wells = $derived(findingWells(summary, localize));
</script>

<section class="publish-module-summary" aria-label={t('Summary.Heading')}>
  <Kicker as="h3">{t('Summary.Heading')}</Kicker>
  <!-- The live node is always rendered, so its first settled line is an update it announces. -->
  <p
    class="publish-module-headline"
    class:is-empty={!headline}
    aria-live="polite"
    data-publish-headline
  >
    {headline}
  </p>
  {#if checking}
    <p class="publish-module-checking" data-publish-checking>{t('Summary.Checking')}</p>
  {/if}
  {#if chips.length > 0}
    <div class="publish-module-chips">
      {#each chips as chip (chip.cls)}
        <Chip tone={chip.tone} mono data-publish-class={chip.cls}>{chip.label}</Chip>
      {/each}
    </div>
  {/if}
  {#if summary?.requires?.length > 0}
    <InfoStrip
      label={t('Summary.Requires')}
      facts={[{ icon: 'fas fa-link', value: formatList(summary.requires) }]}
      data-publish-requires
    />
  {/if}
  {#if summary?.packs?.length > 0}
    <InfoStrip
      label={t('Summary.Packs')}
      facts={summary.packs.map((pack) => ({
        icon: 'fas fa-box',
        value: t('Summary.PackFact', { pack: pack.label, count: pack.count }),
      }))}
      data-publish-packs
    />
  {/if}
  {#if wells.length > 0}
    <div
      class="publish-module-findings"
      tabindex="-1"
      data-keyboard-focus="true"
      role="group"
      aria-label={t('Summary.Findings')}
      bind:this={findingsElement}
      data-publish-findings
    >
      {#each wells as well (well.id)}
        <Well label={well.label} data-publish-well={well.id}>
          <ReferenceRows rows={well.rows} />
        </Well>
      {/each}
    </div>
  {/if}
</section>

<style>
  .publish-module-summary,
  .publish-module-findings {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  .publish-module-chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .publish-module-headline {
    margin: 0;
    color: var(--fab-text);
  }

  /* Collapsed, never `display: none`, so an empty live region stays in the accessibility tree. */
  .publish-module-headline.is-empty {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .publish-module-checking {
    margin: 0;
    color: var(--fab-text-muted);
    font-size: 0.72rem;
  }
</style>
