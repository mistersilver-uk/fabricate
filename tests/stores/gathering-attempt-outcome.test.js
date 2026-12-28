/**
 * The gathering window's attempt outcome: an attempt is busy at once, then follows the run its
 * reply names through the Journal's own listing. Each rule of the wait has its own test: a terminal
 * reply waits for the finished run, a running one counts as arrived, the wait is bounded, and a
 * new attempt, another selection or a listing reload stops it, so a late read draws nothing. Each
 * test names the break that must fail it.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';
import { installFoundryBridgeEnv } from '../helpers/foundryBridgeEnv.js';
import { createKeyedI18n } from '../helpers/localizedCopy.js';

let compiler;
let createGatheringAttemptOutcome;

before(async () => {
  compiler = createSvelteModuleCompiler('fabricate-gathering-attempt-outcome-');
  ({ createGatheringAttemptOutcome } = await compiler.loadWithClosure(
    'src/ui/svelte/stores/gatheringAttemptOutcome.svelte.js'
  ));
});
after(() => compiler.cleanup());

const KEY = 'Actor.a|env-1|t1';
const ACTOR = 'Actor.a';
const settle = async () => {
  for (let turn = 0; turn < 6; turn += 1) await new Promise((done) => setTimeout(done, 0));
};

/** A Journal listing the test fills, and a flag-change channel it fires by hand. */
function world() {
  const state = { history: [], activeRuns: [], reads: 0, handlers: [] };
  const services = {
    listJournalForActor: () => {
      state.reads += 1;
      return Promise.resolve({ history: state.history, activeRuns: state.activeRuns });
    },
  };
  const subscribe = (handler, { isRelevantActor }) => {
    const entry = { handler, isRelevantActor };
    state.handlers.push(entry);
    return () => state.handlers.splice(state.handlers.indexOf(entry), 1);
  };
  const write = async () => {
    for (const { handler, isRelevantActor } of state.handlers) {
      if (isRelevantActor(ACTOR)) handler();
    }
    await settle();
  };
  return { state, services, subscribe, write };
}

const finished = (id = 'run-1') => ({ id, status: 'succeeded' });
const running = (id = 'run-1') => ({ id, status: 'waitingTime' });
const settled = { accepted: true, terminal: true, status: 'succeeded', runId: 'run-1' };
const timed = { accepted: true, terminal: false, status: 'waitingTime', runId: 'run-1' };

