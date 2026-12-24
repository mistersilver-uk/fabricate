/**
 * A thrown macro credit replayed end to end: the real companion authority, effect executor and
 * operation store over a Foundry-shaped ledger, with an Increment macro that is not idempotent
 * and counts every run.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createCompanionOperationEffectExecutor } from '../src/systems/companionOperationEffects.js';
import { createCompanionOperationStore } from '../src/systems/companionOperationStore.js';

import {
  CLAIM,
  OPERATION_ID,
  makeWorldActor,
  rewardPlan,
  rewardWorld,
} from './helpers/companionRewardWorld.js';

const gold = (copper) => ({
  id: 'gp',
  label: 'Gold',
  abbreviation: 'gp',
  actorPath: 'system.currency.gp',
  contains: [{ unitId: 'cp', amount: copper }],
});
const COPPER = {
  id: 'cp',
  label: 'Copper',
  abbreviation: 'cp',
  actorPath: 'system.currency.cp',
  contains: [],
};
const SCRIPT = { type: 'script', command: 'return true;' };

/**
 * A `macro` world crediting 3 gp to each of `recipients`. Each Increment run answers the next of
 * `macro.answers` (an Error throws, a function is called), then `true`; `macro.runs` logs them.
 */
function macroWorld(recipients = ['hero']) {
  const world = rewardWorld();
  const actors = new Map(recipients.map((id) => [id, makeWorldActor(id)]));
  const macro = {
    runs: [],
    answers: [],
    document: SCRIPT,
    increment: 'Macro.inc',
    units: [gold(100), COPPER],
  };
  const seams = {
    resolveActor: (id) => actors.get(id) ?? null,
    getCurrencyConfig: () => ({
      spendStrategy: 'macro',
      units: macro.units,
      macros: { canAfford: 'Macro.afford', decrement: 'Macro.dec', increment: macro.increment },
    }),
    resolveMacro: async () => macro.document,
    runMacro: async (_uuid, context) => {
      macro.runs.push(context.actor.id);
      const answer = macro.answers.length > 0 ? macro.answers.shift() : true;
      if (answer instanceof Error) throw answer;
      return typeof answer === 'function' ? answer() : answer;
    },
  };
  const hooks = { transition: null, transitions: [] };
  const createStore = (deps) => {
    const store = createCompanionOperationStore(deps);
    return {
      read: (id) => store.read(id),
      complete: (id, input) => store.complete(id, input),
      transitionEffect: (id, input) => {
        hooks.transitions.push(input.change.type);
        return hooks.transition?.(store, id, input) ?? store.transitionEffect(id, input);
      },
    };
  };
  const executor = createCompanionOperationEffectExecutor({
    ...seams,
    clock: world.clock,
    createStore,
  });
  const summaries = [];
  const { companion } = world.realm('gm', {
    executor: async (args) => {
      summaries.push(await executor(args));
      return summaries.at(-1);
    },
  });
  const recipientsPayload = recipients.map((actorId) => ({ actorId, amount: 3 }));
  const plan = rewardPlan([
    ['e0', 'currencyCredit', { unitId: 'gp', recipients: recipientsPayload }],
  ]);
  const submit = () => companion.submit({ operationId: OPERATION_ID, plan });
  const subwrites = () => world.record().effectStates[0].evidence.subwrites;
  return { world, actors, macro, hooks, executor, summaries, submit, subwrites };
}

/** A world whose first Increment run threw, left for review. */
async function thrown(recipients = ['hero']) {
  const fixture = macroWorld(recipients);
  fixture.macro.answers.push(new Error('macro failed'));
  await fixture.submit();
  assert.equal(fixture.world.record().state, 'reviewRequired');
  assert.equal(fixture.subwrites()[0].failure.reason, 'macroThrew');
  assert.equal(fixture.subwrites()[0].intent.macroUuid, fixture.macro.increment);
  return fixture;
}

describe('a thrown macro credit', () => {
  it('replays once on an equal resubmission, recording the replay, and never again', async () => {
    const { world, macro, submit, subwrites } = await thrown();
    const [threw] = subwrites();
    await submit();
    assert.equal(world.record().state, 'completed');
    assert.equal(subwrites()[0].phase, 'applied');
    assert.deepEqual(subwrites()[0].replays, [
      { failure: threw.failure, at: subwrites()[0].replays[0].at },
    ]);
    assert.equal(macro.runs.length, 2);
    const { revision } = world.record();
    await submit();
    assert.equal(world.record().revision, revision);
    assert.equal(macro.runs.length, 2);
  });

  it('replays exactly once for an equal submission queued behind the throwing attempt', async () => {
    const { world, macro, submit, subwrites } = macroWorld();
    macro.answers.push(new Error('macro failed'));
    await Promise.all([submit(), submit()]);
    assert.equal(world.record().state, 'completed');
    assert.equal(subwrites()[0].replays.length, 1);
    assert.equal(macro.runs.length, 2);
  });

  it('runs pending siblings after the replay, and a sibling known failure leaves it failed', async () => {
    const replayed = await thrown(['hero', 'ally']);
    await replayed.submit();
    assert.deepEqual(replayed.macro.runs, ['hero', 'hero', 'ally']);
    assert.equal(replayed.world.record().state, 'completed');

    const failing = await thrown(['hero', 'ally']);
    failing.macro.answers.push(() => {
      failing.macro.document = null;
      return true;
    });
    await failing.submit();
    assert.deepEqual(
      failing.subwrites().map(({ phase }) => phase),
      ['applied', 'knownFailure']
    );
    assert.equal(failing.world.record().state, 'failed');
    assert.deepEqual(failing.macro.runs, ['hero', 'hero']);
  });

  it('settles a known failure answered after the replay was stored uncertain, and runs no sibling', async () => {
    const { world, macro, submit, subwrites, summaries } = await thrown(['hero', 'ally']);
    world.hooks.afterUpdate = (_update, record) => {
      const [first] = record.effectStates[0].evidence.subwrites;
      if (first.phase === 'applying' && first.replays.length === 1) macro.document = null;
    };
    await submit();
    const [first, sibling] = subwrites();
    assert.deepEqual([first.phase, first.failure.reason], ['uncertain', 'writeRefused']);
    assert.equal(first.replays[0].failure.reason, 'macroThrew');
    assert.equal(sibling.phase, 'pending');
    assert.equal(summaries.at(-1).reason, 'uncertain');
    assert.deepEqual(macro.runs, ['hero']);
    const calls = summaries.length;
    await submit();
    assert.equal(summaries.length, calls, 'a replayed subwrite is never admitted again');
  });
});

