/**
 * Kindled, the Workpiece Status that owns a test's Action Adjustments: an adjustment no status
 * owns is ignored at runtime and by readiness, so a fixture ties each one to Kindled, lists Kindled
 * in its library and, where an attempt resolves, holds it active in the state.
 */
export const KINDLED = Object.freeze({ id: 'kindled', label: 'Kindled', maxStacks: 1 });
export const KINDLED_ROW = Object.freeze({ statusId: 'kindled', remaining: null, stacks: 1 });
export const KINDLED_TIE = Object.freeze({ source: 'status', op: 'in', statusIds: ['kindled'] });

/** `entry` owned by Kindled: its While leads with the tie, ahead of any rule it authored. */
export const kindledOwned = (entry) => ({
  ...entry,
  when: { combine: 'all', ...entry?.when, rules: [KINDLED_TIE, ...(entry?.when?.rules ?? [])] },
});
