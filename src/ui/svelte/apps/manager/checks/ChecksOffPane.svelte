<!-- Svelte 5 runes mode -->
<!--
  The one off state every activity's check collapses to (`openspec/specs/ui-system-studio/spec.md`
  → "GM Checks Studio"): the check is optional and the GM turned it off, so the way back on is IN
  the panel. `blocker` is a `Notice` drawn above the empty state, never inside it, for an off check
  that cannot resolve; the rest props land on the page root for a caller's hooks.
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import Button from '../../../components/Button.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import Notice from '../../../components/Notice.svelte';

  let {
    activity = 'crafting',
    title = '',
    hint = '',
    blocker = null,
    onTurnOn = () => {},
    ...rest
  } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }
</script>

<div class="manager-checks-page" data-checks-off="" data-checks-panel={activity} {...rest}>
  {#if blocker}
    <Notice tone="danger" blocking {...blocker} />
  {/if}
  <EmptyState icon="fas fa-dice-d20" data-checks-off-empty {title} {hint}>
    <Button role="primary" data-checks-turn-on onclick={onTurnOn}>
      <i class="fas fa-power-off" aria-hidden="true"></i>
      <span>{text('FABRICATE.Admin.Manager.Checks.Off.TurnOn', 'Turn this check on')}</span>
    </Button>
  </EmptyState>
</div>
