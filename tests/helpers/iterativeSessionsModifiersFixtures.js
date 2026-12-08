/** The library the Sessions Modifiers and Recipe values suite mounts, its bare form, and the recipe naming a value. */
import { ITERATIVE_LIBRARY_VERSION } from '../../src/systems/normalize/iterativeLibrary.js';

import { craftingAction as action } from './iterativeAttemptFixtures.js';

export const counter = (id, label) => ({ id, label, limit: 'none' });
export const adjustment = (id, name, extra = {}) => ({
  id,
  name,
  op: 'add',
  target: 'cost',
  counterId: null,
  from: { kind: 'all' },
  amount: '1',
  when: { combine: 'all', rules: [] },
  ...extra,
});
export const LIBRARY = Object.freeze({
  version: ITERATIVE_LIBRARY_VERSION,
  counters: [counter('heat', 'Heat'), counter('integrity', 'Integrity')],
  actions: [
    action('stoke', 'Stoke', {
      categories: ['Fire'],
      costs: [{ id: 'fuel', counterId: 'heat', amount: '2', needsEnough: true }],
    }),
    action('planish', 'Planish', {
      categories: ['Forging'],
      effects: [
        {
          id: 'firm',
          when: { combine: 'all' },
          target: { kind: 'counter', counterId: 'integrity' },
          op: 'add',
          amount: '1',
        },
      ],
    }),
  ],
  sessionSupply: { mode: 'none' },
  actionAdjustments: [
    adjustment('halve', 'Halve', {
      op: 'multiply',
      counterId: 'heat',
      from: { kind: 'category', category: 'Fire' },
      amount: '0.5',
      when: {
        combine: 'all',
        rules: [{ source: 'counter', counterId: 'heat', op: '>=', value: 3 }],
      },
    }),
    adjustment('bonus', 'Bonus', {
      target: 'increase',
      counterId: 'integrity',
      from: { kind: 'action', actionId: 'planish' },
      amount: '@recipe.quality',
    }),
  ],
  recipeValues: [{ id: 'quality', label: 'Quality', defaultValue: 2 }],
});
export const BARE = Object.freeze({
  version: ITERATIVE_LIBRARY_VERSION,
  counters: LIBRARY.counters,
  actions: LIBRARY.actions,
  sessionSupply: { mode: 'none' },
});
// A recipe whose start formula reads the value, which its delete confirmation names.
export const SWORD = Object.freeze({
  id: 'sword',
  name: 'Sword',
  iterative: { counters: [{ counterId: 'heat', startFormula: '@recipe.quality' }] },
});
