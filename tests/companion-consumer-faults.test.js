/**
 * The consumer effect kind's fault paths: what a handler may not change, what a registry may not
 * take twice, and what a pass lists as waiting, over the same world as the main consumer suite.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { COMPANION_CONSUMER_RECEIPT_MAX } from '../src/systems/companionConsumerEffects.js';
import {
  createCompanionOperationRecord,
  observeCompanionOperationRecord,
} from '../src/systems/companionOperationRecord.js';
import { createCompanionOperationStore } from '../src/systems/companionOperationStore.js';
import { JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS } from '../src/systems/journalRunAuthority.js';

import { award, waive } from './helpers/companionCommandWorld.js';
import {
  DATA,
  accepted,
  applyOf,
  boot,
  consumer,
  consumerWorld,
  failOnce,
  handlerOf,
  stage,
  submit,
} from './helpers/companionConsumerWorld.js';
import { effectEvidence } from './helpers/companionEffectEvidence.js';
import { rewardPlan } from './helpers/companionRewardWorld.js';
import { HOSTILE_THROWS, isThrownText } from './helpers/hostileThrows.js';

describe('a consumer handler and its registration', () => {
  it('keeps the first handler registered for a triple', async () => {
    const fixture = consumerWorld();
    const browser = boot(fixture);
    const first = handlerOf();
    const second = handlerOf();
    assert.deepEqual(
      [browser.registry.add(first.entry), browser.registry.add(second.entry)],
      [true, false]
    );
    await accepted(fixture, [consumer()]);
    await stage(fixture, browser);
    assert.deepEqual([first.calls.apply.length, second.calls.apply.length], [1, 0]);
  });

  it('fails a name over 64 characters and a version below 1 at the walk, and takes 64', async () => {
    const [effectId, kind, payload] = consumer();
    const walked = async (change) => {
      const fixture = consumerWorld();
      const browser = boot(fixture);
      const handler = handlerOf();
      browser.registry.add(handler.entry);
      await accepted(fixture, [[effectId, kind, { ...payload, ...change }]]);
      await stage(fixture, browser);
      return fixture.world.record().effectStates[0].evidence?.failure?.reason ?? null;
    };
    for (const change of [
      { module: 'm'.repeat(65) },
      { handler: 'h'.repeat(65) },
      { version: 0 },
    ]) {
      assert.equal(await walked(change), 'invalidPayload');
    }
    for (const change of [{ module: 'm'.repeat(64) }, { handler: 'h'.repeat(64) }]) {
      assert.equal(
        await walked(change),
        null,
        'a 64-character name is a valid triple, just unregistered'
      );
    }
  });

  it('stops with recovery required when the store throws before the intent is saved', async () => {
    const fixture = consumerWorld();
    const gone = (args) => {
      const store = createCompanionOperationStore(args);
      const transitionEffect = async (id, input) => {
        if (input.change.type === 'applying') throw new Error('store gone');
        return store.transitionEffect(id, input);
      };
      return { ...store, transitionEffect };
    };
    const browser = boot(fixture, undefined, {}, { createStore: gone });
    const handler = handlerOf();
    browser.registry.add(handler.entry);
    await accepted(fixture, [consumer()]);
    const summary = await stage(fixture, browser);
    assert.deepEqual([summary.status, summary.recoveryRequired], ['stopped', true]);
    assert.equal(handler.calls.apply.length, 0);
  });

  it('never lets a handler change the data or marker a later call receives', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const taint = (args) => {
      args.data.rows.push('taint');
      args.marker.taint = true;
    };
    const fixture = consumerWorld();
    const browser = boot(fixture);
    const handler = handlerOf({ replay: 'onceOnThrow' });
    const thrower = (args) => {
      taint(args);
      throw new Error('first');
    };
    const unsure = (args) => {
      taint(args);
      return { status: 'uncertain' };
    };
    handler.answers.apply.push(thrower);
    handler.answers.probe.push(unsure, unsure);
    browser.registry.add(handler.entry);
    await submit(browser, [consumer()]);
    const where = { record: fixture.world.record(), effectId: 'project', subwriteId: 'apply' };
    await browser.executor.inspect(structuredClone(where));
    await browser.executor.inspect(structuredClone(where));
    await browser.companion.recover();
    for (const call of [...handler.calls.apply, ...handler.calls.probe]) {
      assert.deepEqual(call.data, DATA);
      assert.equal(Object.hasOwn(call.marker, 'taint'), false);
    }
    assert.deepEqual([handler.calls.apply.length, handler.calls.probe.length], [2, 2]);
  });

  it('fails a waive closed when the executor cannot say which handlers are missing', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const fixture = consumerWorld();
    const { world } = fixture;
    const first = boot(fixture);
    first.registry.add(handlerOf().entry);
    failOnce(world, 0, 'applied');
    await submit(first, [consumer()]);
    world.passTime(JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS + 1);
    const { executor } = boot(fixture);
    const unsure = Object.assign((args) => executor(args), executor, {
      unregistered: () => {
        throw new Error('registry unreadable');
      },
    });
    const restarted = boot(fixture, undefined, { executor: unsure });
    await restarted.companion.recover();
    const before = structuredClone(world.record());
    const refused = await restarted.companion.command(waive(world, ['project']));
    assert.deepEqual([refused.status, refused.reason], ['refused', 'not-waivable']);
    assert.deepEqual(world.record(), before);
  });

  it('stores a throw from apply as capped text, with the claim held and after it was lost', async () => {
    for (const [label, make] of HOSTILE_THROWS) {
      for (const [held, reason] of [
        [() => true, 'handlerThrew'],
        [(call) => call < 3, 'recoveryUnproven'],
      ]) {
        const fixture = consumerWorld();
        const browser = boot(fixture);
        const handler = handlerOf();
        handler.answers.apply.push(() => Promise.reject(make()));
        browser.registry.add(handler.entry);
        await accepted(fixture, [consumer()]);
        await stage(fixture, browser, held);
        const { failure } = applyOf(fixture.world);
        assert.deepEqual([failure.reason, isThrownText(failure.detail)], [reason, true], label);
      }
    }
  });

  it('stores a throw from validate as capped text, whatever was thrown', async () => {
    const long = 'x'.repeat(COMPANION_CONSUMER_RECEIPT_MAX + 10);
    const hostile = new Proxy(
      {},
      {
        get() {
          throw new Error('unreadable');
        },
      }
    );
    const thrown = [hostile, Object.create(null), { message: { nested: true } }, new Error(long)];
    for (const error of thrown) {
      const fixture = consumerWorld();
      const browser = boot(fixture);
      const handler = handlerOf({
        validate: () => {
          throw error;
        },
      });
      browser.registry.add(handler.entry);
      await accepted(fixture, [consumer()]);
      const summary = await stage(fixture, browser);
      const { failure } = fixture.world.record().effectStates[0].evidence;
      assert.equal(failure.reason, 'planThrew');
      assert.equal(typeof failure.detail, 'string');
      assert.ok(failure.detail.length <= COMPANION_CONSUMER_RECEIPT_MAX);
      assert.deepEqual([summary.status, handler.calls.apply.length], ['stopped', 0]);
    }
  });

  it('lists as waiting only a record a pass would act on, never as stuck', async () => {
    const fixture = consumerWorld();
    const browser = boot(fixture);
    const effects = [award('e0'), consumer('e1')];
    const applied = {
      effectId: 'e0',
      phase: 'applied',
      evidence: effectEvidence('applied'),
      waiver: null,
    };
    const pending = { effectId: 'e1', phase: 'pending', evidence: null, waiver: null };
    const failed = {
      effectId: 'e0',
      phase: 'knownFailure',
      evidence: effectEvidence('knownFailure'),
      waiver: null,
    };
    const id = (n) => `WaitingOp0000${n}00`;
    const staged = [
      [{ state: 'pending', effectStates: [applied, pending] }, effects, []],
      [
        { state: 'awaitingDecision', effectStates: [applied, pending] },
        [effects[0], [...effects[1], ['d1']]],
        ['d1'],
      ],
      [
        { state: 'failed', effectStates: [{ ...pending, effectId: 'e1' }, failed] },
        [effects[1], effects[0]],
        [],
      ],
    ];
    for (const [n, [fields, plan, decisions]] of staged.entries()) {
      const operationId = id(n + 1);
      const initial = createCompanionOperationRecord(
        { operationId, plan: rewardPlan(plan, decisions) },
        400
      );
      const record = observeCompanionOperationRecord({
        ...initial,
        revision: 1,
        updatedAt: 450,
        ...fields,
      });
      const flags = { fabricate: { companionOperationRecord: structuredClone(record) } };
      fixture.world.pages.set(operationId, { id: operationId, _id: operationId, flags });
    }
    const report = await browser.companion.recover();
    assert.deepEqual(
      [report.awaitingHandler, report.stuck, report.invalidStored],
      [[id(1)], [], []]
    );
  });
});
