<!--
  A named list of past entries a caller may open (`<LogList>`, `library.html`), drawn at the
  journal's Finished list, its exemplar. Props: `entries` (`{ key, text, when, sub, art, icon, ink,
  tone, outcome: { icon, label, tone, props }, chips, actions, props }[]`), `ariaLabel` (required),
  `selectedKey`, `onOpen(entry)` (absent, entries are inert). An outcome is a `Chip` saying its
  `label`, in the secondary ink for a tone it does not map, and with no glyph for a blank `icon`.
  `sub` is secondary text before the time; `chips` (`{ label, icon, tone }`) a Chip run under the line;
  with no `art`, an `icon` leads as a `Medallion` glyph in `ink`. `rowActions` (`dataTableCells.js`
  actions, an entry's own `actions` overriding them) draw beside the open control as 28px buttons
  pressing `onRowAction(key, actionId)`, never opening the entry, ids from `idStem`; given, they
  replace `action` (a snippet drawn beside each open control). `class` is an extra class.
  An entry's `props` lands on its open control and the rest spread on the root, after the class.
-->
<script>
  import { getContext } from 'svelte';

  import Button from './Button.svelte';
  import Chip from './Chip.svelte';
  import IconButton from './IconButton.svelte';
  import Medallion from './Medallion.svelte';
  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { actionElementId, actionsCell, chipCell, encodeIdPart } from '../util/dataTableCells.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';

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
    rowActions = undefined,
    onRowAction = null,
    idStem = '',
    class: extraClass = '',
    ...rest
  } = $props();

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));
  const id = $props.id();
  const stem = $derived(typeof idStem === 'string' && idStem ? idStem : id);

  /** Font Awesome classes for a glyph named bare, as `fa-eye`, or in full; blank draws none. */
  const classesOf = (icon) => {
    const glyph = typeof icon === 'string' ? icon.trim() : '';
    return /\s/u.test(glyph) || glyph === '' ? glyph : `fas ${glyph}`;
  };

  /** An entry's data actions, its own `actions` over the list's; `null` where neither is a list. */
  function actionsOf(entry) {
    const source = Array.isArray(entry.actions) ? entry.actions : rowActions;
    return Array.isArray(source)
      ? actionsCell(source).map((item) => ({ ...item, icon: classesOf(item.icon) }))
      : null;
  }

  const chipsOf = (entry) =>
    (Array.isArray(entry.chips) ? entry.chips : [])
      .map((chip) => chipCell({ text: chip?.label, tone: chip?.tone, icon: classesOf(chip?.icon) }))
      .filter(Boolean);

  const act = (entry, item) => onRowAction?.(entry.key, item.id);

  // The entry's text, which describes each of its actions; `-_` ends no encoded part, as in DataTable.
  const textId = (entry) => `${stem}-${encodeIdPart(entry.key)}-_`;

  // An icon action's tooltip is its only visible name, so an unavailable one adds its reason.
  function iconTooltip(item) {
    if (!item.disabledReason) return undefined;
    return localizeOr('FABRICATE.Common.DataTable.ActionTooltip', '{name} — {reason}', {
      name: item.label,
      reason: item.disabledReason,
    });
  }

  function openOnKey(event, entry) {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      onOpen?.(entry);
    }
  }
</script>

{#snippet line(entry, described)}
  {#if entry.art}<Medallion
      art={entry.art}
      alt=""
      size={26}
    />{:else if classesOf(entry.icon)}<Medallion
      icon={classesOf(entry.icon)}
      ink={entry.ink}
      size={26}
    />{/if}
  <div class="fab-log-list-copy">
    <span class="fab-log-list-text" id={described ? textId(entry) : undefined} title={entry.text}
      >{entry.text}</span
    >
    <div class="fab-log-list-meta">
      {#if entry.sub}<span class="fab-log-list-sub" title={entry.sub}>{entry.sub}</span>{/if}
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

{#snippet actionButton(entry, item)}
  {#if item.icon}
    <IconButton
      id={actionElementId(stem, entry.key, item.id)}
      icon={item.icon}
      ariaLabel={item.label}
      role={item.role}
      size="28"
      unavailable={item.disabled}
      description={item.disabledReason}
      tooltip={iconTooltip(item)}
      aria-describedby={textId(entry)}
      onclick={() => act(entry, item)}
    />
  {:else}
    <Button
      id={actionElementId(stem, entry.key, item.id)}
      role={item.role}
      size="28"
      unavailable={item.disabled}
      description={item.disabledReason}
      tooltip={item.disabledReason}
      aria-describedby={textId(entry)}
      onclick={() => act(entry, item)}>{item.label}</Button
    >
  {/if}
{/snippet}

<div class={['fab-log-list', extraClass]} role="list" aria-label={ariaLabel || undefined} {...rest}>
  {#each entries as entry (entry.key)}
    {@const selected = selectedKey !== '' && entry.key === selectedKey}
    {@const actions = actionsOf(entry)}
    {@const described = Boolean(actions?.length)}
    {@const chips = chipsOf(entry)}
    <div class="fab-log-list-item" role="listitem">
      <div
        class="fab-log-list-entry"
        class:is-open={Boolean(onOpen)}
        class:is-selected={selected}
        class:is-danger={entry.tone === 'danger'}
        class:has-chips={chips.length > 0}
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
            {@render line(entry, described)}
          </div>
        {:else}
          <div {...entry.props} class="fab-log-list-open">{@render line(entry, described)}</div>
        {/if}
        {#if actions}
          {#if described}
            <span class="fab-log-list-actions">
              {#each actions as item (String(item.id))}{@render actionButton(entry, item)}{/each}
            </span>
          {/if}
        {:else}
          {@render action?.(entry)}
        {/if}
        {#if chips.length > 0}
          <div class="fab-log-list-chips">
            {#each chips as chip, index (index)}
              <Chip density="list" tone={chip.tone} icon={chip.icon || undefined}>{chip.text}</Chip>
            {/each}
          </div>
        {/if}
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

  /* Only the open control is a pointer target: the chip run and the gaps around the actions open nothing. */
  .fab-log-list-entry.is-open > .fab-log-list-open {
    cursor: pointer;
  }

  /* The chip run wraps under the line, so the entry grows to hold it. */
  .fab-log-list-entry.has-chips {
    flex-wrap: wrap;
    height: auto;
    row-gap: var(--fab-space-1);
  }

  .fab-log-list-actions {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--fab-space-1);
  }

  .fab-log-list-chips {
    display: flex;
    flex: 1 0 100%;
    flex-wrap: wrap;
    gap: var(--fab-space-1);
    min-width: 0;
  }

  .fab-log-list-open {
    display: flex;
    align-items: center;
    min-width: 0;
    flex: 1 1 auto;
    gap: var(--fab-space-2);
  }

  .fab-log-list-entry.is-open:not(.is-selected):has(> .fab-log-list-open:hover) {
    background: var(--fab-surface-raised);
  }

  .fab-log-list-entry.is-danger {
    background: var(--fab-danger-soft);
    border-color: var(--fab-danger-border);
  }

  /* A hovered failed entry deepens its danger ground toward the opaque danger, so it rises a visible
     step and keeps its hue; mixing toward a translucent ground would lower the alpha instead. */
  .fab-log-list-entry.is-danger.is-open:not(.is-selected):has(> .fab-log-list-open:hover) {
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
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .fab-log-list-sub {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    color: var(--fab-text-secondary);
    font-size: 10px;
    text-overflow: ellipsis;
    white-space: nowrap;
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
  .fab-log-list-entry.is-open:not(.is-selected):has(> .fab-log-list-open:hover) .fab-log-list-when {
    color: var(--fab-text-secondary);
  }

  /* A failed entry's time takes secondary too: a companion may draw the list over any ground, and
     the muted ink falls short on the danger fill over the deepest one. */
  .fab-log-list-entry.is-danger .fab-log-list-when {
    color: var(--fab-text-secondary);
  }
</style>
