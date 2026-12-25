/**
 * Handover scenarios: the elected GM changes while an effect write is held, and another GM's
 * browser finishes the operation from what the server holds.
 */

import { SESSION_USERS, waitForActiveGm } from '../../lib/foundrySessions.js';
import {
  CLAIM_PAGE_ID,
  fabricateFlagValues,
  isClaimCreate,
  markersOf,
  RECORD_FLAG_KEY,
  withDeadline,
} from '../../lib/foundryWireGate.js';
import { CannotCheck, ledgerIsIdle, markerCountProblem } from '../serverReads.mjs';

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

/** Hold A1's effect write and move the election to C while it is held. */
async function holdThroughHandover(ctx, { operationId, plan }) {
  const { A1 } = ctx.sessions;
  const hold = A1.wire.hold('out', effectWriteOf(operationId));
  const pending = ctx.submit('A1', { operationId, plan });
  await withDeadline(hold.captured, WIRE_TIMEOUT_MS, { what: "A1's effect write" });
  const C = await step(ctx, 'C joining', ctx.join('C'), { ms: 240_000 });
  const everyone = [...['A1', 'A2', 'B'].map((label) => ctx.sessions[label]), C];
  await step(ctx, 'C elected on every page', waitForActiveGm(everyone, SESSION_USERS.C.id));
  const electedWhileHeld = await A1.page.evaluate(
    (id) => globalThis.game?.users?.activeGM?.id === id,
    SESSION_USERS.C.id
  );
  // A's own request, named by the claim it holds while its write waits.
  const aRequestId = (await ctx.readLedger()).claim?.requestId ?? null;
  return { hold, pending, electedWhileHeld, aRequestId };
}

/** Let the held effect write through and wait for the server's answer to it. */
async function letThrough(ctx, hold) {
  const { A1 } = ctx.sessions;
  const from = A1.wire.cursor();
  hold.release();
  const ack = await A1.wire.waitFor(
    (entry) => entry.frame.kind === 'ack' && entry.request === hold.entry,
    { from, timeoutMs: WIRE_TIMEOUT_MS, what: "the server's answer to A1's effect write" }
  );
  return { ack, from };
}

/** The server's refusal of a write as text, `null` when it was accepted; an error is a refusal. */
export const refusalOf = (ack) => {
  if (!ack) return 'no answer';
  return ack.frame.error ? (ack.frame.errorMessage ?? 'refused with no message') : null;
};

/** Every claim page create or delete each GM tab sent from `from`, with the server's answer. */
function claimTraffic(ctx, from) {
  return ['A1', 'A2', 'C'].flatMap((label) => {
    const wire = ctx.sessions[label]?.wire;
    if (!wire) return [];
    const sent = wire.select(
      ({ direction, frame }) =>
        direction === 'out' && frame.kind === 'write' && frame.ids.includes(CLAIM_PAGE_ID),
      from[label] ?? 0
    );
    return sent.map((entry) => {
      const ack = wire.select((answer) => answer.request === entry, entry.seq)[0] ?? null;
      const claimIds = entry.frame.entries
        .map((page) => page?.flags?.fabricate?.journalRunClaimId)
        .filter((id) => typeof id === 'string');
      return {
        label,
        seq: entry.seq,
        at: entry.at,
        action: entry.frame.action,
        claimIds,
        refused: refusalOf(ack),
      };
    });
  });
}

/** Each record write `label` sent from `from` for the operation, as the record it stores. */
function recordWrites(ctx, label, { from, operationId }) {
  const wire = ctx.sessions[label]?.wire;
  if (!wire) return [];
  return wire
    .select(({ direction, frame }) => direction === 'out' && frame.kind === 'write', from)
    .flatMap((entry) =>
      entry.frame.entries.flatMap((page) =>
        // A record's page is named by its operation id.
        fabricateFlagValues(page, RECORD_FLAG_KEY)
          .filter((record) => page?._id === operationId && record)
          // Foundry wraps a value it replaces wholesale as `{ __$OPERATOR$__, value }`.
          .map((record) => (Object.hasOwn(record, '__$OPERATOR$__') ? record.value : record))
          .map((record) => ({
            label,
            seq: entry.seq,
            revision: record.revision,
            state: record.state,
            subwrite: subwriteOf(record)?.phase ?? null,
            receipt: Boolean(subwriteOf(record)?.receipt),
          }))
      )
    );
}

