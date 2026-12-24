/**
 * Simple gathering's optional check, through the real engine and writer chain on the interactive
 * `startAttempt` path, which rolls in the caller's client: a pass awards the success set, a
 * failure awards the Failure set only where the failure-result policy permits, and the outcome
 * reads `success` alone.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { GatheringEngine, validateTaskConfiguration } from '../src/systems/GatheringEngine.js';
import { runtimeResolutionBranch } from '../src/systems/gatheringResolutionMode.js';
import { resolveRunSnapshotContext, withStartCheck } from '../src/systems/gatheringRunSnapshot.js';

import { installCountDice } from './helpers/countEngineDice.js';
import { countEvaluation } from './helpers/countFixtures.js';
import { gatheringFixture, runRealGatheringAttempt } from './helpers/real-gathering-attempt.js';

const SCRAP = { id: 'scrap', name: 'Scrap', difficulty: 1 };
const ASH = { id: 'ash', name: 'Ash', difficulty: 1 };
const SUCCESS_SET = {
  id: 'win',
  name: 'Success',
  results: [{ id: 'r1', componentId: 'scrap', quantity: 2 }],
};
const FAILURE_SET = {
  id: 'lose',
  name: 'Failure',
  role: 'failure',
  results: [{ id: 'r2', componentId: 'ash', quantity: 1 }],
};

/** A Simple fixture whose task carries the stamp composition writes for an active check. */
function simpleFixture({
  simple = {},
  failureSet = true,
  failureResultPolicy = null,
  stamp = true,
} = {}) {
  const fixture = gatheringFixture({
    mode: 'simple',
    components: [SCRAP, ASH],
    resultGroups: failureSet ? [SUCCESS_SET, FAILURE_SET] : [SUCCESS_SET],
    failureResultPolicy,
  });
  fixture.task.checkEnabled = stamp;
  fixture.system.gatheringCraftingCheck.simple = {
    rollFormula: '1d20',
    dc: 15,
    thresholdMode: 'meet',
    ...simple,
  };
  return fixture;
}

const awardedIds = (result) =>
  (result.record?.createdResults ?? []).map((entry) => entry.componentId);

async function attempt(fixture, rollTotal, options = {}) {
  const result = await runRealGatheringAttempt({ ...fixture, rollTotal, ...options });
  assert.equal(result.error, null, JSON.stringify(result.error));
  return result;
}

describe('a rolled Simple check', () => {
  it('awards the success set on a pass, recorded as a check under Simple', async () => {
    const result = await attempt(simpleFixture(), 18);
    assert.equal(result.record.status, 'succeeded');
    assert.deepEqual(awardedIds(result), ['scrap']);
    assert.deepEqual(result.record.resolutionSnapshot, { kind: 'check', mode: 'simple' });
    assert.equal(result.record.checkResult.success, true);
    assert.ok(!Object.hasOwn(result.record.checkResult, 'outcome'), 'Simple records no tier');
  });

  it('fails below the DC and awards nothing under the never policy', async () => {
    const result = await attempt(simpleFixture({ failureResultPolicy: 'never' }), 3);
    assert.equal(result.record.status, 'failed');
    assert.deepEqual(awardedIds(result), []);
  });

  it('awards the Failure set on a failure under each policy that permits it', async () => {
    for (const failureResultPolicy of ['perRecord', 'always']) {
      const failed = await attempt(simpleFixture({ failureResultPolicy }), 3);
      assert.equal(failed.record.status, 'failed');
      assert.deepEqual(awardedIds(failed), ['ash'], failureResultPolicy);
      const bare = await attempt(simpleFixture({ failureResultPolicy, failureSet: false }), 3);
      assert.deepEqual(awardedIds(bare), [], 'no Failure set, nothing to award');
      const pass = await attempt(simpleFixture({ failureResultPolicy }), 18);
      assert.deepEqual(awardedIds(pass), ['scrap'], 'a pass never awards the Failure set');
    }
  });

  it('meets the DC under meet and must beat it under exceed', async () => {
    const meet = await attempt(simpleFixture({ simple: { dc: 18 } }), 18);
    assert.equal(meet.record.status, 'succeeded');
    const exceed = await attempt(
      simpleFixture({ simple: { dc: 18, thresholdMode: 'exceed' } }),
      18
    );
    assert.equal(exceed.record.status, 'failed');
  });

  it('passes a roll-under check at or under its target', async () => {
    const under = { evaluation: { product: 'sum', direction: 'under' } };
    const low = await attempt(simpleFixture({ simple: under }), 3);
    assert.equal(low.record.status, 'succeeded');
    const high = await attempt(simpleFixture({ simple: under }), 18);
    assert.equal(high.record.status, 'failed');
  });

  it('reads the task DC override before the check DC', async () => {
    const fixture = simpleFixture();
    fixture.task.dcOverride = 19;
    const result = await attempt(fixture, 18);
    assert.equal(result.record.status, 'failed');
    assert.equal(result.record.checkResult.data.dc, 19);
  });
});

