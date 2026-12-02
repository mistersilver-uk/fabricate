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

/** `stoke` rolls the check at the Delicate tier. */
const tieredLibrary = (library) => ({
  ...library,
  actions: library.actions.map((action) =>
    action.id === 'stoke'
      ? { ...action, check: 'roll', difficulty: { tierId: 'delicate' } }
      : action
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
});
