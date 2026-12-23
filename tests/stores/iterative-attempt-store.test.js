/**
 * The Journal's Iterative Attempt store, compiled with the journal store it hangs
 * from so the shared busy key, the reloads and the transient entry are the real ones. Runs are
 * hand-built projections, so a case states exactly the state it needs; three cases at the end press
 * through the real command service of `iterativeCommandWorld`.
 */
import assert from 'node:assert/strict';
import { after, before, describe, mock, test } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { materialJudge } from '../../src/ui/presenters/iterative/iterativeMaterialStock.js';
import { RunJournalBuilder } from '../../src/ui/presenters/RunJournalBuilder.js';
import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';
import {
  ACTOR,
  COUNTER_LABELS,
  HAMMER,
  IDLE,
  NO_CHECK,
  STOKE,
  card,
  check,
  iterativeRun,
  keyOf,
  listingOf,
  plainTitle,
  row,
} from '../helpers/iterativeAttemptRunFixtures.js';
import { forgeLibrary, iterativeCommandWorld } from '../helpers/iterativeCommandWorld.js';
import { WORKPIECE_NOW as NOW, installWorkpieceEnv } from '../helpers/iterativeJournalListing.js';
import { workpieceSupply } from '../helpers/iterativeSupplyFixture.js';
import { createKeyedI18n, localized } from '../helpers/localizedCopy.js';

let compiler;
let createJournalStore;

before(async () => {
  installWorkpieceEnv();
  compiler = createSvelteModuleCompiler('fabricate-iterative-attempt-');
  ({ createJournalStore } = await compiler.loadWithClosure(
    'src/ui/svelte/stores/journalStore.svelte.js'
  ));
});
after(() => compiler.cleanup());

const i18n = createKeyedI18n();
/** The stores' `localize`: a key renders as its keyed token, filled with its data. */
const keyedLocalize = (key, data) => (data ? i18n.format(key, data) : i18n.localize(key));

const ITER = 'FABRICATE.App.Journal.Iterative.';
const keyedBy = (prefix) => (name, data) => localized(`${ITER}${prefix}${name}`, data);
const iter = keyedBy('');
const said = keyedBy('Notice.');
const refused = keyedBy('Refusal.');
const verdictCopy = keyedBy('Verdict.');
const REASON_TIMEOUT = 'FABRICATE.App.Journal.Reason.CommandTimeout';
const CRAFT_ERROR = 'Crafting failed.';
function counterIds() {
  let n = 0;
  return () => `attempt-${(n += 1)}`;
}

/** The journal store over scripted replies; `state.listing` is what the next load answers. */
async function setup({
  runs = [iterativeRun()],
  history = [],
  replies = [],
  newAttemptId,
  worldTime = 0,
} = {}) {
  const calls = { command: [], list: 0, notify: [], order: [] };
  const state = {
    listing: listingOf(runs, history),
    hold: null,
    queue: [...replies],
    now: worldTime,
  };
  const services = {
    localize: keyedLocalize,
    notify: (message) => {
      calls.notify.push(message);
    },
    craftErrorMessage: () => CRAFT_ERROR,
    getSelectedActorId: () => 'actor-1',
    getWorldTime: () => state.now,
    listJournalForActor: async () => {
      calls.list += 1;
      calls.order.push('list');
      if (state.hold) {
        state.hold.reach();
        await state.hold.promise;
      }
      return state.listing;
    },
    executeJournalRunCommand: async (command) => {
      calls.command.push(command);
      calls.order.push(`command:${command.action}`);
      const next = state.queue.shift();
      if (typeof next === 'function') return next(command, state);
      if (next instanceof Error) throw next;
      return next;
    },
    newAttemptId: newAttemptId === false ? undefined : (newAttemptId ?? counterIds()),
  };
  const journal = createJournalStore({ services });
  await journal.load();
  flushSync();
  const run = () => journal.selectedRun;
  const press = async (actionId = 'stoke', target = run()) => {
    const settled = journal.iterative.takeAction(target, actionId);
    await settled;
    flushSync();
  };
  const notice = (target = run()) => journal.iterative.noticeFor(target);
  /** Holds the next reload; `reached` settles once that reload is waiting on the hold. */
  const hold = () => {
    let open;
    let reach;
    const promise = new Promise((resolve) => (open = resolve));
    const reached = new Promise((resolve) => (reach = resolve));
    state.hold = { promise, reach };
    const release = () => {
      state.hold = null;
      open();
    };
    return { release, reached };
  };
  const set = (...next) => {
    state.listing = listingOf(next);
  };
  return { journal, services, calls, state, run, press, notice, hold, set };
}

const commit = (extra = {}) => ({
  success: true,
  runRevision: 5,
  iterative: { attempt: { check: null, paid: [], changed: [] }, stepEnd: null, replayed: false },
  ...extra,
});

describe('the revision a press sends', () => {
  const cases = [
    ['7', 7],
    [undefined, 0],
    [-1, 0],
    [1.5, 0],
  ];
  for (const [given, sent] of cases) {
    test(`runRevision ${JSON.stringify(given)} sends ${sent}, read from the pressed object`, async () => {
      const run = iterativeRun({ revision: given });
      if (given === undefined) delete run.runRevision;
      const world = await setup({ runs: [run], replies: [commit()] });
      await world.press();
      assert.equal(world.calls.command[0].expectedRevision, sent);
    });
  }

  test('the command is the takeAction of the pressed card with a fresh attempt id', async () => {
    const world = await setup({ replies: [commit(), commit()] });
    await world.press('stoke');
    await world.press('hammer');
    assert.deepEqual(world.calls.command, [
      {
        actorUuid: ACTOR,
        runType: 'crafting',
        runId: 'run-1',
        action: 'takeAction',
        expectedRevision: 4,
        payload: { actionId: 'stoke', attemptId: 'attempt-1' },
      },
      {
        actorUuid: ACTOR,
        runType: 'crafting',
        runId: 'run-1',
        action: 'takeAction',
        expectedRevision: 4,
        payload: { actionId: 'hammer', attemptId: 'attempt-2' },
      },
    ]);
  });

  test('two presses of one card at a changed revision mint two ids', async () => {
    const world = await setup({ replies: [commit(), commit()] });
    await world.press();
    world.set(iterativeRun({ revision: 5 }));
    await world.journal.load(true);
    await world.press();
    const ids = world.calls.command.map((command) => command.payload.attemptId);
    assert.equal(new Set(ids).size, 2);
  });
});

