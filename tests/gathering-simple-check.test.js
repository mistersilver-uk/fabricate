/**
 * Simple gathering's optional check, through the real engine and writer chain on the interactive
 * `startAttempt` path, which rolls in the caller's client: a pass awards the success set, a
 * failure awards the Failure set only where the failure-result policy permits, and the outcome
 * reads `success` alone.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CraftingSystemManager } from '../src/systems/CraftingSystemManager.js';
import { GatheringEngine, validateTaskConfiguration } from '../src/systems/GatheringEngine.js';
import {
  resolveGatheringResolution,
  runtimeResolutionBranch,
} from '../src/systems/gatheringResolutionMode.js';
import { resolveRunSnapshotContext, withStartCheck } from '../src/systems/gatheringRunSnapshot.js';

import { installCountDice } from './helpers/countEngineDice.js';
import { countEvaluation } from './helpers/countFixtures.js';
import { upgradedSettings } from './helpers/gathering.js';
import {
  GatheringDocumentActor,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';
import {
  RECORDED_FRAGMENT_VALIDITY,
  recordedModifierRoll,
} from './helpers/recordedModifierRollShapes.js';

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

describe('a rolled Simple check and its environment', () => {
  it('still runs the environment events after a pass and after a failure', async () => {
    for (const rollTotal of [18, 3]) {
      const fixture = simpleFixture({ failureResultPolicy: 'never' });
      fixture.environment.events = [{ id: 'wolves', name: 'Wolves', enabled: true, dropRate: 100 }];
      const result = await attempt(fixture, rollTotal, { rolls: [100, 100] });
      assert.equal(result.record.status, rollTotal === 18 ? 'succeeded' : 'failed');
      assert.deepEqual(
        (result.record.checkResult?.events ?? []).map((event) => event.id),
        ['wolves'],
        `roll ${rollTotal}: the event is rolled`
      );
    }
  });
});

describe("a Simple check's own breakage", () => {
  /** One passing attempt whose Tool breaks exactly when the engine hands it a breaking trigger. */
  async function toolAttempt(stamp) {
    const fixture = simpleFixture({
      stamp,
      simple: { checkBreakage: { triggers: [{ id: 'snap', breakTools: true }] } },
    });
    fixture.task.toolIds = ['tool-pick'];
    Object.defineProperty(fixture.environment, '__libraryTools', {
      value: new Map([['tool-pick', { id: 'tool-pick', componentId: 'pick', enabled: true }]]),
      enumerable: false,
    });
    const handed = [];
    const toolBreakage = {
      plan: async ({ tools, checkBreakage }) => {
        handed.push(checkBreakage);
        const breaks = (checkBreakage?.triggers ?? []).some((trigger) => trigger.breakTools);
        return tools.map((tool) => ({ toolId: tool.id, broken: breaks }));
      },
      apply: async () => [],
    };
    return { result: await attempt(fixture, 18, { toolBreakage }), handed };
  }

  it("breaks a Tool by the rolling task's own triggers, voiding the attempt", async () => {
    const { result, handed } = await toolAttempt(true);
    assert.deepEqual(
      handed.map((breakage) => breakage?.triggers?.[0]?.id ?? null),
      ['snap']
    );
    assert.equal(result.record.status, 'failed', 'a broken Tool voids the pass');
    assert.deepEqual(awardedIds(result), [], 'and nothing is awarded, not even the Failure set');
  });

  it('hands no breakage to a Simple attempt that rolls nothing', async () => {
    const { result, handed } = await toolAttempt(false);
    assert.deepEqual(handed, [null]);
    assert.equal(result.record.status, 'succeeded');
    assert.deepEqual(awardedIds(result), ['scrap']);
  });
});

describe('a Simple check switched on without a formula it can roll', () => {
  // Each composes as off, so a roll of 3, which would fail DC 15, never decides anything.
  const CHECKS = {
    'a blank formula': { enabled: true, simple: { rollFormula: '', dc: 15 } },
    'the retired placeholder alone': {
      enabled: true,
      simple: { rollFormula: '@craftingmod', dc: 15 },
    },
    'no simple slot at all': { enabled: true },
  };
  for (const [label, check] of Object.entries(CHECKS)) {
    it(`runs ${label} as off: no roll, the success set, never the Failure set`, async () => {
      const fixture = simpleFixture({ failureResultPolicy: 'always' });
      fixture.system.gatheringCraftingCheck = {
        ...fixture.system.gatheringCraftingCheck,
        ...check,
      };
      if (!check.simple) delete fixture.system.gatheringCraftingCheck.simple;
      const resolution = resolveGatheringResolution({
        slice: { resolutionMode: 'simple' },
        system: fixture.system,
      });
      assert.equal(resolution.checkEnabled, false, `${label} composes as off`);
      fixture.task.checkEnabled = resolution.checkEnabled;
      const result = await attempt(fixture, 3);
      assert.equal(result.record.status, 'succeeded', label);
      assert.deepEqual(result.record.resolutionSnapshot, { kind: 'none', mode: 'simple' });
      assert.deepEqual(awardedIds(result), ['scrap'], label);
    });
  }
});

