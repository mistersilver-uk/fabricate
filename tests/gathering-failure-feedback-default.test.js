/**
 * The default warning a failed gathering attempt shows when its task authors no feedback: it says
 * the attempt brought back its failure results when the award gate let a Failure set through, in
 * d100 and in Simple, and that nothing was produced otherwise. Copy is asserted by key.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { createGatheringFailureFeedback } from '../src/bootstrap/gatheringRuntime.js';

const KEY = 'FABRICATE.Gathering';
const saved = ['game', 'ui'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
afterEach(() => {
  for (const [key, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
});

/** Foundry's `game` with keyed copy, and `ui` whose warnings land in `warned`. */
function installFoundry(warned = []) {
  const value = (held) => ({ value: held, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'game', value({ i18n: { localize: (key) => key } }));
  const warn = (message) => {
    warned.push(message);
  };
  Object.defineProperty(globalThis, 'ui', value({ notifications: { warn } }));
}

/** The warning `apply` shows for `outcome` under `policy`, the copy read as its key. */
async function warningFor(outcome, policy) {
  const warned = [];
  installFoundry(warned);
  const system = { gatheringCraftingCheck: { failureResultPolicy: policy } };
  const { message } = await createGatheringFailureFeedback().apply({ outcome, system });
  assert.deepEqual(warned, [message]);
  return message;
}

const failed = (results) => ({
  status: 'failed',
  failureAward: true,
  resultGroups: [{ id: 'set-failure', role: 'failure', results }],
});
const SCRAP = [{ id: 'r-scrap', componentId: 'scrap', quantity: 2 }];

describe('the default failure warning', () => {
  it('says the attempt brought back its failure results when the set is awarded', async () => {
    assert.equal(await warningFor(failed(SCRAP), 'perRecord'), `${KEY}.FailureAwarded`);
  });

  it('says nothing was produced when the policy, an empty set or no set awards nothing', async () => {
    for (const [outcome, policy, why] of [
      [failed(SCRAP), 'never', 'never'],
      [failed([]), 'perRecord', 'an empty set'],
      [{ status: 'failed', resultGroups: [] }, 'perRecord', 'no set'],
    ]) {
      assert.equal(await warningFor(outcome, policy), `${KEY}.FailureDefault`, why);
    }
  });

  it('keeps the task’s own text', async () => {
    installFoundry();
    const { message } = await createGatheringFailureFeedback().apply({
      failureOutcome: { mode: 'text', text: 'The vein crumbles.' },
      outcome: failed(SCRAP),
      system: { gatheringCraftingCheck: { failureResultPolicy: 'perRecord' } },
    });
    assert.equal(message, 'The vein crumbles.');
  });
});
