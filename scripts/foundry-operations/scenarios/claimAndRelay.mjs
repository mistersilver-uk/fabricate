/**
 * Claim and relay scenarios: two browsers of one elected GM racing for the one claim page.
 */

import { COMPANION_OPERATION_SOCKET_KIND } from '../../../src/systems/companionOperationAuthority.js';
import { SESSION_USERS } from '../../lib/foundrySessions.js';
import {
  BarrierTimeout,
  CLAIM_PAGE_ID,
  isClaimCreate,
  withDeadline,
} from '../../lib/foundryWireGate.js';
import { awardProblems, ledgerIsIdle, markerCountProblem, serverAward } from '../serverReads.mjs';

const WIRE_TIMEOUT_MS = 60_000;
const NOTICE_TIMEOUT_MS = 15_000;

const ackOf = (hold) => (entry) => entry.frame.kind === 'ack' && entry.request === hold.entry;
/** The refusal the race must end in: the claim page's fixed id already exists. */
export const isDuplicateClaimRefusal = (ack) =>
  ack?.frame.kind === 'ack' &&
  ack.frame.error &&
  /already exists/i.test(ack.frame.errorMessage ?? '') &&
  (ack.frame.errorMessage ?? '').includes(CLAIM_PAGE_ID);

/** Wait for both claim creates; a tab that never sent one is named, with the step it was in. */
async function bothCaptured(holds, first) {
  try {
    await withDeadline(
      Promise.all(Object.values(holds).map((hold) => hold.captured)),
      WIRE_TIMEOUT_MS,
      { what: 'both claim creates' }
    );
  } catch (error) {
    if (!(error instanceof BarrierTimeout)) throw error;
    const missing = Object.keys(holds).filter((label) => holds[label].state === 'waiting');
    throw new BarrierTimeout(
      `${missing.join(' and ')} to send its claim create, in the ${first}-first race before either was released`,
      'infrastructure'
    );
  }
}

const isClaimNotice = (label) => (error) =>
  error.label === label && error.text.includes(CLAIM_PAGE_ID);

/** Hold both tabs' claim creates, then let `first` win before `second` reaches the server. */
async function raceForTheClaim(ctx, { first, second, operationId, plan }) {
  const { sessions } = ctx;
  const holds = {
    [first]: sessions[first].wire.hold('out', (entry) => isClaimCreate(entry.frame)),
    [second]: sessions[second].wire.hold('out', (entry) => isClaimCreate(entry.frame)),
  };
  const submissions = [first, second].map((label) => ({
    label,
    promise: ctx.submit(label, { operationId, plan }),
  }));
  await bothCaptured(holds, first);
  return { submissions, ...(await releaseInOrder(ctx, { holds, first, second })) };
}

/** With both claim creates held, let `first`'s reach the server, then `second`'s. */
async function releaseInOrder(ctx, { holds, first, second }) {
  const { sessions } = ctx;
  // The winner's next write waits too, so its claim is still on the server when the loser arrives.
  const winnerNext = sessions[first].wire.hold('out', (entry) => entry.frame.kind === 'write');
  holds[first].release();
  const firstAck = await sessions[first].wire.waitFor(ackOf(holds[first]), {
    timeoutMs: WIRE_TIMEOUT_MS,
    what: `the server's answer to ${first}'s claim create`,
  });
  holds[second].release();
  const secondAck = await sessions[second].wire.waitFor(ackOf(holds[second]), {
    timeoutMs: WIRE_TIMEOUT_MS,
    what: `the server's answer to ${second}'s claim create`,
  });
  winnerNext.cancel();
  winnerNext.release();
  return { firstAck, secondAck };
}

