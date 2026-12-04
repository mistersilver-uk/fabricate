/**
 * The Counter Instance rows' bounds: an instance bounds its counter only when its `counterId`
 * is that counter's id exactly.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { counterInstanceRows } from '../src/ui/svelte/apps/manager/recipe/iterative/iterativeCounterRows.js';

const COUNTERS = [{ id: '7', label: 'Seven', limit: 'perRecipe', min: 1, max: 9 }];

describe('counterInstanceRows bounds', () => {
  it('lets an instance with a matching counterId bound its perRecipe counter', () => {
    const [row] = counterInstanceRows([{ counterId: '7', min: 3, max: 4 }], COUNTERS);
    assert.deepEqual(row.bounds, { min: 3, max: 4 });
  });

  it('does not match an instance whose counterId is not a string', () => {
    const [row] = counterInstanceRows([{ counterId: 7, min: 3, max: 4 }], COUNTERS);
    assert.deepEqual(row.bounds, { min: 1, max: 9 });
  });

  it('reads an unknown counter as unbounded', () => {
    const [row] = counterInstanceRows([{ counterId: 'ghost', min: 3 }], COUNTERS);
    assert.deepEqual(row.bounds, { min: null, max: null });
  });
});
