<!--
  A titled row of items that scrolls sideways and snaps to whole items: the title, a hint, View all
  and previous and next buttons over a track the caller fills. It draws nothing with no items.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `title` | localized string | `''` | The region's name and its heading's text; the arrow names and View all's name carry it. |
  | `level` | `2` to `6` | `2` | The heading level; any other value draws `2`. |
  | `hint` | localized string | `''` | One line beside the title, ellipsized at a floor of 8ch and written in full as its `title`; none draws none. |
  | `items` | `{ id }[]` | `[]` | Each `id` is unique. Only the first 12 are drawn; View all counts every item. The track clips a focus ring reaching more than 4px outside an item. |
  | `itemWidth` | number of px | `330` | The width of one item, capped at 86% of the track. |
  | `onViewAll` | function | `undefined` | Draws the View all button; the caller opens the whole set. |
  | `class` | class string | `''` | An extra class, appended to the root's own. |

  Snippets:
  - `item(item, index)` — the content of one item, drawn in a list item of the track. Its own
    controls stay in the Tab order.

  Rest spread:
  - `{...rest}` lands on the root `<section>`, written after `class` and the naming.

  Invariants:
  - The arrows are drawn only while the items overflow, and each is unavailable at its own end.
  - Left and Right move focus to the next item that has a control, without wrapping; a text
    control, a slider, spin button, radio, tab, menu or listbox, a modified key, a handled key and a
    composition keep the key — pinned by `tests/components/shelf-mounted.test.js`.
  - An arrow that leaves while it holds focus hands focus to View all, else to the first item's
    control.
  - Page steps and focus land on whole items — pinned by
    `tests/components/shelf-rendered.test.js`.
-->
<script>
  import { getContext, untrack } from 'svelte';

  import { fill } from '../../../utils/fillPlaceholders.js';
  import { localizeWith } from '../../../utils/localizeWithFallback.js';
  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { isTextControl } from '../util/backNavigationInput.js';
  import { focusables } from '../util/modalFocus.js';
  import {
    availability,
    intoViewDelta,
    isRtl,
    itemOf,
    ownsArrowKeys,
    pageTarget,
    scrollToStart,
  } from '../util/shelfScroll.js';
  import Button from './Button.svelte';
  import IconButton from './IconButton.svelte';

  const MAX_ITEMS = 12;

  let {
    title = '',
    level = 2,
    hint = '',
    items = [],
    itemWidth = 330,
    onViewAll = undefined,
    item: itemContent = undefined,
    class: extraClass = '',
    ...rest
  } = $props();

  const localize = getContext(APP_LOCALIZER);
  const copy = (key, fallback, values) =>
    fill(localizeWith(localize, key, undefined, fallback), values);

  const uid = $props.id();
  const headingId = `fab-shelf-${uid}-title`;
  const shown = $derived(items.slice(0, MAX_ITEMS));

  let track = $state(null);
  let overflows = $state(false);
  let atStart = $state(true);
  let atEnd = $state(true);
  let rtl = $state(false);

  let actions = $state(null);
  let viewAll = $state(null);

  // Arrows that leave while one holds focus hand it to View all, else to the first item's control.
  function keepFocus(fits) {
    if (!fits || !actions?.contains(actions.ownerDocument.activeElement)) return;
    (viewAll ?? focusables(track.firstElementChild)[0])?.focus({ preventScroll: true });
  }

  function measure() {
    if (!track) return;
    const next = availability(track);
    keepFocus(overflows && !next.overflows);
    ({ overflows, atStart, atEnd } = next);
    rtl = isRtl(track);
  }

  $effect(() => {
    void shown;
    if (!track) return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    for (const cell of track.children) observer.observe(cell);
    // Untracked, so an overflow change does not rebuild the observer.
    untrack(measure);
    return () => observer.disconnect();
  });

  const motion = () =>
    globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

  function page(direction) {
    scrollToStart(track, pageTarget(track, direction), motion());
  }

  function reveal(event) {
    const cell = itemOf(track, event.target);
    const delta = cell ? intoViewDelta(track, cell) : 0;
    if (delta) track.scrollBy({ left: delta, behavior: motion() });
  }

  function move(event) {
    const { key } = event;
    if (key !== 'ArrowLeft' && key !== 'ArrowRight') return;
    if (event.defaultPrevented || event.isComposing) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (isTextControl(event.target) || ownsArrowKeys(track, event.target)) return;
    const cells = [...track.children];
    const at = cells.indexOf(itemOf(track, event.target));
    if (at === -1) return;
    const step = (key === 'ArrowRight') !== rtl ? 1 : -1;
    for (let next = at + step; next >= 0 && next < cells.length; next += step) {
      const target = focusables(cells[next])[0];
      if (!target) continue;
      event.preventDefault();
      target.focus({ preventScroll: true });
      return;
    }
  }