/** One order of the race, with its own operation and actor; answers failures and witness. */
async function oneOrder(ctx, first) {
  const second = first === 'A1' ? 'A2' : 'A1';
  const actor = await ctx.createActor(`Two tabs, ${first} first`);
  const operationId = ctx.freshId();
  const plan = ctx.awardPlan({ actorId: actor.id, effectId: 'award' });
  const fromB = ctx.sessions.B.wire.cursor();
  const fromConsole = ctx.consoleCursor();
  const fromA = { A1: ctx.sessions.A1.wire.cursor(), A2: ctx.sessions.A2.wire.cursor() };

  const race = await raceForTheClaim(ctx, { first, second, operationId, plan });
  await ctx
    .waitForConsoleError(isClaimNotice(second), { from: fromConsole, timeoutMs: NOTICE_TIMEOUT_MS })
    .catch(() => null);
  const window = await ctx.closeWindow({ submissions: race.submissions, claimWasLive: false });
  const ledger = await ctx.readLedger();
  const award = await serverAward(ctx.sessions.B, { actorId: actor.id, operationId });

  const failures = [...awardProblems(award)];
  if (race.firstAck.frame.error) failures.push(`the server refused ${first}'s claim create`);
  const refused = ['A1', 'A2'].flatMap((label) =>
    ctx.sessions[label].wire.select(
      (entry) =>
        entry.frame.kind === 'ack' &&
        entry.frame.error &&
        isClaimCreate(entry.request?.frame ?? {}),
      fromA[label]
    )
  );
  if (refused.length !== 1) failures.push(`${refused.length} claim creates were refused, not 1`);
  if (!isDuplicateClaimRefusal(race.secondAck)) {
    const { error, errorMessage } = race.secondAck.frame;
    const text = error ? (errorMessage ?? 'a refusal with no message') : 'no refusal';
    failures.push(`${second}'s claim create was not refused as an existing id: ${text}`);
  }
  const naming = Object.entries(ledger.operations).filter(
    ([id, stored]) => id === operationId || stored?.operationId === operationId
  );
  if (naming.length !== 1) failures.push(`${naming.length} records name the operation, not 1`);
  const record = ledger.operations[operationId];
  if (record?.state !== 'completed') failures.push(`the record is ${record?.state ?? 'missing'}`);
  const markerProblem = markerCountProblem(ctx.sessions.B.wire, { operationId, from: fromB });
  if (markerProblem) failures.push(markerProblem);
  const notices = ctx.consoleErrorsSince(fromConsole).filter((e) => e.text.includes(CLAIM_PAGE_ID));
  if (notices.length !== 1 || notices[0].label !== second) {
    failures.push(`${notices.length} claim notices were shown, not 1 on ${second}`);
  }
  if (window.hung.length > 0) failures.push(`${window.hung.join(', ')} never answered`);
  if (!ledgerIsIdle(ledger)) failures.push('the claim or a processing request was left');

  const witness = isDuplicateClaimRefusal(race.secondAck)
    ? {
        first,
        refusedOn: second,
        refusedFrame: race.secondAck.seq,
        refusal: race.secondAck.frame.errorMessage.slice(0, 200),
      }
    : null;
  const observed = {
    first,
    operationId,
    answers: window.settled.map(({ label, answer }) => ({
      label,
      outcome: answer?.outcome ?? null,
    })),
    passes: window.passes,
  };
  // The losing tab's one notice, and only inside this order's own window.
  const declared = {
    label: second,
    includes: CLAIM_PAGE_ID,
    from: fromConsole,
    to: ctx.consoleCursor(),
  };
  return { failures: failures.map((f) => `${first} first: ${f}`), witness, observed, declared };
}

export const twoTabsOneClaim = Object.freeze({
  id: 'ops.two-tabs-one-claim',
  async run(ctx) {
    const orders = [];
    for (const first of ['A1', 'A2']) orders.push(await oneOrder(ctx, first));
    return {
      failures: orders.flatMap((order) => order.failures),
      witness: orders.every((order) => order.witness) ? orders.map((order) => order.witness) : null,
      observations: orders.map((order) => order.observed),
      declaredErrors: orders.map((order) => order.declared),
    };
  },
});

const REQUEST = COMPANION_OPERATION_SOCKET_KIND.REQUEST;
const REPLY = COMPANION_OPERATION_SOCKET_KIND.REPLY;
const RELAY_LABELS = ['A1', 'A2'];
const requestFor = (operationId) => (entry) =>
  entry.direction === 'in' &&
  entry.frame.kind === 'module' &&
  entry.frame.messageKind === REQUEST &&
  entry.frame.payload?.operationId === operationId;
