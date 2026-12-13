/**
 * The cards of the Workpiece `iterative-cards` piece as the Preview card reads them, keyed by the
 * state each is mounted in. `L` renders a journal key to its token, `lost` a subtract chip, and
 * `USES` is the label the test passes for a material it draws.
 */
export function workpieceCardRows({ L, lost, USES }) {
  const HAMMER = {
    action: 'hammer',
    state: 'ready',
    note: 'rolls',
    label: 'Hammer',
    name: 'Hammer',
    meta: 'Draw the metal out.',
    noteText: L('Card.Rolls', { check: L('Card.CheckName') }),
    chips: [lost(2, 'Integrity'), lost(10, 'Heat')],
    badge: true,
    disabled: false,
  };
  const STOKE = {
    action: 'stoke',
    state: 'ready',
    note: 'hazard',
    label: 'Stoke the forge',
    name: 'Stoke the forge',
    meta: 'Feed the fire.',
    noteText: L('Card.HazardAtLeast', {
      counter: 'Heat',
      effects: lost('1', 'Integrity'),
      threshold: 30,
      value: 40,
    }),
    chips: [lost('1', 'Integrity')],
    badge: false,
    disabled: false,
  };
  const CARDS = {
    ready: HAMMER,
    busy: {
      ...HAMMER,
      state: 'busy',
      note: 'working',
      label: L('Card.Busy', { action: 'Hammer' }),
      noteText: L('Card.Working', { session: 2 }),
    },
    disabled: { ...STOKE, state: 'disabled', disabled: true },
    materials: { ...STOKE, chips: [lost('1', 'Integrity'), USES] },
    'all-hammer': HAMMER,
    'all-planish': {
      action: 'planish',
      state: 'ready',
      note: 'cost',
      label: 'Planish',
      name: 'Planish',
      meta: 'Even the surface with light blows.',
      noteText: L('Card.Short', { amount: 50, counter: 'Heat', value: 40 }),
      chips: [lost(50, 'Heat')],
      badge: true,
      disabled: false,
    },
    'all-stoke': STOKE,
    'all-normalise': {
      action: 'normalise',
      state: 'ready',
      note: 'needs',
      label: 'Normalise',
      name: 'Normalise',
      meta: 'Relax the stress in the steel.',
      noteText: L('Card.Needs', {
        needs: L('Rule.Counter', { counter: 'Shape', op: '≥', value: 40 }),
      }),
      chips: [lost(30, 'Heat')],
      badge: false,
      disabled: false,
    },
    'all-fitHilt': {
      action: 'fitHilt',
      state: 'ready',
      note: 'setup',
      label: 'Fit the hilt',
      name: 'Fit the hilt',
      meta: 'Seat the hilt on the tang.',
      noteText: L('Card.Setup'),
      chips: [],
      badge: false,
      disabled: false,
    },
  };
  return CARDS;
}
