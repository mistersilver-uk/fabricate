<!--
  The flat identity tile used by recipe rows and inspectors: the real linked image when the caller
  resolves one, and a Font Awesome glyph when it does not. An import-free leaf, so the CALLER
  resolves the image and passes a plain string.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `art` | resolved image path | `''` | Falsy renders the glyph fallback. Named for the artwork it carries rather than for an element's `src`. |
  | `src` | DEPRECATED alias for `art` | `''` | Kept for ONE release so an out-of-tree caller is not broken by the rename; `art` wins where both are passed. Delete it, and this row, in the next release. |
  | `icon` / `size` / `glyph` | Font Awesome classes / px | see source / `40` / `''` | The glyph used when `art` is falsy, the tile's edge length (whose corner follows its art rung: 6 at 22 and 24, 7 at 26, 28, 30 and 32, 11 at 44, else 9), and the glyph's own font size for a tile large enough that the default reads as a speck. `glyph` is a prop rather than a `size`-derived calc because deriving it would re-type all ~40 medallions at once. |
  | `alt` | string | `''` | Image alt text, passed EXPLICITLY wherever `art` is set; the contract is that the decision was TAKEN. `medallion-art-contract.test.js` reds on an art-bearing call site that names no `alt`, and on one reaching for the deprecated alias to escape it. |
  | `tint` | bare `--fab-tag-*` key | `''` | Recolours the GLYPH and nothing else. Unset is byte-identical to the shipped render, because the glyph reads the token through a `var()` fallback. |
  | `variant` | `''` \| `'glyph-chip'` | `''` | The tile as an UNBORDERED slate chip. Anything else resolves to `''`, so a medallion that does not ask for it is byte-identical to what shipped. |
  | `tone` | `''` \| `'success'` \| `'danger'` \| `'accent'` \| `'warning'` \| `'info'` | `''` | Paints the edge, ground and glyph in that family's `-border`, `-soft` and `-text` tokens, as the library's toned `<IconChip>` specimens do; a rolled die face reads qualified or cancelled by it, and `accent` marks a chosen option's chip. `warning` and `info` have no in-app caller and serve the published seam. It outranks `tint`, and `variant` `'glyph-chip'` draws no edge. Anything else resolves to `''`. |
  | `ink` | `''` \| `'success'` \| `'danger'` \| `'neutral'` \| `'accent'` \| `'warning'` \| `'info'` | `''` | Inks the GLYPH alone on the unchanged slate ground: a family's `-text` token, as the Checks simulator's result-card icon reads success or failure, or `--fab-text-secondary` for `neutral`. It outranks `tint`, and it outranks `tone` on the glyph. Anything else resolves to `''`. |
  | `text` | a string of one to three letter, number, punctuation or symbol code points, or a finite number that writes as one | unset | Draws that text in the tile's mono face at the rung's glyph size, in place of the art and the glyph. Anything else draws the art or glyph as unset. The text is decoration, hidden from assistive technology, so the caller says it in words beside the tile. `tint` and `ink` recolour the glyph alone and never reach it. |

  Invariants:
  - FLAT BY CONTRACT: the surface is `--fab-bg-3`, or a `tone`'s flat `-soft` token, never a gradient
    (`tests/components/flat-ui-style-contract.test.js`). The reference paints the chip variant with a
    gradient, so a `backgroundColor` compare against it stays a recorded deviation.
  - THE TINT RECOLOURS THE GLYPH ALONE, which also raises glyph-to-ground contrast, and it is
    validated to a bare palette key before interpolation into the `style` attribute; the leading
    `--fab-tag-` is tolerated because `TintPickerButton` accepts both spellings.
  - THE `glyph-chip` VARIANT OWNS ONE THING, THE ABSENT BORDER, which is what a caller cannot
    otherwise express; its size and colour stay the existing props.
-->
<script>
  let {
    art = '',
    src = '',
    icon = 'fas fa-scroll',
    size = 40,
    alt = '',
    tint = '',
    glyph = 0,
    variant = '',
    tone = '',
    ink = '',
    text = '',
  } = $props();

  const TONES = ['success', 'danger', 'accent', 'warning', 'info'];
  const INKS = ['success', 'danger', 'neutral', 'accent', 'warning', 'info'];

  const safeTone = $derived(TONES.includes(tone) ? tone : '');
  const safeInk = $derived(INKS.includes(ink) ? ink : '');

  // One to three code points, each a letter, number, punctuation or symbol that draws: marks,
  // separators, controls and the default-ignorable and blank code points never do.
  const DRAWN_TEXT = /^[\p{L}\p{N}\p{P}\p{S}]{1,3}$/u;
  const BLANK_TEXT = /[\p{Default_Ignorable_Code_Point}\u2800]/u;
  const safeText = $derived.by(() => {
    const written = typeof text === 'number' && Number.isFinite(text) ? String(text) : text;
    return typeof written === 'string' && DRAWN_TEXT.test(written) && !BLANK_TEXT.test(written)
      ? written
      : '';
  });

  const isGlyphChip = $derived(String(variant ?? '') === 'glyph-chip');

  const artPath = $derived(art || src);

  const boxHeight = $derived(Math.max(0, Number(size) || 0));
  const glyphPx = $derived(Math.max(0, Number(glyph) || 0));

  // The art ladder's corner at each rung (design-system spec, "Geometry comes from the published
  // ladders"); 34, 36, 38 and a size off the ladder keep the shipped 9.
  const RUNG_CORNERS = { 22: 6, 24: 6, 26: 7, 28: 7, 30: 7, 32: 7, 44: 11 };
  const corner = $derived(RUNG_CORNERS[boxHeight] ?? 9);

  const safeTint = $derived(
    /^[a-z0-9-]+$/.test(String(tint || '').replace(/^--fab-tag-/, ''))
      ? String(tint).replace(/^--fab-tag-/, '')
      : ''
  );
  const boxStyle = $derived(
    `width:${boxHeight}px;height:${boxHeight}px` +
      (glyphPx ? `;--fab-medallion-glyph:${glyphPx}px` : '') +
      (safeTint ? `;--fab-medallion-tint:var(--fab-tag-${safeTint})` : '')
  );
