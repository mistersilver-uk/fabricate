<!-- Svelte 5 runes mode -->
<!--
  Checks › Gathering for a mode whose check the GM cannot author: d100, the fixed roll, and Simple,
  which a system storing its mode runs with the check off. The roll section states what the mode
  does instead; every other section is the caller's `children`. A d100 the system stores names the
  Gathering settings modes that define an editable check, as Simple's card does, and a d100 with no
  stored mode keeps its words unchanged.

  Props: `mode` (`d100` | `simple`), `fromSystem` (the system stores its mode), `section`,
  `kicker`, `configTitle`, `children`.
-->
<script>
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';

  let {
    mode = 'd100',
    fromSystem = false,
    section = 'roll',
    kicker = '',
    configTitle = '',
    children,
  } = $props();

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
          : localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100Title', 'Fixed d100 roll')}
      </h2>
      <p class="manager-muted">
        {simple
          ? localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SimpleLead')
          : localizeOr(
              'FABRICATE.Admin.Manager.Checks.Gathering.D100Lead',
              'In d100 mode the gathering check is a fixed d100 roll against each drop’s chance. There is nothing to configure here.'
            )}
      </p>
    </InspectorCard>
    <InspectorCard>
      <h3 class="manager-checks-card-title">{configTitle}</h3>
      <p class="manager-muted">
        {simple
          ? localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.SimpleHint')
          : fromSystem
            ? localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100StoredHint')
            : localizeOr(
                'FABRICATE.Admin.Manager.Checks.Gathering.D100Hint',
                'Switch the gathering economy to progressive or routed resolution to define an editable check. Per-task tuning adjusts difficulty, not the roll.'
              )}
      </p>
    </InspectorCard>
  {:else}
    {@render children?.()}
  {/if}
</div>
