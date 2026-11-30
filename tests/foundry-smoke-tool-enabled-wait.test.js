/** The Tool Studio enabled-toggle wait must say what it saw when it times out. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { waitForToolEnabledState } from '../scripts/foundry-smoke/scenarios/d0-tools-pointer-targets.mjs';

/** A page whose in-page reader returns the observation and whose cleanup is recorded. */
function fakePage({ observation, waitError }) {
  const reads = [];
  const cleanups = [];
  return {
    reads,
    cleanups,
    async waitForFunction() {
      if (waitError) throw waitError;
    },
    async evaluate(fn) {
      if (String(fn).includes('delete globalThis.__fabricateToolEnabledObservation')) {
        cleanups.push(fn);
        return undefined;
      }
      reads.push(fn);
      return observation;
    },
  };
}

test('a timed-out enabled wait carries the observation and its cause', async () => {
  const cause = new Error('page.waitForFunction: Timeout 10000ms exceeded.');
  const observation = { persisted: true, ariaPressed: 'false', rowCount: 1, mutationCalls: 1 };
  const page = fakePage({ observation, waitError: cause });
  await assert.rejects(
    () => waitForToolEnabledState(page, 'system-1', 'tool-1', true),
    (error) => {
      assert.equal(
        error.message,
        `Tool enabled state did not settle to true: ${JSON.stringify(observation)}`
      );
      assert.equal(error.cause, cause);
      return true;
    }
  );
  assert.equal(page.reads.length, 1);
  assert.equal(page.cleanups.length, 1, 'the page global is deleted on failure');
});

test('a settled enabled wait resolves and still cleans up its observation', async () => {
  const page = fakePage({ observation: null });
  await waitForToolEnabledState(page, 'system-1', 'tool-1', false);
  assert.equal(page.reads.length, 0);
  assert.equal(page.cleanups.length, 1);
});
