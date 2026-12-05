/**
 * The iterative check's lab states (issue 3087): Ironworks on a relative routed check with base
 * DC 12 and the difficulty tiers Delicate (DC 16) and Rough (DC 8). `stoke` rolls and picks
 * Delicate; Tempered Blade overrides `strike` to Rough, and Heavy Hinge keeps an override for
 * `quench`, which never rolls, and rolls its other actions against its Check tier, Delicate.
 * `checkPerActionTiers` (issue 3144) is a count check whose actions each take their own tiers.
 */
import { LAB_SYSTEM_IDS, recipe } from './labContent.js';

const TIERS = Object.freeze([
  { id: 'delicate', name: 'Delicate', dc: 16 },
  { id: 'rough', name: 'Rough', dc: 8 },
]);

const RELATIVE_CHECK = Object.freeze({
  type: 'relative',
  rollFormula: '1d20',
  dc: 12,
  thresholdMode: 'meet',
  tiers: TIERS,
  relativeOutcomes: [
    { id: 'failure', name: 'Failure', dc: -10, success: false },
    { id: 'success', name: 'Success', dc: 0, success: true },
    { id: 'great', name: 'Great Success', dc: 5, success: true },
  ],
  fixedOutcomes: [],
});

/** A character-value check: Delicate adds 2 and Rough takes 3 off. */
const ADJUST_CHECK = Object.freeze({
  ...RELATIVE_CHECK,
  evaluation: { target: { source: 'attribute', expression: '@abilities.str.value' } },
  tiers: [
    { id: 'delicate', name: 'Delicate', adjustment: 2 },
    { id: 'rough', name: 'Rough', adjustment: -3 },
  ],
});

/** A count check: Delicate needs 3 successes and Rough 1; Open sets none and inherits the check's own. */
const COUNT_CHECK = Object.freeze({
  ...RELATIVE_CHECK,
  rollFormula: '4d10',
  evaluation: {
    product: 'count',
    pool: { die: 10, base: '4', threshold: '6', required: 2 },
  },
  tiers: [
    { id: 'delicate', name: 'Delicate', successes: 3 },
    { id: 'rough', name: 'Rough', successes: 1 },
    { id: 'open', name: 'Open' },
  ],
});

/**
 * A count check needing 2 successes, with Great (at the need), Pass (one under) and Short (two
 * under). A custom pick of 1 success takes Great and Pass, and a pick of 0 only Great.
 */
const PER_ACTION_CHECK = Object.freeze({
  ...COUNT_CHECK,
  tiers: [],
  relativeOutcomes: [
    { id: 'great', name: 'Great', dc: 0, success: true },
    { id: 'pass', name: 'Pass', dc: -1, success: true },
    { id: 'short', name: 'Short', dc: -2, success: false },
  ],
});

/** A roll-under check: the tiers' DCs are targets to stay under. */
const UNDER_CHECK = Object.freeze({
  ...RELATIVE_CHECK,
  evaluation: { direction: 'under' },
});

/** A pass/fail check (issue 3210): the relative check with only its Failure and Success tiers. */
const PASS_FAIL_CHECK = Object.freeze({
  ...RELATIVE_CHECK,
  relativeOutcomes: RELATIVE_CHECK.relativeOutcomes.slice(0, 2),
});

/** `stoke` rolls the check at the Delicate tier. */
const tieredLibrary = (library) => ({
  ...library,
  actions: library.actions.map((action) =>
    action.id === 'stoke'
      ? { ...action, check: 'roll', difficulty: { tierId: 'delicate' } }
      : action
  ),
});

/** `stoke` picks a tier the check does not have. */
const unknownTierLibrary = (library) => ({
  ...tieredLibrary(library),
  actions: tieredLibrary(library).actions.map((action) =>
    action.id === 'stoke' ? { ...action, difficulty: { tierId: 'gone' } } : action
  ),
});

