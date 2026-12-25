/**
 * Interruption scenarios: a write whose fate its browser never learns.
 */

import { waitForGameReady } from '../../lib/foundrySessions.js';
import {
  CLAIM_FLAG_KEY,
  CLAIM_PAGE_ID,
  markersOf,
  withDeadline,
} from '../../lib/foundryWireGate.js';
import {
  LIVE_WINDOW_WITH_MARGIN_MS,
  forceRecoveryPass,
  awardProblems,
  markerCountProblem,
  writesTouching,
} from '../serverReads.mjs';

import { STEP_TIMEOUT_MS, begin, effectPhases, readTheOutcome, step } from './steps.mjs';

const WIRE_TIMEOUT_MS = 60_000;
const RECONNECT_TIMEOUT_MS = 5000;
const WINDOW_TIMEOUT_MS = 240_000;
const RELOAD_TIMEOUT_MS = 200_000;
const AFTERWARDS_MS = 20_000;
const POLL_MS = 500;
const LOST_CONNECTION = 'lost connection to the server';
const CLAIM_GONE = `"${CLAIM_PAGE_ID}" does not exist`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The page-held submission after up to `ms` more, as `{ settled, answer }`. */
async function afterwards(ctx, label, operationId, ms = AFTERWARDS_MS) {
  const deadline = Date.now() + ms;
  let state = await ctx.submissionState(label, operationId);
  while (state?.settled === false && Date.now() < deadline) {
    await sleep(POLL_MS);
    state = await ctx.submissionState(label, operationId);
  }
  return state;
}

const claimIdOf = (entries) =>
  entries
    .map((entry) => entry?.flags?.fabricate?.[CLAIM_FLAG_KEY])
    .find((value) => typeof value === 'string' && value.length > 0) ?? null;

const isClaimPage = (frame, action) =>
  frame.documentType === 'JournalEntryPage' &&
  frame.action === action &&
  (frame.ids.includes(CLAIM_PAGE_ID) || (action === 'create' && claimIdOf(frame.entries) !== null));

/**
 * The tabs that lost a race to release `claimId`: their delete of it was refused because another
 * tab's delete had already removed it.
 */
export function lostReleaseRaces(deletes, claimId) {
  return [...new Set(releaseRaceProofs(deletes, claimId).map((proof) => proof.label))];
}

/**
 * The wire proof of each lost release race on `claimId`: another tab's delete removed it, and this
 * tab's delete of it was refused. Either this tab's copy still showed that claim when it sent the
 * delete, or it had just received the winner's delete broadcast: then the winner's delete, that
 * broadcast's arrival and this tab's refusal must come in that order. A refused delete of another
 * claim, or of no claim this tab saw deleted, proves nothing.
 */
export function releaseRaceProofs(deletes, claimId) {
  const winner = deletes.find((d) => !d.refused && d.removed?.claimId === claimId);
  if (!winner) return [];
  const proofs = [];
  for (const d of deletes) {
    // Only the refusal the notice declaration names proves the claim was already gone.
    if (!d.refused || d.label === winner.label || !d.refusal?.includes(CLAIM_GONE)) continue;
    if (d.intended?.claimId === claimId && winner.sentAt < d.answeredAt) {
      proofs.push({ label: d.label, winner: winner.seq, refusal: d.seq, sentAfterBroadcast: null });
      continue;
    }
    const gone = d.intended === null ? d.goneBefore : null;
    const ordered = gone?.claimId === claimId && winner.sentAt < gone.at && gone.at < d.answeredAt;
    if (ordered) {
      proofs.push({
        label: d.label,
        winner: winner.seq,
        refusal: d.seq,
        sentAfterBroadcast: gone.seq,
      });
    }
  }
  return proofs;
}

/**
 * Every claim delete one page's wire sent, with the claim its copy showed when it sent it
 * (`intended`) and the one the server had when the answer came (`removed`), each with the user
 * or tab that made it. A successful delete whose two differ took a claim someone else had made.
 */
