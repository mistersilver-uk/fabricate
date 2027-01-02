<!-- Svelte 5 runes mode -->
<!--
  `NavSidebar`'s `labelled` rows and groups, drawn from `managerNavItems.js` entries.
  Its own file because `NavSidebar`'s scoped `<style>` would stamp its hash on every row here.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `entries` | model rows and `kind: 'group'` groups | `[]` | rendered in order; a row with an `img` draws that picture in place of its `icon` glyph, and a `tint`, a bare `--fab-tag-*` key, inks the glyph, `verdant`, `azure` and `mauve` mixed halfway to `--fab-text` |
  | `itemClass` | class string | `''` | appended to every top-level row and group parent |
  | `groupClasses` | `{[groupId]: class}` | `{}` | one group's own class beside `manager-nav-group` |
  | `childClasses` | `{[groupId]: class}` | `{}` | appended to every child row of that group |

  Invariants:
  - A row with no `active` carries exactly its base class; a disabled row or locked chevron is
    described by a visually hidden reason — pinned by `tests/components/nav-sidebar-mounted.test.js`.
  - A `tierGated` row draws the premium padlock after its marks, hidden from assistive technology;
    a `reveal` row, and the active row, scroll themselves into view within the nav, once each time
    they start revealing.
-->
<script>
  let { entries = [], itemClass = '', groupClasses = {}, childClasses = {} } = $props();

  // `base`, the caller's `extra` class, then the pill slot a row with no `active` does not carry.
  function rowClass(base, extra, item) {
    const classes = extra ? `${base} ${extra}` : base;
    return item.active === undefined ? classes : `${classes} ${item.active ? 'is-active' : ''}`;
  }

  const reasonId = (domId) => `${domId}-reason`;

  // The tags too dark for 3:1 on a selected row ink halfway to the text colour, as `Medallion`'s
  // tile glyph does. A key that is not a bare palette word paints nothing, since it is interpolated.
  const MIXED_TINTS = new Set(['verdant', 'azure', 'mauve']);
  function tintInk(tint) {
    if (typeof tint !== 'string' || !/^[a-z]+$/.test(tint)) return undefined;
    const tag = `var(--fab-tag-${tint})`;
    return MIXED_TINTS.has(tint) ? `color-mix(in srgb, ${tag} 50%, var(--fab-text))` : tag;
  }

  const scrolls = (element) =>
    /auto|scroll/.test(globalThis.getComputedStyle(element).overflowY) &&
    element.scrollHeight > element.clientHeight;

  // The nav when it scrolls, else the nearest scrolling ancestor up to the rail (a stacked rail
  // scrolls whole, its nav being `overflow: visible`). Never the page or the window.
  function scrollerOf(nav) {
    if (scrolls(nav)) return nav;
    const rail = nav.closest('.manager-rail');
    for (let ancestor = rail && nav.parentElement; ancestor; ancestor = ancestor.parentElement) {
      if (scrolls(ancestor)) return ancestor;
      if (ancestor === rail) break;
    }
    return null;
  }

  // Moves that scroller's own `scrollTop` and only when the row is clipped, so a row already in
  // view does not scroll. A row with no box (a collapsed rail hides its sub-items)
  // has nothing to reveal, and a pinned block over the scroller's top edge hides what is beneath it.
  function scrollNavTo(node) {
    const nav = node.closest('.manager-nav');
    if (!nav || !node.getClientRects().length) return;
    const scroller = scrollerOf(nav);
    if (!scroller) return;
    const row = node.getBoundingClientRect();
    let top = scroller.getBoundingClientRect().top + scroller.clientTop;
    for (const child of scroller.children) {
      if (globalThis.getComputedStyle(child).position === 'sticky') {
        top = Math.max(top, child.getBoundingClientRect().bottom);
      }
    }
    const bottom =
      scroller.getBoundingClientRect().top + scroller.clientTop + scroller.clientHeight;
    if (row.top < top) scroller.scrollTop += row.top - top;
    else if (row.bottom > bottom) scroller.scrollTop += row.bottom - bottom;
  }

  // A stable function, so a row that stays revealed across re-renders is not scrolled again. It
  // checks again when the nav or its rail changes size (a window resize, a web font swapping in),
  // so the active row is not left clipped by a scroller that shrank after it mounted.
  function revealRow(node) {
    scrollNavTo(node);
    const nav = node.closest('.manager-nav');
    if (!nav || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => scrollNavTo(node));
    observer.observe(nav);
    const rail = nav.closest('.manager-rail');
    if (rail) observer.observe(rail);
    return () => observer.disconnect();
  }
</script>