describe('the gathering attempt outcome', () => {
  let env;
  let w;
  let outcome;

  beforeEach(() => {
    env = installFoundryBridgeEnv({ labels: createKeyedI18n() });
    globalThis.game.user = { isGM: false };
    w = world();
    outcome = createGatheringAttemptOutcome({
      services: () => w.services,
      subscribe: w.subscribe,
      wait: 1000,
    });
  });
  afterEach(() => {
    outcome.clear();
    env.restore();
  });

  /** Attempt with a start that answers `reply` once released. */
  function press(reply, key = KEY) {
    let release;
    const answered = new Promise((done) => (release = () => done(reply)));
    const done = outcome.attempt({ key, actorId: ACTOR, start: () => answered });
    return { release: async () => (release(), await done, await settle()), done };
  }
  const phase = (key = KEY) => outcome.forKey(key)?.phase ?? null;

  it('is busy at once, before the reply', () => {
    // Break: set the busy head only once the reply lands.
    press(settled);
    assert.equal(phase(), 'busy');
  });

  it('shows the finished run the Journal lists for a settled reply', async () => {
    // Break: draw from the reply, and the run is never read from the Journal.
    w.state.history = [finished()];
    await press(settled).release();
    assert.equal(phase(), 'found');
    assert.equal(outcome.forKey(KEY).run.status, 'succeeded');
  });

  it('waits for a settled reply to reach the finished list, not merely the running one', async () => {
    // Break: count a running run as arrived for a settled reply.
    w.state.activeRuns = [running()];
    await press(settled).release();
    assert.equal(phase(), 'busy');
    w.state.activeRuns = [];
    w.state.history = [finished()];
    await w.write();
    assert.equal(phase(), 'found');
  });

  it('counts a running run as arrived for a timed start, and follows it until it finishes', async () => {
    // Break: wait only on the finished list, and the timed start stays busy.
    w.state.activeRuns = [running()];
    await press(timed).release();
    assert.equal(outcome.forKey(KEY).run.status, 'waitingTime');
    w.state.activeRuns = [];
    w.state.history = [finished()];
    await w.write();
    assert.equal(outcome.forKey(KEY).run.status, 'succeeded');
  });

  it('ends a wait that runs out with the Journal alone', async () => {
    // Break: drop the timer, and the head stays busy for ever.
    outcome = createGatheringAttemptOutcome({
      services: () => w.services,
      subscribe: w.subscribe,
      wait: 5,
    });
    await press(settled).release();
    await new Promise((done) => setTimeout(done, 20));
    assert.equal(phase(), 'lost');
    assert.equal(w.state.handlers.length, 0, 'the wait unsubscribes');
  });

  it('starts no wait for a reply that names no run', async () => {
    // Break: watch whatever the reply names, and a busy head waits on nothing.
    await press({ accepted: true, terminal: true, status: 'succeeded' }).release();
    assert.equal(phase(), null);
    assert.equal(w.state.handlers.length, 0);
    assert.equal(w.state.reads, 0);
  });

  it('draws nothing for a dismissed prompt', async () => {
    // Break: watch a cancelled reply.
    await press({ cancelled: true, runId: 'run-1' }).release();
    assert.equal(phase(), null);
  });

  it('keeps a refusal as no outcome for a player, with its notice sent', async () => {
    // Break: watch a refused reply, and the refusal draws a busy head.
    const refusal = { accepted: false, blockedReasons: [{ code: 'NOT_AVAILABLE' }] };
    await press(refusal).release();
    assert.equal(phase(), null);
    assert.equal(env.notifications.warn.length, 1);
  });

  it("keeps a GM's misconfiguration refusal for its selection", async () => {
    globalThis.game.user = { isGM: true };
    const refusal = {
      accepted: false,
      blockedReasons: [{ code: 'TASK_MISCONFIGURED', data: { taskId: 't1', errors: ['x'] } }],
    };
    await press(refusal).release();
    assert.equal(phase(), 'refused');
  });

  it('draws nothing from a read that lands after another selection', async () => {
    // Break: drop the generation test in the read, and the late run lands on the new selection.
    const answers = [];
    w.services.listJournalForActor = () =>
      new Promise((done) => {
        answers.push(done);
      });
    await press(settled).release();
    outcome.keep('Actor.a|env-1|t2');
    await press({ ...settled, runId: 'run-2' }, 'Actor.a|env-1|t2').release();
    answers[0]({ history: [finished('run-1')], activeRuns: [] });
    await settle();
    assert.equal(outcome.forKey(KEY), null);
    assert.equal(
      phase('Actor.a|env-1|t2'),
      'busy',
      'the second attempt still waits for its own run'
    );
  });

  it('stops the wait when another task or character is selected', async () => {
    // Break: keep the outcome on a key change.
    await press(settled).release();
    outcome.keep('Actor.b|env-1|t1');
    assert.equal(phase(), null);
    assert.equal(w.state.handlers.length, 0);
  });

  it('stops the first wait when the next attempt starts', async () => {
    // Break: leave the first subscription, and the first run lands on the second attempt.
    await press(settled).release();
    const second = press({ ...settled, runId: 'run-2' });
    assert.equal(w.state.handlers.length, 0, 'the first wait stopped');
    w.state.history = [finished('run-1')];
    await second.release();
    assert.equal(phase(), 'busy', 'the first run is not the second attempt');
  });

  it('draws nothing from a reply that lands after another attempt', async () => {
    // Break: drop the generation test after the start, and the first reply is drawn.
    w.state.history = [finished('run-1')];
    const first = press(settled);
    const second = press({ ...settled, runId: 'run-2' });
    await first.release();
    assert.equal(phase(), 'busy', 'the second attempt still waits');
    await second.release();
  });

  it('ends the wait with the Journal on a listing reload', async () => {
    // Break: ignore the reload, and the wait runs on.
    await press(settled).release();
    outcome.stop();
    assert.equal(phase(), 'lost');
    assert.equal(w.state.handlers.length, 0);
  });

  it('drops a kept refusal on a listing reload', async () => {
    globalThis.game.user = { isGM: true };
    const refusal = {
      accepted: false,
      blockedReasons: [{ code: 'TASK_MISCONFIGURED', data: { taskId: 't1', errors: ['x'] } }],
    };
    await press(refusal).release();
    outcome.stop();
    assert.equal(phase(), null);
  });

  it('keeps a found outcome on a listing reload', async () => {
    w.state.history = [finished()];
    await press(settled).release();
    outcome.stop();
    assert.equal(phase(), 'found');
  });

  it('moves a found blind outcome to the key of the task it discovered, when listed', async () => {
    // Break: follow a task the place does not list, and the selection moves to nothing.
    const blindKey = 'Actor.a|env-1|null';
    w.state.history = [{ ...finished(), taskId: 't1' }];
    await press(settled, blindKey).release();
    assert.equal(outcome.discovered(blindKey, [{ id: 't2' }]), null);
    assert.equal(outcome.discovered(blindKey, [{ id: 't1' }]), 't1');
    assert.equal(phase(), 'found');
    assert.equal(outcome.forKey(blindKey), null);
  });
});
