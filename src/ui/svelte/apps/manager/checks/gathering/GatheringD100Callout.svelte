<!-- Svelte 5 runes mode -->
<!--
  What a d100 gathering check's Outcomes, Triggers, Modifiers or On failure tab says: one shared
  `Callout` stating what the tab means for a roll with no formula, and, where the subject is set
  elsewhere, the button that opens it. Triggers has none: the mode callout above already opens the
  resolution mode. Modifiers also says how many selected check modifiers are kept.

  Props: `section`, `keptModifiers` (the count of selected check modifiers), `onOpenSettings`,
  `onOpenTasks`.
-->
<script>
  import Button from '../../../../components/Button.svelte';
  import Callout from '../../../../components/Callout.svelte';
  import { localizeOr } from '../../../../util/localizeOr.js';

  let {
    section = 'outcomes',
    keptModifiers = 0,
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
    triggers: { text: 'FABRICATE.Admin.Manager.Checks.Gathering.D100.Triggers', action: null },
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
    onclick={() => (action.target === 'tasks' ? onOpenTasks() : onOpenSettings())}
  >
    <span>{localizeOr(action.label)}</span>
    <i class="fas fa-arrow-right" aria-hidden="true"></i>
  </Button>
{/snippet}

{#if entry}
  <Callout
    text={body}
    actions={action ? openButton : undefined}
    data-gathering-percentile-callout={section}
    data-gathering-kept-modifiers={kept ? keptModifiers : undefined}
  />
{/if}
