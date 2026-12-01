/**
 * The Sessions screen's character table, a part of the iterative library section: the roster read
 * at one world time, the GM's unsaved per-character deltas and their Save through
 * `adjustCraftingSessions`. A Save sends deltas, never counts, so a spend landing mid-edit is kept.
 */
import { get, writable } from 'svelte/store';

import { SESSION_ADJUSTMENT_LIMIT } from '../../../systems/iterative/sessionSupply.js';
import { randomId } from '../../../utils/randomId.js';
import { arrayOrEmpty, isPlainObject } from '../../../utils/scalars.js';

/** The Save state at rest; `systemId` keys a Save and its Retry to the system they were made in. */
export const SESSION_SAVE_IDLE = Object.freeze({
  systemId: '',
  status: 'idle',
  reason: '',
  failedIds: [],
  retry: null,
});

/** Whether `save` holds `systemId`'s rows: a Save in flight, or a failed one awaiting its Retry. */
export const sessionSaveLocked = (save, systemId) =>
  save.systemId === systemId && (save.status === 'saving' || save.retry !== null);

const clampDelta = (delta) =>
  Math.max(-SESSION_ADJUSTMENT_LIMIT, Math.min(SESSION_ADJUSTMENT_LIMIT, Math.trunc(delta)));

/** The deltas without the zero ones, so an undone row is not a change. */
function withDelta(deltas, actorId, delta) {
  const next = { ...deltas };
  if (delta === 0) delete next[actorId];
  else next[actorId] = delta;
  return next;
}

/** The first row's reason, else the answer's own, for the danger Notice. */
function failureReason(answer, failed) {
  return failed[0]?.reason || answer?.reason || 'operation-failed';
}

/**
 * The draft and Save state `answer` leaves: the applied rows' deltas dropped, and on a failure
 * the failed rows held with the Retry, which replays an unanswered Save under its own `requestId`
 * and re-sends answered failures under a fresh one.
 */
function settledDraft(deltas, request, answer, systemId) {
  const results = Array.isArray(answer?.results) ? answer.results : null;
  const failed = results ? results.filter((row) => row?.success !== true) : [];
  const applied = new Set(
    results ? results.filter((row) => row?.success === true).map((row) => row.actorId) : []
  );
  const kept = Object.fromEntries(
    Object.entries(deltas).filter(([actorId]) => !applied.has(actorId))
  );
  if (answer?.success === true) return { deltas: kept, save: SESSION_SAVE_IDLE };
  const save = {
    systemId,
    status: 'failed',
    reason: failureReason(answer, failed),
    failedIds: results ? failed.map((row) => row.actorId) : Object.keys(kept),
    retry: isPlainObject(answer?.retry) ? answer.retry : results ? null : request,
  };
  return { deltas: kept, save };
}

/** The adjustment's answer, a thrown request reading as one that got no answer. */
async function askAdjustment(services, request) {
  try {
    return await services.adjustCraftingSessions(request);
  } catch {
    return { success: false, reason: 'command-timeout' };
  }
}

/**
 * The roster read at one world time for the selected system, re-read on demand, and with the run
 * memo only while the Sessions screen watches it, so no other route walks the player characters.
 */
function createSessionRoster(services, systemId) {
  const roster = writable({ systemId: '', now: 0, rows: [] });
  let watched = false;

  /** Re-reads every player character's entry and the world time, for the selected system. */
  function refreshRoster() {
    const id = systemId();
    const rows = id ? arrayOrEmpty(services.getSessionSupplyRoster?.(id)) : [];
    roster.set({ systemId: id, now: Number(services.getWorldTime?.() ?? 0), rows });
  }

  return {
    refreshRoster,
    members: {
      sessionRoster: { subscribe: roster.subscribe },
      refreshSessionRoster: refreshRoster,
      /** Re-reads the roster with the run memo, only while the Sessions screen shows it. */
      refreshWatchedSessionRoster: () => {
        if (watched) refreshRoster();
      },
      /** Starts or stops the memo's roster re-read; turning it on re-reads once. */
      watchSessionRoster: (on) => {
        watched = on === true;
        if (watched) refreshRoster();
      },
    },
  };
}

