<!-- Svelte 5 runes mode -->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import Chip from '../../../components/Chip.svelte';

  let { active = false } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  const label = $derived(
    active
      ? text('FABRICATE.Admin.Manager.EnvironmentEditor.Composition.OverrideOn', 'Adjusted')
      : text('FABRICATE.Admin.Manager.EnvironmentEditor.Composition.OverrideOff', 'Default')
  );
  const title = $derived(
    active
      ? text(
          'FABRICATE.Admin.Manager.EnvironmentEditor.Composition.OverrideOnTitle',
          'Drop rates adjusted in this environment'
        )
      : text(
          'FABRICATE.Admin.Manager.EnvironmentEditor.Composition.OverrideOffTitle',
          'Default drop rates'
        )
  );
</script>

<!-- The OFF state carries no tone. Naming a tone here would change the render. -->
<Chip
  tone={active ? 'active' : ''}
  class="manager-environment-override-indicator"
  data-drop-rate-override={active ? 'on' : 'off'}
  {title}
>
  <span>{label}</span>
</Chip>