describe('a Simple check across builds', () => {
  const manager = new CraftingSystemManager({ getRecipes: () => [] });
  /** One attempt rolling 3 against DC 15, with the stamp composition gives the loaded system. */
  async function loadedAttempt(gatheringCraftingCheck) {
    const fixture = simpleFixture({ failureResultPolicy: 'always' });
    const loaded = manager._normalizeSystem({ ...fixture.system, gatheringCraftingCheck });
    fixture.system.gatheringCraftingCheck = loaded.gatheringCraftingCheck;
    fixture.task.checkEnabled = resolveGatheringResolution({
      slice: { resolutionMode: 'simple' },
      system: fixture.system,
    }).checkEnabled;
    const result = await attempt(fixture, 3);
    return { kind: result.record.resolutionSnapshot.kind, awarded: awardedIds(result) };
  }
  const OLDER_BUNDLES = {
    simple: { enabled: false },
    d100: { enabled: true },
    routed: { enabled: true, routed: { rollFormula: '1d20', dc: 12 } },
    progressive: { enabled: true, progressive: { rollFormula: '1d20' } },
  };

  for (const [mode, check] of Object.entries(OLDER_BUNDLES)) {
    it(`runs an older build's ${mode} bundle, which has no Simple slot, with no roll`, async () => {
      assert.deepEqual(await loadedAttempt(check), { kind: 'none', awarded: ['scrap'] }, mode);
    });
  }

  it('rolls an authored slot, and rolls nothing once a downgrade drops it and the world upgrades', async () => {
    const authored = { enabled: true, simple: { rollFormula: '1d20', dc: 15 } };
    assert.deepEqual(await loadedAttempt(authored), { kind: 'check', awarded: ['ash'] });
    const { simple: _dropped, ...downgraded } = manager._normalizeSystem({
      id: 'sys',
      gatheringCraftingCheck: authored,
    }).gatheringCraftingCheck;
    assert.deepEqual(await loadedAttempt(downgraded), { kind: 'none', awarded: ['scrap'] });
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
    // The switch reads only whether a formula is authored, so an unreadable one still composes
    // as on: the task is stamped to roll, and its start refuses it before any spend.
    const composed = resolveGatheringResolution({
      slice: { resolutionMode: 'simple' },
      system: fixture.system,
    });
    assert.equal(composed.checkEnabled, true, 'an unreadable formula still reads as on');
    const result = await runRealGatheringAttempt({ ...fixture, ...refuses(Unreadable) });
    assert.equal(result.response.started, false);
    assert.deepEqual(
      result.response.blockedReasons.map((reason) => reason.code),
      ['TASK_MISCONFIGURED']
    );
    assert.equal(result.history.length, 0, 'no run is recorded');
    assert.equal(result.runManagerCalls.createTerminalRun.length, 0);
  });

  it("starts exactly the formulas Foundry's recorded dice stack can roll", async () => {
    const recorded = new Map(
      RECORDED_FRAGMENT_VALIDITY.map(([formula, , rolls]) => [formula, rolls])
    );
    for (const formula of [
      '1d20',
      '1d20 + 2',
      '1d20 + bogus(',
      '1d20 + @abilities.wis.mod',
      '1d20zz',
    ]) {
      assert.ok(recorded.has(formula), `${formula} is recorded on 14.365 and 13.351`);
      const fixture = simpleFixture({ simple: { rollFormula: formula } });
      // The character holds the value the recorded formula reads, so only its shape is tested.
      const actor = new GatheringDocumentActor('Gatherer', { ownerIds: ['user-gathering'] });
      actor.system = { abilities: { wis: { mod: 2 } } };
      const result = await runRealGatheringAttempt({
        ...fixture,
        actor,
        ...refuses(recordedModifierRoll()),
      });
      const codes = (result.response.blockedReasons ?? []).map((reason) => reason.code);
      const rolls = recorded.get(formula) === 'rolls';
      assert.deepEqual(codes, rolls ? [] : ['TASK_MISCONFIGURED'], formula);
      assert.equal(result.response.started, rolls, formula);
    }
  });

  /** One attempt with the stamina and node economies on and a Tool on the task. */
  async function economyAttempt(simple, Roll) {
    const fixture = simpleFixture({ simple });
    Object.assign(fixture.task, {
      staminaCost: 2,
      toolIds: ['tool-pick'],
      nodes: { enabled: true, max: 2, current: 2, depletionTiming: 'onStart' },
    });
    Object.defineProperty(fixture.environment, '__libraryTools', {
      value: new Map([['tool-pick', { id: 'tool-pick', componentId: 'pick', enabled: true }]]),
      enumerable: false,
    });
    const config = {
      systems: {
        [fixture.system.id]: {
          economy: { stamina: { enabled: true }, nodes: { enabled: true } },
        },
      },
    };
    const actor = new GatheringDocumentActor('Gatherer', { ownerIds: ['user-gathering'] });
    actor._flags = {
      fabricate: {
        gatheringState: { stamina: { [fixture.system.id]: { current: 8, max: 8 } } },
      },
    };
    const writes = [];
    const toolCalls = [];
    const result = await runRealGatheringAttempt({
      ...fixture,
      actor,
      richStateOptions: {
        getSetting: upgradedSettings(() => config),
        hooks: { callAll: () => {} },
        evaluateExpression: async () => 1,
      },
      richStateMethods: ['evaluateStart'],
      toolBreakage: {
        plan: async (payload) => {
          toolCalls.push(['plan', payload]);
          return [];
        },
        apply: async (payload) => {
          toolCalls.push(['apply', payload]);
          return [];
        },
      },
      beforeStart: ({ engine }) => {
        engine.environmentStore.patchNodeRuntime = async (id, change) => {
          const nodeRuntime = change(structuredClone(fixture.environment.nodeRuntime ?? {}));
          writes.push(structuredClone({ nodeRuntime }));
          Object.assign(fixture.environment, { nodeRuntime });
          return fixture.environment;
        };
        if (Roll) Object.assign(globalThis, { Roll });
      },
    });
    const stamina = result.actor.getFlag('fabricate', 'gatheringState').stamina;
    return { result, stamina: stamina[fixture.system.id].current, writes, toolCalls };
  }

  it('leaves stamina, the node pool and the Tool untouched when it refuses', async () => {
    const control = await economyAttempt({}, null);
    assert.equal(control.result.response.started, true, 'positive control: a readable start');
    assert.equal(control.stamina, 6, 'positive control: the start spends stamina');
    assert.ok(control.writes.length > 0, 'positive control: the start draws on the node pool');

    const refused = await economyAttempt({ rollFormula: '1d20 + bogus(' }, Unreadable);
    assert.equal(refused.result.response.started, false);
    assert.equal(refused.stamina, 8, 'no stamina spent');
    assert.deepEqual(refused.writes, [], 'the node pool is not drawn on');
    assert.deepEqual(refused.toolCalls, [], 'no Tool is planned or broken');
  });

  // A roll the probe accepts but that throws when rolled leaves no evidence of the check.
  class ThrowsWhenRolled {
    total = null;

    evaluateSync() {
      this.total = 20;
      return this;
    }

    async evaluate() {
      throw new Error('the dice engine failed');
    }
  }

  it('awards nothing when the roll throws, under every failure policy, as Routed does', async () => {
    for (const failureResultPolicy of ['never', 'perRecord', 'always']) {
      const fixture = simpleFixture({ failureResultPolicy });
      const result = await runRealGatheringAttempt({ ...fixture, ...refuses(ThrowsWhenRolled) });
      assert.equal(result.error, null, failureResultPolicy);
      assert.equal(result.record?.status, 'failed', failureResultPolicy);
      assert.deepEqual(awardedIds(result), [], `${failureResultPolicy}: nothing awarded`);
    }
    const routed = gatheringFixture({
      mode: 'routed',
      components: [SCRAP],
      resultGroups: [{ id: 'y', name: 'Yield', results: SUCCESS_SET.results }],
    });
    const routedRun = await runRealGatheringAttempt({ ...routed, ...refuses(ThrowsWhenRolled) });
    const simpleRun = await runRealGatheringAttempt({
      ...simpleFixture(),
      ...refuses(ThrowsWhenRolled),
    });
    assert.deepEqual(
      [simpleRun.record?.status, simpleRun.response.started],
      [routedRun.record?.status, routedRun.response.started],
      'the same status and start as a Routed run whose roll throws'
    );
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
