/**
 * The requester's wait for a Journal command's reply, and the GM's heartbeat that keeps it alive.
 * The wait is a liveness wait: progress restarts the silence timer, bounded by a maximum wait, and
 * a reply that outlives both is handed to `onLateReply` once inside a late window.
 */

import { JOURNAL_RUN_LATE_REPLY_WINDOW_MS } from './journalRunLedgerRetention.js';

/** How often the handling GM tells the requester it is still working. */
export const JOURNAL_RUN_PROGRESS_INTERVAL_MS = 5000;
/** Below `JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS` so a waiting caller never outlives its claim. */
export const JOURNAL_RUN_COMMAND_MAX_WAIT_MS = 45_000;

const SILENT_LATE_ACTIONS = new Set(['releaseCheck']);

function sameRun(entry, payload) {
  return (
    entry.actorUuid === payload.actorUuid &&
    entry.runType === payload.runType &&
    entry.runId === payload.runId &&
    entry.expectedRevision === payload.expectedRevision
  );
}

function lateReplyIsSilent(command, response) {
  return (
    SILENT_LATE_ACTIONS.has(command.action) ||
    response?.checkRequired === true ||
    (response?.cancelled === true && response?.success !== true)
  );
}

/**
 * @param {object} options `timeoutMs` silence limit, `maxWaitMs` total limit, `lateWindowMs`,
 * `now` wall clock, `onLateReply(command, response)` optional.
 * @returns {{wait: Function, reply: Function, progress: Function}} `wait(request, send)` resolves
 * the reply or `command-timeout`; `reply` and `progress` take a correlated payload and answer
 * whether it was consumed.
 */
export function createJournalRunReplyWaiter({
  timeoutMs,
  maxWaitMs = JOURNAL_RUN_COMMAND_MAX_WAIT_MS,
  lateWindowMs = JOURNAL_RUN_LATE_REPLY_WINDOW_MS,
  now = () => Date.now(),
  onLateReply = null,
}) {
  const pending = new Map();
  const late = new Map();

  function pruneLate() {
    const at = now();
    for (const [id, entry] of late) if (at >= entry.expiresAt) late.delete(id);
  }

  function arm(entry) {
    clearTimeout(entry.timer);
    const remaining = Math.max(0, maxWaitMs - (now() - entry.sentAt));
    entry.timer = setTimeout(
      () => {
        pending.delete(entry.request.requestId);
        pruneLate();
        late.set(entry.request.requestId, {
          request: entry.request,
          expiresAt: now() + lateWindowMs,
        });
        entry.resolve({ success: false, reason: 'command-timeout' });
      },
      Math.min(timeoutMs, remaining)
    );
  }

  function wait(request, send) {
    late.delete(request.requestId);
    return new Promise((resolve) => {
      const entry = { request, resolve, sentAt: now(), timer: null };
      pending.set(request.requestId, entry);
      arm(entry);
      send();
    });
  }

  function reply(payload) {
    const entry = pending.get(payload.requestId);
    if (entry && sameRun(entry.request, payload)) {
      clearTimeout(entry.timer);
      pending.delete(payload.requestId);
      entry.resolve(payload.response);
      return true;
    }
    pruneLate();
    const missed = late.get(payload.requestId);
    if (!missed || !sameRun(missed.request, payload)) return false;
    late.delete(payload.requestId);
    if (!lateReplyIsSilent(missed.request, payload.response)) {
      try {
        onLateReply?.(missed.request, payload.response)?.catch?.(() => {});
      } catch {
        // A notification failure never un-settles a command.
      }
    }
    return true;
  }

  function progress(payload) {
    const entry = pending.get(payload.requestId);
    if (!entry) return false;
    arm(entry);
    return true;
  }

  return { wait, reply, progress };
}

/**
 * The GM's heartbeats, one beacon per request it is handling. A beacon emits nothing until `notify`
 * first runs (the claim is held), then every interval and on each later `notify` the interval has
 * passed, and never after `track`'s work ends. An emit failure never reaches the command.
 * @param {object} options `emit(message, options)`, `kind`, `intervalMs`, `now`.
 * @returns {{track: Function, notify: Function}} `track(request, senderId, work)` runs `work`.
 */
export function createJournalRunProgress({
  emit,
  kind,
  intervalMs = JOURNAL_RUN_PROGRESS_INTERVAL_MS,
  now = () => Date.now(),
}) {
  const beacons = new Map();
  return {
    async track(request, senderId, work) {
      const { requestId, sessionId } = request ?? {};
      const message = { kind, recipientId: senderId, sessionId, requestId };
      let timer = null;
      let stopped = false;
      let lastAt = -Infinity;
      const beat = () => {
        if (stopped) return;
        lastAt = now();
        try {
          emit(message, { recipients: [senderId] });
        } catch {
          // Progress is advisory.
        }
      };
      const beacon = () => {
        if (stopped) return;
        timer ??= setInterval(beat, intervalMs);
        if (now() - lastAt >= intervalMs) beat();
      };
      beacons.set(requestId, beacon);
      try {
        return await work();
      } finally {
        stopped = true;
        clearInterval(timer);
        if (beacons.get(requestId) === beacon) beacons.delete(requestId);
      }
    },
    notify: (request) => beacons.get(request?.requestId)?.(),
  };
}

export { JOURNAL_RUN_LATE_REPLY_WINDOW_MS } from './journalRunLedgerRetention.js';
