/**
 * Captures every scrolled element under a root and puts each back after the view is drawn again.
 * An element is addressed by its child-index path and a signature; one that is missing or does
 * not match yet is retried until the deadline and never scrolled while it mismatches.
 */

export const SCROLL_RESTORE_WINDOW_MS = 1000;
export const SCROLL_RESTORE_INTERVAL_MS = 50;

const signatureOf = (element) =>
  `${element.tagName}|${element.id}|${element.getAttribute?.('class') ?? ''}|${element.getAttribute?.('role') ?? ''}`;

function pathTo(root, element) {
  const path = [];
  for (let node = element; node !== root; node = node.parentElement) {
    path.unshift(Array.prototype.indexOf.call(node.parentElement.children, node));
  }
  return path;
}

function resolve(root, path) {
  let node = root;
  for (const index of path) node = node?.children?.[index];
  return node ?? null;
}

/**
 * @param {Element} root
 * @returns {Array<{ path: number[], signature: string, top: number, left: number }>}
 */
export function captureScrollers(root) {
  if (!root) return [];
  const found = [];
  for (const element of [root, ...root.querySelectorAll('*')]) {
    // The root is always recorded: it is shared by every tab, so one left at the top must say so.
    if (element === root || element.scrollTop > 0 || element.scrollLeft > 0) {
      found.push({
        path: pathTo(root, element),
        signature: signatureOf(element),
        top: element.scrollTop,
        left: element.scrollLeft,
      });
    }
  }
  return found;
}

function apply(root, scroller) {
  const element = resolve(root, scroller.path);
  if (!element || signatureOf(element) !== scroller.signature) return 'pending';
  element.scrollTop = scroller.top;
  element.scrollLeft = scroller.left;
  const reached =
    Math.abs(element.scrollTop - scroller.top) < 1 &&
    Math.abs(element.scrollLeft - scroller.left) < 1;
  return reached ? 'done' : 'pending';
}

/**
 * Restore each scroller, retrying the ones a list has not yet grown tall enough for.
 *
 * @param {Element} root
 * @param {ReturnType<typeof captureScrollers>} scrollers
 * @param {AbortSignal} signal Stops the retries at once.
 * @param {{ windowMs?: number, intervalMs?: number }} [timing]
 * @returns {Promise<void>} Settles when every scroller is restored, aborted or timed out.
 */
export async function restoreScrollers(root, scrollers, signal, timing = {}) {
  const { windowMs = SCROLL_RESTORE_WINDOW_MS, intervalMs = SCROLL_RESTORE_INTERVAL_MS } = timing;
  let pending = scrollers;
  const deadline = Date.now() + windowMs;
  while (pending.length > 0 && !signal.aborted) {
    pending = pending.filter((scroller) => apply(root, scroller) === 'pending');
    if (pending.length === 0 || Date.now() >= deadline) break;
    await new Promise((done) => setTimeout(done, intervalMs));
  }
}
