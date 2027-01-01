<!-- Svelte 5 runes mode -->
<!--
  The player top bar's Back: the shared `Button`, disabled with no history. Its name is "Back to
  {screen}" whenever a screen is known, and the label alone drops out under 760px of shell
  width (the shell's `fabricate-app-shell` container), leaving the arrow with the full name.
  A long name ends in an ellipsis and is given whole as the button's tooltip.
-->
<script>
  import { localize } from '../util/foundryBridge.js';
  import Button from '../components/Button.svelte';

  let { canGoBack = false, screen = '', onBack = null } = $props();

  const name = $derived(
    canGoBack && screen
      ? localize('FABRICATE.App.Back.To', { screen })
      : localize('FABRICATE.App.Back.Label')
  );
</script>

<Button
  role="neutral"
  size="38"
  icon="fas fa-arrow-left"
  disabled={!canGoBack}
  ariaLabel={name}
  tooltip={name}
  onclick={() => onBack?.()}
  data-actor-bar-back
>
  <span class="actor-bar-back-label">{name}</span>
</Button>

<style>
  .actor-bar-back-label {
    display: inline-block;
    max-width: 18ch;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    vertical-align: bottom;
  }

  @container fabricate-app-shell (max-width: 759.98px) {
    .actor-bar-back-label {
      display: none;
    }
  }
</style>
