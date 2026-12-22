/** Whether `node` holds more than it shows, down or across; a single pixel is two sizes' rounding. */
export const overflows = (node) =>
  node.scrollHeight - node.clientHeight > 1 || node.scrollWidth - node.clientWidth > 1;

/**
 * Calls `onChange(overflowing)` with whether `node` overflows, at once and whenever it or a child
 * changes size, until the action is destroyed; a null `onChange` observes nothing.
 */
export function watchOverflow(node, onChange) {
  let report = onChange;
  let observer = null;
  const check = () => report?.(overflows(node));
  function start() {
    if (!report || observer) return;
    const Observer = node.ownerDocument?.defaultView?.ResizeObserver;
    if (typeof Observer === 'function') {
      observer = new Observer(check);
      for (const watched of [node, ...node.children]) observer.observe(watched);
    }
    check();
  }
  function stop() {
    observer?.disconnect();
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
