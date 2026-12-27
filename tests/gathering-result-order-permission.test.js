/**
 * A gathering task's `allowPlayerResultReorder`, stored only when `false`, and the order a start
 * sends, carried from the starting client to the GM's engine: through the engine's public
 * `requestStart`, the `start` command's payload, and the GM's unpack into `startVersionedRun`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import { gatheringStartArgs, gatheringStartPayload } from '../src/systems/gatheringStartPayload.js';
import {
  normalizeLibraryTask,
  normalizeStoreTask,
  projectRuntimeTask,
} from '../src/systems/gatheringTaskNormalizer.js';
import { createGatheringJournalRunOperations } from '../src/systems/journalRunCommands.js';

const helpers = {
  img: 'icons/svg/item-bag.svg',
  tagList: () => [],
  conditionIdList: () => [],
  dropRow: (row) => row,
  modifierReferences: () => [],
  clonePlain: (value) => structuredClone(value),
  text: (value, fallback) => (typeof value === 'string' && value.trim()) || fallback,
  itemDrop: (row) => row,
  modifierProvider: () => null,
  plainObjectOrNull: () => null,
  arrayOrEmpty: (value) => (Array.isArray(value) ? value : []),
};

/** Each projection of `task`, as the store, the library and the runtime read it. */
function projections(task) {
  const library = normalizeLibraryTask(task, helpers);
  return {
    store: normalizeStoreTask(task, () => 'x', helpers),
    library,
    runtime: projectRuntimeTask(library, (row) => row),
  };
}

describe('the stored re-ordering permission', () => {
  it('is stored only when forbidden', () => {
    for (const [stored, kept] of [
      [undefined, false],
      [true, false],
      ['false', false],
      [false, true],
    ]) {
      for (const [name, projected] of Object.entries(
        projections({ id: 'a', allowPlayerResultReorder: stored })
      )) {
        assert.equal(
          Object.hasOwn(projected, 'allowPlayerResultReorder'),
          kept,
          `${name} ${stored}`
        );
        if (kept) assert.equal(projected.allowPlayerResultReorder, false);
      }
    }
  });

  it('never keeps a run’s runtime order on a stored task', () => {
    for (const projected of Object.values(projections({ id: 'a', playerResultOrder: ['r'] }))) {
      assert.ok(!Object.hasOwn(projected, 'playerResultOrder'));
    }
  });
});

describe('the order a start sends', () => {
  const order = ['step-b', 'step-a'];

  it('rides the start payload and comes back out as a start argument', () => {
    const payload = gatheringStartPayload({
      environmentId: 'env',
      taskId: 'task',
      resultOrder: order,
    });
    assert.deepEqual(payload.resultOrder, order);
    assert.deepEqual(gatheringStartArgs(payload).resultOrder, order);
    const none = gatheringStartPayload({ environmentId: 'env', resultOrder: 'step-a' });
    assert.ok(!Object.hasOwn(none, 'resultOrder'), 'only an array is sent');
    assert.ok(gatheringStartArgs({}).resultOrder === null);
  });

  it('is passed on by the engine’s public start', async () => {
    const engine = new GatheringEngine({});
    const sent = [];
    engine.versionedRunAuthority = {
      requestStart: async (args) => {
        sent.push(args);
      },
    };
    await engine.requestStart({ lifecycleVersion: 1, environmentId: 'env', resultOrder: order });
    assert.deepEqual(sent[0].resultOrder, order);
  });

  it('reaches the GM engine’s versioned start as the payload sent it', async () => {
    const received = [];
    const operations = createGatheringJournalRunOperations({
      engine: {
        startVersionedRun: async (args) => {
          received.push(args);
        },
      },
      getUser: () => null,
    });
    await operations.start({
      actor: null,
      payload: gatheringStartPayload({ environmentId: 'env', resultOrder: order }),
      executionGrant: 'grant',
      requestId: 'request',
    });
    assert.deepEqual(received[0].resultOrder, order);
  });
});