describe('what a press needs to send anything', () => {
  test('a run that does not offer takeAction, a disabled card and an unknown card send nothing', async () => {
    const off = await setup({ runs: [iterativeRun({ actions: { takeAction: false } })] });
    await off.press();
    const disabled = await setup({
      runs: [iterativeRun({ cards: [card('stoke', { enabled: false })] })],
    });
    await disabled.press();
    const unknown = await setup();
    await unknown.press('missing');
    const legacy = await setup({ runs: [iterativeRun({ lifecycleContract: 'legacy' })] });
    await legacy.press();
    for (const world of [off, disabled, unknown, legacy]) {
      assert.equal(world.calls.command.length, 0);
      assert.equal(world.journal.busyRunKey, '');
    }
  });

  test('a press while busy sends nothing, and runCommand cannot run during a press', async () => {
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    const world = await setup({ replies: [() => gate.then(() => commit())] });
    const first = world.journal.iterative.takeAction(world.run(), 'stoke');
    flushSync();
    assert.equal(world.journal.busyRunKey, keyOf('run-1'));
    assert.equal(world.journal.busyRunId, 'run-1');
    await world.journal.iterative.takeAction(world.run(), 'hammer');
    await world.journal.pause({ ...world.run(), actions: { pause: true } });
    await world.journal.cancel(world.run());
    assert.equal(world.calls.command.length, 1, 'only the first press was sent');
    release();
    await first;
    assert.equal(world.journal.busyRunKey, '');
  });

  test('a press during runCommand sends nothing', async () => {
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    const world = await setup({
      runs: [iterativeRun({ actions: { takeAction: true, beginStep: true } })],
      replies: [() => gate.then(() => ({ success: true }))],
    });
    const begun = world.journal.beginStep(world.run());
    await world.journal.iterative.takeAction(world.run(), 'stoke');
    assert.deepEqual(
      world.calls.command.map((command) => command.action),
      ['beginStep']
    );
    release();
    await begun;
  });

  test('busy is the shared key, and is released after a call, even after a throw', async () => {
    const mute = mock.method(console, 'error', () => {});
    try {
      const world = await setup({ replies: [new Error('socket closed')] });
      await world.press();
      assert.equal(world.journal.busyRunKey, '');
      assert.equal(world.journal.busyRunId, '');
      assert.equal(world.journal.iterative.pressed, null);
    } finally {
      mute.mock.restore();
    }
  });

  test('busy and pressed are released even when settling the reply throws', async () => {
    const world = await setup({ replies: [{ success: false, reason: 'queue-timeout' }] });
    world.services.craftErrorMessage = () => {
      throw new Error('settling failed');
    };
    await assert.rejects(world.press(), /settling failed/);
    assert.equal(world.journal.busyRunKey, '');
    assert.equal(world.journal.iterative.pressed, null);
  });

  test('a deferred reload holds busy until it settles', async () => {
    const world = await setup({ replies: [commit()] });
    const { release, reached } = world.hold();
    const pressing = world.journal.iterative.takeAction(world.run(), 'stoke');
    await reached;
    flushSync();
    assert.equal(world.journal.busyRunKey, keyOf('run-1'), 'the reply is in, the reload is not');
    assert.ok(world.journal.iterative.pressed);
    assert.equal(world.notice().kind, 'busy');
    release();
    await pressing;
    assert.equal(world.journal.busyRunKey, '');
    assert.equal(world.journal.iterative.pressed, null);
  });

  test('the pressed object carries its run, card, session and revision', async () => {
    let seen;
    const world = await setup({
      runs: [iterativeRun({ rows: [row(1, 'a')], revision: 6 })],
      replies: [
        () => {
          seen = world.journal.iterative.pressed;
          return commit();
        },
      ],
    });
    await world.press('hammer');
    assert.deepEqual(seen, {
      runKey: keyOf('run-1'),
      actionId: 'hammer',
      name: 'Hammer',
      free: false,
      sessionNumber: 2,
      runRevision: 6,
      attemptCount: 1,
    });
  });
});

