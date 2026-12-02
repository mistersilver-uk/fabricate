/**
 * The Workpiece Status lab states (issue 3089), each over the workpiece library: `statusLibrary`
 * adds the statuses `roaring`, `veneration` and `sealed`, the every-session effects `cool`, `draw`
 * and `strain`, and the actions that apply them. A state is a library made from the workpiece one
 * it is given. This module imports nothing, so the world files that install it share no cycle.
 */
const status = (id, label, maxStacks) => ({ id, label, maxStacks });
const everySession = (id, counterId, op, amount, rules = []) => ({
  id,
  when: { combine: 'all', ...(rules.length > 0 && { rules }) },
  target: { kind: 'counter', counterId },
  op,
  amount,
});
const applies = (id, statusId, amount) => ({
  id,
  when: { combine: 'all' },
  target: { kind: 'status', statusId },
  op: 'apply',
  amount,
});

/** `workpiece` with its statuses, its every-session effects and the actions that apply them. */
export function statusLibrary(workpiece) {
  const library = structuredClone(workpiece);
  const effectsOf = {
    stoke: [applies('kindle', 'roaring', '2')],
    planish: [applies('anoint', 'veneration', '3')],
    normalise: [applies('seal', 'sealed', '')],
  };
  for (const action of library.actions) {
    if (effectsOf[action.id]) action.effects = [...action.effects, ...effectsOf[action.id]];
    if (action.id === 'hammer') {
      action.availability.rules.push({ source: 'status', op: 'in', statusIds: ['roaring'] });
    }
  }
  return {
    ...library,
    statuses: [
      status('roaring', 'Roaring', 1),
      status('veneration', 'Veneration', 2),
      status('sealed', 'Sealed', 1),
    ],
    everySession: [
      everySession('cool', 'heat', 'subtract', '1'),
      everySession('draw', 'heat', 'subtract', '2', [
        { source: 'status', op: 'in', statusIds: ['roaring'] },
      ]),
      everySession('strain', 'integrity', 'subtract', '2', [
        { source: 'counter', counterId: 'heat', op: '>=', value: 70 },
      ]),
    ],
  };
}

/** Faults on purpose: a malformed amount, a repeated name, and an effect applying a deleted status. */
function invalidStatusLibrary(workpiece) {
  const library = statusLibrary(workpiece);
  return {
    ...library,
    statuses: [...library.statuses, status('roaringAgain', 'Roaring', 1)],
    everySession: library.everySession.map((entry) =>
      entry.id === 'cool' ? { ...entry, amount: '1 +' } : entry
    ),
    actions: library.actions.map((action) =>
      action.id === 'stoke'
        ? {
            ...action,
            effects: action.effects.map((effect) =>
              effect.id === 'kindle'
                ? { ...effect, target: { kind: 'status', statusId: 'ghost' } }
                : effect
            ),
          }
        : action
    ),
  };
}

/** What players read of each status and every-session effect, for the player's and Preview's states. */
const DESCRIPTIONS = Object.freeze({
  roaring: 'The forge roars, and the iron takes heat fast.',
  veneration: 'The smith works with care.',
  cool: 'The piece cools between sessions.',
  draw: 'The roaring fire draws heat out of the piece.',
});
const described = (entries) =>
  entries.map((entry) =>
    DESCRIPTIONS[entry.id] ? { ...entry, description: DESCRIPTIONS[entry.id] } : entry
  );

/** `statusLibrary` with what players read of its statuses and every-session effects. */
export function describedStatusLibrary(workpiece) {
  const library = statusLibrary(workpiece);
  return {
    ...library,
    statuses: described(library.statuses),
    everySession: described(library.everySession),
  };
}

/** The manager's Sessions states and the player's `statuses` state. */
export const LAB_STATUS_STATES = Object.freeze({
  sessionRules: statusLibrary,
  // No statuses and no every-session effects, so both sections draw their empty line.
  sessionRulesEmpty: (workpiece) => structuredClone(workpiece),
  sessionRulesInvalid: invalidStatusLibrary,
  // The player's Workpiece and its runs (issue 3089, P5): `sealed` carries no description.
  statuses: describedStatusLibrary,
});
