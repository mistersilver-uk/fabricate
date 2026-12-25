<!--
  The card shell (`<Card>`, `library.html`) — a `<section>` that renders its caller's children,
  under an optional head. The module sheet draws its box: radius 11, `--fab-space-4` padding, a 1px
  `--fab-border` edge on `--fab-bg-2`. Its one import is the `watchOverflow` action.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `flush` | boolean | `false` | Only `true` emits `is-flush`, padding 0, for content that runs to the card's edges: a head keeps the card's inset, and a footer holding an edge `Pagination` hands it the rule and the inset. |
  | `tone` | `''` \| `'warning'` \| `'success'` \| `'accent'` \| `'info'` \| `'danger'` | `''` | Emits `is-tone-<tone>`: the family's `-border` edge on its `-soft` fill, and a second, inset edge under forced colours. Anything else draws no tone. In-app callers: `accent` is Crafting Settings' mode-change warning, `success` the salvage ribbon and `info` the waiting salvage roll summary; `warning` and `danger` serve the published seam. |
  | `noteInline` | boolean | `false` | Unpublished. Emits `is-note-inline`: the `note` follows the title on its line, wrapping beneath it when the head is narrow, and the head centres its trailing controls on them. |
  | `fill` | boolean | `false` | Only `true` fills: the card takes the height of the box it is placed in, which must have one, its body scrolls under the head, and the footer stays at the bottom edge. Any other value, a string or a number included, draws the card at its content height. |
  | `bodyLabel` | string | `''` | Names a filled card's scrolling body while it is a Tab stop, when the card has no `title`; with a `title` the title names it. Blank draws no name. |
  | `divided` | boolean | `false` | Published. Only `true` puts the children in the body box and draws a 1px `--fab-border` rule between its direct children, with the same space above and below each and none before the first or after the last, whatever the children are: a hidden child is passed over and an empty body draws nothing. |
  | `chips` | snippet | `undefined` | Published slot (a `span`). Drawn beside the `title` on its line, inside the head, only when a `title` is given: the chips wrap beneath the title once the two do not fit, and never shorten it. |
  | `ariaLabel` | string | `''` | Published. Names a card that has no visible `title`, as its `aria-label`; blank or non-text gives no name, and a `title` always wins, so it never overrides one. |
  | `titleId` | string | `undefined` | Published. The title heading's own `id`, a non-blank string, so a caller can point `aria-labelledby` at it, and a filled card's body is named by it; any other value writes no caller id, and a filled card keeps its own. |
  | `headingLevel` | `1`–`6` | `3` | Published. The title's heading level, so a card under another heading keeps the outline; any other value draws `h3`, and every level draws the same type. |
  | `class` | class string | `''` | An EXTRA class, appended to the primitive's own, never a replacement. |

  Snippets:
  - `title` — the head's heading, at `headingLevel`; the head is drawn only when it is given.
  - `note` / `leading` / `trailing` — the muted line under the title, the element before the
    heading and the controls after it, each drawn only inside a head.
  - `children` — the card's contents, after the head; with `fill` or a `footer` they sit in a body box.
  - `footer` — pinned under a 1px rule after the body, its contents at the end of the line. Drawn
    only when it is given, and a seam slot passed false draws none.

  Rest spread:
  - `{...rest}` lands on the `<section>`, written after `class={…}`; `class` is a named prop, and a
    bare `data-*` on a component tag is spelled `=""`, both per
    `openspec/specs/design-system/spec.md`.

  Keyboard:
  - A filled card's body is a Tab stop only while it overflows, and stays one while it holds focus,
    so a body holding controls is still scrolled by the keyboard. While it is a stop it is a
    `role="region"` named by the title, else by `bodyLabel`, and Fabricate's accent ring is drawn
    around it, in the card's padding, on all four sides.

  Invariants:
  - It declares no font floor and no focus pair, because it owns no control of its own. Pinned by
    `tests/components/re-rooted-controls-host-independence.test.js`.
  - No `as` prop and no scoped `<style>`. A caller rule places a card and never restates its box,
    and a card never contains a card. Pinned by `tests/components/card-drawing-parity.test.js`.
