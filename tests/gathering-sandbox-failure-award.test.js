/**
 * The Checks sandbox says what a failed attempt really awards: the engine's own award gate, read
 * under the staged check's failure result policy, so the rail names the Failure set only when a
 * real attempt on the same roll would award it, in d100 and in Simple. Copy is asserted by key.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { evaluatePreparedRunCheck } from '../src/systems/checkRoll.js';
import { runGatheringSandbox } from '../src/systems/gatheringSandboxAttempt.js';
import { sandboxReadout } from '../src/ui/svelte/apps/manager/checks/gathering/gatheringSandboxModel.js';

import { BLIND_ENVIRONMENT_ID, BLIND_SYSTEM_ID } from './helpers/gathering-blind-runs.js';
import { economyWorld, TASK_ID } from './helpers/gatheringEconomyWorld.js';
import { installTriggerGlobals } from './helpers/gatheringTriggerWorld.js';
import { installKeyedI18n, mentions } from './helpers/localizedCopy.js';

const SANDBOX = 'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox';
const FAILURE_SET = {
  id: 'set-failure',
  name: 'Scraps',
  role: 'failure',
  results: [{ id: 'r-scrap', componentId: 'comp-ore', quantity: 1 }],
};

let restoreI18n = null;
before(() => {
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => restoreI18n());

/**
 * A sandbox attempt that fails in `mode` under `policy`, its task holding a Failure set. The
 * attempt's globals replace the keyed copy, so they are restored before any words are read.
 */
async function failedAttempt(mode, policy) {
  const { restore } = installTriggerGlobals();
  try {
    return await rollFailed(mode, policy);
  } finally {
    restore();
  }
}

async function rollFailed(mode, policy) {
  // Simple: the authority's d20 rolls 11 against DC 15. d100: a natural 1 under that rule.
  const options =
    mode === 'd100'
      ? { passes: null, rolls: [1], check: { d100: { failureRule: 'natural1' } } }
      : { passes: true };
  const { world } = economyWorld({ ...options, policy: { failureResultPolicy: policy } });
  world.engine.versionedRunAuthority.evaluatePreparedRunCheck = evaluatePreparedRunCheck;
  const [task] = world.settings.get(SETTING_KEYS.GATHERING_CONFIG).systems[BLIND_SYSTEM_ID].tasks;
  task.resultGroups = [...(task.resultGroups ?? []), structuredClone(FAILURE_SET)];
  const result = await runGatheringSandbox(world.engine, {
    system: world.systems[0],
    environmentId: BLIND_ENVIRONMENT_ID,
    taskId: TASK_ID,
    mode,
    actor: world.actor,
  });
  assert.equal(result.outcome?.status, 'failed', JSON.stringify(result.refusal ?? null));
  return result;
}

/** The "What happens" result row's words for a held attempt. */
const resultRow = (result, mode) =>
  sandboxReadout(result, { preview: { note: null }, mode, slot: {} }).rows.find(
    (row) => row.id === 'result'
  ).meta;

describe('the sandbox’s award on a failed attempt', () => {
  for (const mode of ['d100', 'simple']) {
    it(`${mode}: names the Failure set only while the policy awards it`, async () => {
      for (const [policy, awards, key] of [
        ['perRecord', true, 'FailureSet'],
        ['never', false, 'Nothing'],
      ]) {
        const result = await failedAttempt(mode, policy);
        assert.equal(result.awards, awards, `${mode} under ${policy}`);
        assert.ok(mentions(resultRow(result, mode), `${SANDBOX}.${key}`), `${mode} ${policy}`);
      }
    });
  }
});