describe('the replies', () => {
  for (const reply of [
    { success: false, cancelled: true },
    { success: true, cancelled: true },
  ]) {
    test(`a cancelled reply (success ${reply.success}) is silent`, async () => {
      const world = await setup({ replies: [reply] });
      const before = world.calls.list;
      await world.press();
      assert.equal(world.notice(), null);
      assert.equal(world.journal.iterative.pressed, null);
      assert.equal(world.journal.busyRunKey, '');
      assert.equal(
        world.calls.list,
        before,
        'a dismissed prompt changed nothing, so nothing is re-read'
      );
      assert.equal(world.calls.notify.length, 0);
    });
  }

  test('a committed press records its result from the reloaded entry, not from the reply', async () => {
    const hit = check('Hit', 14, true);
    const world = await setup({
      replies: [
        (command, state) => {
          const entry = row(1, command.payload.attemptId, {
            action: STOKE,
            check: hit,
            changed: [{ counterId: 'heat', delta: 1, label: 'Heat +1' }],
          });
          state.listing = listingOf([iterativeRun({ revision: 5, rows: [entry] })]);
          return commit({
            iterative: {
              attempt: { check: { success: true, value: 99 }, hidden: 'qzx' },
              stepEnd: null,
            },
          });
        },
      ],
    });
    await world.press();
    const notice = world.notice();
    assert.equal(notice.kind, 'result');
    assert.equal(notice.reason, 'check-passed');
    assert.equal(
      notice.title,
      said('ResultTitle', {
        session: 1,
        action: STOKE,
        outcome: hit.outcome,
        value: hit.value,
      })
    );
    assert.equal(notice.detail, said('ResultSaved'));
    assert.equal(notice.ledger.requestId, 'attempt-1');
    assert.ok(!JSON.stringify(notice).includes('99'), 'nothing is read from the raw reply');
    assert.equal(world.journal.commandError, null);
  });

  test('a landed press reads as no check, titled by its action and session alone', async () => {
    const unchecked = {
      text: 'No check',
      tone: null,
      private: false,
      outcome: null,
      value: null,
      success: null,
    };
    const world = await setup({
      replies: [
        (command, state) => {
          const entry = row(1, command.payload.attemptId, { action: STOKE, check: unchecked });
          state.listing = listingOf([iterativeRun({ revision: 5, rows: [entry] })]);
          const landed = { success: true, outcomeId: 'hit', value: null, landed: true };
          return commit({ iterative: { attempt: { check: landed }, stepEnd: null } });
        },
      ],
    });
    await world.press();
    const notice = world.notice();
    assert.equal(notice.kind, 'result');
    assert.equal(notice.reason, 'no-check');
    assert.equal(notice.title, said('ResultTitlePlain', plainTitle));
  });

  test('a failed check names the costs paid, and the failure effect only when one applied', async () => {
    const failed = (changed) => async () => {
      const world = await setup({
        replies: [
          (command, state) => {
            const entry = row(1, command.payload.attemptId, {
              check: check('Miss', 3, false),
              changed,
            });
            state.listing = listingOf([iterativeRun({ revision: 5, rows: [entry] })]);
            return commit({ iterative: { attempt: { check: { success: false } }, stepEnd: null } });
          },
        ],
      });
      await world.press();
      return world.notice();
    };
    const plain = await failed([])();
    assert.equal(plain.tone, 'warning');
    assert.equal(plain.reason, 'check-failed');
    assert.equal(plain.detail, said('ResultFailed'));
    const effect = await failed([{ counterId: 'heat', delta: 1, label: 'Heat +1' }])();
    assert.equal(effect.detail, said('ResultFailedEffect'));
  });

  test('a secret reply reads "Rolled privately" in the ledger and never renders "undefined"', async () => {
    const world = await setup({
      replies: [
        (command, state) => {
          const entry = row(1, command.payload.attemptId, {
            check: { ...NO_CHECK, text: 'Rolled privately by the GM', private: true },
          });
          state.listing = listingOf([iterativeRun({ revision: 5, rows: [entry] })]);
          return commit({ secret: true, iterative: { attempt: { check: null }, stepEnd: null } });
        },
      ],
    });
    await world.press();
    const notice = world.notice();
    assert.equal(notice.reason, 'private');
    assert.ok(!JSON.stringify(notice).includes('undefined'));
    assert.equal(notice.title, said('ResultTitlePlain', plainTitle));
  });

  test('a secret reply never names the outcome, even when its row still holds one', async () => {
    const world = await setup({
      replies: [
        (command, state) => {
          const entry = row(1, command.payload.attemptId, { check: check('Failure', 7, false) });
          state.listing = listingOf([iterativeRun({ revision: 5, rows: [entry] })]);
          return commit({ secret: true });
        },
      ],
    });
    await world.press();
    assert.equal(world.notice().reason, 'private');
    assert.equal(world.notice().title, said('ResultTitlePlain', plainTitle));
  });

  test('a free action drops its session from the title and the busy notice', async () => {
    const world = await setup({
      runs: [iterativeRun({ cards: [card('idle', { free: true })] })],
      replies: [
        (command, state) => {
          const entry = row(1, command.payload.attemptId, { sessionNumber: null, action: IDLE });
          state.listing = listingOf([iterativeRun({ revision: 5, rows: [entry] })]);
          return commit();
        },
      ],
    });
    const pressing = world.journal.iterative.takeAction(world.run(), 'idle');
    assert.equal(world.notice().title, said('BusyTitleFree', { action: IDLE }));
    await pressing;
    assert.equal(
      world.notice().title,
      said('ResultTitlePlainFree', { session: null, action: IDLE })
    );
  });

  test('a stale reply is a stale notice with no command error and no retry', async () => {
    const world = await setup({ replies: [{ success: false, reason: 'stale-run' }] });
    await world.press();
    const notice = world.notice();
    assert.equal(notice.kind, 'stale');
    assert.equal(notice.reason, 'stale-run');
    assert.equal(notice.title, said('StaleTitle'));
    assert.equal(notice.detail, said('StaleDetailAlone', { other: '', action: STOKE }));
    assert.equal(world.journal.commandError, null);
    const sent = world.calls.command.length;
    await world.journal.retryCommandError();
    assert.equal(world.calls.command.length, sent);
  });

  test('a refusal is a refusal notice with no command error and no retry, in words', async () => {
    const detail = { entryId: 'burn', counterId: 'fuel', amount: 5, value: 3 };
    const world = await setup({
      replies: [{ success: false, reason: 'cost-unaffordable', detail }],
    });
    await world.press();
    const notice = world.notice();
    assert.equal(notice.kind, 'refusal');
    assert.equal(notice.reason, 'cost-unaffordable');
    assert.equal(notice.title, said('RefusalTitle'));
    assert.equal(
      notice.detail,
      `${refused('CostUnaffordable', {
        amount: detail.amount,
        counter: COUNTER_LABELS[detail.counterId],
        value: detail.value,
      })} ${refused('Unspent')}`
    );
    assert.equal(world.journal.commandError, null);
    assert.equal(world.calls.notify.length, 0);
    const sent = world.calls.command.length;
    await world.journal.retryCommandError();
    assert.equal(world.calls.command.length, sent);
  });

  test('a notice holds rendered copy only, never the reply’s detail', async () => {
    const detail = { counterId: 'qzxHidden', amount: 9, value: 7731, entryId: 'burn' };
    const world = await setup({
      replies: [{ success: false, reason: 'cost-unaffordable', detail }],
    });
    await world.press();
    const text = JSON.stringify(world.notice());
    assert.ok(!text.includes('qzxHidden') && !text.includes('7731'), text);
    assert.ok(
      !('detail' in new Object(world.notice()) && typeof world.notice().detail === 'object')
    );
  });

  test('queue-timeout is a refusal', async () => {
    const world = await setup({ replies: [{ success: false, reason: 'queue-timeout' }] });
    await world.press();
    assert.equal(world.notice().kind, 'refusal');
    assert.equal(world.notice().reason, 'queue-timeout');
    assert.equal(world.journal.iterative.pending, null);
  });

  test('a roll that cannot be rolled for its check is a check notice, and for an effect a refusal', async () => {
    const dieMessage = 'The die is bad.';
    const checkName = iter('Card.CheckName');
    const check = await setup({
      replies: [{ success: false, reason: 'roll-unavailable', message: dieMessage }],
    });
    await check.press();
    assert.equal(check.notice().kind, 'check');
    assert.equal(check.notice().reason, 'roll-unavailable');
    assert.equal(
      check.notice().detail,
      `${said('CheckDetail', { check: checkName })} ${dieMessage}`
    );
    const bare = await setup({ replies: [{ success: false, reason: 'roll-unavailable' }] });
    await bare.press();
    assert.equal(
      bare.notice().detail,
      `${said('CheckDetail', { check: checkName })} ${said('CheckAsk')}`
    );
    const effect = await setup({
      runs: [iterativeRun({ cards: [card('stoke', { effectIds: ['warm'] })] })],
      replies: [{ success: false, reason: 'roll-unavailable', detail: { entryId: 'warm' } }],
    });
    await effect.press();
    assert.equal(effect.notice().kind, 'refusal');
    assert.equal(effect.notice().detail, `${refused('EffectDice')} ${refused('Unspent')}`);
  });

  test('a reply that is not an object is a refusal in the generic craft error the service gives', async () => {
    const world = await setup({ replies: [null] });
    await world.press();
    assert.equal(world.notice().kind, 'refusal');
    assert.equal(world.notice().detail, CRAFT_ERROR);
  });

  test('a new press and a selection clear the notice', async () => {
    const world = await setup({
      runs: [iterativeRun(), iterativeRun({ id: 'run-2' })],
      replies: [{ success: false, reason: 'stale-run' }, commit()],
    });
    await world.press();
    assert.equal(world.notice().kind, 'stale');
    world.journal.select('run-2');
    flushSync();
    assert.equal(
      world.notice(world.journal.listing.activeRuns[0]),
      null,
      'a selection clears every notice'
    );
    world.journal.select('run-1');
    flushSync();
    assert.equal(world.notice(), null);
  });

  test('a terminal run has no notice', async () => {
    const world = await setup({ replies: [{ success: false, reason: 'stale-run' }] });
    await world.press();
    assert.equal(world.notice({ ...world.run(), status: 'succeeded' }), null);
    assert.equal(world.notice({ id: 'x', key: 'x', iterative: null }), null);
  });
});