/**
 * @param {object} deps
 * @param {object} deps.services The manager services: `getSessionSupplyRoster`, `getWorldTime`
 *   and `adjustCraftingSessions`.
 * @param {object} deps.selectedSystemId The selected system's id store.
 * @param {() => string} [deps.mintId] Mints a Save's `requestId`.
 */
export function createSessionSupplySection({ services, selectedSystemId, mintId = randomId }) {
  const draft = writable({ systemId: '', deltas: {} });
  const save = writable(SESSION_SAVE_IDLE);
  /** Bumped by every Save and every discard, so a Save answered after either settles nothing. */
  let generation = 0;

  const systemId = () => get(selectedSystemId) || '';
  const { refreshRoster, members: rosterMembers } = createSessionRoster(services, systemId);
  /** The selected system's deltas; a draft made in another system reads empty. */
  const deltasNow = () => {
    const held = get(draft);
    return held.systemId === systemId() ? held.deltas : {};
  };
  const writeDeltas = (deltas) => draft.set({ systemId: systemId(), deltas });
  /** Rows are held while a Save is in flight or its Retry is pending, so a Retry resends them. */
  const locked = () => sessionSaveLocked(get(save), systemId());
  /** The selected system's Save state; another system's reads as at rest. */
  const saveNow = () => (get(save).systemId === systemId() ? get(save) : SESSION_SAVE_IDLE);

  function discardDraft() {
    generation += 1;
    writeDeltas({});
    save.set(SESSION_SAVE_IDLE);
  }

  /**
   * Sends `request`, then settles the draft by its answer; answers whether every row applied. The
   * answer settles only the Save it belongs to: after a discard (a mode switch's included) it
   * settles nothing, and once another system's draft has replaced its rows it only ends the Save.
   */
  async function send(request) {
    const id = systemId();
    const mine = (generation += 1);
    save.set({ ...saveNow(), systemId: id, status: 'saving' });
    const answer = await askAdjustment(services, request);
    if (mine === generation && get(draft).systemId === id) {
      const settled = settledDraft(get(draft).deltas, request, answer, id);
      draft.set({ systemId: id, deltas: settled.deltas });
      save.set(settled.save);
    } else if (mine === generation) {
      save.set(SESSION_SAVE_IDLE);
    }
    refreshRoster();
    return answer?.success === true;
  }

  return {
    ...rosterMembers,
    sessionDraft: { subscribe: draft.subscribe },
    sessionSave: { subscribe: save.subscribe },
    /** Whether the selected system has unsaved rows. */
    sessionDraftDirty: () => Object.keys(deltasNow()).length > 0,
    sessionDraftLocked: locked,
    /** Sets one character's change, a delta from the count it holds; zero clears it. */
    setSessionDelta: (actorId, delta) => {
      if (!locked()) writeDeltas(withDelta(deltasNow(), actorId, clampDelta(delta)));
    },
    /** Adds one session to each named character's change, for "+1 to everyone". */
    addSessionToEach: (actorIds) => {
      if (locked()) return;
      let deltas = deltasNow();
      for (const actorId of arrayOrEmpty(actorIds)) {
        deltas = withDelta(deltas, actorId, clampDelta((deltas[actorId] ?? 0) + 1));
      }
      writeDeltas(deltas);
    },
    discardSessionDraft: discardDraft,
    /** Saves every unsaved row as a delta under one fresh `requestId`; answers whether all applied. */
    saveSessionDraft: () => {
      const adjustments = Object.entries(deltasNow()).map(([actorId, delta]) => ({
        actorId,
        delta,
      }));
      if (adjustments.length === 0) return Promise.resolve(true);
      if (locked()) return Promise.resolve(false);
      return send({ systemId: systemId(), requestId: mintId(), adjustments });
    },
    /** Re-sends the last failed Save's `retry`: the same request when it was unanswered. */
    retrySessionSave: () => {
      const { retry, status } = saveNow();
      if (!retry || status === 'saving') return Promise.resolve(false);
      return send(retry);
    },
  };
}