describe('a replay that cannot run as recorded', () => {
  for (const [label, change, reason, subwriteId = 'r0'] of [
    [
      'the macro was relinked',
      (fixture) => (fixture.macro.increment = 'Macro.other'),
      'replayIntentChanged',
    ],
    [
      'the ladder moved the base value',
      (fixture) => (fixture.macro.units = [gold(50), COPPER]),
      'replayIntentChanged',
    ],
    ['the macro was deleted', (fixture) => (fixture.macro.document = null), 'replayRefused'],
    [
      'the macro became a chat macro',
      (fixture) => (fixture.macro.document = { type: 'chat', command: '/roll 1d20' }),
      'replayRefused',
    ],
    ['the recipient was deleted', (fixture) => fixture.actors.delete('hero'), 'noActor', null],
  ]) {
    it(`writes nothing and asks for no recovery when ${label}`, async () => {
      const fixture = await thrown();
      const before = structuredClone(fixture.world.record());
      const { length: calls } = fixture.hooks.transitions;
      change(fixture);
      const answer = await fixture.submit();
      assert.equal(fixture.hooks.transitions.length, calls, 'nothing reaches the store');
      assert.deepEqual(fixture.summaries.at(-1), {
        status: 'stopped',
        reason,
        effectId: 'e0',
        subwriteId,
        recoveryRequired: false,
      });
      assert.deepEqual(fixture.world.record(), before);
      assert.deepEqual(answer.record, before);
      assert.equal(answer.recoveryRequired, undefined);
      assert.equal(fixture.macro.runs.length, 1);
    });
  }
});

/** Run the executor over the stored record under a claim `held(call)` decides. */
async function runDirect(fixture, held = () => true) {
  const stored = await fixture.world.store().read(OPERATION_ID);
  return fixture.executor({ record: stored.record, heldClaim: fixture.world.heldClaim(held) });
}

describe('a replay under a lost claim or an unclear store answer', () => {
  it('writes nothing when the claim is lost before the replay is stored', async () => {
    const fixture = await thrown();
    const before = structuredClone(fixture.world.record());
    const summary = await runDirect(fixture, (call) => call !== 1);
    assert.deepEqual([summary.reason, summary.recoveryRequired], ['claimLost', false]);
    assert.deepEqual(fixture.world.record(), before);
  });

  it('asks for recovery and runs nothing when the claim is lost once the replay is stored', async () => {
    const fixture = await thrown();
    const summary = await runDirect(fixture, (call) => call !== 2);
    assert.deepEqual([summary.reason, summary.recoveryRequired], ['claimLost', true]);
    assert.deepEqual(
      [fixture.subwrites()[0].phase, fixture.subwrites()[0].replays.length],
      ['applying', 1]
    );
    assert.equal(fixture.macro.runs.length, 1);
  });

  const unavailableAfter = (write) => async (store, id, input) => {
    if (input.change.type !== 'replay') return store.transitionEffect(id, input);
    await write(store, id, input);
    return { status: 'unavailable' };
  };
  for (const [label, write, recoveryRequired] of [
    ['was not stored', async () => {}, false],
    ['was stored', (store, id, input) => store.transitionEffect(id, input), true],
    [
      'was stored and settled uncertain again',
      async (store, id, input) => {
        const replayed = await store.transitionEffect(id, input);
        const change = { type: 'uncertain', failure: { reason: 'macroThrew', detail: null } };
        await store.transitionEffect(id, {
          ...input,
          expectedRevision: replayed.record.revision,
          change,
        });
      },
      true,
    ],
  ]) {
    it(`answers an unavailable replay that ${label} with recovery ${recoveryRequired}`, async () => {
      const fixture = await thrown();
      fixture.hooks.transition = unavailableAfter(write);
      const answer = await fixture.submit();
      assert.equal(fixture.summaries.at(-1).reason, 'unavailable');
      assert.equal(fixture.summaries.at(-1).recoveryRequired, recoveryRequired);
      assert.equal(answer.recoveryRequired === true, recoveryRequired);
      assert.equal(
        fixture.world.pages.has(CLAIM),
        recoveryRequired,
        'only a recovery keeps the claim'
      );
      assert.equal(fixture.macro.runs.length, 1);
    });
  }
});

describe('a macro that paid without saying so', () => {
  it('is never replayed: a resubmission changes nothing and runs nothing', async () => {
    const fixture = macroWorld();
    const { world, macro, submit, subwrites, summaries } = fixture;
    macro.answers.push(undefined);
    await submit();
    assert.equal(subwrites()[0].failure.reason, 'macroIndeterminate');
    const { revision } = world.record();
    await submit();
    assert.equal(summaries.length, 1, 'the authority does not admit it');
    assert.equal((await runDirect(fixture)).reason, 'effectNotApplied', 'nor does the executor');
    assert.equal(world.record().revision, revision);
    assert.equal(macro.runs.length, 1);
  });
});
