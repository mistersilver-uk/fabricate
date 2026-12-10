/**
 * The iterative smoke fixtures the D0 studio and phase E's forge share, as plain data handed to
 * `page.evaluate`: the routed 1d20 check, the heat/fuel library with its stoke and hammer actions,
 * phase E's copy of it adding the free `steady` and the `feed` action, the one-step recipe block
 * that succeeds at 10 heat, phase E's relative difficulty check with its two rolling actions,
 * phase E's status patch, the circumstance probe's library and recipe block, the result-macro
 * recipe block, and the prerequisite probe's library, prerequisite and recipe block.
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

/** The attempts forge's unchecked `feed` action: its one material, Fuel, is one Coal. */
export const ITERATIVE_SMOKE_FEED = Object.freeze({
  actionId: 'feed',
  materialId: 'fuel',
  optionId: 'coal',
});

/** Phase E's forge library with `feed` last, its Coal option matching `coalComponentId`. */
export function forgeLibraryWithFeed(coalComponentId, feed = ITERATIVE_SMOKE_FEED) {
  const match = { type: 'component', componentId: coalComponentId };
  const option = { id: feed.optionId, quantity: 1, match };
  const feedAction = action(feed.actionId, {
    materials: [{ id: feed.materialId, options: [option] }],
  });
  return {
    ...ITERATIVE_SMOKE_FORGE_LIBRARY,
    actions: [...ITERATIVE_SMOKE_FORGE_LIBRARY.actions, feedAction],
  };
}

/**
 * Phase E's difficulty check, which D0 never sees: a relative 1d20 at base DC 1,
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

/**
 * Phase E's workpiece status patch, merged into the forge library by
 * `mergeStatusPatch` for one step and never seen by D0: `glowing` (one stack), `cool` (Heat down
 * one after every session) and `tend`, an unchecked session action costing nothing. `stokeEffect`
 * is appended to the existing `stoke` action and applies `glowing` for two sessions.
 */
export const ITERATIVE_SMOKE_STATUS_PATCH = Object.freeze({
  statuses: [{ id: 'glowing', label: 'Glowing', maxStacks: 1 }],
  everySession: [
    {
      id: 'cool',
      when: { combine: 'all', rules: [] },
      target: { kind: 'counter', counterId: 'heat' },
      op: 'subtract',
      amount: '1',
    },
  ],
  stokeEffect: {
    id: 'glow',
    when: { combine: 'all' },
    target: { kind: 'status', statusId: 'glowing' },
    op: 'apply',
    amount: '2',
  },
  actions: [action('tend', {})],
});

/** `library` with `patch` merged in: its statuses and every-session effects, `stoke`'s effect, its actions. */
export function mergeStatusPatch(library, patch = ITERATIVE_SMOKE_STATUS_PATCH) {
  const merged = structuredClone(library);
  merged.statuses = [...(merged.statuses ?? []), ...structuredClone(patch.statuses)];
  merged.everySession = [...(merged.everySession ?? []), ...structuredClone(patch.everySession)];
  merged.actions = merged.actions.map((entry) =>
    entry.id === 'stoke'
      ? { ...entry, effects: [...entry.effects, structuredClone(patch.stokeEffect)] }
      : entry
  );
  merged.actions.push(...structuredClone(patch.actions));
  return merged;
}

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

const circumstance = (id, label, range, checkBonus) => ({
  id,
  label,
  tint: null,
  range,
  next: null,
  checkBonus,
});

/**
 * The circumstance probe's library, which D0 never sees: Steady 1–50 at +3, where
 * every run starts, and Hot 51–100, under a constant roll of `75`, so each Crafting Session picks
 * Hot; the checked `strike` spends a session and the free `pause` does not.
 */
