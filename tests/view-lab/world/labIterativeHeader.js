/**
 * The Workpiece header's lab states (issue 3212): `longSystemName` renames the seeded Ironworks to a
 * name that stresses the header's one "{system} · {mode}" fact. This module imports nothing.
 */
export const LONG_SYSTEM_NAME =
  'The Grand Imperial Forgecraft Guild of the Seven Burning Mountains';

export const LAB_HEADER_VARIANTS = Object.freeze({
  longSystemName: {
    library: (workpiece) => structuredClone(workpiece),
    system: (system) => {
      system.name = LONG_SYSTEM_NAME;
    },
  },
});
