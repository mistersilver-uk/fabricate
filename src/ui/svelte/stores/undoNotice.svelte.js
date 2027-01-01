// The one undo notice a window shows at a time: what happened, the way to take it back, and how
// long it stays. It holds no domain state and calls no host API; the caller says what undoing
// does and which token its state must still carry for the notice to be true.

const DURATION_MS = 9000;

const BROWSER_TIMERS = Object.freeze({
  set: (run, ms) => globalThis.setTimeout(run, ms),
  clear: (id) => globalThis.clearTimeout(id),
});

/**
 * `show({ title, detail, token, undo, extra, focusAfter })` replaces any notice. `token` is the
 * value the caller's state must keep for `keepWhile(token)` to leave it standing. The notice
 * expires after `duration`, or once nothing holds it (`hold(source, true)`) when that has passed.
 */
export function createUndoNotice({ duration = DURATION_MS, timers = BROWSER_TIMERS } = {}) {
  let current = $state.raw(null);
  let timer = null;
  let expired = false;
  let serial = 0;
  const holds = new Set();

  function stop() {
    if (timer !== null) timers.clear(timer);
    timer = null;
  }

  function clear() {
    stop();
    holds.clear();
    expired = false;
    current = null;
  }

  function expire() {
    timer = null;
    if (holds.size > 0) expired = true;
    else clear();
  }

  function show(notice) {
    stop();
    holds.clear();
    expired = false;
    serial += 1;
    current = { ...notice, id: serial };
    timer = timers.set(expire, duration);
  }

  function hold(source, on) {
    if (!current) return;
    if (on) {
      holds.add(source);
      return;
    }
    holds.delete(source);
    if (expired && holds.size === 0) clear();
  }

  /** Clears the notice when the state it describes has moved on by another route. */
  function keepWhile(token) {
    if (current && current.token !== token) clear();
  }

  function undo() {
    const run = current?.undo;
    clear();
    run?.();
  }

  return {
    get current() {
      return current;
    },
    show,
    clear,
    dismiss: clear,
    hold,
    keepWhile,
    undo,
  };
}