describe('an unanswered command', () => {
  for (const [name, reply, reason] of [
    ['a timeout', { success: false, reason: 'command-timeout' }, 'command-timeout'],
    ['a throw', new Error('socket closed'), 'thrown'],
  ]) {
    test(`${name} keeps pending and says the outcome is not known`, async () => {
      const mute = mock.method(console, 'error', () => {});
      try {
        const world = await setup({ replies: [reply] });
        await world.press();
        assert.deepEqual(
          { ...world.journal.iterative.pending },
          {
            runKey: keyOf('run-1'),
            actionId: 'stoke',
            name: 'Stoke',
            attemptId: 'attempt-1',
            attemptCount: 0,
            expectedRevision: 4,
            reason,
          }
        );
        const notice = world.notice();
        assert.equal(notice.kind, 'unanswered');
        assert.equal(notice.reason, reason);
        assert.equal(notice.title, said('UnansweredTitle'));
        assert.equal(notice.detail, localized(REASON_TIMEOUT));
        assert.equal(world.journal.commandError, null);
      } finally {
        mute.mock.restore();
      }
    });
  }

  const timeout = { success: false, reason: 'command-timeout' };

  test('the same card at the same revision resends the same attempt id and revision', async () => {
    const world = await setup({ replies: [timeout, commit({ replayed: true })] });
    await world.press('stoke');
    await world.press('stoke');
    const [first, second] = world.calls.command;
    assert.equal(second.payload.attemptId, first.payload.attemptId);
    assert.equal(second.expectedRevision, first.expectedRevision);
    assert.equal(
      world.journal.iterative.pending,
      null,
      'a committed resend settles the pending press'
    );
  });

  test('another card, or a changed revision, mints a new id and replaces pending', async () => {
    const other = await setup({ replies: [timeout, timeout] });
    await other.press('stoke');
    await other.press('hammer');
    assert.notEqual(
      other.calls.command[1].payload.attemptId,
      other.calls.command[0].payload.attemptId
    );
    assert.equal(other.journal.iterative.pending.actionId, 'hammer');
    const moved = await setup({ replies: [timeout, timeout] });
    await moved.press('stoke');
    moved.set(iterativeRun({ revision: 4 + 1 }));
    await moved.journal.load(true);
    await moved.press('stoke');
    assert.notEqual(
      moved.calls.command[1].payload.attemptId,
      moved.calls.command[0].payload.attemptId
    );
    assert.equal(moved.calls.command[1].expectedRevision, 5);
  });

  test('a committed resend is replayed, and recorded once', async () => {
    const world = await setup({
      replies: [
        timeout,
        (command, state) => {
          state.listing = listingOf([
            iterativeRun({ revision: 5, rows: [row(1, command.payload.attemptId)] }),
          ]);
          return commit({
            replayed: true,
            iterative: { attempt: {}, stepEnd: null, replayed: true },
          });
        },
      ],
    });
    await world.press();
    await world.press();
    const notice = world.notice();
    assert.equal(notice.kind, 'result');
    assert.equal(notice.replayed, true);
    assert.equal(world.calls.command.length, 2);
    assert.equal(world.journal.iterative.pending, null);
  });

  for (const [name, reply, kind] of [
    ['queue-timeout', { success: false, reason: 'queue-timeout' }, 'refusal'],
    ['cost-unaffordable', { success: false, reason: 'cost-unaffordable' }, 'refusal'],
    ['an unrollable check', { success: false, reason: 'roll-unavailable' }, 'check'],
  ]) {
    test(`a timeout, then a resend refused by ${name}, clears pending and shows a ${kind} notice`, async () => {
      const world = await setup({ replies: [timeout, reply] });
      await world.press('stoke');
      await world.press('stoke');
      assert.equal(world.calls.command[1].payload.attemptId, 'attempt-1');
      assert.equal(world.journal.iterative.pending, null);
      assert.equal(world.notice().kind, kind);
    });
  }

  test('a resend from a run object at a new revision mints a new id at that revision', async () => {
    const world = await setup({ replies: [timeout, timeout] });
    await world.press('stoke');
    await world.press('stoke', iterativeRun({ revision: 5 }));
    const [first, second] = world.calls.command;
    assert.notEqual(second.payload.attemptId, first.payload.attemptId);
    assert.equal(second.expectedRevision, 5);
  });

  test('a load whose log holds the pending entry shows its result and clears pending', async () => {
    const world = await setup({ replies: [timeout] });
    await world.press();
    const hit = check('Hit', 12, true);
    world.set(iterativeRun({ revision: 5, rows: [row(1, 'attempt-1', { check: hit })] }));
    await world.journal.load(true);
    flushSync();
    assert.equal(world.journal.iterative.pending, null);
    const notice = world.notice();
    assert.equal(notice.kind, 'result');
    assert.equal(
      notice.title,
      said('ResultTitle', {
        session: 1,
        action: STOKE,
        outcome: hit.outcome,
        value: hit.value,
      })
    );
  });

  test('a load past the pending revision without the entry shows stale and clears pending', async () => {
    const world = await setup({ replies: [timeout] });
    await world.press();
    world.set(iterativeRun({ revision: 5, rows: [row(1, 'someone-else', { action: HAMMER })] }));
    await world.journal.load(true);
    flushSync();
    assert.equal(world.journal.iterative.pending, null);
    const notice = world.notice();
    assert.equal(notice.kind, 'stale');
    assert.equal(notice.detail, said('StaleDetail', { other: HAMMER, action: STOKE }));
  });

  test('a load at the same revision leaves pending held', async () => {
    const world = await setup({ replies: [timeout] });
    await world.press();
    await world.journal.load(true);
    assert.ok(world.journal.iterative.pending);
    assert.equal(world.notice().kind, 'unanswered');
  });

  test('an unlisted run clears pending, and its notice is null', async () => {
    const world = await setup({ replies: [timeout] });
    const pressed = world.run();
    await world.press();
    world.set(iterativeRun({ id: 'run-other' }));
    await world.journal.load(true);
    assert.equal(world.journal.iterative.pending, null);
    assert.equal(world.notice(pressed), null);
  });

  test('a run that moved to history clears pending', async () => {
    const world = await setup({ replies: [timeout] });
    await world.press();
    world.state.listing = listingOf([], [iterativeRun({ status: 'succeeded' })]);
    await world.journal.load(true);
    assert.equal(world.journal.iterative.pending, null);
  });

  test('a superseded id is never "(other window)"', async () => {
    const world = await setup({ replies: [timeout, timeout] });
    await world.press('stoke');
    await world.press('hammer');
    const lost = row(1, 'attempt-1');
    world.set(
      iterativeRun({ revision: 6, rows: [row(2, 'attempt-2', { action: 'Hammer' }), lost] })
    );
    await world.journal.load(true);
    for (const entry of [lost, row(2, 'attempt-2')]) {
      assert.equal(
        world.journal.iterative.isOtherWindow(world.run(), entry),
        false,
        entry.requestId
      );
    }
  });
});

describe('a step-ending reply', () => {
  const ended = { kind: 'success', resultGroupId: 'fine' };
  const endingReply = (extra = {}) =>
    commit({
      runRevision: 5,
      iterative: {
        attempt: {
          check: null,
          paid: [{ counterId: 'fuel', delta: -1 }],
          changed: [
            { counterId: 'heat', delta: 2 },
            { counterId: 'qzxHidden', delta: 7731 },
          ],
        },
        stepEnd: ended,
        replayed: false,
      },
      ...extra,
    });

  test('markResolved runs before the reload, and the run stays selected after it leaves activeRuns', async () => {
    const world = await setup({
      replies: [
        (_command, state) => {
          state.listing = listingOf([], [iterativeRun({ status: 'succeeded', rows: [] })]);
          return endingReply();
        },
      ],
    });
    const before = world.calls.list;
    await world.press();
    assert.equal(
      world.calls.order.slice(before).indexOf('command:takeAction') <
        world.calls.order.slice(before).lastIndexOf('list'),
      true
    );
    assert.equal(
      world.journal.commandResult?.runKey,
      keyOf('run-1'),
      'the transient entry is kept'
    );
    assert.equal(world.journal.selectedRunKey, keyOf('run-1'));
  });

  test('a run that ends needing recovery is let go once the reload lists it', async () => {
    const world = await setup({
      replies: [
        (_command, state) => {
          const ended = iterativeRun({ status: 'succeeded', recoveryEvidence: { required: true } });
          state.listing = listingOf([], [ended]);
          return endingReply();
        },
      ],
    });
    await world.press();
    assert.equal(world.journal.commandResult, null);
  });

  test('markResolved keeps nothing for a run the player moved away from mid-press', async () => {
    let answer;
    const gate = new Promise((resolve) => (answer = resolve));
    const world = await setup({
      runs: [iterativeRun(), iterativeRun({ id: 'run-2' })],
      replies: [
        (_command, state) =>
          gate.then(() => {
            const ended = iterativeRun({ status: 'succeeded' });
            state.listing = listingOf([iterativeRun({ id: 'run-2' })], [ended]);
            return endingReply();
          }),
      ],
    });
    const pressing = world.journal.iterative.takeAction(world.run(), 'stoke');
    world.journal.select('run-2');
    answer();
    await pressing;
    flushSync();
    assert.equal(world.journal.commandResult, null);
    assert.equal(world.journal.selectedRunKey, keyOf('run-2'));
  });

  test('markResolved runs when the reply arrives, while the reload is still pending', async () => {
    const world = await setup({ replies: [endingReply()] });
    const { release, reached } = world.hold();
    const pressing = world.journal.iterative.takeAction(world.run(), 'stoke');
    await reached;
    flushSync();
    assert.equal(world.journal.commandResult?.runKey, keyOf('run-1'));
    release();
    await pressing;
  });

  test('the verdict is frozen from the filtered pressed projection plus the entry’s deltas', async () => {
    const world = await setup({ replies: [endingReply()] });
    const pressed = world.run();
    await world.press();
    const verdict = world.journal.iterative.verdictFor(pressed);
    assert.equal(verdict.end, 'success');
    const [step, next] = pressed.iterative.progress.stages;
    const [heat, fuel] = pressed.iterative.counters;
    const named = (counter, value) => iter('Counter.Named', { counter, value });
    assert.equal(
      verdict.title,
      verdictCopy('SucceededSet', {
        step: step.name,
        set: pressed.iterative.routes.rows[0].name,
      })
    );
    assert.equal(
      verdict.detail,
      verdictCopy('NextCarries', {
        index: 2,
        name: next.name,
        counters: iter('List.And', {
          first: named(heat.label, heat.value + 2),
          last: named(fuel.label, fuel.value - 1),
        }),
      })
    );
    assert.ok(
      !JSON.stringify(verdict).includes('qzx') && !JSON.stringify(verdict).includes('7731')
    );
  });

  test('later loads leave it unchanged, a selection of another run clears it, a fresh store has none', async () => {
    const world = await setup({
      runs: [iterativeRun(), iterativeRun({ id: 'run-2' })],
      replies: [endingReply()],
    });
    const pressed = world.run();
    await world.press();
    const frozen = world.journal.iterative.verdictFor(pressed);
    world.set(iterativeRun({ revision: 9 }), iterativeRun({ id: 'run-2' }));
    await world.journal.load(true);
    assert.deepEqual(world.journal.iterative.verdictFor(pressed), frozen);
    world.journal.select('run-2');
    flushSync();
    assert.equal(world.journal.iterative.verdictFor(pressed), null);
    const fresh = await setup();
    assert.equal(fresh.journal.iterative.verdictFor(pressed), null);
  });

  test('a failed step freezes a failed verdict', async () => {
    const world = await setup({
      replies: [
        endingReply({
          iterative: {
            attempt: { paid: [], changed: [] },
            stepEnd: { kind: 'failure', resultGroupId: null },
          },
        }),
      ],
    });
    const pressed = world.run();
    await world.press();
    assert.equal(world.journal.iterative.verdictFor(pressed).end, 'failure');
    assert.equal(
      world.journal.iterative.verdictFor(pressed).title,
      verdictCopy('Failed', { step: pressed.iterative.progress.stages[0].name })
    );
  });

  test('a press that ends no step marks nothing resolved and freezes nothing', async () => {
    const world = await setup({ replies: [commit()] });
    const pressed = world.run();
    await world.press();
    assert.equal(world.journal.iterative.verdictFor(pressed), null);
    assert.equal(world.journal.commandResult, null);
  });
});

