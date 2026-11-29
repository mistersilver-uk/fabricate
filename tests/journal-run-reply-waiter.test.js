import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';

import { JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS } from '../src/systems/journalRunAuthority.js';
import {
  JOURNAL_RUN_COMMAND_MAX_WAIT_MS,
  JOURNAL_RUN_LATE_REPLY_WINDOW_MS,
  JOURNAL_RUN_PROGRESS_INTERVAL_MS,
  createJournalRunProgress,
  createJournalRunReplyWaiter,
} from '../src/systems/journalRunReplyWaiter.js';

const TIMEOUT = 15_000;
const request = (requestId, action = 'execute') => ({
  requestId,
  action,
  actorUuid: 'Actor.a',
  runType: 'crafting',
  runId: 'run-1',
  expectedRevision: 3,
});
const replyFor = (req, response = { success: true }) => ({ ...req, response });
const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('journal run reply waiter', () => {
  beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'] }));
  afterEach(() => mock.timers.reset());

  const build = () => {
    const late = [];
    const waiter = createJournalRunReplyWaiter({
      timeoutMs: TIMEOUT,
      onLateReply: (cmd, response) => {
        late.push([cmd.requestId, response]);
      },
    });
    return { waiter, late };
  };
  const track = (waiter, req) => {
    const box = { value: null };
    waiter
      .wait(req, () => {})
      .then((value) => {
        box.value = value;
      });
    return box;
  };

  it('keeps the maximum wait below the claim live window', () => {
    assert.ok(JOURNAL_RUN_COMMAND_MAX_WAIT_MS < JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS);
  });

  it('times out after 15 seconds of silence when no progress arrives', async () => {
    const { waiter } = build();
    const box = track(waiter, request('a'));
    mock.timers.tick(TIMEOUT - 1);
    await flush();
    assert.equal(box.value, null);
    mock.timers.tick(1);
    await flush();
    assert.deepEqual(box.value, { success: false, reason: 'command-timeout' });
  });

  it('restarts the silence timer on each progress', async () => {
    const { waiter } = build();
    const box = track(waiter, request('a'));
    mock.timers.tick(10_000);
    assert.equal(waiter.progress({ requestId: 'a' }), true);
    mock.timers.tick(10_000);
    await flush();
    assert.equal(box.value, null);
    mock.timers.tick(5000);
    await flush();
    assert.equal(box.value?.reason, 'command-timeout');
  });

  it('ignores progress for a request it is not waiting on', () => {
    const { waiter } = build();
    assert.equal(waiter.progress({ requestId: 'nope' }), false);
  });

  it('answers command-timeout at the maximum wait while progress keeps arriving', async () => {
    const { waiter } = build();
    const box = track(waiter, request('a'));
    for (let elapsed = 0; elapsed < JOURNAL_RUN_COMMAND_MAX_WAIT_MS - 5000; elapsed += 5000) {
      mock.timers.tick(5000);
      waiter.progress({ requestId: 'a' });
    }
    await flush();
    assert.equal(box.value, null);
    mock.timers.tick(5000);
    await flush();
    assert.equal(box.value?.reason, 'command-timeout');
  });

  it('delivers a late reply inside the window once, then forgets it', async () => {
    const { waiter, late } = build();
    const req = request('a');
    track(waiter, req);
    mock.timers.tick(TIMEOUT);
    assert.equal(waiter.reply(replyFor(req)), true);
    assert.equal(waiter.reply(replyFor(req)), false);
    assert.deepEqual(late, [['a', { success: true }]]);
  });

  it('ignores a reply after the late window and a reply that does not correlate', () => {
    const { waiter, late } = build();
    const req = request('a');
    track(waiter, req);
    mock.timers.tick(TIMEOUT);
    assert.equal(waiter.reply({ ...replyFor(req), expectedRevision: 9 }), false);
    mock.timers.tick(JOURNAL_RUN_LATE_REPLY_WINDOW_MS);
    assert.equal(waiter.reply(replyFor(req)), false);
    assert.deepEqual(late, []);
  });

  it('does not revive a late request on progress', () => {
    const { waiter } = build();
    track(waiter, request('a'));
    mock.timers.tick(TIMEOUT);
    assert.equal(waiter.progress({ requestId: 'a' }), false);
  });

  it('stays silent for a late checkRequired, cancelled or releaseCheck reply', () => {
    const { waiter, late } = build();
    const plain = request('a');
    const cancelled = request('b');
    const release = request('c', 'releaseCheck');
    for (const req of [plain, cancelled, release]) track(waiter, req);
    mock.timers.tick(TIMEOUT);
    assert.equal(waiter.reply(replyFor(plain, { checkRequired: true })), true);
    assert.equal(waiter.reply(replyFor(cancelled, { success: false, cancelled: true })), true);
    assert.equal(waiter.reply(replyFor(release, { success: true })), true);
    assert.deepEqual(late, []);
  });

  it('reports a late successful run cancel, whose reply also says cancelled', () => {
    const { waiter, late } = build();
    const req = request('a', 'cancel');
    track(waiter, req);
    mock.timers.tick(TIMEOUT);
    const response = { success: true, cancelled: true };
    assert.equal(waiter.reply(replyFor(req, response)), true);
    assert.deepEqual(late, [['a', response]]);
  });

  it('drops a late entry when the caller re-sends under the same request id', async () => {
    const { waiter, late } = build();
    const req = request('award', 'chooseAward');
    track(waiter, req);
    mock.timers.tick(TIMEOUT);
    const second = track(waiter, req);
    assert.equal(waiter.reply(replyFor(req)), true, 'settles the live re-send');
    await flush();
    assert.deepEqual(second.value, { success: true });
    assert.equal(waiter.reply(replyFor(req)), false, 'the abandoned send left no late entry');
    assert.deepEqual(late, []);
  });

  it('keeps two concurrent requests on separate timers', async () => {
    const { waiter } = build();
    const first = track(waiter, request('a'));
    mock.timers.tick(10_000);
    const second = track(waiter, request('b'));
    mock.timers.tick(5000);
    await flush();
    assert.equal(first.value?.reason, 'command-timeout');
    assert.equal(second.value, null);
    waiter.progress({ requestId: 'b' });
    mock.timers.tick(10_000);
    await flush();
    assert.equal(second.value, null);
    mock.timers.tick(5000);
    await flush();
    assert.equal(second.value?.reason, 'command-timeout');
  });
});

describe('journal run progress beacon', () => {
  // Only the clock is mocked, so the beacon's interval never fires and every beat is a notify's.
  beforeEach(() => mock.timers.enable({ apis: ['Date'] }));
  afterEach(() => mock.timers.reset());

  it('beats on a notify only once the interval has passed since the last beat', async () => {
    const emitted = [];
    const emit = (message) => {
      emitted.push(message);
    };
    const progress = createJournalRunProgress({ emit, kind: 'p' });
    let finish;
    const work = new Promise((resolve) => {
      finish = resolve;
    });
    const tracked = progress.track({ requestId: 'a', sessionId: 's' }, 'player', () => work);
    try {
      progress.notify({ requestId: 'a' });
      mock.timers.tick(JOURNAL_RUN_PROGRESS_INTERVAL_MS);
      progress.notify({ requestId: 'a' });
      assert.equal(emitted.length, 2);
      mock.timers.tick(1);
      progress.notify({ requestId: 'a' });
      assert.equal(emitted.length, 2);
    } finally {
      // Ending the work clears the beacon's real interval, which would otherwise hold the process.
      finish('done');
    }
    assert.equal(await tracked, 'done');
  });
});
