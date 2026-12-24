<!-- Svelte 5 runes mode -->
<!--
  Checks › Gathering for a mode whose check the GM cannot author: d100, which has no formula and
  no DC, and Simple, which a system storing its mode runs with the check off. The roll section
  states what the mode does instead; every other section is the caller's `children`.

  Props: `mode` (`d100` | `simple`), `section`, `kicker`, `configTitle`, `children`.
-->
<script>
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';

  let { mode = 'd100', section = 'roll', kicker = '', configTitle = '', children } = $props();

  const simple = $derived(mode === 'simple');
</script>

<div
  class="manager-checks-page"
  data-checks-panel="gathering"
  data-gathering-readonly={mode}
  data-gathering-d100-readonly={simple ? undefined : ''}
>
  {#if section === 'roll'}
    <InspectorCard>
      <p class="manager-kicker">{kicker}</p>
      <h2 class="manager-checks-card-title">
        {simple
          ? localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SimpleTitle')
          : localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100Title')}
      </h2>
      <p class="manager-muted">
        {simple
          ? localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SimpleLead')
          : localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100Lead')}
      </p>
    </InspectorCard>
    {#if simple}
      <InspectorCard>
        <h3 class="manager-checks-card-title">{configTitle}</h3>
        <p class="manager-muted">
          {localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SimpleHint')}
        </p>
      </InspectorCard>
    {/if}
  {:else}
    {@render children?.()}
  {/if}
</div>