describe('the revision guard', () => {
  test('a reload below the reply’s revision keeps the cards disabled until one fallback reload', async () => {
    let reloads = 0;
    const world = await setup({ replies: [commit({ runRevision: 9 })] });
    const base = world.calls.list;
    world.services.listJournalForActor = async () => {
      reloads += 1;
      world.calls.list += 1;
      if (reloads === 1) return listingOf([iterativeRun({ revision: 5 })]);
      return listingOf([iterativeRun({ revision: 9 })]);
    };
    const pressing = world.journal.iterative.takeAction(world.run(), 'stoke');
    await pressing;
    assert.equal(world.calls.list - base, 2, 'exactly one fallback reload');
    assert.equal(world.journal.busyRunKey, '');
    assert.equal(world.run().runRevision, 9);
  });

  test('a low, null or unlisted revision after the fallback still releases the cards', async () => {
    for (const next of [[iterativeRun({ revision: 5 })], [iterativeRun({ revision: null })], []]) {
      const world = await setup({ replies: [commit({ runRevision: 9 })] });
      world.services.listJournalForActor = async () => {
        world.calls.list += 1;
        return listingOf(next);
      };
      const base = world.calls.list;
      await world.journal.iterative.takeAction(world.run(), 'stoke');
      assert.equal(world.calls.list - base, 2, JSON.stringify(next.map((run) => run.runRevision)));
      assert.equal(world.journal.busyRunKey, '');
      assert.equal(world.journal.iterative.pressed, null);
    }
  });

  test('a reload that already holds the revision reloads once', async () => {
    const world = await setup({ replies: [commit({ runRevision: 5 })] });
    world.set(iterativeRun({ revision: 5 }));
    const base = world.calls.list;
    await world.press();
    assert.equal(world.calls.list - base, 1);
  });
});

describe('the attempt id', () => {
  const bad = [
    ['an absent service', undefined],
    ['a non-string id', 7],
    ['an empty id', ''],
    ['an over-64-character id', 'x'.repeat(65)],
  ];
  for (const [name, id] of bad) {
    test(`${name} sends nothing, records an error, releases busy and throws nothing`, async () => {
      const world = await setup({ newAttemptId: id === undefined ? false : () => id });
      await world.press();
      assert.equal(world.calls.command.length, 0);
      assert.equal(world.journal.busyRunKey, '');
      assert.equal(world.journal.commandError, null);
      const notice = world.notice();
      assert.equal(notice.kind, 'error');
      assert.equal(notice.reason, 'no-id-service');
      assert.equal(notice.detail, CRAFT_ERROR);
    });
  }

  test('a 64-character id is allowed, and a throwing service is an error', async () => {
    const edge = await setup({ replies: [commit()], newAttemptId: () => 'y'.repeat(64) });
    await edge.press();
    assert.equal(edge.calls.command.length, 1);
    const throwing = await setup({
      newAttemptId: () => {
        throw new Error('no randomness');
      },
    });
    await throwing.press();
    assert.equal(throwing.calls.command.length, 0);
    assert.equal(throwing.notice().kind, 'error');
  });

  test('every minted id is recorded for the run, so a lost reply is not another window', async () => {
    const world = await setup({ replies: [commit(), commit()] });
    await world.press();
    await world.press('hammer');
    assert.deepEqual(
      world.calls.command.map((command) => command.payload.attemptId),
      ['attempt-1', 'attempt-2']
    );
  });
});

describe('resume', () => {
  const attempts = [row(2, 'b'), row(1, 'a')];

  test('a run first seen with attempts says it was picked up', async () => {
    const world = await setup({ runs: [iterativeRun({ rows: attempts })] });
    const notice = world.notice();
    assert.equal(notice.kind, 'resume');
    assert.equal(notice.title, said('ResumeTitle'));
    assert.equal(notice.detail, said('ResumeDetail', { session: attempts.length + 1 }));
  });

  test('a run first seen with none says nothing', async () => {
    const world = await setup();
    assert.equal(world.notice(), null);
  });

  test('a run whose log was compacted away still counts as having attempts', async () => {
    const run = iterativeRun();
    run.iterative.compactedCount = 4;
    const world = await setup({ runs: [run] });
    assert.equal(world.notice().kind, 'resume');
  });

  test('a press replaces it, and a fresh store reads it again', async () => {
    const world = await setup({ runs: [iterativeRun({ rows: attempts })], replies: [commit()] });
    assert.equal(world.notice().kind, 'resume');
    await world.press();
    assert.equal(world.notice().kind, 'result');
    const fresh = await setup({ runs: [iterativeRun({ rows: attempts })] });
    assert.equal(fresh.notice().kind, 'resume');
  });

  test('a run that gains attempts after first sight is not a resume', async () => {
    const world = await setup();
    world.set(iterativeRun({ rows: [row(1, 'elsewhere')] }));
    await world.journal.load(true);
    assert.equal(world.notice(), null);
  });

  test('a boundary verdict outranks the resume, and a stale or refusal outranks the verdict', async () => {
    const boundary = iterativeRun({ rows: attempts });
    boundary.iterative.boundary = {
      verdict: {
        end: 'success',
        tone: 'success',
        icon: 'fas fa-flag-checkered',
        title: 'Forge 1 succeeded',
        detail: 'Next.',
        yields: [],
      },
    };
    const world = await setup({
      runs: [boundary],
      replies: [{ success: false, reason: 'queue-timeout' }],
    });
    assert.equal(world.notice().kind, 'verdict');
    assert.equal(world.notice().reason, 'success');
    await world.press();
    assert.equal(world.notice().kind, 'refusal');
  });
});