describe('a Simple check that does not roll', () => {
  it('awards the success set with no roll when the stamp is off, never the Failure set', async () => {
    const fixture = simpleFixture({ stamp: false, failureResultPolicy: 'always' });
    const result = await attempt(fixture, 3);
    assert.equal(result.record.status, 'succeeded');
    assert.deepEqual(awardedIds(result), ['scrap']);
    assert.deepEqual(result.record.resolutionSnapshot, { kind: 'none', mode: 'simple' });
  });

  it('reads an absent stamp as no roll', async () => {
    const fixture = simpleFixture();
    delete fixture.task.checkEnabled;
    const result = await attempt(fixture, 3);
    assert.equal(result.record.status, 'succeeded');
  });
});

describe('a Simple check that cannot start', () => {
  const refuses = (Roll) => ({
    // The helper puts its own `Roll` back once the attempt settles.
    beforeStart: () => Object.assign(globalThis, { Roll }),
  });
  class Unreadable {
    total = null;

    constructor(formula) {
      if (String(formula).includes('bogus')) throw new Error('unparsable');
    }
    evaluateSync() {
      this.total = 20;
      return this;
    }
  }

  it('refuses an unreadable formula before anything is spent', async () => {
    const fixture = simpleFixture({ simple: { rollFormula: '1d20 + bogus(' } });
    const result = await runRealGatheringAttempt({ ...fixture, ...refuses(Unreadable) });
    assert.equal(result.response.started, false);
    assert.deepEqual(
      result.response.blockedReasons.map((reason) => reason.code),
      ['TASK_MISCONFIGURED']
    );
    assert.equal(result.history.length, 0, 'no run is recorded');
    assert.equal(result.runManagerCalls.createTerminalRun.length, 0);
  });

  it('names the two Simple rules as task configuration errors', () => {
    const { system, task } = simpleFixture({ simple: { rollFormula: '' } });
    assert.equal(validateTaskConfiguration(task, system, Unreadable).length, 1, 'no active check');
    system.gatheringCraftingCheck.simple.rollFormula = 'bogus';
    assert.equal(validateTaskConfiguration(task, system, Unreadable).length, 1, 'unreadable');
    system.gatheringCraftingCheck.simple.rollFormula = '1d20 + @skills.unknown';
    assert.deepEqual(
      validateTaskConfiguration(task, system, Unreadable),
      [],
      'unknown paths read 0'
    );
  });

  it('allows one Failure set beside the success set, exempt from the failure keywords', () => {
    const { system, task } = simpleFixture();
    assert.deepEqual(validateTaskConfiguration(task, system, Unreadable), []);
    task.resultGroups = [SUCCESS_SET, FAILURE_SET, { ...FAILURE_SET, id: 'lose-2', name: 'Miss' }];
    assert.equal(validateTaskConfiguration(task, system, Unreadable).length, 1);
  });
});

describe("a stored Simple run rolls by its own start's stamp", () => {
  const timed = (stamp) => {
    const fixture = simpleFixture({ stamp, failureResultPolicy: 'never' });
    fixture.task.timeRequirement = { minutes: 1 };
    return fixture;
  };
  const flipLiveStamp =
    (checkEnabled) =>
    ({ task }) => {
      task.checkEnabled = checkEnabled;
    };

  it('a run started with the check off awards with no roll after the live check goes on', async () => {
    const result = await attempt(timed(false), 3, {
      matureWorldTime: 1000,
      beforeMature: flipLiveStamp(true),
    });
    assert.equal(result.record.status, 'succeeded');
    assert.deepEqual(result.record.resolutionSnapshot, { kind: 'none', mode: 'simple' });
  });

  it('a run started with the check on still rolls after the live check goes off', async () => {
    const result = await attempt(timed(true), 3, {
      matureWorldTime: 1000,
      beforeMature: flipLiveStamp(false),
    });
    assert.equal(result.record.status, 'failed');
    assert.deepEqual(result.record.resolutionSnapshot, { kind: 'check', mode: 'simple' });
  });

  it('a run with no start snapshot, or one with no stamp, never rolls', () => {
    const live = { id: 't', resolutionMode: 'simple', checkEnabled: true };
    const bare = resolveRunSnapshotContext({
      run: {},
      system: null,
      environment: null,
      liveTask: live,
    });
    assert.equal(bare.task.checkEnabled, false);
    assert.equal(runtimeResolutionBranch(bare.task), 'straight');
    const unstamped = { ...live };
    delete unstamped.checkEnabled;
    const run = { economyEvidence: { runtimeSnapshot: { task: unstamped } } };
    const stored = resolveRunSnapshotContext({
      run,
      system: null,
      environment: null,
      liveTask: live,
    });
    assert.equal(runtimeResolutionBranch(stored.task), 'straight');
    const routed = { ...live, resolutionMode: 'routed' };
    assert.equal(withStartCheck(routed, null), routed, 'only Simple reads its start stamp');
  });
});