export function claimDeletesOn(label, entries) {
  let current = null;
  // The claim whose delete broadcast this page last received, and where, until a claim is made.
  let gone = null;
  const sent = new Map();
  const deletes = [];
  for (const entry of entries) {
    const { frame } = entry;
    if (frame.kind === 'write' && isClaimPage(frame, 'delete')) {
      sent.set(entry, { intended: current, goneBefore: current ? null : gone });
    }
    if (frame.kind === 'broadcast' && isClaimPage(frame, 'create')) {
      current = { claimId: claimIdOf(frame.entries), by: frame.userId };
      gone = null;
    }
    if (frame.kind === 'broadcast' && isClaimPage(frame, 'delete')) {
      gone = current ? { claimId: current.claimId, seq: entry.seq, at: entry.at } : null;
      current = null;
    }
    if (frame.kind !== 'ack' || !entry.request) continue;
    const request = entry.request.frame;
    if (request.kind === 'write' && isClaimPage(request, 'create') && !frame.error) {
      current = { claimId: claimIdOf(request.entries), by: label };
      gone = null;
    }
    if (request.kind === 'write' && isClaimPage(request, 'delete')) {
      const { intended = null, goneBefore = null } = sent.get(entry.request) ?? {};
      const { seq, at: sentAt } = entry.request;
      // An error answer is a refusal whether or not it carries a message.
      const refused = frame.error === true;
      const removed = current;
      deletes.push({
        label,
        seq,
        intended,
        goneBefore,
        removed,
        refused,
        refusal: refused ? (frame.errorMessage ?? '') : null,
        sentAt,
        answeredAt: entry.at,
      });
      if (!refused) {
        gone = current ? { claimId: current.claimId, seq: entry.seq, at: entry.at } : gone;
        current = null;
      }
    }
  }
  return deletes;
}

const claimDeletes = (ctx, labels, from) =>
  labels.flatMap((label) =>
    claimDeletesOn(
      label,
      ctx.sessions[label].wire.select(() => true, from[label])
    )
  );

/** A delete that removed another claim than the one its tab meant to release. */
const wrongClaimTaken = (deletes) =>
  deletes.filter(
    ({ refused, intended, removed }) => !refused && intended?.claimId !== removed?.claimId
  );

/** The acknowledgement of a write that carries `operationId`'s effect marker. */
const effectAckOf = (operationId) => (entry) =>
  entry.frame.kind === 'ack' &&
  entry.request?.frame.kind === 'write' &&
  entry.request.frame.entries.some((item) =>
    markersOf(item).some((marker) => marker.operationId === operationId)
  );

const requestOf = (ledger, operationId) =>
  Object.values(ledger.requests).find((request) => request.operationId === operationId) ?? null;

/** Snapshot of what must not change by itself while the claim is held. */
const heldState = (ledger, operationId) =>
  JSON.stringify({
    claim: ledger.claim,
    request: requestOf(ledger, operationId),
    record: ledger.operations[operationId] ?? null,
  });

const pageOrigin = (session) => session.page.evaluate(() => performance.timeOrigin);

/** Whether `session` opened a socket after `droppedSocket` and the game reads it as connected. */
async function untilReconnected(session, droppedSocket) {
  const deadline = Date.now() + RECONNECT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const fresh = (session.wire.current()?.id ?? 0) > droppedSocket;
    if (fresh && (await session.page.evaluate(() => globalThis.game?.socket?.connected === true))) {
      return true;
    }
    await sleep(POLL_MS);
  }
  return false;
}

