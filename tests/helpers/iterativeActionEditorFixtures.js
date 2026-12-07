/** The Crafting Action editor suite's library, routed check, recipes and per-code draft edits. */
import { CIRCUMSTANCE_READINESS_MESSAGES } from '../../src/systems/iterative/circumstanceReadiness.js';

import { craftingAction as action } from './iterativeAttemptFixtures.js';

export const counter = (id, label) => ({ id, label, limit: 'none' });
export const effect = (id, extra = {}) => ({
  id,
  when: { combine: 'all' },
  target: { kind: 'counter', counterId: 'heat' },
  op: 'add',
  amount: '1',
  ...extra,
});
export const LIBRARY = Object.freeze({
  version: 2,
  counters: [counter('heat', 'Heat'), counter('temper', 'Temper')],
  actions: [
    action('strike', 'Strike', {
      categories: ['Forging'],
      check: 'roll',
      costs: [{ id: 'spend', counterId: 'heat', amount: '1', needsEnough: true }],
      effects: [
        effect('shape', { name: 'Shape', target: { kind: 'counter', counterId: 'temper' } }),
      ],
    }),
    action('quench', 'Quench', { categories: ['Fire'], usesSession: false }),
    action('chain', 'Chain <i>x</i>', {
      availability: {
        combine: 'all',
        rules: [{ source: 'previousAction', actionIds: ['strike'] }],
      },
    }),
  ],
});
export const HIT = {
  type: 'fixed',
  rollFormula: '1d20',
  fixedOutcomes: [{ id: 'hit', name: 'Hit', success: true, start: 10 }],
};
export const RECIPES = [
  {
    id: 'r-blade',
    name: 'Blade',
    iterative: { counters: [{ counterId: 'heat', start: 0 }] },
    steps: [
      {
        name: 'Forge',
        iterative: {
          actions: { mode: 'only', actionIds: ['strike'] },
          success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 3 }],
        },
      },
    ],
  },
];

// One draft per action-scoped readiness code, each edited through the editor's own seam.
export const CODES = {
  iterativeUnknownCounter: (d) => {
    d.costs[0].counterId = 'ore';
  },
  iterativeInvalidExpression: (d) => {
    d.costs[0].amount = '2 +';
  },
  iterativeExplodeUnbounded: (d) => {
    d.effects[0].amount = '1d6x>=1';
  },
  iterativeInvalidRule: (d) => {
    d.availability.rules = [{ source: 'counter' }];
  },
  iterativeUnknownAction: (d) => {
    d.availability.rules = [{ source: 'previousAction', actionIds: ['ghost'] }];
  },
  iterativeInvalidEntry: (d) => {
    d.costs[0].id = 'Bad id';
  },
  iterativeUnknownCheckOutcome: (d) => {
    d.effects[0].when = { combine: 'all', checkOutcomeIds: ['ghost'] };
  },
  iterativeCheckFactWithoutCheck: (d) => {
    d.check = 'none';
    d.effects[0].when = { combine: 'all', success: true };
  },
};

// Raised on the action and counted by the pill and the Notice; no field of this editor marks them.
const material = (option) => [{ id: 'fuel', options: [{ id: 'pick', quantity: 1, ...option }] }];
export const MATERIAL_CODES = {
  iterativeUnknownMaterial: (d) => {
    d.materials = material({ match: { type: 'component', componentId: 'ghost' } });
  },
  iterativeMaterialCurrencyOff: (d) => {
    d.materials = material({ match: { type: 'currency', unit: 'gp', amount: 5 } });
  },
  // An amount reading an undefined Recipe Value; it has no field mark of its own.
  iterativeUnknownRecipeValue: (d) => {
    d.costs[0].amount = '@recipe.ghost';
  },
  // A status rule naming no status; it has no field mark of its own.
  iterativeUnknownStatus: (d) => {
    d.availability.rules = [{ source: 'status', op: 'in', statusIds: ['ghost'] }];
  },
};

export const recipeOrSystem = [
  'iterativeNoCounters',
  'iterativeNoSuccessRule',
  'iterativeInvalidNumber',
  'iterativeBoundsInverted',
  'iterativeStartOutOfBounds',
  'iterativeNoAllowedActions',
  'iterativeCheckUnavailable',
  'iterativeMultiStepOff',
  'iterativeSuccessLineOnFailureGroup',
  'iterativeFinalStepProducesNothing',
  'iterativeVersionUnsupported',
  'iterativeExpressionBoundUnset',
  'iterativeSessionSupplyInvalid',
  'iterativeCheckLandingUnknown',
];
// Raised on the action by the live routed check, not by its draft; the missing-roll test pins it.
export const routedCheckCodes = ['iterativeActionCheckUnavailable'];
// Raised on the action's own difficulty, which the Check card's difficulty field marks.
export const difficultyCodes = [
  'iterativeUnknownDifficultyTier',
  'iterativeDifficultyInvalidForKind',
];
// Library rows of Modifiers, Recipe Values and start rules, a step value, and the
// action's prerequisites, which have no editor field.
export const libraryRowCodes = [
  'iterativeInvalidAdjustment',
  'iterativeAdjustmentMatchesNothing',
  'iterativeInvalidRecipeValue',
  'iterativeStepValueUnused',
  'iterativeInvalidStartRule',
  'iterativeUnknownPrerequisite',
];
// A status library row, which has no editor.
export const statusRowCodes = ['iterativeStatusNameInvalid'];
// Raised on the circumstance library or a recipe.
export const circumstanceCodes = Object.keys(CIRCUMSTANCE_READINESS_MESSAGES);
