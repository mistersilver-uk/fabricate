/**
 * Which task editor tabs keep the inspector rail. Overview always does, for the player preview;
 * a mode that draws its own rail body lists the tabs it draws one on, and every other tab goes
 * full width. Routed tries a roll on Results; d100 on Drops (`results`) and reads a failure on
 * Failure; Progressive on Award steps (`results`).
 */
export const RAIL_TABS = Object.freeze({
  routed: Object.freeze(['results']),
  d100: Object.freeze(['results', 'failure']),
  progressive: Object.freeze(['results']),
});

/** The modes whose Results tab, under whatever name the mode gives it, keeps the rail. */
export const RESULTS_RAIL_MODES = Object.freeze(
  Object.keys(RAIL_TABS).filter((mode) => RAIL_TABS[mode].includes('results'))
);

/** Whether the editor's `tab` keeps the rail while the system resolves in `mode`. */
export function taskTabKeepsRail(tab, mode) {
  if (tab === 'overview') return true;
  return Object.hasOwn(RAIL_TABS, mode) && RAIL_TABS[mode].includes(tab);
}
