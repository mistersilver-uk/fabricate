/**
 * A d100 task holding a Failure set, mounted in the task editor on its Validation tab under a
 * natural-1 failure rule: the row follows the system's results-on-failure switch, as the gathering
 * check stores it.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-failure-set-row-');

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

const TASK = {
  id: 'task-1',
  name: 'Forage',
  dropRows: [{ id: 'a', componentId: 'c1', quantity: 1, dropRate: 10 }],
  resultGroups: [
    { id: 'kept', name: 'Kept', role: 'failure', results: [{ id: 'r', componentId: 'c1' }] },
  ],
};

/** The ids of the Failure set rows the Validation tab draws under `policy`. */
async function failureRows(policy) {
  const root = await harness.mount({
    task: TASK,
    activeTab: 'validation',
    resolutionMode: 'd100',
    gatheringCheck: { failureResultPolicy: policy, d100: { failureRule: 'natural1' } },
  });
  return [...root.querySelectorAll(':scope [data-gathering-task-validation-check]')]
    .map((row) => row.dataset.gatheringTaskValidationCheck)
    .filter((id) => id.startsWith('failureSet'));
}

describe('the Failure set row in the task editor', () => {
  for (const [policy, id] of [
    ['perRecord', 'failureSet'],
    ['always', 'failureSet'],
    ['never', 'failureSetOff'],
  ]) {
    it(`reads ${policy} as ${id}`, async () => {
      assert.deepEqual(await failureRows(policy), [id]);
    });
  }
});
