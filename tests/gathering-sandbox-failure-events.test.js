/**
 * The Checks sandbox rolls a d100 task's failure ties as a real attempt does: a failed attempt
 * forces its tied event and the rail's event row says it was forced, while a passing one draws
 * none. Copy is asserted by key.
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
const WOLVES = { id: 'event-wolves', name: 'Wolves', dropRate: 0, enabled: true };

let restoreI18n = null;
before(() => {
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => restoreI18n());

/** A sandbox d100 attempt on `face` under a natural 1 rule, its task forcing Wolves on failure. */
async function sandboxAttempt(face) {
  const { restore } = installTriggerGlobals();
  try {
    const { world } = economyWorld({
      passes: null,
      rolls: [face],
      events: [WOLVES],
      check: { d100: { failureRule: 'natural1' } },
    });
    world.engine.versionedRunAuthority.evaluatePreparedRunCheck = evaluatePreparedRunCheck;
    const library = world.settings.get(SETTING_KEYS.GATHERING_CONFIG).systems[BLIND_SYSTEM_ID];
    library.tasks[0].failureEvents = [{ eventId: WOLVES.id, mode: 'forced' }];
    return await runGatheringSandbox(world.engine, {
      system: world.systems[0],
      environmentId: BLIND_ENVIRONMENT_ID,
      taskId: TASK_ID,
      mode: 'd100',
      actor: world.actor,
    });
  } finally {
    restore();
  }
}

const eventRow = (result) =>
  sandboxReadout(result, {
    preview: { note: null },
    mode: 'd100',
    slot: {},
    events: [WOLVES],
    place: { id: BLIND_ENVIRONMENT_ID },
  }).rows.find((row) => row.id === 'event').meta;

describe('the sandbox reads a d100 task’s failure ties', () => {
  it('a failed attempt forces the tied event, and the rail says so', async () => {
    const result = await sandboxAttempt(1);
    assert.equal(result.outcome?.status, 'failed', JSON.stringify(result.refusal ?? null));
    assert.deepEqual(
      result.outcome.checkResult.events.map(({ id, forcedBy }) => [id, forcedBy]),
      [[WOLVES.id, 'failure']]
    );
    assert.ok(mentions(eventRow(result), `${SANDBOX}.EventForced`));
  });

  it('a passing attempt draws no tied event', async () => {
    const result = await sandboxAttempt(50);
    assert.notEqual(result.outcome?.status, 'failed');
    assert.deepEqual(result.outcome.checkResult?.events ?? [], []);
    assert.ok(mentions(eventRow(result), `${SANDBOX}.EventNone`));
  });
});
