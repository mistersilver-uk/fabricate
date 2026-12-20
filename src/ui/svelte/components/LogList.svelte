<!--
  A named list of past entries a caller may open (`<LogList>`, `library.html`), drawn at the
  journal's Finished list, its exemplar. Props: `entries` (`{ key, text, when, art, tone, outcome:
  { icon, label, tone, props }, props }[]`), `ariaLabel` (required), `selectedKey`, `onOpen(entry)`
  (absent, entries are inert). An outcome is a `Chip` saying its `label`, in the secondary ink for a
  tone it does not map, and with no glyph for a blank `icon`. `action` (a snippet drawn beside each open control) and `class`.
  An entry's `props` lands on its open control and the rest spread on the root, after the class.
-->
<script>
  import Chip from './Chip.svelte';
  import Medallion from './Medallion.svelte';

  const OUTCOME_TONES = { success: 'positive', danger: 'danger', warning: 'warning', info: 'info' };

  /** The outcome's glyph class, or none for an icon that is not a non-blank string. */
  const glyphOf = (icon) =>
    typeof icon === 'string' && icon.trim() !== '' ? `fas ${icon.trim()}` : undefined;

  let {
    entries = [],
    ariaLabel = '',
    selectedKey = '',
    onOpen = null,
    action = undefined,
    class: extraClass = '',
    ...rest
  } = $props();

  function openOnKey(event, entry) {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      onOpen?.(entry);
    }
  }
</script>

{#snippet line(entry)}
  {#if entry.art}<Medallion art={entry.art} alt="" size={26} />{/if}
  <div class="fab-log-list-copy">
    <span class="fab-log-list-text" title={entry.text}>{entry.text}</span>
    <div class="fab-log-list-meta">
      {#if entry.when}<span class="fab-log-list-when" title={entry.when}>{entry.when}</span>{/if}
    </div>
  </div>
  {#if entry.outcome}
    <!-- ratchet-exempt(design-system): the spread is `entry.outcome.props`, the caller's `data-*` hooks only -->
    <Chip
      {...entry.outcome.props}
      class="fab-log-list-outcome"
      density="list"
      tone={OUTCOME_TONES[entry.outcome.tone] ?? 'secondary'}
      icon={glyphOf(entry.outcome.icon)}>{entry.outcome.label}</Chip
    >
  {/if}
{/snippet}

<div class={['fab-log-list', extraClass]} role="list" aria-label={ariaLabel || undefined} {...rest}>
  {#each entries as entry (entry.key)}
    {@const selected = selectedKey !== '' && entry.key === selectedKey}
    <div class="fab-log-list-item" role="listitem">
      <div
        class="fab-log-list-entry"
        class:is-open={Boolean(onOpen)}
        class:is-selected={selected}
        class:is-danger={entry.tone === 'danger'}
      >
        {#if onOpen}
          <div
            {...entry.props}
            class="fab-log-list-open"
            role="button"
            tabindex="0"
            data-keyboard-focus="true"
            aria-pressed={selected}
            data-selected={selected ? 'true' : 'false'}
            onclick={() => onOpen(entry)}
            onkeydown={(event) => openOnKey(event, entry)}
          >
            {@render line(entry)}
          </div>
        {:else}
          <div {...entry.props} class="fab-log-list-open">{@render line(entry)}</div>
        {/if}
        {@render action?.(entry)}
      </div>
    </div>
  {/each}
</div>

<style>
  .fab-log-list {
    display: grid;
    min-width: 0;
    gap: var(--fab-space-1);
  }

  .fab-log-list-item {
    min-width: 0;
  }

  .fab-log-list-entry {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    width: 100%;
    height: 44px;
    min-height: 44px;
    padding: var(--fab-space-2);
    border: 1px solid var(--fab-border);
    border-radius: 9px;
    background: var(--fab-bg-2);
    color: var(--fab-text);
    text-align: left;
  }

  .fab-log-list-entry.is-open {
    cursor: pointer;
  }

  .fab-log-list-open {
    display: flex;
    align-items: center;
    min-width: 0;
    flex: 1 1 auto;
    gap: var(--fab-space-2);
  }

  .fab-log-list-entry.is-open:not(.is-selected):hover {
    background: var(--fab-surface-raised);
  }

  .fab-log-list-entry.is-danger {
    background: var(--fab-danger-soft);
    border-color: var(--fab-danger-border);
  }

  /* A hovered failed entry deepens its danger ground toward the opaque danger, so it rises a visible
     step and keeps its hue; mixing toward a translucent ground would lower the alpha instead. */
  .fab-log-list-entry.is-danger.is-open:not(.is-selected):hover {
    background: color-mix(in srgb, var(--fab-danger-soft) 90%, var(--fab-danger));
  }

  /* The shared chip declares no flex, so its caller keeps it whole beside the copy. */
  .fab-log-list-entry :global(.fab-log-list-outcome) {
    flex: 0 0 auto;
  }

  .fab-log-list-entry.is-selected {
    border-color: var(--fab-accent-border);
  }

  .fab-log-list-copy {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
    line-height: 1.2;
  }

  .fab-log-list-text {
    font-size: 11px;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }

  .fab-log-list-meta {
    display: flex;
    align-items: center;
  }

  .fab-log-list-when {
    overflow: hidden;
    color: var(--fab-text-muted);
    font-family: var(--fab-font-mono);
    font-size: 9.5px;
    font-weight: 400;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Hovered entries take secondary ink; each ink clears 4.5:1 on its ground (`log-list-time-contrast.test.js`). */
  .fab-log-list-entry.is-open:not(.is-selected):hover .fab-log-list-when {
    color: var(--fab-text-secondary);
  }

  /* A failed entry's time takes secondary too: a companion may draw the list over any ground, and
     the muted ink falls short on the danger fill over the deepest one. */
  .fab-log-list-entry.is-danger .fab-log-list-when {
    color: var(--fab-text-secondary);
  }
</style>
