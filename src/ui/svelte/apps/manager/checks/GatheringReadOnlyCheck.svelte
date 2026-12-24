<!-- Svelte 5 runes mode -->
<!--
  Checks › Gathering for Simple, whose check the GM cannot author here yet: a system storing the
  mode runs it with the check off. The roll section states what the mode does instead; every other
  section is the caller's `children`.

  Props: `section`, `kicker`, `configTitle`, `children`.
-->
<script>
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';

  let { section = 'roll', kicker = '', configTitle = '', children } = $props();
</script>

<div class="manager-checks-page" data-checks-panel="gathering" data-gathering-readonly="simple">
  {#if section === 'roll'}
    <InspectorCard>
      <p class="manager-kicker">{kicker}</p>
      <h2 class="manager-checks-card-title">
        {localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SimpleTitle')}
      </h2>
      <p class="manager-muted">
        {localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SimpleLead')}
      </p>
    </InspectorCard>
    <InspectorCard>
      <h3 class="manager-checks-card-title">{configTitle}</h3>
      <p class="manager-muted">
        {localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SimpleHint')}
      </p>
    </InspectorCard>
  {:else}
    {@render children?.()}
  {/if}
</div>
