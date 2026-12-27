/**
 * Which task editor tabs keep the inspector rail. Overview always does, for the player preview;
 * Results does in a mode that draws a try-out roll there, and every other tab goes full width.
 * A mode that adds its rail body (d100 Drops and Failure, Progressive) adds its id here.
 *
 * For whoever adds d100: d100 is not in the sandbox's `ROLLING_BRANCHES`, so whether `tryCheck`
 * and `tryTotal` read its face is unverified; prove it before drawing a total. The Failure tab
 * is not `results`, so keeping the rail there needs `taskTabKeepsRail` itself to change.
 */
export const RESULTS_RAIL_MODES = Object.freeze(['routed']);

/** Whether the editor's `tab` keeps the rail while the system resolves in `mode`. */
export function taskTabKeepsRail(tab, mode) {
  if (tab === 'overview') return true;
  return tab === 'results' && RESULTS_RAIL_MODES.includes(mode);
}
