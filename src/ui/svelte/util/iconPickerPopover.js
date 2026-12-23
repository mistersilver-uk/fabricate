const DEFAULT_LAYOUT_OPTIONS = Object.freeze({
  minWidth: 260,
  maxWidth: 360,
  gap: 6,
  viewportMargin: 16,
  preferredMaxHeight: 380,
  minUsableHeight: 160,
  horizontalAlign: 'right'
});

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}


/**
 * The options list's own max height, floored to a whole number of rows.
 *
 * The popover's `maxHeight` is derived from the viewport, so the space left for the list after
 * the search field and the popover's padding is an arbitrary number of pixels. Left to fill it,
 * the list slices its last row in half at the viewport edge, and the slice sits directly against
 * the popover's bottom padding — which reads as a rendering fault rather than as "more below".
 *
 * Flooring is deliberately silent about the leftover pixels: they stay as popover padding, which
 * is where a reader expects slack. Returning `null` when the caller supplies no measurements is
 * what keeps this back-compatible — a caller that does not measure rows gets the previous
 * behaviour rather than a guessed height.
 *
 * @param {number} maxHeight The popover's own max height.
 * @param {object} options `rowPitch` (row height + the gap between rows), `chromeHeight`
 *   (everything in the popover that is not the list: its padding, the search field, the gap) and
 *   `listExtra` (height rendered INSIDE the list that no pitch can see).
 * @returns {number|null} The list's max height, or `null` when it cannot be derived.
 */
function floorListToWholeRows(maxHeight, options) {
  const rowPitch = Number(options?.rowPitch) || 0;
  const chromeHeight = Number(options?.chromeHeight) || 0;
  // HEIGHT RENDERED INSIDE THE LIST THAT NO PITCH CAN SEE. `rowPitch` is a row's border box plus
  // the list's `row-gap`, and an outer margin on a row sits outside that box — the extra gap the
  // sheet puts under a pinned row is the case. It is subtracted BEFORE the floor, because it
  // competes with the rows for the same space, and added back AFTER it, because the list's own
  // box is what has to contain it. Counting it as popover chrome does only the first half, which
  // changes the row COUNT and leaves the list exactly one margin too short for what it renders.
  const listExtra = Number(options?.listExtra) || 0;
  if (rowPitch <= 0) return null;

  const available = maxHeight - chromeHeight - listExtra;
  // A popover too short for even one row still shows one, clipped: refusing to render the list
  // at all would be a worse answer than a cramped one, and the caller cannot open a picker with
  // no options in it.
  const rows = Math.max(1, Math.floor(available / rowPitch));
  // `rows` pitches minus the trailing gap: N rows carry only N-1 gaps between them, so keeping
  // the last gap would reintroduce exactly the sliver this exists to remove.
  const trailingGap = Number(options?.rowGap) || 0;
  return Math.max(0, rows * rowPitch - trailingGap + listExtra);
}

