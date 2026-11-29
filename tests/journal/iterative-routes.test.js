/** `routeLadderTiers`, the ladder tiers the Workpiece view and the recipe Preview both draw (issue 3013). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { routeLadderTiers } from '../../src/ui/presenters/iterative/iterativeRoutes.js';

describe('routeLadderTiers', () => {
  const routes = Object.freeze({
    reachedId: 'fine',
    tiers: [
      {
        id: 'fine',
        name: 'Fine',
        band: 'Heat ≥ 6',
        fail: false,
        rule: null,
        title: 'Now: On success when Heat ≥ 6',
        yields: [
          { id: 'fine-0', name: 'Blade' },
          { id: 'fine-1', name: 'Nail' },
        ],
      },
      { id: 'slag', name: 'Slag', band: '', fail: true, rule: null, title: 'On failure' },
    ],
  });

  it('draws each route tier as a ladder tier, each yield through yieldOf', () => {
    assert.deepEqual(
      routeLadderTiers(routes, (item) => `drawn ${item.id}`),
      [
        {
          id: 'fine',
          name: 'Fine',
          band: 'Heat ≥ 6',
          fail: false,
          props: { title: 'Now: On success when Heat ≥ 6' },
          yields: ['drawn fine-0', 'drawn fine-1'],
        },
        {
          id: 'slag',
          name: 'Slag',
          band: '',
          fail: true,
          props: { title: 'On failure' },
          yields: [],
        },
      ]
    );
  });

  it('reads no routes as no tiers', () => {
    assert.deepEqual(
      routeLadderTiers(null, () => 'drawn'),
      []
    );
    assert.deepEqual(
      routeLadderTiers({}, () => 'drawn'),
      []
    );
  });
});