describe('"(other window)"', () => {
  const mark = (world, entry) => world.journal.iterative.isOtherWindow(world.run(), entry);

  test('an empty log marks nothing', async () => {
    const world = await setup();
    assert.equal(
      mark(world, row(1, 'x')),
      true,
      'a first entry after first sight with none known is foreign'
    );
    assert.equal(mark(world, row(0, 'x')), false);
  });

  test('entries from before the window opened are not foreign', async () => {
    const world = await setup({ runs: [iterativeRun({ rows: [row(2, 'b'), row(1, 'a')] })] });
    assert.equal(mark(world, row(2, 'b')), false);
    assert.equal(mark(world, row(1, 'a')), false);
  });

  test('a compacted tail is compared by attempt number, never by array length', async () => {
    const rows = [row(30, 'r30'), row(29, 'r29'), row(28, 'r28')];
    const run = iterativeRun({ rows });
    run.iterative.compactedCount = 27;
    const world = await setup({ runs: [run] });
    assert.equal(mark(world, row(30, 'r30')), false, 'three listed rows, thirty attempts');
    assert.equal(mark(world, row(31, 'r31')), true);
    assert.equal(mark(world, row(4, 'r4')), false);
  });

  test('two foreign entries are both marked, and are named by the stale notice, oldest first', async () => {
    const world = await setup({
      runs: [iterativeRun({ rows: [row(1, 'a')] })],
      replies: [{ success: false, reason: 'stale-run' }],
    });
    const pressed = world.run();
    const after = [row(3, 'f2', { action: HAMMER }), row(2, 'f1', { action: 'Rest' }), row(1, 'a')];
    world.state.queue = [
      (_command, state) => {
        state.listing = listingOf([iterativeRun({ revision: 6, rows: after })]);
        return { success: false, reason: 'stale-run' };
      },
    ];
    await world.journal.iterative.takeAction(pressed, 'stoke');
    flushSync();
    assert.equal(mark(world, after[0]), true);
    assert.equal(mark(world, after[1]), true);
    assert.equal(mark(world, after[2]), false);
    assert.equal(
      world.notice().detail,
      said('StaleDetail', {
        other: iter('List.And', { first: after[1].action, last: after[0].action }),
        action: STOKE,
      })
    );
  });

  test('a lost-reply entry of this window is its own, and a reopened window sees it as earlier', async () => {
    const world = await setup({ replies: [{ success: false, reason: 'command-timeout' }] });
    await world.press();
    const mine = row(1, 'attempt-1');
    world.set(iterativeRun({ revision: 5, rows: [mine] }));
    await world.journal.load(true);
    assert.equal(mark(world, mine), false, 'minted here');
    const reopened = await setup({ runs: [iterativeRun({ revision: 5, rows: [mine] })] });
    assert.equal(mark(reopened, mine), false, 'it predates the reopened window’s first sight');
  });

  test('the baseline is per step, so a later step’s own attempts are judged from its start', async () => {
    const world = await setup({ runs: [iterativeRun({ rows: [row(7, 'g')] })] });
    const second = (rows) => {
      const next = iterativeRun({ revision: 6, rows });
      next.iterative.focusStepIndex = 1;
      return next;
    };
    world.set(second([]));
    await world.journal.load(true);
    world.set(second([row(1, 'n1')]));
    await world.journal.load(true);
    assert.equal(
      mark(world, row(1, 'n1')),
      true,
      'step 2 is judged from its own start, not from 7'
    );
  });
});

describe('beginning a step', () => {
  const begin = () => iterativeRun({ actions: { takeAction: false, beginStep: true } });

  const startedHeat = { counterId: 'heat', label: 'Heat', value: 2, text: 'Heat 2' };

  test('it wraps the journal command and a success says the step started', async () => {
    const world = await setup({ runs: [begin()], replies: [{ success: true }] });
    world.state.queue = [
      (_command, state) => {
        const started = iterativeRun({ revision: 7 });
        started.iterative.focusStepIndex = 1;
        started.iterative.startedWith = [startedHeat];
        state.listing = listingOf([started]);
        return { success: true };
      },
    ];
    const result = await world.journal.iterative.beginStep(world.run());
    flushSync();
    assert.equal(result.success, true);
    assert.deepEqual(
      world.calls.command.map((command) => command.action),
      ['beginStep']
    );
    const notice = world.notice();
    assert.equal(notice.kind, 'started');
    assert.equal(notice.title, said('StartedTitle', { index: 2 }));
    assert.equal(notice.detail, said('StartedDetail', { index: 2, counters: startedHeat.text }));
  });

  test('a refusal keeps the shipped error and retry, and says no step started', async () => {
    const world = await setup({
      runs: [begin()],
      replies: [{ success: false, reason: 'stale-run' }],
    });
    await world.journal.iterative.beginStep(world.run());
    assert.ok(world.journal.commandError, 'the shipped command error is raised');
    assert.equal(world.notice()?.kind ?? null, null);
    world.state.queue = [{ success: false, reason: 'stale-run' }];
    await world.journal.retryCommandError();
    assert.equal(world.calls.command.length, 2, 'the shipped retry resends it');
  });

  test('a begin settles like a press, whether it commits or is refused', async () => {
    const world = await setup({
      runs: [begin()],
      replies: [{ success: false, reason: 'stale-run' }, { success: true }],
    });
    await world.journal.iterative.beginStep(world.run());
    const first = world.journal.iterative.settled;
    assert.deepEqual(
      { ...first, serial: 0 },
      { runKey: keyOf('run-1'), actionId: null, serial: 0 }
    );
    await world.journal.iterative.beginStep(world.run());
    assert.equal(world.journal.iterative.settled.serial, first.serial + 1);
  });
});

describe('a press the Session Supply has emptied', () => {
  const EMPTY = { available: 0, accruedThrough: NOW };
  const paid = card('stoke');
  const free = card('rest', { free: true });
  const suppliedRun = (supply, cards = [paid, free]) => {
    const run = iterativeRun({ cards });
    run.iterative.supply = supply;
    return run;
  };
  const pressed = (supply, options = {}) =>
    setup({ runs: [suppliedRun(supply)], replies: [commit()], worldTime: NOW, ...options });

  test('sends nothing, claims no busy key and records no press', async () => {
    const world = await pressed(workpieceSupply('supplyUncapped', EMPTY));
    await world.press('stoke');
    assert.equal(world.calls.command.length, 0);
    assert.equal(world.journal.busyRunKey, '');
    assert.equal(world.journal.iterative.pressed, null);
  });

  test('sends again once a world-time tick has refilled it', async () => {
    const world = await pressed(workpieceSupply('supplyUncapped', EMPTY));
    world.state.now = NOW + 8 * 3600;
    await world.press('stoke');
    assert.equal(world.calls.command.length, 1);
  });

  test('sends while a session is left', async () => {
    const world = await pressed(
      workpieceSupply('supplyUncapped', { available: 1, accruedThrough: NOW })
    );
    await world.press('stoke');
    assert.equal(world.calls.command.length, 1);
  });

  test('sends a free card on the emptied supply', async () => {
    const world = await pressed(workpieceSupply('supplyUncapped', EMPTY));
    await world.press('rest');
    assert.equal(world.calls.command.length, 1);
  });

  test('refuses a paid card while the policy cannot be read', async () => {
    const world = await pressed(workpieceSupply('supplyInvalid'));
    await world.press('stoke');
    assert.equal(world.calls.command.length, 0);
  });

  test('aims focus at another ready card, never the emptied one', async () => {
    const world = await pressed(workpieceSupply('supplyUncapped', EMPTY));
    const focus = (id) => world.journal.iterative.focusTarget(world.run(), id);
    assert.deepEqual(focus('stoke'), { kind: 'card', actionId: 'rest' });
    world.state.now = NOW + 8 * 3600;
    assert.deepEqual(focus('stoke'), { kind: 'card', actionId: 'stoke' });
    const only = await setup({
      runs: [suppliedRun(workpieceSupply('supplyUncapped', EMPTY), [paid])],
      worldTime: NOW,
    });
    assert.deepEqual(only.journal.iterative.focusTarget(only.run(), 'stoke'), { kind: 'detail' });
  });

  test('after a paid press, a reload onto the emptied listing never aims focus back at the pressed card', async () => {
    const world = await pressed(
      workpieceSupply('supplyUncapped', { available: 1, accruedThrough: NOW })
    );
    await world.press('stoke');
    assert.equal(world.calls.command.length, 1, 'the paid press was sent');
    world.set(suppliedRun(workpieceSupply('supplyUncapped', EMPTY)));
    await world.journal.load(true);
    flushSync();
    const target = world.journal.iterative.focusTarget(world.run(), 'stoke');
    assert.notDeepEqual(target, { kind: 'card', actionId: 'stoke' });
    assert.ok(
      target.kind === 'begin' ||
        target.kind === 'detail' ||
        (target.kind === 'card' && target.actionId !== 'stoke'),
      `focus went to ${JSON.stringify(target)}`
    );
  });
});

