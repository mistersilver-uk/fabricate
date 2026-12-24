/**
 * Both gathering config allowlists carry a system slice's stored `resolutionMode` when it is valid,
 * drop it otherwise and never default one; an admin store save keeps it. A task keeps its own
 * legacy mode only in a slice that stores none.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { GATHERING_SYSTEM_MODES } from '../src/systems/gatheringTaskModes.js';

import { projectGatheringSlice } from './helpers/gatheringTaskProjections.js';

const TASK = { id: 't', name: 'T', resolutionMode: 'routed' };

for (const resolutionMode of GATHERING_SYSTEM_MODES) {
  test(`a stored ${resolutionMode} mode survives both allowlists and a store save`, async () => {
    const projected = await projectGatheringSlice({ resolutionMode, tasks: [TASK] });
    for (const key of ['library', 'store', 'saved']) {
      assert.equal(projected[key].resolutionMode, resolutionMode, key);
    }
    for (const key of ['library', 'store', 'saved']) {
      assert.equal(Object.hasOwn(projected[key].tasks[0], 'resolutionMode'), false, `${key} task`);
    }
  });
}

for (const resolutionMode of [undefined, 'straight', 'bogus', 7]) {
  test(`a slice storing ${String(resolutionMode)} gains no mode from either allowlist`, async () => {
    const projected = await projectGatheringSlice({ resolutionMode, tasks: [TASK] });
    for (const key of ['library', 'store', 'saved']) {
      assert.equal(Object.hasOwn(projected[key], 'resolutionMode'), false, key);
      assert.equal(projected[key].tasks[0].resolutionMode, TASK.resolutionMode, `${key} task`);
    }
  });
}

test('a switched-off task keeps its marker and stays off through a store save', async () => {
  const modeSwitchOff = { mode: 'straight', reason: 'otherMode' };
  const projected = await projectGatheringSlice({ tasks: [{ ...TASK, modeSwitchOff }] });
  for (const key of ['library', 'store', 'saved']) {
    assert.deepEqual(projected[key].tasks[0].modeSwitchOff, modeSwitchOff, key);
    assert.equal(projected[key].tasks[0].enabled, false, key);
  }
});
