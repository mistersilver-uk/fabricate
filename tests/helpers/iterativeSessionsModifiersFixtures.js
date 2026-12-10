/** The library the Sessions Modifiers suite mounts, with every adjustment inside the Roaring status, and its bare form. */
import { ITERATIVE_LIBRARY_VERSION } from '../../src/systems/normalize/iterativeLibrary.js';

import { craftingAction as action } from './iterativeAttemptFixtures.js';

export const counter = (id, label) => ({ id, label, limit: 'none' });
// Every adjustment belongs to the Roaring status, which draws it, so its While rules open with the tie.
export const TIE = { source: 'status', op: 'in', statusIds: ['roaring'] };
export const adjustment = (id, name, { when, ...extra } = {}) => ({
  id,
  name,
  op: 'add',
  target: 'cost',
  counterId: null,
  from: { kind: 'all' },
  amount: '1',
  when: { combine: 'all', rules: [TIE, ...(when?.rules ?? [])] },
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
  statuses: [{ id: 'roaring', label: 'Roaring', maxStacks: 1 }],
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
      amount: '2',
    }),
  ],
});
export const BARE = Object.freeze({
  version: ITERATIVE_LIBRARY_VERSION,
  counters: LIBRARY.counters,
  actions: LIBRARY.actions,
  sessionSupply: { mode: 'none' },
});
