/**
 * Scroll geometry for a `Shelf` track: its items in a row, in either writing direction.
 * Every delta is physical, so `scrollBy({ left })` applies it as it stands.
 */

/** Sub-pixel slack when judging whether the track sits at an end. */
const EDGE = 1;

const px = (value) => Number.parseFloat(value) || 0;

export const isRtl = (track) => getComputedStyle(track).direction === 'rtl';

export function availability(track) {
  const offset = Math.abs(track.scrollLeft);
  const furthest = track.scrollWidth - track.clientWidth;
  return { overflows: furthest > EDGE, atStart: offset <= EDGE, atEnd: offset >= furthest - EDGE };
}

/** The item of `track` holding `node`, or `null` when `node` is outside every item. */
export function itemOf(track, node) {
  let item = node;
  while (item && item.parentElement !== track) item = item.parentElement;
  return item ?? null;
}

/** How far to scroll to put `item`'s start edge on the track's snap edge. */
function startDelta(track, item) {
  const box = item.getBoundingClientRect();
  const frame = track.getBoundingClientRect();
  const style = getComputedStyle(track);
  return isRtl(track)
    ? box.right - (frame.right - px(style.scrollPaddingRight))
    : box.left - (frame.left + px(style.scrollPaddingLeft));
}

/** How far to scroll to bring `item` wholly inside the track's snap edges; 0 when it is. */
export function intoViewDelta(track, item) {
  const box = item.getBoundingClientRect();
  const frame = track.getBoundingClientRect();
  const style = getComputedStyle(track);
  const low = frame.left + px(style.scrollPaddingLeft);
  const high = frame.right - px(style.scrollPaddingRight);
  if (box.left < low) return box.left - low;
  return box.right > high ? box.right - high : 0;
}

/** The selector of controls that own Left and Right themselves, or hold a descendant that does. */
const ARROW_OWNERS = [
  'input[type="range"]',
  'input[type="radio"]',
  '[role="slider"]',
  '[role="spinbutton"]',
  '[role="radio"]',
  '[role="tab"]',
  '[role="menu"]',
  '[role="listbox"]',
].join(', ');

/** Whether `target` is, or sits inside, a control of `track` that uses Left and Right itself. */
export function ownsArrowKeys(track, target) {
  const owner = target.closest?.(ARROW_OWNERS);
  return Boolean(owner) && track.contains(owner);
}

/**
 * The item a page step lands on: the first whole item at the start edge, moved by as many items as
 * fit across the track, never past either end. Progress is read along the reading direction, so a
 * right-to-left track steps as a left-to-right one does.
 */
export function pageTarget(track, direction) {
  const items = [...track.children];
  const sign = isRtl(track) ? -1 : 1;
  const first = items.findIndex((item) => sign * startDelta(track, item) >= -EDGE);
  const current = first === -1 ? items.length - 1 : first;
  const pitch =
    items.length > 1
      ? Math.abs(items[1].getBoundingClientRect().left - items[0].getBoundingClientRect().left)
      : items[0].getBoundingClientRect().width;
  const perPage = Math.max(1, Math.floor(track.clientWidth / (pitch || 1)));
  return items[Math.min(items.length - 1, Math.max(0, current + direction * perPage))];
}

export const scrollToStart = (track, item, behavior) =>
  track.scrollBy({ left: startDelta(track, item), behavior });
