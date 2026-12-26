/**
 * The Checks Studio's gathering sandbox runs the engine's own attempt, not a copy of its rules:
 * the descriptor and the authority's evaluation, the terminal pipeline's outcome, trigger effects
 * and forced events, and the settlement's stamina. It ends before any commit, so the world it reads
 * is unchanged after it: no setting, flag, node pool, run, chat card or hook is written.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { evaluatePreparedRunCheck } from '../src/systems/checkRoll.js';
import { runGatheringSandbox } from '../src/systems/gatheringSandboxAttempt.js';

import { BLIND_ENVIRONMENT_ID, BLIND_SYSTEM_ID } from './helpers/gathering-blind-runs.js';
import { economyWorld, TASK_ID } from './helpers/gatheringEconomyWorld.js';
import {
  ALWAYS,
  change,
  DEPLETES,
  REFUND_ALL,
  trigger,
} from './helpers/gatheringTriggerEffectAttempt.js';
import { installTriggerGlobals } from './helpers/gatheringTriggerWorld.js';

let restore = null;
afterEach(() => {
  restore?.();
  restore = null;
});

/**
 * An economy world whose GM authority evaluates the check for real (a d20 rolls 11 against DC
 * 15), with every engine method the sandbox must reach counted.
 */
function sandboxWorld(options = {}) {
  const globals = installTriggerGlobals();
  restore = globals.restore;
  const economy = economyWorld({ passes: true, ...options });
  const { engine } = economy.world;
  engine.versionedRunAuthority.evaluatePreparedRunCheck = evaluatePreparedRunCheck;
  const calls = { describe: 0, evaluate: 0, outcome: 0 };
  const evaluated = [];
  for (const [name, key] of [
    ['_versionedCheckDescriptor', 'describe'],
    ['evaluatePreparedVersionedCheck', 'evaluate'],
    ['_resolveTaskOutcome', 'outcome'],
  ]) {
    const original = engine[name].bind(engine);
    engine[name] = (...args) => {
      calls[key] += 1;
      const answer = original(...args);
      if (key === 'evaluate') {
        answer.then((result) => {
          evaluated.push(result);
        });
      }
      return answer;
    };
  }
  const run = (overrides = {}) =>
    runGatheringSandbox(engine, {
      system: economy.world.systems[0],
      environmentId: BLIND_ENVIRONMENT_ID,
      taskId: TASK_ID,
      mode: options.mode ?? 'simple',
      actor: economy.world.actor,
      ...overrides,
    });
  return { ...economy, engine, calls, evaluated, emitted: globals.emitted, run };
}

/** Everything a sandbox could write, as JSON. */
function worldState({ world }) {
  return JSON.stringify({
    settings: [...world.settings.entries()],
    flags: world.actor.flags,
    environments: world.environments,
    runs: world.runManager.getActiveRuns?.(world.actor) ?? null,
  });
}

