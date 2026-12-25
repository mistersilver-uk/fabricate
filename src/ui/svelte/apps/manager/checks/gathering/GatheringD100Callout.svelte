<!-- Svelte 5 runes mode -->
<!--
  What a d100 gathering check's Triggers, Modifiers or On failure tab says: one shared `Callout`
  stating what the tab means for a roll with no formula, and the button that opens The roll, where
  the failure rule and Modifier mode are set. Modifiers also says how many selected check modifiers
  are kept.

  Props: `section`, `keptModifiers` (the count of selected check modifiers), `onOpenRoll`.
-->
<script>
  import Button from '../../../../components/Button.svelte';
  import Callout from '../../../../components/Callout.svelte';
  import { localizeOr } from '../../../../util/localizeOr.js';

  let { section = 'triggers', keptModifiers = 0, onOpenRoll = () => {} } = $props();

  const roll = {
    label: 'FABRICATE.Admin.Manager.Checks.Gathering.D100.OpenRoll',
    name: 'FABRICATE.Admin.Manager.Checks.Gathering.D100.OpenRollLabel',
    target: 'roll',
  };
  const TABS = {
    triggers: { text: 'FABRICATE.Admin.Manager.Checks.Gathering.D100.Triggers', action: roll },
    modifiers: {
      text: 'FABRICATE.Admin.Manager.Checks.Gathering.D100.Modifiers',
      action: roll,
    },
    'on-failure': {
      text: 'FABRICATE.Admin.Manager.Checks.Gathering.D100.OnFailure',
      action: roll,
    },
  };

  const entry = $derived(TABS[section] ?? null);
  const action = $derived(entry?.action ?? null);
  const kept = $derived.by(() => {
    if (section !== 'modifiers' || !(keptModifiers > 0)) return '';
    return keptModifiers === 1
      ? localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.ModifiersKeptOne')
      : localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.ModifiersKept', undefined, {
          count: keptModifiers,
        });
  });
  const body = $derived(entry ? [localizeOr(entry.text), kept].filter(Boolean).join(' ') : '');
</script>

{#snippet openButton()}
  <Button
    ariaLabel={localizeOr(action.name)}
    data-gathering-percentile-open={action.target}
    onclick={onOpenRoll}
  >
    <span>{localizeOr(action.label)}</span>
    <i class="fas fa-arrow-right" aria-hidden="true"></i>
  </Button>
{/snippet}

{#if entry && action}
  <Callout
    text={body}
    actions={openButton}
    data-gathering-percentile-callout={section}
    data-gathering-kept-modifiers={kept ? keptModifiers : undefined}
  />
{/if}
