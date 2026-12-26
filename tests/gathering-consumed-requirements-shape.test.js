/**
 * A gathering task's `consumedRequirements` through the store, library and runtime projections:
 * the supported options kept, everything else dropped, and an untouched task left byte-identical.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { projectGatheringTask } from './helpers/gatheringTaskProjections.js';

const task = (overrides = {}) => ({ id: 'task-fish', name: 'Fish', toolIds: [], ...overrides });

const bait = { type: 'component', componentId: 'bait' };

test('every projection keeps the supported options and numbers the groups', async () => {
  const projected = await projectGatheringTask(
    task({
      consumedRequirements: [
        {
          id: 'authored',
          name: 'Bait',
          options: [
            { quantity: 2, match: { ...bait, componentId: ' bait ' }, itemUuid: 'Item.x' },
            {
              quantity: 3,
              match: { type: 'tags', tags: ['lure', ' lure', 'fly'], tagMatch: 'all' },
            },
          ],
        },
        { options: [{ quantity: 9, match: { type: 'essence', essenceId: 'water', amount: 4 } }] },
      ],
    })
  );

  for (const [name, projection] of Object.entries(projected)) {
    assert.deepEqual(
      projection.consumedRequirements,
      [
        {
          id: 'consumed-1',
          options: [
            { quantity: 2, match: bait },
            { quantity: 3, match: { type: 'tags', tags: ['lure', 'fly'], tagMatch: 'all' } },
          ],
        },
        {
          id: 'consumed-2',
          options: [{ quantity: 1, match: { type: 'essence', essenceId: 'water', amount: 4 } }],
        },
      ],
      name
    );
  }
});

test('currency, incomplete matches and quantities below one are dropped, then emptied groups', async () => {
  const projected = await projectGatheringTask(
    task({
      consumedRequirements: [
        { options: [{ quantity: 1, match: { type: 'currency', unit: 'gp', amount: 5 } }] },
        { options: [{ quantity: 0, match: bait }] },
        { options: [{ quantity: 1, match: { type: 'tags', tags: [] } }] },
        { options: [{ quantity: 1, match: { type: 'essence', essenceId: 'water', amount: 0 } }] },
        { options: [{ quantity: 1, match: { type: 'allOf', options: [bait] } }] },
        { options: [{ quantity: 1, match: bait }] },
      ],
    })
  );

  for (const [name, projection] of Object.entries(projected)) {
    assert.deepEqual(
      projection.consumedRequirements,
      [{ id: 'consumed-1', options: [{ quantity: 1, match: bait }] }],
      name
    );
  }
});

test('a task that consumes nothing, absent, empty or all dropped, is byte-identical', async () => {
  const absent = await projectGatheringTask(task());
  const empty = await projectGatheringTask(task({ consumedRequirements: [] }));
  const dropped = await projectGatheringTask(
    task({ consumedRequirements: [{ options: [{ quantity: 1, match: { type: 'tags' } }] }] })
  );

  for (const [name, projection] of Object.entries(absent)) {
    assert.equal('consumedRequirements' in projection, false, name);
    assert.equal(JSON.stringify(empty[name]), JSON.stringify(projection), name);
    assert.equal(JSON.stringify(dropped[name]), JSON.stringify(projection), name);
  }
});