/** `stoke` picks 1 success (Great, Pass), `strike` rolls at the default (all three), `pin` picks 0 (Great alone). */
const perActionLibrary = (library) => ({
  ...library,
  actions: [
    ...library.actions.map((action) => {
      if (action.id === 'stoke') return { ...action, check: 'roll', difficulty: { successes: 1 } };
      return action;
    }),
    {
      id: 'pin',
      label: 'Set the pin',
      icon: 'fas fa-thumbtack',
      categories: ['Forging'],
      usesSession: true,
      availability: { combine: 'all', rules: [] },
      costs: [],
      check: 'roll',
      difficulty: { successes: 0 },
      effects: [
        {
          id: 'seat',
          when: { combine: 'all' },
          target: { kind: 'counter', counterId: 'heat' },
          op: 'add',
          amount: '1',
        },
      ],
    },
  ],
});

/** Heavy Hinge starts at Heat 3 and allows `stoke`, `strike` and `pin`, each its own difficulty. */
function perActionRecipes(content) {
  content.recipes.push(
    recipe('iw-r-hinge', 'Heavy Hinge', LAB_SYSTEM_IDS.IRONWORKS, 'tools/smithing/anvil.webp', {
      categories: ['Forging'],
      iterative: {
        counters: [
          { counterId: 'heat', start: 3 },
          { counterId: 'temper', start: 0 },
        ],
        step: {
          actions: { mode: 'only', actionIds: ['stoke', 'strike', 'pin'] },
          success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 12 }],
        },
      },
    })
  );
}

const offLibrary = (landingOutcomeId) => (library) => ({
  ...tieredLibrary(library),
  check: { enabled: false, landingOutcomeId },
});

const overrideOf = (actionId, tierId) => ({ actionId, difficulty: { tierId } });

/** Blade overrides `strike`; Hinge, whose Check tier is Delicate, overrides `quench`. */
function overrideRecipes(content) {
  const blade = content.recipes.find((entry) => entry.id === 'iw-r-blade');
  if (blade) {
    blade.iterative = { ...blade.iterative, actionDifficulty: [overrideOf('strike', 'rough')] };
  }
  content.recipes.push(
    recipe('iw-r-hinge', 'Heavy Hinge', LAB_SYSTEM_IDS.IRONWORKS, 'tools/smithing/anvil.webp', {
      categories: ['Forging'],
      checkTierId: 'delicate',
      iterative: {
        counters: [{ counterId: 'heat', start: 0 }],
        actionDifficulty: [overrideOf('quench', 'rough')],
        step: {
          actions: { mode: 'only', actionIds: ['stoke', 'strike'] },
          success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 7 }],
        },
      },
    })
  );
}

/** Blade allows only `quench`, which never rolls, and overrides nothing: its adder has no action. */
function adderNoneRecipes(content) {
  const blade = content.recipes.find((entry) => entry.id === 'iw-r-blade');
  if (!blade) return;
  const step = { ...blade.iterative?.step, actions: { mode: 'only', actionIds: ['quench'] } };
  blade.iterative = { ...blade.iterative, actionDifficulty: [], step };
}

/** Each state's library edit, routed check and, where it has one, recipe edit. */
export const LAB_CHECK_STATES = Object.freeze({
  checkTiered: { library: tieredLibrary, routed: RELATIVE_CHECK, recipes: overrideRecipes },
  checkNoTiers: { library: tieredLibrary, routed: { ...RELATIVE_CHECK, tiers: [] } },
  checkAdderNone: { library: tieredLibrary, routed: RELATIVE_CHECK, recipes: adderNoneRecipes },
  // Off, landing on Success; and off with a landing naming no outcome tier.
  checkOff: { library: offLibrary('success'), routed: RELATIVE_CHECK, recipes: overrideRecipes },
  checkOffNoLanding: { library: offLibrary('shattered'), routed: RELATIVE_CHECK },
  checkAdjust: { library: tieredLibrary, routed: ADJUST_CHECK, recipes: overrideRecipes },
  checkCount: { library: tieredLibrary, routed: COUNT_CHECK, recipes: overrideRecipes },
  checkPerActionTiers: {
    library: perActionLibrary,
    routed: PER_ACTION_CHECK,
    recipes: perActionRecipes,
  },
  checkUnder: { library: tieredLibrary, routed: UNDER_CHECK, recipes: overrideRecipes },
  checkUnknownTier: { library: unknownTierLibrary, routed: RELATIVE_CHECK },
  checkPassFail: { library: tieredLibrary, routed: PASS_FAIL_CHECK },
  checkNamed: { library: tieredLibrary, routed: { ...RELATIVE_CHECK, name: 'Smithing check' } },
});
