<!--
  The manager's one no-state primitive: one dashed panel, one rounded icon tile, a serif title, a
  capped body line and an optional way out, matched to the reference prototype. Every manager
  "nothing here" message renders through it, and the player window's `PlayerViewState` composes it.

  Props:
   - icon: Font Awesome classes for the glyph (omit for a panel with no tile).
   - title: the short statement of what is absent (omit for a one-sentence panel).
   - hint: the optional explanatory sentence beneath it.
   - compact: smaller tile and tighter padding for sidebars, popovers and inline panels.
   - inline: the one-line form — the stack becomes a row and the 38px icon tile becomes a
     bare inline glyph, so the panel reads as a single sentence with a leading mark rather
     than as a centred hero block. It is not a smaller `compact`: `compact` keeps the tile (at
     32px) and keeps the column, and a "nothing goes wrong with this component yet" line
     sitting directly above an Add button cannot afford either. The Component Studio's
     complications section is its first consumer.
   - note: the popover form — the panel itself is released. No dashed edge, no corner, no
     fill and no tile: one quiet line at the popover's own type scale, reading from the left.
     It is not a smaller `inline`; `inline` puts the sentence on one line and keeps the box,
     and a bordered card inside a 240px picker panel is the shape the design does not draw
     (the prototype draws the popover note as `padding:7px; font:500 10px var(--sans);
     color:var(--subtle)` and nothing else). `SearchablePopover` is its consumer, which is every
     picker in the manager and the player window's actor bar.
   - filtered: the filtered-to-nothing treatment — the specimen's plain panel in the muted ink
     for "your filters match nothing", which is not an absence of content and deliberately
     skips the icon/title apparatus while keeping ONE dashed panel vocabulary.
   - field: default false; sizes a short placeholder to full control width and 34px height.
     Pair with inline for availability fields; the dashed edge and typography stay intact.
   - fill: default false; stretches the panel to a bounded host's full width/height,
     with zero minimum height. The caller owns the allocation, independently of content.
   - contextClass: extra class(es) whose rules live in the global sheet because they
     describe how a specific container places this panel (fill, min-height). Never use it
     for appearance — add a prop here instead.
   - suggestions: the way out of a filtered-to-nothing list, as rows that each take one narrowing
     off: `{ id, label, note, onSelect }[]`, drawn between the hint and `children`. `note` is the
     mono figure at the row's end, such as how many recipes it would bring back. None draws none.
   - children: trailing content inside the panel — a "Clear filters" button, a primary
     CTA, or a docs link. It is the way out of the dead end, so it belongs inside the
     panel rather than beside it.

  Rest spread:
  - `{...rest}` lands on the root, written after `class`, and carries a caller's `data-*` hook.
    The root's class prop is `contextClass`, so `class` is not a prop here.

  Invariants:
  - The DOM shape is part of the contract: the icon, title and body rules are written as
    `> div > i` / `h3` / `p` descendants of an inner stack `<div>`, so the wrapper cannot be
    flattened without silently dropping the icon tile and the stack gap.
  - There is no shared `.manager-empty` appearance class to hand-roll markup against: the appearance
    lives in this file's scoped `<style>`, which also keeps required-screenshot detection honest,
    since `VIEW_RECIPES` maps changed FILE PATHS to views. The class NAME is retained because the
    smoke harness and several mounted tests locate the panel by it. It SELF-PAINTS: every token is
    declared on `:root`, so a surface outside `.fabricate-manager` gets the same panel.
-->
<script>
  let {
    icon = '',
    title = '',
    hint = '',
    compact = false,
    inline = false,
    field = false,
    fill = false,
    note = false,
    filtered = false,
    suggestions = [],
    contextClass = '',
    children = undefined,
    ...rest
  } = $props();
</script>

<div
  class="manager-empty {contextClass}"
  class:is-compact={compact}
  class:is-inline={inline}
  class:is-field={field}
  class:is-fill={fill}
  class:is-note={note}
  class:is-filtered={filtered}
  {...rest}