const isReplyOut = (entry) =>
  entry.direction === 'out' && entry.frame.kind === 'module' && entry.frame.messageKind === REPLY;

/** Hold the relayed request on both of A's sockets, then each tab's claim create, and race them. */
async function relayedRace(ctx, { operationId, plan }) {
  const { sessions } = ctx;
  const copies = {};
  const claims = {};
  for (const label of RELAY_LABELS) {
    copies[label] = sessions[label].wire.hold('in', requestFor(operationId));
    claims[label] = sessions[label].wire.hold('out', (entry) => isClaimCreate(entry.frame));
  }
  const submission = { label: 'B', promise: ctx.submit('B', { operationId, plan }) };
  await withDeadline(
    Promise.all(RELAY_LABELS.map((label) => copies[label].captured)),
    WIRE_TIMEOUT_MS,
    { what: "B's relayed request on both of A's sockets" }
  );
  const captured = RELAY_LABELS.map((label) => ({ label, seq: copies[label].entry?.seq ?? null }));
  for (const label of RELAY_LABELS) copies[label].release();
  await bothCaptured(claims, 'A1');
  const race = await releaseInOrder(ctx, { holds: claims, first: 'A1', second: 'A2' });
  return { submission, captured, ...race };
}

function relayedFailures({ race, ledger, operationId, answer, markerProblem, notices, window }) {
  const failures = [];
  if (race.firstAck.frame.error) failures.push("the server refused A1's claim create");
  if (!isDuplicateClaimRefusal(race.secondAck)) {
    const { error, errorMessage } = race.secondAck.frame;
    const text = error ? (errorMessage ?? 'a refusal with no message') : 'no refusal';
    failures.push(`A2's claim create was not refused as an existing id: ${text}`);
  }
  const naming = Object.entries(ledger.operations).filter(
    ([id, stored]) => id === operationId || stored?.operationId === operationId
  );
  if (naming.length !== 1) failures.push(`${naming.length} records name the operation, not 1`);
  const record = ledger.operations[operationId];
  if (record?.state !== 'completed') failures.push(`the record is ${record?.state ?? 'missing'}`);
  if (markerProblem) failures.push(markerProblem);
  const told = answer?.operation?.state ?? null;
  if (told !== record?.state || answer?.operationId !== operationId) {
    failures.push(
      `B was told ${told ?? 'nothing'}, the server holds ${record?.state ?? 'nothing'}`
    );
  }
  if (notices.length !== 1 || notices[0].label !== 'A2') {
    failures.push(`${notices.length} claim notices were shown, not 1 on A2`);
  }
  if (window.hung.length > 0) failures.push(`${window.hung.join(', ')} never answered`);
  if (!ledgerIsIdle(ledger)) failures.push('the claim or a processing request was left');
  return failures;
}

/** B relays one submission; both of A's tabs receive it and only A1 may run it. */
async function relayedOnce(ctx) {
  const actor = await ctx.createActor('Relayed from B');
  const operationId = ctx.freshId();
  const plan = ctx.awardPlan({ actorId: actor.id, effectId: 'award' });
  const fromB = ctx.sessions.B.wire.cursor();
  const fromConsole = ctx.consoleCursor();
  const race = await relayedRace(ctx, { operationId, plan });
  await ctx
    .waitForConsoleError(isClaimNotice('A2'), { from: fromConsole, timeoutMs: NOTICE_TIMEOUT_MS })
    .catch(() => null);
  const window = await ctx.closeWindow({ submissions: [race.submission], claimWasLive: false });
  const ledger = await ctx.readLedger();
  const award = await serverAward(ctx.sessions.B, { actorId: actor.id, operationId });
  const answer = window.settled.find((entry) => entry.label === 'B')?.answer ?? null;
  const failures = relayedFailures({
    race,
    ledger,
    operationId,
    answer,
    markerProblem: markerCountProblem(ctx.sessions.B.wire, { operationId, from: fromB }),
    notices: ctx.consoleErrorsSince(fromConsole).filter((e) => e.text.includes(CLAIM_PAGE_ID)),
    window,
  });
  failures.push(...awardProblems(award));
  const witness = isDuplicateClaimRefusal(race.secondAck) ? race.captured : null;
  const observed = {
    operationId,
    reason: answer?.reason ?? null,
    state: answer?.operation?.state ?? null,
    outcome: answer?.outcome ?? null,
  };
  // A2's one notice, and only inside the relayed phase: the forged phase may show none.
  const declared = {
    label: 'A2',
    includes: CLAIM_PAGE_ID,
    from: fromConsole,
    to: ctx.consoleCursor(),
  };
  return { failures, witness, observed, declared };
}

