// How much of the library list is drawn. The list is long, so rows are drawn in batches and the
// rest are drawn as the player scrolls near the end; every count and key move works on the whole.

export const FIRST_BATCH = 60;
export const BATCH_STEP = 60;

// A row this close to the end of the scroller (in pixels) starts the next batch.
const NEAR_END = 400;

/** How many rows to draw: the batch so far, the first batch at least, never past the list. */
export function clampRendered(rendered, total) {
  const wanted = Math.max(Number(rendered) || 0, FIRST_BATCH);
  return Math.min(wanted, Math.max(0, total));
}

/** The count that draws the row at `index`, with a batch beyond it so a key press has room. */
export function renderedThrough(rendered, index, total) {
  if (!Number.isInteger(index) || index < 0 || index >= total) return rendered;
  return index < rendered ? rendered : Math.min(total, index + BATCH_STEP);
}

/** Whether the scroller has been read down to its last rows. A scroller with no height says no. */
export function nearEnd({ scrollTop, clientHeight, scrollHeight }) {
  if (!(clientHeight > 0)) return false;
  return scrollHeight - scrollTop - clientHeight <= NEAR_END;
}
