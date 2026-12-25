/**
 * Claim and relay scenarios: two browsers of one elected GM racing for the one claim page.
 */

import {
  BarrierTimeout,
  CLAIM_PAGE_ID,
  isClaimCreate,
  withDeadline,
} from '../../lib/foundryWireGate.js';
import { ledgerIsIdle, markerCountProblem } from '../serverReads.mjs';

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
  return { submissions, firstAck, secondAck };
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

  const failures = [];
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
    const text = race.secondAck.frame.errorMessage ?? 'no refusal';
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
  return { failures: failures.map((f) => `${first} first: ${f}`), witness, observed };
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
      declaredErrors: [{ includes: CLAIM_PAGE_ID }],
    };
  },
});