describe('the gathering sandbox', () => {
  it('rolls through the engine: its descriptor, its evaluator and its outcome, once each', async () => {
    const sandbox = sandboxWorld({ triggers: [REFUND_ALL] });
    const result = await sandbox.run();
    assert.deepEqual(sandbox.calls, { describe: 1, evaluate: 1, outcome: 1 });
    assert.equal(result.check.data.total, 11, 'the authority rolled the d20');
    assert.equal(result.outcome.status, 'failed', '11 misses DC 15');
    assert.deepEqual(result.firedIds, ['refund-all']);
    assert.equal(result.stamina.spent, 0, 'the terminal pipeline read the refund');
  });

  it('writes nothing to the world, the chat or the hooks', async () => {
    const sandbox = sandboxWorld({ triggers: [REFUND_ALL, DEPLETES, change('more', 2)] });
    const before = worldState(sandbox);
    const result = await sandbox.run();
    assert.equal(result.node.used, true, 'a node would be used');
    assert.equal(worldState(sandbox), before);
    assert.deepEqual(sandbox.world.settingWrites, []);
    assert.deepEqual(sandbox.emitted.chat, [], 'no roll or card was posted');
    assert.deepEqual(sandbox.emitted.hooks, []);
  });

  it('settles stamina as a real attempt on the same roll settles it', async () => {
    const cases = [
      [[], 'a failure under full policy returns nothing'],
      [[REFUND_ALL], 'a refund returns the charge'],
      [[change('more', 2)], 'a change spends 2 more'],
      [[change('back', -1)], 'a change returns 1'],
    ];
    for (const [triggers, why] of cases) {
      const sandbox = sandboxWorld({ triggers });
      const result = await sandbox.run();
      // The real attempt answers with the very check the sandbox's authority evaluated.
      const [graded] = sandbox.evaluated;
      const authority = sandbox.engine.versionedRunAuthority;
      const consume = authority.consumeExecutionGrant;
      authority.consumeExecutionGrant = async (grant, context) => ({
        ...(await consume(grant, context)),
        ...(context.operation !== 'start' && { resolvedCheckResult: graded }),
      });
      const started = await sandbox.start();
      await sandbox.execute(started);
      assert.equal(10 - sandbox.stamina().current, result.stamina.spent, why);
      restore();
      restore = null;
    }
  });

  it('names what the triggers changed, apart from what the attempt would spend anyway', async () => {
    const result = await sandboxWorld({ triggers: [change('more', 2)] }).run();
    assert.deepEqual(
      { charged: result.stamina.charged, spent: result.stamina.spent },
      { charged: 3, spent: 5 }
    );
    assert.equal(result.stamina.fromTriggers, 2);
  });

  it('keeps the node on a failure the rule spares, unless a trigger uses one', async () => {
    const policy = { failureDepletesNode: false };
    const spared = await sandboxWorld({ policy, triggers: [] }).run();
    assert.equal(spared.node.used, false, 'the failure keeps its node');
    const used = await sandboxWorld({ policy, triggers: [DEPLETES] }).run();
    assert.equal(used.node.used, true, 'the trigger uses one anyway');
  });

  it('fires a trigger with no world effect too, so the editor can mark it', async () => {
    const forced = trigger('forced', { outcome: 'success' }, ALWAYS);
    const result = await sandboxWorld({ triggers: [forced] }).run();
    assert.deepEqual(result.firedIds, ['forced']);
    assert.equal(result.outcome.status, 'succeeded', 'the forced success held');
    assert.equal(result.stamina.fromTriggers, 0, 'it carries no world effect');
  });

  it('reads the d100 face the attempt draws, and its rows', async () => {
    const face = { type: 'd100Face', operator: '==', value: 40 };
    const shift = { ...trigger('shift', {}, face), dropChanceShift: 10 };
    const sandbox = sandboxWorld({ passes: null, rolls: [40], mode: 'd100' });
    sandbox.world.systems[0].gatheringCraftingCheck.d100 = { checkBreakage: { triggers: [shift] } };
    const result = await sandbox.run({ mode: 'd100' });
    assert.equal(sandbox.calls.evaluate, 0, 'd100 rolls no formula');
    assert.equal(result.outcome.checkResult.data.d100Face, 40);
    assert.deepEqual(result.firedIds, ['shift']);
    assert.equal(result.outcome.checkResult.itemRows[0].dropChanceShift, 10);
  });

  it('reads the mode being edited, not the one the system stores', async () => {
    const result = await sandboxWorld({ mode: 'simple' }).run({ mode: 'routed' });
    assert.equal(result.outcome.checkResult.outcome, 'Ruined', '11 lands on Ruined, DC 15 less 10');
  });

  it("fires a Routed margin trigger on the DC's margin, not the margin over the tier reached", async () => {
    const margin = (value) => trigger(`m${value}`, {}, { type: 'margin', operator: '==', value });
    const sandbox = sandboxWorld({ mode: 'simple' });
    const check = sandbox.world.systems[0].gatheringCraftingCheck;
    check.routed = { ...check.routed, checkBreakage: { triggers: [margin(-4), margin(6)] } };
    const result = await sandbox.run({ mode: 'routed' });
    assert.equal(result.outcome.checkResult.outcome, 'Ruined', 'Ruined, whose target is 5');
    assert.deepEqual(result.firedIds, ['m-4'], '11 against DC 15');
  });

  it('rolls a task no place composes from the library, with no place to read', async () => {
    const sandbox = sandboxWorld();
    let place;
    const resolve = sandbox.engine._resolveTaskOutcome.bind(sandbox.engine);
    sandbox.engine._resolveTaskOutcome = (context) => {
      place = context.environment;
      return resolve(context);
    };
    const result = await sandbox.run({ environmentId: null });
    assert.equal(place, null, 'no place was read');
    assert.equal(result.check.data.total, 11);
  });

  it('refuses a task the place does not hold', async () => {
    const result = await sandboxWorld().run({ taskId: 'task-missing' });
    assert.deepEqual(result, { refusal: 'task' });
  });
});

