<!-- Svelte 5 runes mode -->
<!--
  The Publish modal's summary of a plan: a live headline, the reference-class chips, the required
  packages, the packs, and every blocker and warning in the shared `ReferenceTable`.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `summary` | the plan summary | `null` | `null` draws the headline alone |
  | `headline` | string | `''` | already localized: the last settled plan's line, announced politely; its live node renders even when empty |
  | `announce` | string | `''` | already localized: read through the same live node, drawn hidden |
  | `checking` | boolean | `false` | a plan is in flight: says so beside the kicker, outside the live region |
  | `copy(text)` | function or `null` | `null` | the References table's copy action |
  | `findingsElement` | bindable | `null` | the focusable References table, for "Show problems" |
  | `referencePage` | bindable number | `0` | the References table's page |
-->
<script>
  import Chip from '../../components/Chip.svelte';
  import InfoStrip from '../../components/InfoStrip.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import { formatList, localize } from '../../util/foundryBridge.js';
  import {
    PUBLISH_KEY,
    classChips,
    findingTableRows,
    referencesCount,
    warningCount,
  } from '../../../model/publishModuleModel.js';

  import ReferenceTable from './ReferenceTable.svelte';

  let {
    summary = null,
    headline = '',
    announce = '',
    checking = false,
    copy = null,
    // ratchet-exempt(lint): `findingsElement` is an out-only bindable; the action writes it and the caller reads it
    findingsElement = $bindable(null),
    referencePage = $bindable(0),
  } = $props();

  const t = (suffix, data) => localize(`${PUBLISH_KEY}.${suffix}`, data);
  const chips = $derived(classChips(summary, localize));
  const rows = $derived(findingTableRows(summary, localize, formatList));
  const problems = $derived(summary?.problemCount ?? 0);
  const warnings = $derived(warningCount(summary));
  const count = $derived(referencesCount({ problems, warnings }, localize));

  /**
   * The References table's root, the focus target "Show problems" moves to, named by the table's
   * own caption heading.
   */
  function holdRoot(node) {
    findingsElement = node.querySelector('[data-publish-findings]');
    const heading = findingsElement?.querySelector('.fabricate-data-table-heading');
    if (heading?.id) findingsElement.setAttribute('aria-labelledby', heading.id);
    return { destroy: () => (findingsElement = null) };
  }
</script>

<section class="publish-module-summary" aria-label={t('Summary.Heading')}>
  <div class="publish-module-summary-head">
    <Kicker as="h3">{t('Summary.Heading')}</Kicker>
    {#if checking}
      <span class="publish-module-checking" data-publish-checking>{t('Summary.Checking')}</span>
    {/if}
  </div>
  <!-- The live node is always rendered, so its first settled line is an update it announces. -->
  <p
    class="publish-module-headline"
    class:is-empty={!headline}
    aria-live="polite"
    data-publish-headline
  >
    {headline}{#if announce}<span class="publish-module-announce">{announce}</span>{/if}
  </p>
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
  {#if rows.length > 0}
    <div class="publish-module-findings" use:holdRoot>
      <ReferenceTable
        {rows}
        heading={t('References.Heading')}
        {count}
        hint={t('References.Hint')}
        {copy}
        rowTone={(row) => (row.severity === 'blocker' ? 'danger' : '')}
        bind:page={referencePage}
        tabindex="-1"
        role="group"
        data-keyboard-focus="true"
        data-publish-findings
      />
    </div>
  {/if}
</section>

<style>
  .publish-module-summary {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  .publish-module-summary-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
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
  .publish-module-headline.is-empty,
  .publish-module-announce {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .publish-module-checking {
    color: var(--fab-text-muted);
    font-size: 11px;
  }
</style>