/** The checks both variants of (d) share: C completed it, and it paid exactly once. */
function paidOnceFailures(ctx, { after, award, fromB, operationId, cWrites }) {
  const failures = [];
  const record = after.ledger.operations[operationId];
  if (!after.held) failures.push('the record did not settle with no claim left');
  if (record?.state !== 'completed') failures.push(`the record is ${record?.state ?? 'missing'}`);
  if (cWrites.every((write) => !(write.state === 'completed'))) {
    failures.push('C never completed the record');
  }
  if (award.markers.length !== 1) {
    failures.push(`the server holds ${award.markers.length} markers, not 1`);
  }
  const quantity = award.items.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
  if (award.items.length !== 1 || quantity !== 1) {
    failures.push(`the actor holds ${award.items.length} items with ${quantity} in all, not 1`);
  }
  const markerProblem = markerCountProblem(ctx.sessions.B.wire, { operationId, from: fromB });
  if (markerProblem) failures.push(markerProblem);
  if (!ledgerIsIdle(after.ledger)) failures.push('the claim or a processing request was left');
  return failures;
}

/** What the server and the wires show once C has settled the operation. */
async function settleUnderC(ctx, { actor, operationId, fromB, fromTabs, from }) {
  const after = await readUntil(ctx, (ledger) => {
    const state = ledger.operations[operationId]?.state;
    return !ledger.claim && state !== undefined && state !== 'accepted' && state !== 'pending';
  });
  const award = await step(
    ctx,
    'the server copy of the actor',
    readTheOutcome(ctx, { actor, operationId })
  );
  const aWrites = ['A1', 'A2'].flatMap((label) =>
    recordWrites(ctx, label, { from: from[label], operationId })
  );
  const cWrites = recordWrites(ctx, 'C', { from: 0, operationId });
  const failures = paidOnceFailures(ctx, { after, award, fromB, operationId, cWrites });
  const record = after.ledger.operations[operationId];
  const observations = {
    operationId,
    state: record?.state ?? null,
    effect: effectPhases(record),
    subwrite: subwriteOf(record),
    aWrites,
    cWrites,
    claimTraffic: claimTraffic(ctx, fromTabs),
  };
  return { failures, aWrites, observations, after };
}

/**
 * Whether tab 1's answer settled and agrees with the server: the status of A's own request, and
 * in (d) the revision and receipt of the one settlement A stored.
 */
export function answerFailures({
  tab1,
  after,
  aRequestId,
  aWrites,
  operationId,
  released,
  claimId = null,
}) {
  if (!tab1?.settled) return ["A1's submission never answered"];
  const failures = [];
  const answer = tab1.answer ?? {};
  const status = after.ledger.requests[aRequestId]?.status ?? 'missing';
  const wanted = released ? 'reconciled' : 'settled';
  if (status !== wanted) failures.push(`A's request is ${status} on the server, not ${wanted}`);
  if (answer.operationId !== operationId) failures.push('A1 answered for another operation');
  if (released) {
    // The release's own record, kept in the ledger whatever A wrote after it.
    const recorded = (after.ledger.reconciliations ?? []).some(
      (entry) =>
        entry.claimId === claimId &&
        entry.requestId === aRequestId &&
        entry.disposition === 'reconciled'
    );
    if (!recorded) failures.push("the ledger holds no record of C's release of A's claim");
    if (answer.reason !== 'recovery-required') {
      failures.push(`A1 answered ${answer.reason ?? 'no reason'}, not recovery-required`);
    }
    return failures;
  }
  if (answer.outcome !== 'operationAccepted' || answer.reason !== null) {
    failures.push(`A1 answered ${answer.outcome} ${answer.reason ?? ''}`.trim());
  }
  const told = answer.operation?.effects?.[0]?.subwrites?.[0]?.receipt ?? null;
  const stored = subwriteOf(after.ledger.operations[operationId])?.receipt ?? null;
  if (
    answer.operation?.revision !== aWrites[0]?.revision ||
    JSON.stringify(told) !== JSON.stringify(stored)
  ) {
    failures.push("A1's answer is not the settlement A stored and the server holds");
  }
  return failures;
}