/** Every settings, flag and actor write throws, so a write anywhere fails the attempt. */
function refuseWrites(sandbox) {
  const thrown = [];
  const refuse = (what) => async () => {
    thrown.push(what);
    throw new Error(`${what} was written`);
  };
  sandbox.world.setSetting = refuse('setting');
  sandbox.world.actor.setFlag = refuse('flag');
  sandbox.world.actor.update = refuse('actor');
  // The installed ChatMessage records each card; the chat is read empty after the roll.
  return thrown;
}

describe('the gathering sandbox, beside a real attempt', () => {
  for (const mode of ['simple', 'routed', 'progressive', 'd100']) {
    it(`writes nothing in ${mode}, even where every write would throw`, async () => {
      const sandbox = sandboxWorld({
        mode,
        ...(mode === 'd100' && { passes: null, rolls: [40] }),
        triggers: [REFUND_ALL, DEPLETES, change('more', 2)],
      });
      const before = worldState(sandbox);
      const thrown = refuseWrites(sandbox);
      const result = await sandbox.run({ mode });
      assert.equal(result.refusal, undefined, JSON.stringify(result));
      assert.deepEqual(thrown, []);
      assert.equal(worldState(sandbox), before);
      assert.deepEqual(sandbox.world.settingWrites, []);
      assert.deepEqual(sandbox.emitted.chat, []);
    });
  }

  it('settles a trigger on the applied modifier, a fact the authority hands the pipeline', async () => {
    const applied = { type: 'appliedModifier', operator: '>=', value: 2 };
    const sandbox = sandboxWorld({ triggers: [change('applied', 2, applied)] });
    const evaluate = sandbox.engine.evaluatePreparedVersionedCheck;
    sandbox.engine.evaluatePreparedVersionedCheck = async (request) => ({
      ...(await evaluate(request)),
      triggerFacts: { dcMargin: -4, appliedModifier: 2 },
    });
    const result = await sandbox.run();
    assert.deepEqual(result.firedIds, ['applied']);
    assert.equal(result.stamina.fromTriggers, 2, 'the terminal effects read the fact too');
  });

  it('reports every fired trigger, and none without an id', async () => {
    const anonymous = { ...change('more', 1), id: '' };
    const result = await sandboxWorld({
      triggers: [REFUND_ALL, anonymous, change('more', 2)],
    }).run();
    assert.deepEqual(result.firedIds, ['refund-all', 'more']);
  });

  it('names no stamina where the system has none, and no node where it has no pool', async () => {
    const sandbox = sandboxWorld();
    sandbox.engine.richState.staminaEnabled = () => false;
    sandbox.engine.richState.nodesEnabled = () => false;
    const off = await sandbox.run();
    assert.deepEqual([off.stamina, off.node], [{ enabled: false }, { enabled: false }]);
    restore();
    restore = null;
    const bare = sandboxWorld();
    const task = bare.world.settings.get(SETTING_KEYS.GATHERING_CONFIG).systems[BLIND_SYSTEM_ID]
      .tasks[0];
    delete task.nodes;
    const unpooled = await bare.run();
    assert.deepEqual(unpooled.node, { enabled: false });
    assert.equal(unpooled.stamina.enabled, true);
  });

  it('refuses a cancelled roll, and rolls with nobody chosen', async () => {
    const sandbox = sandboxWorld();
    sandbox.engine.evaluatePreparedVersionedCheck = async () => ({ cancelled: true });
    assert.deepEqual(await sandbox.run(), { refusal: 'cancelled' });
    restore();
    restore = null;
    const nobody = await sandboxWorld().run({ actor: null });
    assert.equal(nobody.check.data.total, 11);
    assert.equal(nobody.outcome.status, 'failed');
  });

  it('answers a throw as a refusal naming it, and never rejects', async () => {
    const sandbox = sandboxWorld();
    sandbox.engine.versionedRunAuthority.evaluatePreparedRunCheck = undefined;
    const result = await sandbox.run();
    assert.equal(result.refusal, 'error');
    assert.match(result.message, /\S/);
  });

  it("carries the pipeline's own diagnostic when the task cannot resolve", async () => {
    const sandbox = sandboxWorld({ mode: 'simple' });
    const task = sandbox.world.settings.get(SETTING_KEYS.GATHERING_CONFIG).systems[BLIND_SYSTEM_ID]
      .tasks[0];
    task.resultGroups = [];
    const check = sandbox.world.systems[0].gatheringCraftingCheck;
    check.routed = { ...check.routed, checkBreakage: { triggers: [] } };
    sandbox.engine.evaluatePreparedVersionedCheck = async () => ({
      success: true,
      outcome: 'Yield',
      value: 18,
      data: { total: 18, formula: '1d20' },
    });
    const result = await sandbox.run({ mode: 'routed' });
    assert.equal(result.refusal, 'task-misconfigured-outcome');
    assert.match(result.message, /Yield/);
  });

  it('reads the staged drop modifier mode over the saved one', async () => {
    const sandbox = sandboxWorld({ passes: null, rolls: [99], mode: 'd100' });
    const [place] = sandbox.world.environments;
    place.biomes = ['cave'];
    const task = sandbox.world.settings.get(SETTING_KEYS.GATHERING_CONFIG).systems[BLIND_SYSTEM_ID]
      .tasks[0];
    task.dropRows[0] = {
      ...task.dropRows[0],
      dropRate: 40,
      conditionModifiers: { biome: [{ conditionId: 'cave', operator: '+', value: 50 }] },
    };
    const rate = async (rules) =>
      (await sandbox.run({ mode: 'd100', rules })).outcome.checkResult.itemRows[0].finalDropRate;
    const saved = await rate(null);
    const staged = await rate({ dropModifierMode: 'multiplicative' });
    assert.notEqual(staged, saved, `${saved} under the saved rule`);
    assert.equal(await rate({ dropModifierMode: 'additive' }), saved);
  });

  it('finds a place a list-only store holds', async () => {
    const sandbox = sandboxWorld();
    const store = sandbox.engine.environmentStore;
    sandbox.engine.environmentStore = { list: () => store.list() };
    let place;
    const resolve = sandbox.engine._resolveTaskOutcome.bind(sandbox.engine);
    sandbox.engine._resolveTaskOutcome = (context) => {
      place = context.environment;
      return resolve(context);
    };
    await sandbox.run();
    assert.equal(place?.id, BLIND_ENVIRONMENT_ID);
  });
});

describe("the gathering sandbox's system", () => {
  it('rolls the stored system with only the staged check laid over it', async () => {
    const sandbox = sandboxWorld({ mode: 'progressive' });
    const [stored] = sandbox.world.systems;
    const staged = {
      id: stored.id,
      gatheringCraftingCheck: structuredClone(stored.gatheringCraftingCheck),
    };
    const seen = [];
    const resolve = sandbox.engine._resolveTaskOutcome.bind(sandbox.engine);
    sandbox.engine._resolveTaskOutcome = (context) => {
      seen.push(context.system);
      return resolve(context);
    };
    const result = await sandbox.run({ mode: 'progressive', system: staged });
    assert.equal(result.refusal, undefined, JSON.stringify(result));
    assert.equal(seen[0].components, stored.components, "the stored system's components");
    assert.equal(seen[0].gatheringCraftingCheck, staged.gatheringCraftingCheck, 'the staged check');
  });
});
