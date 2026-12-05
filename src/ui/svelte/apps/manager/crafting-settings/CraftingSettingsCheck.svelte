<!-- Svelte 5 runes mode -->
<!--
  Crafting Settings' Crafting check section in an `iterative` system: the one routed check every
  rolling action reads, drawn read-only with a way to Checks. It edits nothing.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `routed` | the system's `craftingCheck.routed` | `null` | the strip's facts while it has a usable roll, and its Check Name |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onOpenChecks()` | function | no-op | the guarded route to Checks |
-->
<script>
  import Button from '../../../components/Button.svelte';
  import { hasActiveCheck } from '../../../../../systems/salvageCheckUsability.js';
  import { interpolate } from '../checks/checksCopy.js';
  import RoutedCheckStrip from '../iterative/RoutedCheckStrip.svelte';

  import CraftingSettingsSection from './CraftingSettingsSection.svelte';

  let { routed = null, text = (_key, fallback) => fallback, onOpenChecks = () => {} } = $props();

  const usable = $derived(hasActiveCheck(routed));
  const rollsNote = $derived(
    routed?.name
      ? interpolate(text('FABRICATE.App.Journal.Iterative.Card.Rolls', 'Rolls the {check}'), {
          check: routed.name,
        })
      : ''
  );
  // The heading names the strip, which then draws no kicker repeating it.
  const uid = $props.id();
  const headingId = `${uid}-heading`;
</script>

<CraftingSettingsSection
  title={text('FABRICATE.Admin.Manager.Crafting.Settings.CheckHeading', 'Crafting check')}
  {headingId}
  intro={text(
    'FABRICATE.Admin.Manager.Crafting.Settings.CheckIntro',
    'One check for the whole system. Each action either rolls it or doesn’t.'
  )}
  note={usable ? '' : text('FABRICATE.Admin.Manager.Crafting.Settings.CheckMissing', 'Not set up.')}
  noteHook="data-crafting-check-missing"
  data-crafting-check-section
>
  {#snippet actions()}
    <Button
      role="ghost"
      icon="fas fa-arrow-up-right-from-square"
      data-crafting-open-checks
      onclick={onOpenChecks}
    >
      {text('FABRICATE.Admin.Manager.Iterative.OpenChecks', 'Open Checks')}
    </Button>
  {/snippet}
  {#if usable}
    <RoutedCheckStrip {routed} {text} ariaLabelledBy={headingId} note={rollsNote} />
  {/if}
</CraftingSettingsSection>