export function computeIconPickerPopoverLayout(triggerRect, viewport, options = {}) {
  const resolvedRect = triggerRect && typeof triggerRect === 'object' ? triggerRect : null;
  const viewportWidth = Number(viewport?.width) || 0;
  const viewportHeight = Number(viewport?.height) || 0;

  if (!resolvedRect || viewportWidth <= 0 || viewportHeight <= 0) return null;

  const gap = Number(options.gap) || DEFAULT_LAYOUT_OPTIONS.gap;
  const viewportMargin = Number(options.viewportMargin) || DEFAULT_LAYOUT_OPTIONS.viewportMargin;
  const preferredMaxHeight = Number(options.preferredMaxHeight) || DEFAULT_LAYOUT_OPTIONS.preferredMaxHeight;
  const minUsableHeight = Number(options.minUsableHeight) || DEFAULT_LAYOUT_OPTIONS.minUsableHeight;
  const requestedMinWidth = Number(options.minWidth) || DEFAULT_LAYOUT_OPTIONS.minWidth;
  const requestedMaxWidth = Number(options.maxWidth) || DEFAULT_LAYOUT_OPTIONS.maxWidth;
  const horizontalAlign = options.horizontalAlign === 'left' ? 'left' : DEFAULT_LAYOUT_OPTIONS.horizontalAlign;
  const requestedMinLeft = Number.isFinite(Number(options.minLeft))
    ? Number(options.minLeft)
    : viewportMargin;
  const requestedMaxRight = Number.isFinite(Number(options.maxRight))
    ? Number(options.maxRight)
    : viewportWidth - viewportMargin;
  const minLeft = clamp(requestedMinLeft, 0, Math.max(0, viewportWidth - viewportMargin));
  const maxRight = clamp(
    requestedMaxRight,
    minLeft,
    Math.max(minLeft, viewportWidth - viewportMargin)
  );

  const availableWidth = Math.max(0, maxRight - minLeft);
  if (availableWidth <= 0) return null;

  const minWidth = Math.min(requestedMinWidth, availableWidth);
  const maxWidth = Math.max(minWidth, Math.min(requestedMaxWidth, availableWidth));
  const triggerWidth = Math.max(0, Number(resolvedRect.width) || 0);
  // Opt-in: a caller that measures its content passes `contentWidth`, and the panel
  // grows to it before the ceiling clips it. Absent, it is 0 and the width is the previous one.
  const contentWidth = Math.max(0, Number(options.contentWidth) || 0);
  const width = clamp(Math.max(triggerWidth, minWidth, contentWidth), minWidth, maxWidth);

  const triggerLeft = Number(resolvedRect.left) || 0;
  const triggerRight = Number(resolvedRect.right) || 0;
  const triggerTop = Number(resolvedRect.top) || 0;
  const triggerBottom = Number(resolvedRect.bottom) || 0;
  const maxLeft = Math.max(minLeft, maxRight - width);
  const preferredLeft = horizontalAlign === 'left'
    ? triggerLeft
    : triggerRight - width;

  const left = clamp(preferredLeft, minLeft, maxLeft);

  const spaceBelow = Math.max(0, viewportHeight - triggerBottom - gap - viewportMargin);
  const spaceAbove = Math.max(0, triggerTop - gap - viewportMargin);
  const placement = spaceBelow < minUsableHeight && spaceAbove > spaceBelow ? 'top' : 'bottom';
  const availableHeight = placement === 'top' ? spaceAbove : spaceBelow;
  const fallbackHeight = Math.max(spaceAbove, spaceBelow);
  const maxHeight = Math.min(
    preferredMaxHeight,
    Math.max(availableHeight, Math.min(minUsableHeight, fallbackHeight))
  );

  const listMaxHeight = floorListToWholeRows(maxHeight, options);

  if (placement === 'top') {
    return {
      placement,
      left,
      width,
      bottom: Math.max(viewportMargin, viewportHeight - triggerTop + gap),
      maxHeight,
      listMaxHeight
    };
  }

  return {
    placement,
    left,
    width,
    top: Math.max(viewportMargin, triggerBottom + gap),
    maxHeight,
    listMaxHeight
  };
}

/** The pixels a label's text lacks in its box, unrounded where the document can measure a range. */
function labelShortfall(label) {
  const range = label.ownerDocument?.createRange?.();
  if (typeof range?.getBoundingClientRect !== 'function') {
    return label.scrollWidth - label.clientWidth;
  }
  range.selectNodeContents(label);
  return range.getBoundingClientRect().width - label.getBoundingClientRect().width;
}

/** A shortfall at or below this is float noise in an unclipped label, not a clip. */
const CLIP_TOLERANCE = 0.01;

/** The widest width each open panel has needed; a panel element lives for one open. */
const grownPanelWidths = new WeakMap();

/**
 * The width a Select panel needs to draw its widest option label whole.
 *
 * `.fabricate-select-label` clips with an ellipsis, so its text's own width exceeds the label's box
 * by exactly the pixels it lacks. The panel needs its CURRENT width plus the largest such
 * shortfall, which keeps the row chrome (padding, tick, indent, glyph, badge) out of the arithmetic.
 * Both widths are read unrounded: `scrollWidth` and `clientWidth` are whole pixels, and a nested
 * row's label, squeezed by its indent, can lack a fraction of one more than they report.
 *
 * The answer never falls during one open. A panel grown to fit clips nothing, so the shortfall
 * alone would read `0` on the next pass and shrink it back to the clipping width, and the width
 * would then hang on how many passes ran.
 *
 * @param {{popover?: Element|null}} [targets] The panel element.
 * @returns {{contentWidth: number}} `0` when nothing is measurable, which leaves the layout alone.
 */
export function measureWidestOptionLabel({ popover } = {}) {
  if (!popover?.querySelectorAll) return { contentWidth: 0 };
  let shortfall = 0;
  for (const label of popover.querySelectorAll('.fabricate-select-label')) {
    shortfall = Math.max(shortfall, labelShortfall(label));
  }
  const current = popover.getBoundingClientRect().width;
  const measured = shortfall > CLIP_TOLERANCE ? Math.ceil(current + shortfall) : 0;
  const contentWidth = Math.max(measured, grownPanelWidths.get(popover) ?? 0);
  if (contentWidth > 0) grownPanelWidths.set(popover, contentWidth);
  return { contentWidth };
}