-->
<script>
  import { watchOverflow } from '../actions/watchOverflow.js';

  let {
    flush = false,
    fill = false,
    divided = false,
    tone = '',
    noteInline = false,
    title = undefined,
    note = undefined,
    leading = undefined,
    trailing = undefined,
    chips = undefined,
    footer = undefined,
    bodyLabel = '',
    ariaLabel = '',
    titleId = undefined,
    headingLevel = 3,
    children = undefined,
    class: extraClass = '',
    ...rest
  } = $props();

  const HEADINGS = new Map([
    [1, 'h1'],
    [2, 'h2'],
    [3, 'h3'],
    [4, 'h4'],
    [5, 'h5'],
    [6, 'h6'],
  ]);

  const id = $props.id();
  const heading = $derived(HEADINGS.get(headingLevel) ?? 'h3');
  const filled = $derived(fill === true);
  // The body is a Tab stop only while it overflows, and while it holds focus so Tab never drops it.
  let overflowing = $state(false);
  let stopFocused = $state(false);
  const stop = $derived(filled && (overflowing || stopFocused));
  const stopName = $derived(
    title || typeof bodyLabel !== 'string' ? undefined : bodyLabel.trim() || undefined
  );
  // A visible title names the card; the label is only for a card that has none.
  const cardName = $derived(
    title || typeof ariaLabel !== 'string' ? undefined : ariaLabel.trim() || undefined
  );
  const ownTitleId = $derived(
    typeof titleId === 'string' && titleId.trim() !== '' ? titleId : undefined
  );
  const headingId = $derived(ownTitleId ?? (filled ? `${id}-title` : undefined));
  const boxed = $derived(filled || divided === true || Boolean(footer));
  const classes = $derived(['fabricate-card', extraClass].filter(Boolean).join(' '));
</script>

<section
  class={classes}
  class:is-flush={flush === true}
  class:is-tone-warning={tone === 'warning'}
  class:is-tone-success={tone === 'success'}
  class:is-tone-accent={tone === 'accent'}
  class:is-tone-info={tone === 'info'}
  class:is-tone-danger={tone === 'danger'}
  class:is-note-inline={noteInline === true}
  class:is-fill={filled}
  aria-label={cardName}
  {...rest}
>
  {#if title}
    {#snippet titleHeading()}
      <svelte:element this={heading} class="fab-card-title" id={headingId}
        >{@render title()}</svelte:element
      >
    {/snippet}
    <div class="fab-card-head">
      <div class="fab-card-identity">
        {#if leading}<span class="fab-card-leading">{@render leading()}</span>{/if}
        <div class="fab-card-heading">
          {#if chips}
            <div class="fab-card-title-row">
              {@render titleHeading()}
              <span class="fab-card-chips">{@render chips()}</span>
            </div>
          {:else}
            {@render titleHeading()}
          {/if}
          {#if note}<p class="fab-card-note">{@render note()}</p>{/if}
        </div>
      </div>
      {#if trailing}<span class="fab-card-trailing">{@render trailing()}</span>{/if}
    </div>
  {/if}
  {#if boxed}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="fab-card-body"
      class:is-divided={divided === true}
      use:watchOverflow={filled ? (next) => (overflowing = next) : null}
      role={stop && (title || stopName) ? 'region' : undefined}
      tabindex={stop ? 0 : undefined}
      aria-labelledby={stop && title ? headingId : undefined}
      aria-label={stop ? stopName : undefined}
      data-keyboard-focus="true"
      onfocus={() => (stopFocused = stop)}
      onblur={() => (stopFocused = false)}
    >
      {@render children?.()}
    </div>
    {#if footer}<div class="fab-card-footer">{@render footer()}</div>{/if}
  {:else}
    {@render children?.()}
  {/if}
</section>
