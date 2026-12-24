<!-- Svelte 5 runes mode -->
<!--
  What a d100 gathering check's Outcomes, Triggers, Modifiers or On failure tab says: one shared
  `Callout` stating what the tab means for a roll with no formula, and the button that opens
  where that is set. The Triggers button names the resolution mode, which only a system that
  stores its mode sets in Gathering settings, so it is drawn only for one.

  Props: `section`, `fromSystem`, `onOpenSettings`, `onOpenTasks`.
-->
<script>
  import Button from '../../../../components/Button.svelte';
  import Callout from '../../../../components/Callout.svelte';
  import { localizeOr } from '../../../../util/localizeOr.js';

  let {
    section = 'outcomes',
    fromSystem = false,
    onOpenSettings = () => {},
    onOpenTasks = () => {},
  } = $props();

  const settings = {
    label: 'FABRICATE.Admin.Manager.Checks.Gathering.D100.OpenSettings',
    name: 'FABRICATE.Admin.Manager.Checks.Gathering.D100.OpenSettingsLabel',
    target: 'settings',
  };
  const TABS = {
    outcomes: {
      text: 'FABRICATE.Admin.Manager.Checks.Gathering.D100.Outcomes',
      action: {
        label: 'FABRICATE.Admin.Manager.Checks.Gathering.D100.OpenTasks',
        name: 'FABRICATE.Admin.Manager.Checks.Gathering.D100.OpenTasksLabel',
        target: 'tasks',
      },
    },
    triggers: {
      text: 'FABRICATE.Admin.Manager.Checks.Gathering.D100.Triggers',
      action: {
        label: 'FABRICATE.Admin.Manager.Checks.Mode.OpenResolutionMode',
        name: 'FABRICATE.Admin.Manager.Checks.Mode.OpenResolutionModeLabel',
        target: 'settings',
        needsStoredMode: true,
      },
    },
    modifiers: {
      text: 'FABRICATE.Admin.Manager.Checks.Gathering.D100.Modifiers',
      action: settings,
    },
    'on-failure': {
      text: 'FABRICATE.Admin.Manager.Checks.Gathering.D100.OnFailure',
      action: settings,
    },
  };

  const entry = $derived(TABS[section] ?? null);
  const action = $derived(
    entry && (!entry.action.needsStoredMode || fromSystem) ? entry.action : null
  );
</script>

{#snippet openButton()}
  <Button
    ariaLabel={localizeOr(action.name)}
    data-gathering-percentile-open={action.target}
    onclick={() => (action.target === 'tasks' ? onOpenTasks() : onOpenSettings())}
  >
    <span>{localizeOr(action.label)}</span>
    <i class="fas fa-arrow-right" aria-hidden="true"></i>
  </Button>
{/snippet}

{#if entry}
  <Callout
    text={localizeOr(entry.text)}
    actions={action ? openButton : undefined}
    data-gathering-percentile-callout={section}
  />
{/if}