>
  <div>
    {#if icon}
      <i class={icon} aria-hidden="true"></i>
    {/if}
    {#if title}
      <h3>{title}</h3>
    {/if}
    {#if hint}
      <p>{hint}</p>
    {/if}
    {#if suggestions.length > 0}
      <ul class="manager-empty-suggestions">
        {#each suggestions as suggestion (suggestion.id)}
          <li>
            <button
              type="button"
              class="manager-empty-suggestion"
              data-keyboard-focus="true"
              data-empty-suggestion={suggestion.id}
              onclick={suggestion.onSelect}
            >
              <span>{suggestion.label}</span>
              {#if suggestion.note}<span class="manager-empty-suggestion-note"
                  >{suggestion.note}</span
                >{/if}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
    {#if children}
      {@render children()}
    {/if}
  </div>
</div>

<style>
  /* Theme-root tokens only — design-system spec, *The token namespace is one generation and names
     its purpose*. The no-state panel is padding-driven, as in the prototype; the old 220px floor
     made every empty state taller than its design. */
  .manager-empty {
    box-sizing: border-box;
    display: grid;
    place-items: center;
    padding: var(--fab-space-4);
    border: 1px dashed var(--fab-border-strong);
    border-radius: 11px;
    color: var(--fab-text-subtle);
    text-align: center;
  }

  .manager-empty > div {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-empty > div > i {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    border-radius: 9px;
    color: var(--fab-text-secondary);
    background: var(--fab-bg-3);
    font-size: 15px;
  }

  .manager-empty h3 {
    margin: 0;
    color: var(--fab-text);
    font-family: var(--fab-font-serif);
    font-size: 15px;
    font-weight: 600;
    line-height: 1.25;
    overflow-wrap: break-word;
  }

  /* Small text on every variant, so the muted tone: the subtle one is under 4.5:1 in six of seven
     palettes. */
  .manager-empty p {
    max-width: 34ch;
    margin: 0;
    color: var(--fab-text-muted);
    font-size: 10.5px;
    line-height: 1.5;
    overflow-wrap: break-word;
  }

  .manager-empty.is-compact {
    padding: var(--fab-space-4) var(--fab-space-3);
  }

  .manager-empty.is-compact > div {
    gap: var(--fab-space-chip);
  }

  .manager-empty.is-compact > div > i {
    width: 32px;
    /* ratchet-exempt(design-system): a tile, not a control: the portrait ladder's 32, the slot PartyTravelActorPanel fills with an actor portrait on link */
    height: 32px;
    border-radius: 9px;
    font-size: 14px;
  }

  .manager-empty.is-compact h3 {
    font-size: 12px;
  }

  /* The one-line variant: the stack flips to a row and the tile is released into a bare
     glyph, where `is-compact` only shrinks it to a third tile size. Written after
     `.is-compact` so a caller that wrongly set both still gets the row. */
  .manager-empty.is-inline {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    padding: var(--fab-space-4);
    text-align: left;
  }

  .manager-empty.is-inline > div {
    flex-direction: row;
    align-items: center;
    gap: var(--fab-space-3);
  }

  .manager-empty.is-inline > div > i {
    width: auto;
    height: auto;
    border-radius: 0;
    background: none;
    font-size: 13px;
  }

  .manager-empty.is-inline p {
    max-width: none;
    font-size: 11.5px;
  }

  .manager-empty.is-field {
    width: 100%;
    height: 34px;
    border-radius: 9px;
    padding: var(--fab-space-1) var(--fab-space-2);
  }

  /* Bounded host allocation, independent of content count; defaults remain padding-driven. */
  .manager-empty.is-fill {
    width: 100%;
    height: 100%;
    min-height: 0;
  }

  /* ── The popover note ─────────────────────────────────────────────────────────────────
     The one variant that releases the panel. Every other member of this family — base,
     `is-compact`, `is-inline`, `is-filtered` — keeps the dashed box, because each of them
     answers for a region of a screen and a box is what marks the region out. A picker's
     popover is not a region: it is already a bordered, shadowed panel 228-340px wide, and a
     second bordered box drawn inside it reads as a card the GM might be able to act on.
     The prototype draws it as one line and nothing else, and draws the sibling popover's the
     same way.

     Written AFTER `.is-inline` so a caller that set both still gets the released panel, and
     the tile is released the way `is-inline` releases it rather than resized — a third tile
     size is exactly what that variant's own comment refuses. */
  .manager-empty.is-note {
    place-items: start;
    padding: var(--fab-space-chip);
    border: 0;
    border-radius: 0;
    background: none;
    text-align: left;
  }

  .manager-empty.is-note > div {
    align-items: flex-start;
    gap: var(--fab-space-2xs);
  }

  .manager-empty.is-note > div > i {
    width: auto;
    height: auto;
    border-radius: 0;
    color: var(--fab-text-muted);
    background: none;
    font-size: 10px;
  }

  /* The line at the popover's scale, with the hero title's serif face deliberately dropped. The
     ink is the muted tone, not the subtle one the reference states: at this size the mark is
     small text, and in six of seven palettes the subtle tone composites under the 4.5:1
     floor `openspec/specs/design-system/spec.md` states. */
  .manager-empty.is-note h3 {
    color: var(--fab-text-muted);
    font-family: inherit;
    font-size: 10px;
    font-weight: 500;
    line-height: 1.4;
  }

  .manager-empty.is-note p {
    max-width: none;
    color: var(--fab-text-muted);
    font-size: 10px;
    font-weight: 400;
    line-height: 1.4;
  }

  /* Suggestion rows: the 44px band's 11px corner, filling the panel's width. */
  .manager-empty-suggestions {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    width: 360px;
    max-width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .manager-empty-suggestion {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-3);
    width: 100%;
    min-height: 44px;
    padding: var(--fab-space-2) var(--fab-space-3);
    border: 1px solid var(--fab-border);
    border-radius: 11px;
    background: var(--fab-surface);
    color: var(--fab-text);
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }

  .manager-empty-suggestion:hover {
    background: var(--fab-surface-raised);
  }

  .manager-empty-suggestion-note {
    flex: none;
    color: var(--fab-text-muted);
    font-family: var(--fab-font-mono);
    font-size: 11px;
    font-weight: 400;
  }

  /* The specimen's plain panel on the hero's edge and padding, in the muted ink. */
  .manager-empty.is-filtered {
    align-content: center;
    color: var(--fab-text-muted);
  }

  .manager-empty.is-filtered p {
    color: var(--fab-text-muted);
  }
</style>