/** Drop the acknowledgement of A1's effect write and wait for A1 to reconnect without a reload. */
async function dropTheAcknowledgement(ctx, { operationId, plan }) {
  const { A1 } = ctx.sessions;
  const origin = await pageOrigin(A1);
  const hold = A1.wire.hold('in', effectAckOf(operationId));
  const pending = ctx.submit('A1', { operationId, plan });
  await withDeadline(hold.captured, WIRE_TIMEOUT_MS, {
    what: "the effect write's acknowledgement",
  });
  const droppedSocket = hold.socket.id;
  hold.drop();
  // `connected` can still read true on the dropped socket, so wait for a new one to open.
  const reconnected = await untilReconnected(A1, droppedSocket);
  const reloaded = (await pageOrigin(A1)) !== origin;
  return { hold, pending, reconnected, reloaded };
}

/**
 * Release the held claim once from `label`, then let that tab's recovery pass settle the record;
 * answers too how many writes to `target` that tab sent from the release on.
 */
async function releaseFrom(ctx, label, claimId, target) {
  const session = ctx.sessions[label];
  const from = session.wire.cursor();
  const answer = await step(
    ctx,
    `the release from ${label}`,
    session.page.evaluate(
      (id) =>
        game.fabricate.reconcileJournalRunAuthority({ claimId: id, disposition: 'reconciled' }),
      claimId
    ),
    { kind: 'product' }
  );
  const pass = await step(ctx, `${label}'s recovery pass`, forceRecoveryPass(session), {
    kind: 'product',
  });
  const writes = session.wire.select(
    ({ direction, frame }) =>
      direction === 'out' && frame.kind === 'write' && frame.parentUuid === target,
    from
  ).length;
  return { answer, pass, writesToActor: writes };
}

/** The checks both variants share: held while live, released once, paid exactly once. */
function paymentFailures(ctx, { operationId, before, released, outcome, fromB }) {
  const failures = [];
  const status = requestOf(before, operationId)?.status ?? 'missing';
  if (status !== 'processing') failures.push(`the request was ${status}, not processing`);
  if (!before.claim) failures.push('no claim was held after the drop');
  if (released && released.answer?.success !== true) {
    failures.push(`the release was refused: ${released.answer?.reason ?? 'no answer'}`);
  }
  const operations = outcome.settled.operations;
  const record = operations[operationId];
  if (record?.state !== 'completed') failures.push(`the record is ${record?.state ?? 'missing'}`);
  const naming = Object.entries(operations).filter(
    ([id, stored]) => id === operationId || stored?.operationId === operationId
  );
  if (naming.length !== 1) failures.push(`${naming.length} records name the operation`);
  const markerProblem = markerCountProblem(ctx.sessions.B.wire, { operationId, from: fromB });
  if (markerProblem) failures.push(markerProblem);
  failures.push(...awardProblems(outcome));
  return failures;
}

/**
 * The releasing tab sends exactly one delete for the claim it releases, some tab's delete removes
 * that claim, and no delete removes a claim other than the one its tab meant.
 */
export function releaseDeleteFailures(deletes, { label, claimId, claimGone }) {
  const failures = [];
  const own = deletes.filter((d) => d.label === label && d.intended?.claimId === claimId);
  // A releaser beaten to the delete by another of A's tabs, as the wire proves, has its one refused
  // delete not counted as its own when its copy no longer showed the claim; that holds only while
  // the server shows the claim gone, and never for a second refused delete.
  const refusedHere = deletes.filter((d) => d.label === label && d.refused).length;
  const beaten =
    own.length === 0 &&
    refusedHere === 1 &&
    claimGone &&
    releaseRaceProofs(deletes, claimId).some((proof) => proof.label === label);
  if (own.length !== 1 && !beaten) {
    const refused = own.filter((d) => d.refused).length;
    failures.push(
      `${label} sent ${own.length} deletes of the claim it released, ${refused} refused`
    );
  }
  if (deletes.every((d) => d.refused || d.removed?.claimId !== claimId)) {
    failures.push('no delete removed the released claim');
  }
  for (const d of wrongClaimTaken(deletes)) {
    failures.push(`${d.label}'s delete ${d.seq} removed claim ${d.removed?.claimId ?? 'none'}`);
  }
  return failures;
}

