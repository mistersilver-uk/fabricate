import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { moveFavourite } from '../src/ui/model/favouriteOrder.js';

describe('moveFavourite', () => {
  it('swaps a recipe with its neighbour among the shown ones', () => {
    assert.deepEqual(moveFavourite(['a', 'b', 'c'], ['a', 'b', 'c'], 'b', -1), ['b', 'a', 'c']);
    assert.deepEqual(moveFavourite(['a', 'b', 'c'], ['a', 'b', 'c'], 'b', 1), ['a', 'c', 'b']);
  });

  it('keeps each hidden recipe in its own slot', () => {
    assert.deepEqual(moveFavourite(['x', 'a', 'y', 'b', 'z'], ['a', 'b'], 'b', -1), [
      'x',
      'b',
      'y',
      'a',
      'z',
    ]);
  });

  it('answers null for a move past either end or for a recipe not shown', () => {
    assert.equal(moveFavourite(['a', 'b'], ['a', 'b'], 'a', -1), null);
    assert.equal(moveFavourite(['a', 'b'], ['a', 'b'], 'b', 1), null);
    assert.equal(moveFavourite(['a', 'b'], ['a'], 'b', -1), null);
  });
});
