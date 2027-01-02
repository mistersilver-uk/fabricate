/**
 * The gathering window's attempt outcome: an attempt is busy at once, then follows the run its
 * reply names through the Journal's own listing. Every reply and listing here is a real one, made
 * by the real engine and Journal builder (`realOutcomeShapes`): the serialized executed reply, a
 * secret check's settle laid over its start, a timed start, and the listing before the execute,
 * after it, and while its awards are still planned. Each rule of the wait has its own test, and
 * each test names the break that must fail it.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { terminalRun } from '../../src/systems/journalRunReply.js';
import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';
import { installFoundryBridgeEnv } from '../helpers/foundryBridgeEnv.js';
import { realOutcomeShapes } from '../helpers/gatheringOutcomeShapes.js';
import { createKeyedI18n } from '../helpers/localizedCopy.js';

const UNTIMED = await realOutcomeShapes({ passes: true });
const TIMED = await realOutcomeShapes({ passes: true, timed: true });
const EMPTY = { history: [], activeRuns: [] };

let compiler;
let createGatheringAttemptOutcome;
let isTerminalStatus;

before(async () => {
  compiler = createSvelteModuleCompiler('fabricate-gathering-attempt-outcome-');
  ({ createGatheringAttemptOutcome, isTerminalStatus } = await compiler.loadWithClosure(
    'src/ui/svelte/stores/gatheringAttemptOutcome.svelte.js'
  ));
});
after(() => compiler.cleanup());

const KEY = 'Actor.a|env-1|t1';
const ACTOR = 'Actor.a';
const settle = async () => {
  for (let turn = 0; turn < 6; turn += 1) await new Promise((done) => setTimeout(done, 0));
};
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

/** A Journal listing the test sets, and a flag-change channel it fires by hand. */
function world() {
  const state = { listing: EMPTY, reads: 0, handlers: [], fail: null };
  const services = {
    listJournalForActor: () => {
      state.reads += 1;
      return state.fail ? Promise.reject(state.fail) : Promise.resolve(state.listing);
    },
  };
  const subscribe = (handler, { isRelevantActor }) => {
    const entry = { handler, isRelevantActor };
    state.handlers.push(entry);
    // A new list, so a write that is calling the handlers is not disturbed by one leaving.
    return () => {
      state.handlers = state.handlers.filter((other) => other !== entry);
    };
  };
  /** The Journal now lists `listing`, and the gatherer's runs were written. */
  const write = async (listing) => {
    state.listing = listing;
    for (const { handler, isRelevantActor } of state.handlers) {
      if (isRelevantActor(ACTOR)) handler();
    }
    await settle();
  };
  return { state, services, subscribe, write };
}

describe('the run statuses the outcome reads as finished', () => {
  it("are terminalRun's, which the window does not import", () => {
    // Break: let either list drift, and a reply finishes in one and not the other.
    const statuses = ['succeeded', 'Complete', 'completed', 'cancelled', 'failed', 'archived'];
    for (const status of [...statuses, 'waitingTime', 'inProgress', 'ready', '', null]) {
      assert.equal(isTerminalStatus(status), terminalRun({ status }), String(status));
    }
  });
});