export const ITERATIVE_SMOKE_CIRCUMSTANCE_LIBRARY = Object.freeze({
  version: ITERATIVE_LIBRARY_VERSION,
  counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
  actions: [
    action('strike', {
      check: 'roll',
      effects: [heatUp('ring', { combine: 'all' })],
    }),
    action('pause', { usesSession: false }),
  ],
  circumstances: {
    enabled: true,
    startId: 'steady',
    roll: '75',
    list: [
      circumstance('steady', 'Steady', { min: 1, max: 50 }, 3),
      circumstance('hot', 'Hot', { min: 51, max: 100 }, 0),
    ],
  },
});

/** The circumstance probe's recipe block: Heat from 0, done only at 100, so its takes end nothing. */
export const ITERATIVE_SMOKE_CIRCUMSTANCE_RECIPE = Object.freeze({
  counters: [{ counterId: 'heat', start: 0, visible: true }],
  step: {
    actions: { mode: 'all', actionIds: [] },
    hiddenCounterIds: [],
    lockedCounterIds: [],
    success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 100 }],
    failure: [],
  },
});

/**
 * Phase E's result-macro recipe block: Heat starts at 9, so the one `stoke` meets the
 * goal and ends the step at 10. `iterative.check` is `null` there, because `stoke` rolls nothing.
 */
export const ITERATIVE_MACRO_SMOKE_RECIPE = Object.freeze({
  ...ITERATIVE_SMOKE_RECIPE,
  counters: [
    { counterId: 'heat', start: 9, visible: true },
    { counterId: 'fuel', start: 6, visible: true },
  ],
});

/**
 * The prerequisite probe's world Character Prerequisite: a Strength score of 99, which
 * no dnd5e character reaches.
 */
export const ITERATIVE_SMOKE_E6_PREREQUISITE = Object.freeze({
  id: 'smokeTitanStrength',
  name: 'Titan strength',
  path: 'abilities.str.value',
  op: 'gte',
  value: 99,
});

/**
 * The prerequisite probe's library, which only phase E sees: `stoke` costs 2 fuel, which Bellows
 * halves while `kindle` has left the workpiece Kindled, and `temper` requires
 * `ITERATIVE_SMOKE_E6_PREREQUISITE`. The ingot's +2 heat rule joins it once the ingot exists, as
 * `componentRules`.
 */
export const ITERATIVE_SMOKE_E6_LIBRARY = Object.freeze({
  version: ITERATIVE_LIBRARY_VERSION,
  counters: [
    { id: 'heat', label: 'Heat', limit: 'none' },
    { id: 'fuel', label: 'Fuel', limit: 'global', min: 0, max: 10 },
  ],
  statuses: [{ id: 'kindled', label: 'Kindled', maxStacks: 1 }],
  actions: [
    action('stoke', {
      costs: [{ id: 'burn', counterId: 'fuel', amount: '2', needsEnough: true }],
      effects: [heatUp('warm', { combine: 'all' })],
    }),
    action('kindle', {
      effects: [
        { id: 'light', target: { kind: 'status', statusId: 'kindled' }, op: 'apply', amount: '' },
      ],
    }),
    action('temper', {
      prerequisiteIds: [ITERATIVE_SMOKE_E6_PREREQUISITE.id],
      effects: [heatUp('set', { combine: 'all' })],
    }),
  ],
  actionAdjustments: [
    {
      id: 'bellows',
      name: 'Bellows',
      op: 'multiply',
      target: 'cost',
      counterId: 'fuel',
      from: { kind: 'action', actionId: 'stoke' },
      amount: '0.5',
      when: { combine: 'all', rules: [{ source: 'status', op: 'in', statusIds: ['kindled'] }] },
    },
  ],
});

/** The prerequisite probe's recipe block: Heat from 0 and Fuel from 6, done only at 100 heat. */
export const ITERATIVE_SMOKE_E6_RECIPE = Object.freeze({
  ...ITERATIVE_SMOKE_RECIPE,
  step: {
    ...ITERATIVE_SMOKE_RECIPE.step,
    success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 100 }],
  },
});
