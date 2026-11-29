<!-- Svelte 5 runes mode -->
<!--
  Crafting Settings' Crafting check section in an `iterative` system: the one routed check every
  rolling action reads, drawn read-only with a way to Checks. It edits nothing.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `routed` | the system's `craftingCheck.routed` | `null` | the strip's facts while it has a usable roll |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onOpenChecks()` | function | no-op | the guarded route to Checks |
-->
<script>
  import Button from '../../../components/Button.svelte';
  import { hasActiveCheck } from '../../../../../systems/salvageCheckUsability.js';
  import RoutedCheckStrip from '../iterative/RoutedCheckStrip.svelte';

  let { routed = null, text = (_key, fallback) => fallback, onOpenChecks = () => {} } = $props();

  const usable = $derived(hasActiveCheck(routed));
</script>

<section class="crafting-settings-section" data-crafting-check-section>
  <div class="crafting-settings-section-head">
    <i class="fas fa-dice-d20" aria-hidden="true"></i>
    <h3 class="crafting-settings-section-title">
      {text('FABRICATE.Admin.Manager.Crafting.Settings.CheckHeading', 'Crafting check')}
    </h3>
    <Button
      role="ghost"
      icon="fas fa-arrow-up-right-from-square"
      data-crafting-open-checks
      onclick={onOpenChecks}
    >
      {text('FABRICATE.Admin.Manager.Iterative.OpenChecks', 'Open Checks')}
    </Button>
  </div>
  <p class="crafting-settings-section-intro">
    {text(
      'FABRICATE.Admin.Manager.Crafting.Settings.CheckIntro',
      "One check for the whole system. Each action either rolls it or doesn't."
    )}
  </p>
  {#if usable}
    <RoutedCheckStrip {routed} {text} />
  {:else}
    <p class="crafting-settings-section-intro" data-crafting-check-missing>
      {text('FABRICATE.Admin.Manager.Crafting.Settings.CheckMissing', 'Not set up.')}
    </p>
  {/if}
</section>
