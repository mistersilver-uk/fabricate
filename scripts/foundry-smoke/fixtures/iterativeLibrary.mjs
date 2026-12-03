/**
 * The iterative smoke fixtures the D0 studio and phase E's forge share, as plain data handed to
 * `page.evaluate`: the routed 1d20 check, the heat/fuel library with its stoke and hammer actions,
 * phase E's copy of it adding the free `steady`, the one-step recipe block that succeeds at 10
 * heat, and phase E's relative difficulty check with its two rolling actions.
 */
import { ITERATIVE_LIBRARY_VERSION } from '../../../src/systems/normalize/iterativeLibrary.js';

const action = (id, extra) => ({
  id,
  label: id,
  categories: [],
  usesSession: true,
  availability: { combine: 'all', rules: [] },
  costs: [],
  check: 'none',
  effects: [],
  ...extra,
});

const heatUp = (id, when) => ({
  id,
  when,
  target: { kind: 'counter', counterId: 'heat' },
  op: 'add',
  amount: '1',
});

/** `craftingCheck.routed`: a miss below 10, a hit from 10. */
export const ROUTED_D20_CHECK = Object.freeze({
  rollFormula: '1d20',
  type: 'fixed',
  fixedOutcomes: [
    { id: 'miss', name: 'Miss', success: false, start: 1, end: 9 },
    { id: 'hit', name: 'Hit', success: true, start: 10, end: 20 },
  ],
});

/** The system's `iterative` library: an unbounded Heat, a global Fuel, Stoke and a rolled Hammer. */
export const ITERATIVE_SMOKE_LIBRARY = Object.freeze({
  version: ITERATIVE_LIBRARY_VERSION,
  counters: [
    { id: 'heat', label: 'Heat', limit: 'none' },
    { id: 'fuel', label: 'Fuel', limit: 'global', min: 0, max: 10 },
  ],
  actions: [
    action('stoke', {
      costs: [{ id: 'burn', counterId: 'fuel', amount: '1', needsEnough: true }],
      effects: [heatUp('warm', { combine: 'all' })],
    }),
    action('hammer', {
      check: 'roll',
      effects: [heatUp('strike', { combine: 'all', success: true })],
    }),
  ],
});

/** Phase E's forge library: the shared one plus `steady`, which spends no session; D0 never sees it. */
export const ITERATIVE_SMOKE_FORGE_LIBRARY = Object.freeze({
  ...ITERATIVE_SMOKE_LIBRARY,
  actions: [...ITERATIVE_SMOKE_LIBRARY.actions, action('steady', { usesSession: false })],
});

/**
 * Phase E's difficulty check (issue 3087), which D0 never sees: a relative 1d20 at base DC 1,
 * which every roll meets, with an `impossible` tier at DC 100, which every roll misses. `great` is
 * authored before `hit`, so the least demanding success tier is not the first authored one.
 */
export const ITERATIVE_SMOKE_DIFFICULTY_CHECK = Object.freeze({
  rollFormula: '1d20',
  type: 'relative',
  dc: 1,
  thresholdMode: 'meet',
  relativeOutcomes: [
    { id: 'miss', name: 'Miss', success: false, dc: -100 },
    { id: 'great', name: 'Great', success: true, dc: 10 },
    { id: 'hit', name: 'Hit', success: true, dc: 0 },
  ],
  tiers: [{ id: 'impossible', name: 'Impossible', dc: 100 }],
});

/** Two rolling actions with no effects: one at the check's default, one at its `impossible` tier. */
export const ITERATIVE_SMOKE_DIFFICULTY_ACTIONS = Object.freeze([
  action('hammerDefault', { check: 'roll' }),
  action('hammerImpossible', { check: 'roll', difficulty: { tierId: 'impossible' } }),
]);

/** A recipe's `iterative` block: Heat from 0 and Fuel from 6, done at 10 heat. */
export const ITERATIVE_SMOKE_RECIPE = Object.freeze({
  counters: [
    { counterId: 'heat', start: 0, visible: true },
    { counterId: 'fuel', start: 6, visible: true },
  ],
  step: {
    actions: { mode: 'all', actionIds: [] },
    hiddenCounterIds: [],
    lockedCounterIds: [],
    success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 10 }],
    failure: [],
  },
});
