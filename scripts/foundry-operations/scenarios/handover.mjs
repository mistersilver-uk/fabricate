/**
 * Handover scenarios: the elected GM's browsers go while an effect write is held, and another
 * GM's browser finishes the operation from what the server holds.
 */

import { SESSION_USERS, waitForActiveGm } from '../../lib/foundrySessions.js';
import { markersOf, withDeadline } from '../../lib/foundryWireGate.js';
import { ledgerIsIdle, markerCountProblem } from '../serverReads.mjs';

import { begin, effectPhases, readTheOutcome, step } from './steps.mjs';

const WIRE_TIMEOUT_MS = 60_000;
const SETTLE_TIMEOUT_MS = 90_000;
const POLL_MS = 500;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A1's write of the effect document itself: an outgoing write whose entry carries its marker. */
const effectWriteOf = (operationId) => (entry) =>
  entry.direction === 'out' &&
  entry.frame.kind === 'write' &&
  entry.frame.entries.some((item) =>
    markersOf(item).some((marker) => marker.operationId === operationId)
  );

/** Read the server ledger until `done(ledger)` holds; answers the last read and whether it held. */
async function readUntil(ctx, done, ms = ctx.settleTimeoutMs ?? SETTLE_TIMEOUT_MS) {
  const deadline = Date.now() + ms;
  let ledger = await ctx.readLedger();
  while (!done(ledger) && Date.now() < deadline) {
    await sleep(POLL_MS);
    ledger = await ctx.readLedger();
  }
  return { ledger, held: done(ledger) };
}

const subwriteOf = (record) => record?.effectStates?.[0]?.evidence?.subwrites?.[0] ?? null;

/** Hold A1's effect write, then close A2 and A1 so the held frame is lost with A1's socket. */
async function dropWithTheTabs(ctx, { operationId, plan }) {
  const { A1, A2 } = ctx.sessions;
  const hold = A1.wire.hold('out', effectWriteOf(operationId));
  const pending = ctx.submit('A1', { operationId, plan });
  await withDeadline(hold.captured, WIRE_TIMEOUT_MS, { what: "A1's effect write" });
  const before = await ctx.readLedger();
  // Read before the pages close: a closed route may drop the hold on its own a moment later.
  const stillHeld = hold.state === 'held';
  await A2.page.close();
  await A1.page.close();
  // Nothing forwards a frame held on a closed page; dropping the hold records that it never left.
  if (stillHeld) {
    try {
      hold.drop();
    } catch {
      // The page's route is already gone with it; the hold is settled all the same.
    }
  }
  // Tab 1 is expected closed, neither lost nor hung: its page is gone with the call it held.
  const tab1 = await pending;
  return { hold, before, tab1, stillHeld };
}

function droppedWriteFailures({ released, after, award, fromB, ctx, operationId }) {
  const failures = [];
  if (released?.success !== true) failures.push(`B's release answered ${JSON.stringify(released)}`);
  const record = after.ledger.operations[operationId];
  if (!after.held) failures.push(`the record is still ${record?.state ?? 'missing'}`);
  if (record?.state !== 'reviewRequired') failures.push(`the record is ${record?.state}`);
  const subwrite = subwriteOf(record);
  if (subwrite?.phase !== 'uncertain' || subwrite?.failure?.reason !== 'recoveryUnproven') {
    failures.push(`the subwrite is ${subwrite?.phase} ${subwrite?.failure?.reason ?? ''}`.trim());
  }
  if (award.markers.length > 0) failures.push(`the server holds ${award.markers.length} markers`);
  if (award.items.length > 0) failures.push(`the actor holds ${award.items.length} items`);
  const markerProblem = markerCountProblem(ctx.sessions.B.wire, {
    operationId,
    from: fromB,
    expected: 0,
  });
  if (markerProblem) failures.push(markerProblem);
  if (!ledgerIsIdle(after.ledger)) failures.push('the claim or a processing request was left');
  return failures;
}

/** (c): the effect write is lost with A's tabs; B, the GM left, finds nothing paid. */
async function handoffDroppedWrite(ctx) {
  const { actor, operationId, plan, fromB } = await begin(ctx, 'Dropped write');
  const { hold, before, tab1, stillHeld } = await dropWithTheTabs(ctx, { operationId, plan });
  const { B } = ctx.sessions;
  await step(ctx, 'B elected', waitForActiveGm([B], SESSION_USERS.B.id));
  const claimId = before.claim?.claimId ?? null;
  const processing = before.requests
    ? Object.values(before.requests).find((request) => request.operationId === operationId)
    : null;
  const released = await step(
    ctx,
    'the release from B',
    B.page.evaluate(
      (id) =>
        game.fabricate.reconcileJournalRunAuthority({ claimId: id, disposition: 'reconciled' }),
      claimId
    ),
    { kind: 'product' }
  );
  // No pass is forced: the ledger change of the release must start B's own.
  const after = await readUntil(ctx, (ledger) => {
    const phase = subwriteOf(ledger.operations[operationId])?.phase;
    return phase !== 'applying' && phase !== 'pending' && phase !== undefined;
  });
  const award = await step(
    ctx,
    'the server copy of the actor',
    readTheOutcome(ctx, { actor, operationId })
  );
  const failures = droppedWriteFailures({ released, after, award, fromB, ctx, operationId });
  // Tab 1 ends with its page: the call threw and the page is closed, whatever Playwright's wording.
  if (typeof tab1?.thrown !== 'string' || !ctx.sessions.A1.page.isClosed()) {
    failures.push(`tab 1's submission did not end with its page: ${JSON.stringify(tab1)}`);
  }
  if (processing?.status !== 'processing') {
    failures.push(`the request was ${processing?.status ?? 'missing'} before the release`);
  }
  const frame = hold.entry?.frame;
  const effectFrame = frame?.kind === 'write' && frame.parentUuid === actor.uuid;
  const witness =
    stillHeld && hold.state === 'dropped' && effectFrame && award.markers.length === 0
      ? { droppedFrame: hold.entry.seq, documentType: frame.documentType, markersOnServer: 0 }
      : null;
  const record = after.ledger.operations[operationId];
  return {
    failures,
    witness,
    observations: {
      operationId,
      holdState: hold.state,
      tab1,
      requestBefore: processing?.status ?? null,
      release: released,
      state: record?.state ?? null,
      effect: effectPhases(record),
      subwrite: subwriteOf(record),
    },
  };
}

export const handoffDroppedWriteScenario = Object.freeze({
  id: 'ops.handoff-dropped-write',
  run: handoffDroppedWrite,
});