const witnessOf = (dropped, markers) =>
  dropped.hold.state === 'dropped' && dropped.reconnected && !dropped.reloaded && markers.length > 0
    ? { droppedAck: dropped.hold.entry.seq, reconnected: true, markerOnServer: markers[0] }
    : null;

const cursors = (ctx, labels) =>
  Object.fromEntries(labels.map((label) => [label, ctx.sessions[label].wire.cursor()]));

/** Hold the claim through its live window with both tabs open; answers what the window showed. */
async function holdThroughTheWindow(ctx, { actor, operationId, pending }) {
  const fromA = cursors(ctx, ['A1', 'A2']);
  const before = await step(ctx, 'the server read before the window', ctx.readLedger());
  const window = await step(
    ctx,
    'the live window',
    ctx.closeWindow({
      submissions: [{ label: 'A1', promise: pending }],
      claimWasLive: true,
    }),
    { ms: WINDOW_TIMEOUT_MS }
  );
  const tab1 = await ctx.submissionState('A1', operationId);
  const after = await step(ctx, 'the server read after the window', ctx.readLedger());
  const touched = ['A1', 'A2'].flatMap((label) =>
    writesTouching(ctx.sessions[label].wire, {
      from: fromA[label],
      operationIds: [operationId],
      targets: [actor.uuid],
    })
  );
  return { before, window, tab1, after, touched };
}

async function lostAcknowledgement(ctx) {
  const { actor, operationId, plan, fromB } = await begin(ctx, 'Lost acknowledgement');
  const fromStart = cursors(ctx, ['A1', 'A2', 'B']);
  const dropped = await step(
    ctx,
    'the dropped acknowledgement',
    dropTheAcknowledgement(ctx, { operationId, plan })
  );
  const { before, window, tab1, after, touched } = await holdThroughTheWindow(ctx, {
    actor,
    operationId,
    pending: dropped.pending,
  });
  const claimId = after.claim?.claimId ?? null;
  const fromRelease = ctx.consoleCursor();
  const released = await releaseFrom(ctx, 'A2', claimId, actor.uuid);
  const outcome = await readTheOutcome(ctx, { actor, operationId });
  const tab1Afterwards = await afterwards(ctx, 'A1', operationId);
  const deletes = claimDeletes(ctx, ['A1', 'A2', 'B'], fromStart);
  const racing = lostReleaseRaces(deletes, claimId);

  const failures = paymentFailures(ctx, { operationId, before, released, outcome, fromB });
  if (heldState(before, operationId) !== heldState(after, operationId)) {
    failures.push('the claim, request or record changed by itself during the live window');
  }
  if (touched.length > 0) failures.push(`A's tabs sent ${touched.length} writes during the window`);
  // Tab 1 is expected hung, never lost: it reconnected without a reload, so its call stays open.
  if (tab1?.settled !== false) failures.push("tab 1's submission settled after its ack was lost");
  if (window.hung.join(',') !== 'A1')
    failures.push(`the window found ${window.hung.join(',') || 'no'} tab hung, not A1`);
  const claimGone = outcome.settled.claim?.claimId !== claimId;
  failures.push(...releaseDeleteFailures(deletes, { label: 'A2', claimId, claimGone }));

  return {
    failures,
    witness: witnessOf(dropped, outcome.markers),
    observations: {
      operationId,
      claimId,
      hung: window.hung,
      passes: window.passes,
      passesAfterWindow: window.passesAfter,
      release: released.answer,
      releasePass: released.pass,
      effect: effectPhases(outcome.settled.operations[operationId]),
      items: outcome.items,
      writesToActorAfterRelease: released.writesToActor ?? null,
      tab1Afterwards,
      claimDeletes: deletes,
      releaseRaces: releaseRaceProofs(deletes, claimId),
    },
    declaredErrors: [
      { label: 'A1', includes: LOST_CONNECTION },
      // A1 may reap the claim whose request A2 has just finished, a moment after A2's release
      // deleted it. Only a tab the wire shows losing that race may show the one notice, after the
      // release began; with no race proved, any claim-page notice fails the scenario.
      ...(racing.length > 0
        ? [
            {
              label: racing,
              includes: CLAIM_GONE,
              max: 1,
              from: fromRelease,
              to: ctx.consoleCursor(),
            },
          ]
        : []),
    ],
  };
}