/** (d): A's effect write lands after C was elected; A records it, and C completes the record. */
async function lateWriteAfterHandover(ctx) {
  const { actor, operationId, plan, fromB } = await begin(ctx, 'Late write');
  const fromTabs = { A1: ctx.sessions.A1.wire.cursor(), A2: ctx.sessions.A2.wire.cursor() };
  const held = await holdThroughHandover(ctx, { operationId, plan });
  const { ack, from } = await letThrough(ctx, held.hold);
  const fromA = { A1: from, A2: fromTabs.A2 };
  const settled = await settleUnderC(ctx, { actor, operationId, fromB, fromTabs, from: fromA });
  const failures = [...settled.failures];
  if (ack.frame.error)
    failures.push(`the server refused the late write: ${ack.frame.errorMessage}`);
  const settlements = settled.aWrites.filter(
    (write) => write.subwrite === 'applied' && write.receipt
  );
  if (settled.aWrites.length !== 1 || settlements.length !== 1) {
    failures.push(
      `A stored ${settled.aWrites.length} record writes after its write landed, not its one settlement`
    );
  }
  if (settled.aWrites.some((write) => write.state === 'completed'))
    failures.push('A completed the record');
  const aDeleted = settled.observations.claimTraffic.some(
    (write) => write.label === 'A1' && write.action === 'delete' && write.refused === null
  );
  if (!aDeleted) failures.push('A1 never deleted its claim');
  const tab1 = await step(ctx, "tab 1's answer", untilSettled(ctx, operationId));
  failures.push(
    ...answerFailures({
      tab1,
      after: settled.after,
      aRequestId: held.aRequestId,
      aWrites: settled.aWrites,
      operationId,
    })
  );
  const witness =
    held.electedWhileHeld && !ack.frame.error
      ? { heldFrame: held.hold.entry.seq, ack: ack.seq, electedWhileHeld: SESSION_USERS.C.id }
      : null;
  return {
    failures,
    witness,
    observations: { ...settled.observations, tab1, aRequestId: held.aRequestId },
  };
}

export const lateWriteAfterHandoverScenario = Object.freeze({
  id: 'ops.late-write-after-handover',
  run: lateWriteAfterHandover,
});

/**
 * (d), released: C releases A's claim while A's effect write is still held, and C's own claim
 * waits until A has answered, so C's probe reads the server after the write landed.
 */
async function lateWriteAfterRelease(ctx) {
  const { actor, operationId, plan, fromB } = await begin(ctx, 'Late write, released');
  const fromTabs = { A1: ctx.sessions.A1.wire.cursor(), A2: ctx.sessions.A2.wire.cursor() };
  const held = await holdThroughHandover(ctx, { operationId, plan });
  const { C } = ctx.sessions;
  const claimId = (await ctx.readLedger()).claim?.claimId ?? null;
  // A direct facade call, on purpose: Core's screens offer the release only for a claim retained
  // with recovery required, so only such a call can release a live claim under a write in flight.
  const cClaim = C.wire.hold('out', (entry) => isClaimCreate(entry.frame));
  const released = await step(
    ctx,
    'the release from C',
    C.page.evaluate(
      (id) =>
        game.fabricate.reconcileJournalRunAuthority({ claimId: id, disposition: 'reconciled' }),
      claimId
    ),
    { kind: 'product' }
  );
  if (released?.success !== true) {
    cClaim.cancel();
    cClaim.release();
    throw new CannotCheck(
      `C could not release A's claim while it was live: ${JSON.stringify(released)}`
    );
  }
  const { ack, from } = await letThrough(ctx, held.hold);
  const tab1 = await step(ctx, "tab 1's answer", untilSettled(ctx, operationId));
  cClaim.cancel();
  cClaim.release();
  const fromA = { A1: from, A2: fromTabs.A2 };
  const settled = await settleUnderC(ctx, { actor, operationId, fromB, fromTabs, from: fromA });
  const failures = [...settled.failures];
  if (ack.frame.error)
    failures.push(`the server refused the late write: ${ack.frame.errorMessage}`);
  if (settled.aWrites.length > 0) {
    failures.push(
      `A stored ${settled.aWrites.length} record writes after its claim page was released`
    );
  }
  failures.push(
    ...answerFailures({
      tab1,
      after: settled.after,
      aRequestId: held.aRequestId,
      aWrites: settled.aWrites,
      operationId,
      released: true,
      claimId,
    })
  );
  const witness =
    held.electedWhileHeld && released.success === true && !ack.frame.error
      ? { heldFrame: held.hold.entry.seq, releasedBeforeWrite: claimId, ack: ack.seq }
      : null;
  const observations = {
    ...settled.observations,
    release: released,
    tab1,
    aRequestId: held.aRequestId,
  };
  return { failures, witness, observations };
}

/** Wait for tab 1's held submission to settle; a tab that never answers is an infrastructure stop. */
async function untilSettled(ctx, operationId) {
  const deadline = Date.now() + WIRE_TIMEOUT_MS;
  for (;;) {
    const state = await ctx.submissionState('A1', operationId);
    if (state?.settled) return state;
    if (Date.now() > deadline) return state;
    await sleep(POLL_MS);
  }
}

export const lateWriteAfterReleaseScenario = Object.freeze({
  id: 'ops.late-write-after-release',
  run: lateWriteAfterRelease,
});
