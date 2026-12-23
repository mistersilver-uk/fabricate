/** Whether `node` holds more than it shows, down or across; a single pixel is two sizes' rounding. */
export const overflows = (node) =>
  node.scrollHeight - node.clientHeight > 1 || node.scrollWidth - node.clientWidth > 1;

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