/** Reload A1 as a GM would, then wait out the claim's live window with only that tab open. */
async function reloadAndWait(ctx) {
  const { A1 } = ctx.sessions;
  await step(
    ctx,
    'the reload of A1',
    A1.page.reload({ waitUntil: 'domcontentloaded' }).then(() => waitForGameReady(A1.page)),
    { ms: RELOAD_TIMEOUT_MS }
  );
  const passes = [await forceRecoveryPass(A1)];
  await step(ctx, 'the live window', sleep(LIVE_WINDOW_WITH_MARGIN_MS), { ms: WINDOW_TIMEOUT_MS });
  passes.push(await forceRecoveryPass(A1));
  return passes;
}

async function lostAcknowledgementAlone(ctx) {
  const { actor, operationId, plan, fromB } = await begin(ctx, 'Lost acknowledgement alone');
  await step(ctx, 'closing A2', ctx.sessions.A2.page.close());
  const fromStart = cursors(ctx, ['A1', 'B']);
  const dropped = await step(
    ctx,
    'the dropped acknowledgement',
    dropTheAcknowledgement(ctx, { operationId, plan })
  );
  const before = await step(ctx, 'the server read before the reload', ctx.readLedger());
  const passes = await reloadAndWait(ctx);
  // Tab 1 is expected lost, never hung: the reload ends the page that held its call.
  const tab1 = await step(ctx, "tab 1's submission after the reload", dropped.pending, {
    ms: STEP_TIMEOUT_MS,
  });
  const waited = await step(ctx, 'the server read after the window', ctx.readLedger());
  const clearedByReload = !waited.claim;
  const claimId = waited.claim?.claimId ?? null;
  // A claim the reload cleared was released by nobody, so no release is counted for it.
  const released = clearedByReload ? null : await releaseFrom(ctx, 'A1', claimId, actor.uuid);
  const outcome = await readTheOutcome(ctx, { actor, operationId });
  const deletes = claimDeletes(ctx, ['A1', 'B'], fromStart);

  const failures = paymentFailures(ctx, { operationId, before, released, outcome, fromB });
  if (!clearedByReload) {
    const claimGone = outcome.settled.claim?.claimId !== claimId;
    failures.push(...releaseDeleteFailures(deletes, { label: 'A1', claimId, claimGone }));
  }
  if (tab1?.lost !== true) failures.push(`tab 1's submission was not lost with its reload`);
  return {
    failures,
    witness: witnessOf(dropped, outcome.markers),
    observations: {
      operationId,
      clearedByReload,
      requestAfterWindow: requestOf(waited, operationId)?.status ?? null,
      passes,
      release: released?.answer ?? null,
      releasePass: released?.pass ?? null,
      effect: effectPhases(outcome.settled.operations[operationId]),
      items: outcome.items,
      writesToActorAfterRelease: released?.writesToActor ?? null,
      claimDeletes: deletes,
    },
    declaredErrors: [{ label: 'A1', includes: LOST_CONNECTION }],
  };
}

export const lostAcknowledgementScenario = Object.freeze({
  id: 'ops.lost-acknowledgement',
  run: lostAcknowledgement,
});

export const lostAcknowledgementAloneScenario = Object.freeze({
  id: 'ops.lost-acknowledgement-alone',
  run: lostAcknowledgementAlone,
});
