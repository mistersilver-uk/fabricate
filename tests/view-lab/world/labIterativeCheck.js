/**
 * The iterative check's lab states (issue 3087): Ironworks on a relative routed check with base
 * DC 12 and the difficulty tiers Delicate (DC 16) and Rough (DC 8). `stoke` rolls and picks
 * Delicate; Tempered Blade overrides `strike` to Rough, and Heavy Hinge keeps an override for
 * `quench`, which never rolls, and rolls its other actions against its Check tier, Delicate.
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

/** A roll-under check: the tiers' DCs are targets to stay under. */
const UNDER_CHECK = Object.freeze({
  ...RELATIVE_CHECK,
  evaluation: { direction: 'under' },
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

/** Each state's library edit, routed check and, where it has one, recipe edit. */
export const LAB_CHECK_STATES = Object.freeze({
  checkTiered: { library: tieredLibrary, routed: RELATIVE_CHECK, recipes: overrideRecipes },
  checkNoTiers: { library: tieredLibrary, routed: { ...RELATIVE_CHECK, tiers: [] } },
  // Off, landing on Success; and off with a landing naming no outcome tier.
  checkOff: { library: offLibrary('success'), routed: RELATIVE_CHECK, recipes: overrideRecipes },
  checkOffNoLanding: { library: offLibrary('shattered'), routed: RELATIVE_CHECK },
  checkAdjust: { library: tieredLibrary, routed: ADJUST_CHECK, recipes: overrideRecipes },
  checkCount: { library: tieredLibrary, routed: COUNT_CHECK, recipes: overrideRecipes },
  checkUnder: { library: tieredLibrary, routed: UNDER_CHECK, recipes: overrideRecipes },
  checkUnknownTier: { library: unknownTierLibrary, routed: RELATIVE_CHECK },
});