{#snippet row(item, base, extra, expanded)}
  <button
    type="button"
    class={rowClass(base, extra, item)}
    data-keyboard-focus="true"
    id={item.domId}
    {...item.hooks}
    title={item.title ?? item.disabledReason}
    aria-label={item.ariaLabel}
    aria-labelledby={item.ariaLabelledBy}
    aria-current={item.current}
    aria-controls={item.controls}
    aria-expanded={expanded}
    aria-disabled={item.disabled ? 'true' : undefined}
    aria-describedby={item.disabledReason ? reasonId(item.domId) : item.ariaDescribedBy}
    disabled={item.disabled}
    onclick={item.onSelect}
    {@attach (item.reveal || item.active) && revealRow}
  >
    {#if item.img}<img class="manager-nav-img" src={item.img} alt="" />{:else}<i
        class={item.icon}
        style:color={tintInk(item.tint)}
        aria-hidden="true"
      ></i>{/if}
    <span class="manager-nav-label" id={item.labelId}>{item.label}</span>
    <!-- A record count, an issue badge naming its unit and an unsaved marker of its own shape stay
         distinguishable; "Soon" is a word, not a count. -->
    {#each item.markers as marker (marker.kind)}
      {#if marker.kind === 'count'}
        <!-- The unit sits inside the count, so the collapsed rail that hides the count hides it too. -->
        <span class="manager-nav-count"
          >{marker.value}{#if marker.label}<span class="visually-hidden">{` ${marker.label}`}</span
            >{/if}</span
        >
      {:else if marker.kind === 'dirty'}
        <span class="manager-nav-dirty-marker" {...marker.hooks} role="img" aria-label={marker.name}
        ></span>
      {:else if marker.kind === 'issues'}
        <span
          class="manager-nav-issue-badge"
          {...marker.hooks}
          id={marker.domId}
          role="img"
          aria-label={marker.name}>{marker.count}</span
        >
      {:else if marker.kind === 'planned'}
        <span class="manager-nav-planned">{marker.text}</span>
      {:else if marker.kind === 'premium'}
        <!-- The chip is muted, never removed, once a companion holds the surface. -->
        <span
          class={`manager-nav-premium ${marker.installed ? 'is-installed' : ''}`}
          id={marker.domId}
          {...marker.hooks}
          >{#if marker.icon}<i class={marker.icon} aria-hidden="true"></i><span
              class="manager-nav-premium-text">{marker.text}</span
            >{:else}{marker.text}{/if}</span
        >
      {/if}
    {/each}
    {#if item.tierGated}
      <span class="manager-nav-lock" {...item.lockHooks}
        ><i class="fas fa-lock" aria-hidden="true"></i></span
      >
    {/if}
  </button>
  {#if item.disabledReason}
    <span class="visually-hidden" id={reasonId(item.domId)}>{item.disabledReason}</span>
  {/if}
{/snippet}

{#each entries as entry (entry.id)}
  {#if entry.kind === 'group'}
    {@const groupClass = groupClasses[entry.id] ? `${groupClasses[entry.id]} ` : ''}
    <div
      class={`manager-nav-group ${groupClass}${entry.expanded ? 'is-expanded' : ''}`}
      {...entry.hooks}
    >
      {@render row(
        entry.parent,
        'manager-nav-button manager-nav-parent',
        itemClass,
        entry.expanded
      )}
      <button
        type="button"
        class="manager-nav-toggle"
        data-keyboard-focus="true"
        id={entry.toggle.domId}
        {...entry.toggle.hooks}
        aria-label={entry.toggle.label}
        aria-controls={entry.submenu.domId}
        aria-expanded={entry.expanded}
        disabled={entry.locked}
        aria-disabled={entry.locked}
        aria-describedby={entry.locked ? reasonId(entry.submenu.domId) : undefined}
        title={entry.lockedReason}
        onclick={entry.toggle.onToggle}
      >
        <i class={entry.expanded ? 'fas fa-chevron-up' : 'fas fa-chevron-down'} aria-hidden="true"
        ></i>
      </button>
      {#if entry.locked}
        <span class="visually-hidden" id={reasonId(entry.submenu.domId)}>{entry.lockedReason}</span>
      {/if}
      {#if entry.expanded}
        <div
          class="manager-nav-submenu"
          id={entry.submenu.domId}
          {...entry.submenu.hooks}
          role="group"
          aria-label={entry.submenu.label}
        >
          {#each entry.children as child (child.id)}
            {@render row(child, 'manager-nav-subitem', childClasses[entry.id])}
          {/each}
        </div>
        {#if entry.callout}
          <p class="manager-nav-callout" {...entry.callout.hooks}>
            <span class="manager-nav-callout-kicker">
              <i class="fas fa-lock" aria-hidden="true"></i>
              {entry.callout.kicker}
            </span>
            {entry.callout.note}
          </p>
        {/if}
      {/if}
    </div>
  {:else}
    {@render row(entry, 'manager-nav-button', itemClass)}
  {/if}
{/each}