</script>

<span
  class="fab-medallion"
  class:is-glyph-chip={isGlyphChip}
  class:is-corner-6={corner === 6}
  class:is-corner-7={corner === 7}
  class:is-corner-11={corner === 11}
  class:is-tone-success={safeTone === 'success'}
  class:is-tone-danger={safeTone === 'danger'}
  class:is-tone-accent={safeTone === 'accent'}
  class:is-tone-warning={safeTone === 'warning'}
  class:is-tone-info={safeTone === 'info'}
  class:is-ink-success={safeInk === 'success'}
  class:is-ink-danger={safeInk === 'danger'}
  class:is-ink-neutral={safeInk === 'neutral'}
  class:is-ink-accent={safeInk === 'accent'}
  class:is-ink-warning={safeInk === 'warning'}
  class:is-ink-info={safeInk === 'info'}
  data-medallion={safeText ? 'text' : artPath ? 'image' : 'glyph'}
  data-medallion-tint={safeTint || undefined}
  style={boxStyle}
>
  {#if safeText}
    <span class="fab-medallion-text" aria-hidden="true">{safeText}</span>
  {:else if artPath}
    <img class="fab-medallion-img" src={artPath} {alt} />
  {:else}
    <i class={icon} aria-hidden="true"></i>
  {/if}
</span>

<style>
  .fab-medallion {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    border: 1px solid var(--fab-border);
    border-radius: 9px;
    color: var(--fab-medallion-tint, var(--fab-accent));
    background: var(--fab-bg-3);

    font-size: var(--fab-medallion-glyph, 0.9rem);
  }

  .fab-medallion.is-glyph-chip {
    border: 0;
  }

  /* The mid-tone tags sit under 3:1 on a lit tile, so their glyph is pulled halfway to the text ink. */
  .fab-medallion:is(
    [data-medallion-tint='verdant'],
    [data-medallion-tint='azure'],
    [data-medallion-tint='mauve']
  ) {
    color: color-mix(in srgb, var(--fab-medallion-tint) 50%, var(--fab-text));
  }

  .fab-medallion.is-corner-6 {
    border-radius: 6px;
  }

  .fab-medallion.is-corner-7 {
    border-radius: 7px;
  }

  .fab-medallion.is-corner-11 {
    border-radius: 11px;
  }

  .fab-medallion.is-tone-success {
    border-color: var(--fab-success-border);
    color: var(--fab-success-text);
    background: var(--fab-success-soft);
  }

  .fab-medallion.is-tone-success .fab-medallion-text {
    color: var(--fab-success-text);
  }

  .fab-medallion.is-tone-danger {
    border-color: var(--fab-danger-border);
    color: var(--fab-danger-text);
    background: var(--fab-danger-soft);
  }

  .fab-medallion.is-tone-danger .fab-medallion-text {
    color: var(--fab-danger-text);
  }

  .fab-medallion.is-tone-accent {
    border-color: var(--fab-accent-border);
    color: var(--fab-accent-text);
    background: var(--fab-accent-soft);
  }

  .fab-medallion.is-tone-accent .fab-medallion-text {
    color: var(--fab-accent-text);
  }

  .fab-medallion.is-tone-warning {
    border-color: var(--fab-warning-border);
    color: var(--fab-warning-text);
    background: var(--fab-warning-soft);
  }

  .fab-medallion.is-tone-warning .fab-medallion-text {
    color: var(--fab-warning-text);
  }

  .fab-medallion.is-tone-info {
    border-color: var(--fab-info-border);
    color: var(--fab-info-text);
    background: var(--fab-info-soft);
  }

  .fab-medallion.is-tone-info .fab-medallion-text {
    color: var(--fab-info-text);
  }

  .fab-medallion.is-ink-success {
    color: var(--fab-success-text);
  }

  .fab-medallion.is-ink-danger {
    color: var(--fab-danger-text);
  }

  .fab-medallion.is-ink-neutral {
    color: var(--fab-text-secondary);
  }

  .fab-medallion.is-ink-accent {
    color: var(--fab-accent-text);
  }

  .fab-medallion.is-ink-warning {
    color: var(--fab-warning-text);
  }

  .fab-medallion.is-ink-info {
    color: var(--fab-info-text);
  }

  .fab-medallion-text {
    font-family: var(--fab-font-mono);
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;
    color: var(--fab-text);
  }

  .fab-medallion-img {
    width: 100%;
    height: 100%;
    border: 0;
    object-fit: cover;
  }
</style>
