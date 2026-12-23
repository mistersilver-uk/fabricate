/**
 * The keys of a manual-activation radio group: arrows, Home and End move focus among `radios` and
 * choose nothing, the left and right arrows swapping under `rtl`, and Enter clicks the focused
 * radio once per press. Modified keys and every other key pass through untouched.
 */
const STEPS = Object.freeze({
  ArrowDown: () => 1,
  ArrowUp: () => -1,
  ArrowRight: (dir) => (dir === 'rtl' ? -1 : 1),
  ArrowLeft: (dir) => (dir === 'rtl' ? 1 : -1),
});

/** Handles `event` on one of `radios`, the group's radios in order. */
export function roamRadios(event, radios) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const radio = event.currentTarget;
  if (event.key === 'Enter') {
    event.preventDefault();
    if (!event.repeat) radio.click();
    return;
  }
  const step = Object.hasOwn(STEPS, event.key) ? STEPS[event.key] : null;
  if (!step && event.key !== 'Home' && event.key !== 'End') return;
  event.preventDefault();
  const at = radios.indexOf(radio);
  const count = radios.length;
  const next = step
    ? radios[(at + step(getComputedStyle(radio).direction) + count) % count]
    : radios.at(event.key === 'Home' ? 0 : -1);
  next?.focus();
}