describe('the focus after a reply', () => {
  test('goes to the pressed card, else begin, else the first enabled card, else the detail', async () => {
    const world = await setup();
    const base = iterativeRun({ cards: [card('a', { enabled: false }), card('b'), card('c')] });
    const focus = (run, id) => world.journal.iterative.focusTarget(run, id);
    assert.deepEqual(focus(base, 'c'), { kind: 'card', actionId: 'c' });
    assert.deepEqual(focus(base, 'a'), { kind: 'card', actionId: 'b' });
    const boundary = { ...base, actions: { beginStep: true } };
    assert.deepEqual(focus(boundary, 'a'), { kind: 'begin' });
    const none = iterativeRun({ cards: [card('a', { enabled: false })] });
    assert.deepEqual(focus(none, 'a'), { kind: 'detail' });
  });

  test('a settled press is announced with a serial the view can react to', async () => {
    const world = await setup({ replies: [commit(), commit()] });
    assert.equal(world.journal.iterative.settled, null);
    await world.press();
    const first = world.journal.iterative.settled;
    assert.equal(first.actionId, 'stoke');
    await world.press('hammer');
    assert.equal(world.journal.iterative.settled.serial, first.serial + 1);
  });
});

describe('the material choices a press sends', () => {
  const option = (id, componentId, quantity) => ({
    id,
    match: { type: 'component', componentId },
    quantity,
    needed: quantity,
    name: componentId,
    label: `${componentId} ×${quantity}`,
  });
  const FUEL = {
    id: 'fuel',
    options: [option('coal', 'coal', 1), option('charcoal', 'charcoal', 2)],
  };
  const BED = { id: 'bed', options: [option('charcoal', 'charcoal', 1)] };
  const judge = materialJudge(
    { held: (id) => ({ coal: 2, charcoal: 3 })[id] ?? 0, affords: () => false },
    { componentIds: null, unitIds: null, currencyEnabled: false }
  );
  const materialRun = ({ step = 0, ...extra } = {}) => {
    const run = iterativeRun({
      cards: [card('stoke', { materials: [FUEL, BED] }), card('hammer')],
      ...extra,
    });
    run.iterative.materialJudge = judge;
    run.iterative.focusStepIndex = step;
    return run;
  };
  const sent = (world, index = -1) => world.calls.command.at(index).payload.materialChoices;
  const choose = (world, optionId = 'charcoal') =>
    world.journal.iterative.chooseMaterial(world.run(), 'stoke', 'fuel', optionId);
  const reload = async (world, run) => {
    world.set(run);
    await world.journal.load(true);
    flushSync();
  };

  test('every material is sent as the card shows it: the first covered option by default', async () => {
    const world = await setup({ runs: [materialRun()], replies: [commit(), commit()] });
    await world.press('stoke');
    assert.deepEqual(sent(world), [
      { materialId: 'fuel', optionId: 'coal' },
      { materialId: 'bed', optionId: 'charcoal' },
    ]);
    await world.press('hammer');
    assert.ok(!('materialChoices' in world.calls.command[1].payload), 'none for a card with none');
  });

  test('a pick is what the press sends, and it holds across a reload of the same step', async () => {
    const world = await setup({ runs: [materialRun()], replies: [commit()] });
    choose(world);
    await reload(world, materialRun());
    assert.deepEqual(world.journal.iterative.materialPicks(world.run(), 'stoke'), {
      fuel: 'charcoal',
    });
    await world.press('stoke');
    assert.deepEqual(sent(world)[0], { materialId: 'fuel', optionId: 'charcoal' });
  });

  test('a step change forgets the run’s picks', async () => {
    const world = await setup({ runs: [materialRun()], replies: [commit()] });
    choose(world);
    await reload(world, materialRun({ step: 1 }));
    assert.deepEqual(world.journal.iterative.materialPicks(world.run(), 'stoke'), {});
    await world.press('stoke');
    assert.deepEqual(sent(world)[0], { materialId: 'fuel', optionId: 'coal' });
  });

  test('a run that leaves the list, or a change of selected run, forgets its picks', async () => {
    const other = materialRun({ id: 'run-2' });
    const world = await setup({ runs: [materialRun(), other] });
    choose(world);
    world.journal.select(other);
    world.journal.select(materialRun());
    assert.deepEqual(world.journal.iterative.materialPicks(world.run(), 'stoke'), {});
    choose(world);
    await reload(world, other);
    assert.deepEqual(world.journal.iterative.materialPicks(materialRun(), 'stoke'), {});
  });

  test('a pick leaves every other pick, on its card or another, as it was', async () => {
    const world = await setup({ runs: [materialRun()] });
    const pick = (actionId, materialId, optionId) =>
      world.journal.iterative.chooseMaterial(world.run(), actionId, materialId, optionId);
    const picks = (actionId) => world.journal.iterative.materialPicks(world.run(), actionId);
    pick('stoke', 'fuel', 'charcoal');
    pick('stoke', 'bed', 'charcoal');
    pick('hammer', 'flux', 'salt');
    assert.deepEqual(picks('stoke'), { fuel: 'charcoal', bed: 'charcoal' });
    assert.deepEqual(picks('hammer'), { flux: 'salt' });
    assert.deepEqual(world.journal.iterative.materialPicks({ id: 'run-2' }, 'stoke'), {});
  });

  test('selecting the run already selected keeps its picks', async () => {
    const world = await setup({ runs: [materialRun()] });
    world.journal.select(materialRun());
    choose(world);
    world.journal.select(materialRun());
    assert.deepEqual(world.journal.iterative.materialPicks(world.run(), 'stoke'), {
      fuel: 'charcoal',
    });
  });

  test('a pick on the run selected by default survives a click on that run', async () => {
    const world = await setup({ runs: [materialRun()] });
    choose(world);
    world.journal.select(materialRun());
    assert.deepEqual(world.journal.iterative.materialPicks(world.run(), 'stoke'), {
      fuel: 'charcoal',
    });
  });

  test('a pick on the run that became the default survives a click, once the run picked on first left', async () => {
    const other = materialRun({ id: 'run-2' });
    const world = await setup({ runs: [materialRun(), other] });
    choose(world);
    await reload(world, other);
    assert.equal(world.run().id, 'run-2', 'the default moved to the run that is left');
    choose(world);
    world.journal.select(world.run());
    assert.deepEqual(world.journal.iterative.materialPicks(world.run(), 'stoke'), {
      fuel: 'charcoal',
    });
  });

  test('a material-short refusal reads the pressed card’s needs and what the crafter holds', async () => {
    const stoke = card('stoke', {
      materials: [FUEL],
      actorName: 'Akra',
      name: 'Stoke the forge',
    });
    const [coal, charcoal] = FUEL.options;
    const refusal = {
      success: false,
      reason: 'material-short',
      detail: {
        materialId: 'fuel',
        held: [
          { optionId: 'coal', held: 0 },
          { optionId: 'charcoal', held: 1 },
        ],
      },
    };
    const world = await setup({
      runs: [iterativeRun({ cards: [stoke] })],
      replies: [refusal],
    });
    world.run().iterative.materialJudge = judge;
    await world.press('stoke');
    assert.equal(world.notice().kind, 'refusal');
    const holding = (option, held) =>
      iter('Material.Holding', { count: held, component: option.name });
    const [heldCoal, heldCharcoal] = refusal.detail.held;
    assert.equal(
      world.notice().detail,
      `${refused('MaterialShort', {
        alternatives: iter('List.Or', { first: coal.label, last: charcoal.label }),
        actor: stoke.actorName,
        holdings: iter('List.And', {
          first: holding(coal, heldCoal.held),
          last: holding(charcoal, heldCharcoal.held),
        }),
      })} ${refused('Unspent')}`
    );
  });

  test('a resend after an ambiguous reply carries the first press’s choices', async () => {
    const timeout = { success: false, reason: 'command-timeout' };
    const world = await setup({ runs: [materialRun()], replies: [timeout, commit()] });
    await world.press('stoke');
    choose(world);
    await world.press('stoke');
    const [first, second] = world.calls.command;
    assert.equal(second.payload.attemptId, first.payload.attemptId);
    assert.deepEqual(second.payload.materialChoices, first.payload.materialChoices);
    assert.deepEqual(sent(world)[0], { materialId: 'fuel', optionId: 'coal' });
  });
});