describe('the gathering attempt outcome', () => {
  let env;
  let w;
  let outcome;
  let warned;
  let consoleWarn;

  const make = (wait = 1000) =>
    createGatheringAttemptOutcome({ services: () => w.services, subscribe: w.subscribe, wait });

  beforeEach(() => {
    env = installFoundryBridgeEnv({ labels: createKeyedI18n() });
    globalThis.game.user = { isGM: false };
    w = world();
    outcome = make();
    warned = [];
    consoleWarn = console.warn;
    console.warn = (...args) => {
      warned.push(args);
    };
  });
  afterEach(() => {
    outcome.clear();
    console.warn = consoleWarn;
    env.restore();
  });

  /** Attempt with a start that answers `reply` once released. */
  function press(reply, key = KEY, { blind = false } = {}) {
    let release;
    const answered = new Promise((done) => (release = () => done(reply)));
    const done = outcome.attempt({ key, blind, actorId: ACTOR, start: () => answered });
    return { release: async () => (release(), await done, await settle()), done };
  }
  const phase = (key = KEY) => outcome.forKey(key)?.phase ?? null;
  const status = (key = KEY) => outcome.forKey(key)?.run?.status ?? null;

  it('is busy at once, before the reply', () => {
    // Break: set the busy head only once the reply lands.
    press(UNTIMED.reply);
    assert.equal(phase(), 'busy');
  });

  it('shows the finished run the Journal lists for an executed reply', async () => {
    // Break: draw from the reply, and the run is never read from the Journal.
    assert.equal(UNTIMED.reply.terminal, true, 'the real executed reply is terminal');
    w.state.listing = UNTIMED.listing;
    await press(UNTIMED.reply).release();
    assert.equal(phase(), 'found');
    assert.equal(status(), 'succeeded');
  });

  it('stays busy while the finished run is recorded but its awards are not yet applied', async () => {
    // Break: count any history row as arrived, and a verdict is drawn before the awards settle.
    assert.equal(UNTIMED.planned.history[0].recoveryEvidence.status, 'planned');
    w.state.listing = UNTIMED.planned;
    await press(UNTIMED.reply).release();
    assert.equal(phase(), 'busy');
    await w.write(UNTIMED.listing);
    assert.equal(phase(), 'found');
  });

  it("stays busy while a legacy run's settlement is still pending", async () => {
    // Break: read only the execution journal, which a legacy run has none of.
    w.state.listing = UNTIMED.legacyPlanned;
    await press(UNTIMED.reply).release();
    assert.equal(phase(), 'busy');
    await w.write(UNTIMED.listing);
    assert.equal(phase(), 'found');
  });

  it('reads a secret settle laid over its start as finished, though it says not terminal', async () => {
    // Break: decide "finished" from `terminal` alone, and the run still active counts as arrived.
    const { secretReply } = UNTIMED;
    assert.deepEqual([secretReply.secret, secretReply.terminal], [true, false]);
    assert.equal(secretReply.status, 'succeeded');
    w.state.listing = UNTIMED.before;
    await press(secretReply).release();
    assert.equal(phase(), 'busy', 'the run is still active, so no verdict yet');
    await w.write(UNTIMED.planned);
    assert.equal(phase(), 'busy', 'nor while its awards are planned');
    await w.write(UNTIMED.listing);
    assert.equal(status(), 'succeeded');
  });

  it('counts a running run as arrived for a timed start, and follows it until it settles', async () => {
    // Break: wait only on the finished list, and the timed start stays busy.
    assert.equal(TIMED.started.status, 'waitingTime');
    w.state.listing = TIMED.before;
    await press(TIMED.started).release();
    assert.equal(status(), 'waitingTime');
    await w.write(TIMED.planned);
    assert.equal(status(), 'waitingTime', 'an unsettled finish keeps the wait');
    await w.write(TIMED.listing);
    assert.equal(status(), 'succeeded');
    assert.equal(w.state.handlers.length, 0, 'a settled run is no longer followed');
  });

  it('counts a finished run still owing a pick, which the Journal lists as active', async () => {
    // Break: look for a finished run in history alone, and a run owing a pick never arrives.
    const owing = { ...UNTIMED.listing.history[0], awardChoicePending: true };
    w.state.listing = { history: [], activeRuns: [owing] };
    await press(UNTIMED.reply).release();
    assert.equal(phase(), 'found');
  });

  it('shows the Journal alone once the wait runs out, and still turns to the verdict', async () => {
    // Break: drop the timer, and the head stays busy for ever; or stop following, and the run
    // that arrives late is never shown.
    outcome = make(5);
    await press(UNTIMED.reply).release();
    await pause(20);
    assert.equal(phase(), 'lost');
    assert.equal(w.state.handlers.length, 1, 'still followed');
    await w.write(UNTIMED.listing);
    assert.equal(phase(), 'found');
  });

  it("never lets an old attempt's timer mark a newer one lost, and keeps a found run found", async () => {
    // Break: keep the old timer past `clear`, or drop the timer's phase test, and a found timed
    // run, which is still followed and keeps its timer, turns lost.
    outcome = make(10);
    await press(UNTIMED.reply, 'Actor.a|env-1|t0').release();
    const second = press(TIMED.started);
    await pause(30);
    assert.equal(phase(), 'busy', "the first attempt's timer does not reach the second");
    w.state.listing = TIMED.before;
    await second.release();
    await pause(30);
    assert.equal(phase(), 'found');
    assert.equal(status(), 'waitingTime');
  });

  it('ends the wait in lost at once when the Journal cannot be read, and warns once', async () => {
    // Break: swallow the failed read, and the head waits on a Journal that never answers.
    w.state.fail = new Error('the listing threw');
    await press(UNTIMED.reply).release();
    assert.equal(phase(), 'lost');
    assert.equal(w.state.handlers.length, 0, 'nothing is followed after it');
    assert.equal(env.notifications.warn.length, 1);
    assert.equal(warned.length, 1);
    await w.write(UNTIMED.listing);
    assert.equal(env.notifications.warn.length, 1, 'once');
  });

  it('starts no wait for a reply that names no run', async () => {
    // Break: watch whatever the reply names, and a busy head waits on nothing.
    await press({ ...UNTIMED.reply, runId: '' }).release();
    assert.equal(phase(), null);
    assert.equal(w.state.handlers.length, 0);
    assert.equal(w.state.reads, 0);
  });

  it('draws nothing for a dismissed prompt', async () => {
    // Break: watch a cancelled reply.
    await press({ ...UNTIMED.started, cancelled: true }).release();
    assert.equal(phase(), null);
  });

  it('clears the busy head when the start throws', async () => {
    // Break: leave the busy head, and it spins for ever.
    const done = outcome.attempt({
      key: KEY,
      actorId: ACTOR,
      start: () => Promise.reject(new Error('no')),
    });
    await assert.rejects(done);
    assert.equal(phase(), null);
  });

  it('keeps a refusal as no outcome for a player, with its notice sent', async () => {
    // Break: watch a refused reply, and the refusal draws a busy head.
    const refusal = { accepted: false, blockedReasons: [{ code: 'NOT_AVAILABLE' }] };
    await press(refusal).release();
    assert.equal(phase(), null);
    assert.equal(env.notifications.warn.length, 1);
  });

  it('draws a refusal that lands after another selection nowhere, but still warns', async () => {
    // Break: send the notice only when drawn, and a late refusal goes unexplained.
    const refusal = { accepted: false, blockedReasons: [{ code: 'NOT_AVAILABLE' }] };
    const late = press(refusal);
    outcome.keep('Actor.a|env-1|t2');
    await late.release();
    assert.equal(phase(), null);
    assert.equal(phase('Actor.a|env-1|t2'), null);
    assert.equal(env.notifications.warn.length, 1);
  });

  it("keeps a GM's misconfiguration refusal for its selection, until a data change", async () => {
    globalThis.game.user = { isGM: true };
    const refusal = {
      accepted: false,
      blockedReasons: [{ code: 'TASK_MISCONFIGURED', data: { taskId: 't1', errors: ['x'] } }],
    };
    await press(refusal).release();
    assert.equal(phase(), 'refused');
    // Break: keep the refusal through a data change, and a fixed task still reads refused.
    outcome.stop();
    assert.equal(phase(), null);
  });

  it('keeps waiting through a data change, and turns to the verdict', async () => {
    // Break: end the wait on a data change, and the attempt never shows its outcome.
    await press(UNTIMED.reply).release();
    outcome.stop();
    assert.equal(phase(), 'busy');
    await w.write(UNTIMED.listing);
    assert.equal(phase(), 'found');
  });

  it('keeps following a found timed run through a data change', async () => {
    // Break: halt a found run on a data change, and the timed run never reads its verdict.
    w.state.listing = TIMED.before;
    await press(TIMED.started).release();
    outcome.stop();
    await w.write(TIMED.listing);
    assert.equal(status(), 'succeeded');
  });

  it('draws nothing from a read that lands after another selection', async () => {
    // Break: drop the generation test in the read, and the late run lands on the new selection.
    const answers = [];
    w.services.listJournalForActor = () =>
      new Promise((done) => {
        answers.push(done);
      });
    await press(UNTIMED.reply).release();
    outcome.keep('Actor.a|env-1|t2');
    await press(UNTIMED.reply, 'Actor.a|env-1|t2').release();
    answers[0](UNTIMED.listing);
    await settle();
    assert.equal(outcome.forKey(KEY), null);
    assert.equal(phase('Actor.a|env-1|t2'), 'busy', 'the second attempt still waits');
  });

  it("leaves a newer attempt busy when an older one's refusal lands", async () => {
    // Break: draw the late refusal, and the newer attempt's busy head goes.
    const older = press({ accepted: false, blockedReasons: [{ code: 'NOT_AVAILABLE' }] });
    const newer = press(UNTIMED.reply);
    await older.release();
    assert.equal(phase(), 'busy');
    assert.equal(env.notifications.warn.length, 1, 'the refusal is still said');
    await newer.release();
  });

  it("leaves a newer attempt waiting when an older one's Journal read fails", async () => {
    // Break: act on any failed read, and the newer attempt turns lost and stops following.
    const fails = [];
    w.services.listJournalForActor = () =>
      new Promise((_done, fail) => {
        fails.push(fail);
      });
    await press(UNTIMED.reply).release();
    await press({ ...UNTIMED.reply, runId: 'run-2' }).release();
    fails[0](new Error('late'));
    await settle();
    assert.equal(phase(), 'busy');
    assert.equal(w.state.handlers.length, 1, 'the newer attempt is still followed');
    assert.equal(env.notifications.warn.length, 0);
  });

  it('waits for the finished run of a start that finished unexecuted', async () => {
    // Break: read only `terminal` and `status`, and the running record counts as its outcome.
    const runId = TIMED.started.runId;
    w.state.listing = TIMED.before;
    await press({ success: true, runId, runStatus: 'succeeded' }).release();
    assert.equal(phase(), 'busy');
    await w.write(TIMED.listing);
    assert.equal(status(), 'succeeded');
  });

  it('does not count a running run flagged for a pick as finished', async () => {
    // Break: read the flag alone, and a run still going shows as the finished one.
    const [run] = TIMED.before.activeRuns;
    w.state.listing = { history: [], activeRuns: [{ ...run, awardChoicePending: true }] };
    await press({ success: true, runId: run.id, terminal: true }).release();
    assert.equal(phase(), 'busy');
  });

  it('follows the world time for a running run, and stops with the wait', async () => {
    // Break: read the clock once, and a run whose time comes still says when it will be ready.
    let clock = 100;
    w.services.getWorldTime = () => clock;
    w.state.listing = TIMED.before;
    await press(TIMED.started).release();
    assert.equal(outcome.forKey(KEY).now, 100);
    clock = 5000;
    env.hooks.fire('updateWorldTime', clock);
    assert.equal(outcome.forKey(KEY).now, 5000);
    // Break: leave the clock subscription, and a closed window still reads the world time.
    outcome.clear();
    assert.equal(env.hooks.count('updateWorldTime'), 0);
  });

  it('stops the wait when another task or character is selected', async () => {
    // Break: keep the outcome on a key change.
    await press(UNTIMED.reply).release();
    outcome.keep('Actor.b|env-1|t1');
    assert.equal(phase(), null);
    assert.equal(w.state.handlers.length, 0);
  });

  it('stops the first wait when the next attempt starts', async () => {
    // Break: leave the first subscription, and the first run lands on the second attempt.
    await press(UNTIMED.reply).release();
    const second = press({ ...UNTIMED.reply, runId: 'run-2' });
    assert.equal(w.state.handlers.length, 0, 'the first wait stopped');
    w.state.listing = UNTIMED.listing;
    await second.release();
    assert.equal(phase(), 'busy', 'the first run is not the second attempt');
  });

  it('draws nothing from a reply that lands after another attempt', async () => {
    // Break: drop the generation test after the start, and the first reply is drawn.
    w.state.listing = UNTIMED.listing;
    const first = press(UNTIMED.reply);
    const second = press({ ...UNTIMED.reply, runId: 'run-2' });
    await first.release();
    assert.equal(phase(), 'busy', 'the second attempt still waits');
    await second.release();
  });

  it('keys a blind attempt to its place, whatever task the place then selects', async () => {
    // Break: key it by a task, and the reload's selection of a discovered task drops it.
    w.state.listing = UNTIMED.listing;
    await press(UNTIMED.reply, 'Actor.a|env-1', { blind: true }).release();
    for (const task of ['null', 't1', 't2']) {
      outcome.keep(`Actor.a|env-1|${task}`);
      assert.equal(phase(`Actor.a|env-1|${task}`), 'found', task);
    }
    assert.equal(phase('Actor.a|env-10|t1'), null, 'another place, whose id begins alike');
    outcome.keep('Actor.a|env-2|t1');
    assert.equal(phase('Actor.a|env-1|t1'), null, 'another place drops it');
  });

  it('clears everything, the wait included, when the window closes', async () => {
    // Break: leave the subscription, and a closed window keeps listening.
    await press(UNTIMED.reply).release();
    outcome.clear();
    assert.equal(phase(), null);
    assert.equal(w.state.handlers.length, 0);
  });
});