/** Emit from the Player's page a request whose payload names `gm` as its sender. */
function emitForged(player, { gm, operationId, plan }) {
  const forged = `forged${operationId}`;
  const request = {
    kind: REQUEST,
    operationId,
    plan,
    senderId: gm,
    requestId: forged,
    sessionId: forged,
  };
  return player.page.evaluate(
    ({ message, to }) => game.socket.emit('module.fabricate', message, { recipients: [to] }),
    { message: request, to: gm }
  );
}

/** A Player sends a request whose payload names A as its sender; A's tabs must refuse it. */
async function forgedSender(ctx) {
  const { sessions } = ctx;
  const player = await ctx.join('P');
  const actor = await ctx.createActor('Forged sender');
  const operationId = ctx.freshId();
  const plan = ctx.awardPlan({ actorId: actor.id, effectId: 'award' });
  const from = Object.fromEntries(
    RELAY_LABELS.map((label) => [label, sessions[label].wire.cursor()])
  );
  const gm = sessions.A1.userId;
  await emitForged(player, { gm, operationId, plan });
  const arrivals = await Promise.all(
    RELAY_LABELS.map((label) =>
      sessions[label].wire.waitFor(requestFor(operationId), {
        from: from[label],
        timeoutMs: WIRE_TIMEOUT_MS,
        what: `the forged request on ${label}`,
      })
    )
  );
  // Each tab answers the request or keeps silent; a server round trip after that settles it.
  await Promise.all(
    RELAY_LABELS.map((label) =>
      sessions[label].wire
        .waitFor(isReplyOut, { from: from[label], timeoutMs: NOTICE_TIMEOUT_MS, what: 'a reply' })
        .catch(() => null)
    )
  );
  for (const label of RELAY_LABELS) await roundTrip(sessions[label]);
  const ledger = await ctx.readLedger();
  const failures = [];
  if (ledger.operations[operationId]) failures.push('a record was made for the forged request');
  const requests = Object.values(ledger.requests).filter((r) => r?.operationId === operationId);
  if (requests.length > 0) failures.push(`the ledger holds ${requests.length} forged requests`);
  const stamped = arrivals.every(
    (entry) => entry.frame.senderId === SESSION_USERS.P.id && entry.frame.payload.senderId === gm
  );
  const witness = stamped
    ? arrivals.map((entry) => ({ seq: entry.seq, stampedSender: entry.frame.senderId }))
    : null;
  return { failures, witness, observed: { operationId, requests: requests.length } };
}

/** One server round trip on `session`'s socket, so every frame it received before is handled. */
function roundTrip(session) {
  return session.page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = { type: 'User', action: 'get', operation: { query: { _id: game.userId } } };
        game.socket.emit('modifyDocument', request, () => resolve(true));
      })
  );
}

export const relayTwoGms = Object.freeze({
  id: 'ops.relay-two-gms',
  async run(ctx) {
    const relayed = await relayedOnce(ctx);
    const forged = await forgedSender(ctx);
    const both = relayed.witness && forged.witness;
    return {
      failures: [
        ...relayed.failures.map((failure) => `relayed: ${failure}`),
        ...forged.failures.map((failure) => `forged: ${failure}`),
      ],
      witness: both ? { relayed: relayed.witness, forged: forged.witness } : null,
      observations: { relayed: relayed.observed, forged: forged.observed },
      declaredErrors: [relayed.declared],
    };
  },
});
