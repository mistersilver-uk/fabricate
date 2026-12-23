/** Whether `node` holds more than it shows, down or across; a single pixel is two sizes' rounding. */
export const overflows = (node) =>
  node.scrollHeight - node.clientHeight > 1 || node.scrollWidth - node.clientWidth > 1;

/**
 * Writes `--fab-data-table-view`, the width `node` shows, on `node` while it is scrolled sideways
 * and removes it at its starting edge, so a caption wider than the table can hold the width of the
 * view. It reads the box on a scroll, and on a resize only while scrolled, so a table nobody
 * scrolls is left alone and nothing is observed. A right-to-left box scrolls to negative offsets.
 */
export function pinCaption(node) {
  let observer = null;
  const release = () => {
    observer?.disconnect();
    observer = null;
  };
  const write = () => node.style.setProperty('--fab-data-table-view', `${node.clientWidth}px`);
  const hold = () => {
    if (node.scrollLeft === 0) {
      release();
      node.style.removeProperty('--fab-data-table-view');
      return;
    }
    write();
    const { ResizeObserver } = node.ownerDocument?.defaultView ?? {};
    if (observer || typeof ResizeObserver !== 'function') return;
    observer = new ResizeObserver(write);
    observer.observe(node);
  };
  node.addEventListener('scroll', hold, { passive: true });
  return {
    destroy() {
      node.removeEventListener('scroll', hold);
      release();
    },
  };
}

/**
 * Calls `onChange(overflowing)` with whether `node` overflows, at once and whenever it or a child
 * changes size or is swapped, until the action is destroyed; a null `onChange` observes nothing.
 */
export function watchOverflow(node, onChange) {
  let report = onChange;
  let observer = null;
  let swaps = null;
  const check = () => report?.(overflows(node));
  function start() {
    if (!report || observer) return;
    const { ResizeObserver, MutationObserver } = node.ownerDocument?.defaultView ?? {};
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(check);
      const watchAll = () => {
        observer.disconnect();
        for (const watched of [node, ...node.children]) observer.observe(watched);
      };
      watchAll();
      if (typeof MutationObserver === 'function') {
        // Observing a new child reports its first size, so a swap needs no check of its own.
        swaps = new MutationObserver(watchAll);
        swaps.observe(node, { childList: true });
      }
    }
    check();
  }
  function stop() {
    swaps?.disconnect();
    observer?.disconnect();
    swaps = null;
    observer = null;
  }
  start();
  return {
    update(next) {
      report = next;
      if (report) start();
      else stop();
    },
    destroy: stop,
  };
}