</script>

{#if shown.length > 0}
  <section
    class={['fab-shelf', extraClass]}
    aria-labelledby={headingId}
    style:--fab-shelf-item-width="{itemWidth}px"
    {...rest}
  >
    <div class="fab-shelf-head">
      {#if level === 3}
        <h3 class="fab-shelf-title" id={headingId}>{title}</h3>
      {:else if level === 4}
        <h4 class="fab-shelf-title" id={headingId}>{title}</h4>
      {:else if level === 5}
        <h5 class="fab-shelf-title" id={headingId}>{title}</h5>
      {:else if level === 6}
        <h6 class="fab-shelf-title" id={headingId}>{title}</h6>
      {:else}
        <h2 class="fab-shelf-title" id={headingId}>{title}</h2>
      {/if}
      {#if hint}<span class="fab-shelf-hint" title={hint}>{hint}</span>{/if}
      <div class="fab-shelf-actions" bind:this={actions}>
        {#if onViewAll}
          <Button
            bind:element={viewAll}
            size="28"
            icon="fas fa-layer-group"
            ariaLabel={copy('FABRICATE.Common.Shelf.ViewAllNamed', 'View all ({count}), {title}', {
              count: items.length,
              title,
            })}
            onclick={onViewAll}
            >{copy('FABRICATE.Common.Shelf.ViewAll', 'View all ({count})', {
              count: items.length,
            })}</Button
          >
        {/if}
        {#if overflows}
          <IconButton
            size="28"
            icon={rtl ? 'fas fa-chevron-right' : 'fas fa-chevron-left'}
            ariaLabel={copy('FABRICATE.Common.Shelf.Previous', 'Earlier in {title}', { title })}
            unavailable={atStart}
            onclick={() => page(-1)}
          />
          <IconButton
            size="28"
            icon={rtl ? 'fas fa-chevron-left' : 'fas fa-chevron-right'}
            ariaLabel={copy('FABRICATE.Common.Shelf.Next', 'More in {title}', { title })}
            unavailable={atEnd}
            onclick={() => page(1)}
          />
        {/if}
      </div>
    </div>
    <!-- The keys and focus are the items' own, bubbling to the list. -->
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <ul
      class="fab-shelf-track"
      role="list"
      bind:this={track}
      onscroll={measure}
      onkeydown={move}
      onfocusin={reveal}
    >
      {#each shown as entry, index (entry.id)}
        <li class="fab-shelf-item">{@render itemContent?.(entry, index)}</li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .fab-shelf {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .fab-shelf-head {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .fab-shelf-title {
    flex: 0 1 auto;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
    color: var(--fab-text);
    font-family: var(--fab-font-serif);
    font-size: 15px;
    font-weight: 600;
    line-height: 1.25;
  }

  .fab-shelf-hint {
    flex: 1 1 0;
    min-width: 8ch;
    overflow: hidden;
    color: var(--fab-text-muted);
    font-size: 10.5px;
    line-height: 1.5;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fab-shelf-actions {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--fab-space-1);
    margin-inline-start: auto;
  }

  .fab-shelf-track {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: min(var(--fab-shelf-item-width), 86%);
    gap: var(--fab-space-3);
    margin: calc(-1 * var(--fab-space-1));
    padding: var(--fab-space-1);
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-padding: var(--fab-space-1);
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
    list-style: none;
  }

  .fab-shelf-track::-webkit-scrollbar {
    display: none;
  }

  .fab-shelf-item {
    min-width: 0;
    margin: 0;
    padding: 0;
    scroll-snap-align: start;
  }
</style>