describe('the real command service', () => {
  const PLAYER = { id: 'player', isGM: false };

  /** The journal store over a started forge world, listing through the real builder. */
  async function worldJournal(options = {}) {
    const world = iterativeCommandWorld({
      library: options.library ?? forgeLibrary(),
      fuel: options.fuel,
      i18n,
    });
    const started = await world.start();
    assert.equal(started.success, true, JSON.stringify(started));
    const builder = new RunJournalBuilder({
      craftingRunManager: world.manager,
      recipeManager: world.recipeManager,
      resolutionModeService: world.modes,
      recipeVisibility: world.visibility,
      getSystem: world.systems.getSystem,
      localize: keyedLocalize,
      nowWorldTime: () => globalThis.game.time.worldTime,
    });
    const calls = [];
    const services = {
      localize: keyedLocalize,
      notify: () => {},
      craftErrorMessage: () => CRAFT_ERROR,
      getSelectedActorId: () => world.actor.id,
      getWorldTime: () => 0,
      newAttemptId: counterIds(),
      listJournalForActor: async () => {
        world.manager.invalidateCache(world.actor.id);
        return builder.buildListing({ actor: world.actor, viewer: PLAYER });
      },
      executeJournalRunCommand: (command) => {
        calls.push(command);
        return world.service.executeJournalRunCommand(command, { interactive: false });
      },
    };
    const journal = createJournalStore({ services });
    await journal.load();
    flushSync();
    return { world, journal, calls };
  }

  test('a commit: the run advances by one and the ledger is read from the reloaded entry', async () => {
    const { world, journal } = await worldJournal();
    const before = world.revision();
    await journal.iterative.takeAction(journal.selectedRun, 'stoke');
    flushSync();
    assert.equal(world.revision(), before + 1);
    const notice = journal.iterative.noticeFor(journal.selectedRun);
    assert.equal(notice.kind, 'result');
    assert.equal(notice.reason, 'no-check');
    assert.equal(
      notice.title,
      said('ResultTitlePlain', {
        session: 1,
        action: forgeLibrary().actions[0].label,
      })
    );
    assert.equal(notice.ledger.requestId, 'attempt-1');
    assert.equal(notice.ledger.actionId, 'stoke');
    assert.deepEqual(
      notice.ledger.changed.map((chip) => chip.label),
      [iter('Chip.Add', { amount: 1, counter: forgeLibrary().counters[0].label })]
    );
    assert.equal(journal.selectedRun.runRevision, world.revision(), 'the listing was reloaded');
    assert.equal(journal.busyRunKey, '');
  });

  test('a stale reply: nothing is applied and the other action is named', async () => {
    const { world, journal } = await worldJournal();
    const drawn = journal.selectedRun;
    const other = 'idle';
    await world.take(other, { attemptId: 'other-window' });
    const flag = world.flag();
    await journal.iterative.takeAction(drawn, 'stoke');
    flushSync();
    assert.deepEqual(world.flag(), flag, 'the stale press wrote nothing');
    const notice = journal.iterative.noticeFor(journal.selectedRun);
    assert.equal(notice.kind, 'stale');
    assert.equal(
      notice.detail,
      said('StaleDetail', { other, action: forgeLibrary().actions[0].label })
    );
    assert.equal(journal.selectedRun.runRevision, world.revision(), 'the workpiece was reloaded');
    assert.equal(
      journal.iterative.isOtherWindow(
        journal.selectedRun,
        journal.selectedRun.iterative.attempts[0]
      ),
      true
    );
  });

  test('a refusal leaves the run unchanged and rolls nothing', async () => {
    const cost = 5;
    const fuel = 3;
    const library = forgeLibrary();
    library.actions.push({
      ...structuredClone(library.actions[0]),
      id: 'forgeAhead',
      label: 'Forge ahead',
      check: 'roll',
      costs: [{ id: 'lift', counterId: 'fuel', amount: String(cost), needsEnough: true }],
    });
    const { world, journal, calls } = await worldJournal({ library, fuel });
    const drawn = JSON.parse(JSON.stringify(journal.selectedRun));
    const pressed = drawn.iterative.cards.find((entry) => entry.actionId === 'forgeAhead');
    assert.equal(pressed.enabled, false, 'the drawn state already says it cannot be afforded');
    pressed.enabled = true;
    const flag = world.flag();
    const messages = world.messages.length;
    let rolled = 0;
    const evaluate = globalThis.Roll.prototype.evaluate;
    globalThis.Roll.prototype.evaluate = function counted(...args) {
      rolled += 1;
      return evaluate.apply(this, args);
    };
    try {
      await journal.iterative.takeAction(drawn, 'forgeAhead');
    } finally {
      globalThis.Roll.prototype.evaluate = evaluate;
    }
    flushSync();
    assert.equal(rolled, 0, 'no check was rolled');
    assert.deepEqual(world.die.requested, [], 'no die was drawn');
    assert.equal(calls.length, 1, 'the press was sent');
    assert.deepEqual(world.flag(), flag, 'the run is unchanged');
    assert.equal(world.messages.length, messages, 'nothing was rolled or posted');
    const notice = journal.iterative.noticeFor(journal.selectedRun);
    assert.equal(notice.kind, 'refusal');
    assert.equal(notice.reason, 'cost-unaffordable');
    assert.equal(
      notice.detail,
      `${refused('CostUnaffordable', { amount: cost, counter: COUNTER_LABELS.fuel, value: fuel })} ${refused('Unspent')}`
    );
    assert.equal(journal.commandError, null);
  });
});
