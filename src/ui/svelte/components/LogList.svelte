<!--
  A named list of past entries a caller may open (`<LogList>`, `library.html`), drawn at the
  journal's Finished list, its exemplar. Props: `entries` (`{ key, text, when, sub, art, icon, ink,
  tone, hidden, outcome: { icon, label, tone, props }, tag, chips, details, actions, props }[]`),
  `ariaLabel` (required), `selectedKey`, `onOpen(entry)` (absent, entries are inert). The outcome
  and a `tag` (`{ label, title, icon, tone }`) are `Chip`s beside the name; `sub` is secondary text
  before the time; `chips` (`{ label, icon, tone, struck, struckLabel }`) a Chip run under the
  line, a struck chip saying `struckLabel` as hidden text after its label, and `details`
  (`{ label, text, chips }`) kicker lines under it; with no `art`, an `icon` leads as a
  `Medallion` glyph in `ink`; `hidden` draws the row recessive. `rowActions` (`dataTableCells.js`
  actions, an entry's own `actions` overriding them) draw beside the open control as 28px buttons
  pressing `onRowAction(key, actionId)`, never opening the entry, ids from `idStem`; given, they
  replace `action` (a snippet drawn beside each open control). `class` is an extra class.
  `layout: 'divided'` draws flush rows ruled apart for a caller's frame: a bare glyph, the name,
  `sub` and, at the far edge, `when` on one wrapping line; any other value draws the cards.
  An entry's `props` lands on its open control and the rest spread on the root, after the class.
-->
<script>
  import { getContext } from 'svelte';

  import Button from './Button.svelte';
  import Chip from './Chip.svelte';
  import IconButton from './IconButton.svelte';
  import Kicker from './Kicker.svelte';
  import Medallion from './Medallion.svelte';
  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { actionElementId, encodeIdPart } from '../util/dataTableCells.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';
  import {
    OUTCOME_TONES,
    actionsOf as readActions,
    chipRun,
    classesOf,
    detailsOf,
    glyphOf,
    glyphInkOf,
    tagOf,
  } from '../util/logListEntries.js';

  let {
    entries = [],
    ariaLabel = '',
    selectedKey = '',
    onOpen = null,
    action = undefined,
    rowActions = undefined,
    onRowAction = null,
    idStem = '',
    layout = 'cards',
    class: extraClass = '',
    ...rest
  } = $props();

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));
  const id = $props.id();
  const stem = $derived(typeof idStem === 'string' && idStem ? idStem : id);
  const divided = $derived(layout === 'divided');

  const actionsOf = (entry) => readActions(entry, rowActions);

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

{#snippet name(entry, described)}
  {@const tag = tagOf(entry)}
  <div class="fab-log-list-name">
    <span class="fab-log-list-text" id={described ? textId(entry) : undefined} title={entry.text}
      >{entry.text}</span
    >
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
    {#if tag}
      <Chip
        class="fab-log-list-tag"
        density="list"
        tone={tag.tone}
        icon={tag.icon || undefined}
        title={tag.title || undefined}>{tag.text}</Chip
      >
    {/if}
  </div>
{/snippet}

<!-- The divided line leads with a bare glyph, then the name, the person and, at the far edge, the time. -->
{#snippet line(entry, described)}
  {#if divided}
    {#if entry.art}<Medallion art={entry.art} alt="" size={22} />{:else if classesOf(entry.icon)}<i
        class={[classesOf(entry.icon), 'fab-log-list-glyph']}
        style:color={glyphInkOf(entry.ink)}
        aria-hidden="true"
      ></i>{/if}
    {@render name(entry, described)}
    {#if entry.sub}<span class="fab-log-list-sub" title={entry.sub}>{entry.sub}</span>{/if}
    {#if entry.when}<span class="fab-log-list-when" title={entry.when}>{entry.when}</span>{/if}
  {:else}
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
      {@render name(entry, described)}
      <div class="fab-log-list-meta">
        {#if entry.sub}<span class="fab-log-list-sub" title={entry.sub}>{entry.sub}</span>{/if}
        {#if entry.when}<span class="fab-log-list-when" title={entry.when}>{entry.when}</span>{/if}
      </div>
    </div>
  {/if}
{/snippet}

{#snippet chipsIn(run)}
  {#each run as chip, index (index)}<Chip
      density="list"
      tone={chip.tone}
      struck={chip.struck}
      icon={chip.icon || undefined}
      >{chip.text}{#if chip.struckLabel}<span class="fab-log-list-hidden">, {chip.struckLabel}</span
        >{/if}</Chip
    >{/each}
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

<div
  class={['fab-log-list', divided && 'is-divided', extraClass]}
  role="list"
  aria-label={ariaLabel || undefined}
  {...rest}
>
  {#each entries as entry (entry.key)}
    {@const selected = selectedKey !== '' && entry.key === selectedKey}
    {@const actions = actionsOf(entry)}
    {@const described = Boolean(actions?.length)}
    {@const chips = chipRun(entry.chips)}
    {@const details = detailsOf(entry)}
    <div class="fab-log-list-item" role="listitem">
      <div
        class="fab-log-list-entry"
        class:is-open={Boolean(onOpen)}
        class:is-selected={selected}
        class:is-danger={entry.tone === 'danger'}
        class:is-hidden={entry.hidden === true}
        class:has-chips={chips.length > 0}
        class:has-details={details.length > 0}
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
          <div class="fab-log-list-chips">{@render chipsIn(chips)}</div>
        {/if}
        {#if details.length > 0}
          <div class="fab-log-list-details">
            {#each details as detail, index (index)}
              <div class="fab-log-list-detail">
                {#if detail.label}<Kicker as="span">{detail.label}</Kicker>{/if}
                {#if detail.text}<span class="fab-log-list-detail-text" title={detail.text}
                    >{detail.text}</span
                  >{/if}
                {@render chipsIn(detail.chips)}
              </div>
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

  /* The chip run and the detail lines wrap under the line, so the entry grows to hold them. */
  .fab-log-list-entry:is(.has-chips, .has-details) {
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

  .fab-log-list-chips,
  .fab-log-list-detail {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-1);
    min-width: 0;
  }

  .fab-log-list-chips,
  .fab-log-list-details {
    flex: 1 0 100%;
  }

  .fab-log-list-details {
    display: grid;
    gap: var(--fab-space-1);
    min-width: 0;
  }

  /* A struck chip's spoken state, restating the visually hidden set: a published component may not
     lean on `.visually-hidden`, which needs a Fabricate ancestor. */
  .fab-log-list-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }

  .fab-log-list-detail-text {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    color: var(--fab-text-secondary);
    font-size: 10px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fab-log-list-open {
    display: flex;
    align-items: center;
    min-width: 0;
    /* A zero basis keeps the actions on the line whatever the name's length, chips or none. */
    flex: 1 1 0;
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

  /* A hidden entry is recessive: the deepest ground and a dashed edge, its name in secondary ink. */
  .fab-log-list-entry.is-hidden {
    border-style: dashed;
    background: var(--fab-bg-1);
  }

  .fab-log-list-entry.is-hidden .fab-log-list-text {
    color: var(--fab-text-secondary);
  }

  /* The shared chip declares no flex, so the name row keeps its chips whole beside the name; a
     negative block margin gives each no more height than the name's own line, so the 44px row
     keeps its padding (`log-list-row-actions-mounted.test.js`). */
  .fab-log-list-name :global(:is(.fab-log-list-outcome, .fab-log-list-tag)) {
    flex: 0 0 auto;
    /* ratchet-exempt(design-system): a derived alignment, not spacing; it trims the list-density chip's box to the name's own line height */
    margin-block: -3px;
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

  .fab-log-list-name {
    display: flex;
    align-items: center;
    gap: var(--fab-space-1);
    min-width: 0;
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

  /* A failed entry's time and detail kickers take secondary too: a companion may draw the list over
     any ground, and the muted ink falls short on the danger fill over the deepest one. */
  .fab-log-list-entry.is-danger .fab-log-list-when,
  .fab-log-list-entry.is-danger :global(.fab-kicker) {
    color: var(--fab-text-secondary);
  }
  /* THE DIVIDED FORM, for a list inside a caller's frame: flush rows ruled apart, no card per row. */
  .fab-log-list.is-divided {
    gap: 0;
  }

  .fab-log-list.is-divided .fab-log-list-entry {
    flex-wrap: wrap;
    height: auto;
    row-gap: var(--fab-space-1);
    padding: var(--fab-space-2) var(--fab-space-3);
    border: 0 solid var(--fab-border);
    border-radius: 0;
    background: transparent;
  }

  .fab-log-list.is-divided .fab-log-list-item + .fab-log-list-item > .fab-log-list-entry {
    border-top-width: 1px;
  }

  .fab-log-list.is-divided .fab-log-list-entry.is-selected {
    box-shadow: inset 2px 0 0 var(--fab-accent);
  }

  .fab-log-list.is-divided .fab-log-list-entry.is-danger {
    background: var(--fab-danger-soft);
  }

  .fab-log-list.is-divided .fab-log-list-entry.is-hidden {
    background: var(--fab-bg-0);
  }

  /* The line wraps whole parts, never a word: the person and the time drop under a long name. */
  .fab-log-list.is-divided .fab-log-list-open {
    flex-wrap: wrap;
    row-gap: var(--fab-space-2xs);
  }

  .fab-log-list.is-divided .fab-log-list-when {
    flex: none;
    margin-inline-start: auto;
  }

  .fab-log-list-glyph {
    flex: none;
    width: 14px;
    color: var(--fab-text-secondary);
    font-size: 12px;
    text-align: center;
  }
</style>