describe('a versioned Simple run', () => {
  it('grades by the recorded success alone, never by an outcome key', async () => {
    for (const [success, outcome, status] of [
      [false, 'pass', 'failed'],
      [true, 'fail', 'succeeded'],
    ]) {
      const fixture = simpleFixture({ failureResultPolicy: 'never' });
      const resolvedCheckResult = { success, outcome, value: 9, data: {}, engineEvaluated: true };
      const result = await attempt(fixture, 18, { versioned: true, resolvedCheckResult });
      assert.equal(result.record.status, status, `${success}/${outcome}`);
    }
  });

  it("shows a hidden task's player no DC in the prompt or the chat flavor", () => {
    const engine = new GatheringEngine({ localize: (key) => key, getSystems: () => [] });
    const { system, task } = simpleFixture({ simple: { dc: 17 } });
    const describe = (taskId) =>
      engine._versionedCheckDescriptor({
        actor: { name: 'Gatherer', uuid: 'Actor.gatherer' },
        run: { taskId },
        system,
        environment: { id: 'env-fixture' },
        task,
      });
    const open = describe(task.id);
    assert.equal(open.required, true);
    assert.equal(open.publicPrompt.target, 17, 'an open task shows its DC');
    assert.match(open.privateEvaluation.flavor, /17/);
    const hidden = describe('blind:env-fixture');
    assert.equal(hidden.required, true);
    assert.equal(hidden.publicPrompt.target, null);
    assert.equal(hidden.publicPrompt.formula, '');
    assert.equal(JSON.stringify(hidden.publicPrompt).includes('17'), false);
    assert.equal(hidden.privateEvaluation.flavor.includes('17'), false);
  });
});

describe('a Simple check graded by a count or a trigger', () => {
  it('passes a count check on its required successes', async () => {
    for (const [faces, status] of [
      [[9, 3], 'succeeded'],
      [[2, 3], 'failed'],
    ]) {
      const fixture = simpleFixture({
        simple: { rollFormula: '', evaluation: countEvaluation() },
        failureResultPolicy: 'never',
      });
      const previous = { Roll: globalThis.Roll, CONFIG: globalThis.CONFIG };
      let dice = null;
      try {
        const result = await attempt(fixture, 0, {
          beforeStart: () => {
            dice = installCountDice({ faces, chat: false });
          },
        });
        assert.equal(result.record.status, status, faces.join(','));
        assert.equal(result.record.checkResult.data.product, 'count');
      } finally {
        dice?.restore();
        Object.assign(globalThis, previous);
      }
    }
  });

  it('follows a forced outcome over the comparison, both ways', async () => {
    const trigger = (value, outcome) => ({
      id: `force-${outcome}`,
      condition: { type: 'diceGroup', groupId: 0, aggregate: 'total', operator: '==', value },
      outcome,
      breakTools: false,
    });
    const forcedFail = simpleFixture({
      simple: { checkBreakage: { triggers: [trigger(18, 'failure')] } },
      failureResultPolicy: 'always',
    });
    const failed = await attempt(forcedFail, 18);
    assert.equal(failed.record.status, 'failed');
    assert.deepEqual(awardedIds(failed), ['ash'], 'a forced failure still reads the Failure set');
    const forcedPass = simpleFixture({
      simple: { checkBreakage: { triggers: [trigger(3, 'success')] } },
    });
    const passed = await attempt(forcedPass, 3);
    assert.equal(passed.record.status, 'succeeded');
    assert.deepEqual(awardedIds(passed), ['scrap']);
  });
});

describe('a Failure set outside Simple', () => {
  it('is kept and never read by a routed task', async () => {
    const fixture = gatheringFixture({
      mode: 'routed',
      components: [SCRAP, ASH],
      resultGroups: [
        { ...SUCCESS_SET, name: 'Yield' },
        { ...FAILURE_SET, name: 'Ruined' },
      ],
      failureResultPolicy: 'always',
    });
    const failed = await attempt(fixture, 3);
    assert.equal(failed.record.status, 'failed');
    assert.deepEqual(awardedIds(failed), [], 'the routed failure tier matches no success set');
    const passed = await attempt(fixture, 18);
    assert.deepEqual(awardedIds(passed), ['scrap']);
  });

  it("changes no other mode's validation", () => {
    const { system, task } = simpleFixture();
    for (const resolutionMode of ['routed', 'progressive']) {
      const withFailure = validateTaskConfiguration({ ...task, resolutionMode }, system);
      const without = validateTaskConfiguration(
        { ...task, resolutionMode, resultGroups: [SUCCESS_SET] },
        system
      );
      assert.deepEqual(withFailure, without, resolutionMode);
    }
  });
});
