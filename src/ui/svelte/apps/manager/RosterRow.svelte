<!-- Svelte 5 runes mode -->
<!--
  A name + generic icon + grant-toggle row for the Access rosters (who may see /
  read a recipe item). Purely presentational: it renders one roster entry and
  reports a toggle intent. No class, colour, or seat concept — just a name, an
  optional subtitle, and an On/Off grant toggle (reusing `.fabricate-toggle`), in a well.

  Props:
   - name: the entry's display name, in the window's inherited face.
   - subtitle?: optional secondary line (e.g. a role or hint).
   - icon: leading Font Awesome icon class (default 'fas fa-user').
   - granted: whether access is currently granted (drives the toggle state).
   - onToggle(next): called with the next granted boolean when the toggle fires.
   - ariaLabel: accessible name for the toggle button.
   - dataAttr?: optional data-* attribute name stamped empty on the row (host/test hook).
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import StatusToggle from '../../components/StatusToggle.svelte';
  import Well from '../../components/Well.svelte';

  let {
    name = '',
    subtitle = '',
    icon = 'fas fa-user',
    iconColor = '',
    granted = false,
    onToggle = () => {},
    ariaLabel = '',
    dataAttr = '',
  } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }
</script>

<!-- ratchet-exempt(design-system): the spread carries only the caller's one data-* hook, whose name it chooses -->
<Well class="manager-roster-row" {...dataAttr ? { [dataAttr]: '' } : {}}>
  <span class="manager-roster-icon" aria-hidden="true"
    ><i class={icon} style={iconColor ? `color: ${iconColor}` : undefined}></i></span
  >
  <div class="manager-roster-copy">
    <span class="manager-roster-name">{name}</span>
    {#if subtitle}<span class="manager-roster-subtitle">{subtitle}</span>{/if}
  </div>
  <StatusToggle
    on={granted}
    label={granted
      ? text('FABRICATE.Admin.Manager.SystemEdit.FeatureOn', 'On')
      : text('FABRICATE.Admin.Manager.SystemEdit.FeatureOff', 'Off')}
    {ariaLabel}
    onclick={() => onToggle(!granted)}
  />
</Well>

<style>
  /* A well; `:global()` because `Well` writes the row. */
  :global(.manager-roster-row) {
    display: flex;
    gap: var(--fab-space-3);
    align-items: center;
  }

  .manager-roster-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    flex: 0 0 30px;
    border-radius: 7px;
    background: var(--fab-bg-3);
    color: var(--fab-text-secondary);
    font-size: 0.78rem;
  }

  .manager-roster-copy {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2xs);
    flex: 1;
    min-width: 0;
  }

  .manager-roster-name {
    font-weight: 600;
    font-size: 0.82rem;
    color: var(--fab-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .manager-roster-subtitle {
    font-size: 0.68rem;
    color: var(--fab-text-subtle);
  }
</style>
