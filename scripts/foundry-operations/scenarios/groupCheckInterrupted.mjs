/**
 * Interrupted group checks: the elected GM's tabs close around the craft that the final roll
 * starts, and the GM left finishes the check or cancels it from what the server holds.
 */

import { SESSION_USERS, waitForActiveGm } from '../../lib/foundrySessions.js';
import { CLAIM_PAGE_ID, withDeadline } from '../../lib/foundryWireGate.js';
import { ledgerIsIdle } from '../serverReads.mjs';

import {
  expect,
  groupCall,
  help,
  openCheck,
  ORE,
  ORE_PER_BLADE,
  readSmith,
  seedForge,
} from './groupForge.mjs';
import { step } from './steps.mjs';

const WIRE_TIMEOUT_MS = 60_000;
const GM_TABS = ['A1', 'A2'];

const writesTo = (entry, documentType, action) =>
  entry.direction === 'out' &&
  entry.frame.kind === 'write' &&
  entry.frame.documentType === documentType &&
  entry.frame.action === action;

/** The craft's first write of the run: the write of it after the one that saves the final roll. */
function craftBegins(smith) {
  let writes = 0;
  return (entry) => {
    if (!writesTo(entry, 'Actor', 'update')) return false;
    if (!entry.frame.ids.includes(smith.id)) return false;
    writes += 1;
    return writes === 2;
  };
}

/** The craft's write of the blade. */
const bladeIsMade = (smith) => (entry) =>
  writesTo(entry, 'Item', 'create') && entry.frame.parentUuid === smith.uuid;

/**
 * P's final roll, with the first frame `matching` picks on either of A's tabs held, and both tabs
 * then closed, so the frame never leaves. Answers the held frame.
 */
async function rollAndLoseTheGm(ctx, { forge, host, matching }) {
  const holds = GM_TABS.map((label) => ctx.sessions[label].wire.hold('out', matching(forge.smith)));
  const roll = { ...host, actorId: forge.smith.id, contributionKey: 'final' };
  // The GM that answers this call is gone, so how it ends is not judged.
  const rolled = groupCall(ctx, 'P', 'final roll', 'contribute', roll).catch((error) => error);
  const caught = Promise.race(holds.map((hold) => hold.captured.then(() => hold)));
  const held = await withDeadline(caught, WIRE_TIMEOUT_MS, { what: 'the held write' });
  const frame = held.state === 'held' ? held.entry.frame : null;
  for (const label of ['A2', 'A1']) await ctx.sessions[label].page.close();
  return { frame, rolled };
}

/** Wait for B to be elected, then release the claim A left. */
async function handToB(ctx) {
  const { B } = ctx.sessions;
  await step(ctx, 'B elected', waitForActiveGm([B, ctx.sessions.P], SESSION_USERS.B.id));
  const { claim } = await step(ctx, 'the ledger A left', ctx.readLedger());
  return step(
    ctx,
    'the release from B',
    B.page.evaluate(
      (claimId) =>
        game.fabricate.reconcileJournalRunAuthority({ claimId, disposition: 'reconciled' }),
      claim?.claimId ?? null
    ),
    { kind: 'product' }
  );
}

/** An interrupted final roll up to B's release: `{ forge, host, frame, rolled, left }`. */
async function interrupted(ctx, matching, failures) {
  await step(ctx, 'P joins', ctx.join('P'));
  await step(ctx, 'Q joins', ctx.join('Q'));
  const owners = { playerP: SESSION_USERS.P.id, playerQ: SESSION_USERS.Q.id };
  const forge = await step(ctx, 'the forge', seedForge(ctx.sessions.A1.page, owners));
  const host = await openCheck(ctx, { forge, asked: [forge.ana], failures });
  if (!host) return null;
  const helped = await help(ctx, 'Q', host, forge.ana);
  expect(failures, helped?.success === true, "Q's help", helped);
  const lost = await rollAndLoseTheGm(ctx, { forge, host, matching });
  const released = await handToB(ctx);
  expect(failures, released?.success === true, "B's release", released);
  const left = await readSmith(ctx, { forge, runId: host.runId });
  expect(failures, left.active && left.blades === 0, 'the interrupted run', left);
  return { forge, host, ...lost, left };
}

/** The scenario's answer, once P's lost call has ended and the ledger is read. */
async function answer(ctx, { failures, witness, rolled }) {
  await step(ctx, "the end of P's lost call", rolled);
  const ledger = await step(ctx, 'the server ledger', ctx.readLedger());
  expect(failures, ledgerIsIdle(ledger), 'the claim or a request was left', ledger.claim);
  return {
    failures,
    witness,
    observations: [],
    declaredErrors: [{ label: GM_TABS, includes: CLAIM_PAGE_ID, max: 3 }],
  };
}

const ORE_LEFT = ORE - ORE_PER_BLADE;
const closedAs = (after, status) => !after.active && after.archived?.checkStatus === status;

export const groupFinishInterruptedScenario = Object.freeze({
  id: 'ops.group-finish-interrupted',
  async run(ctx) {
    const failures = [];
    const lost = await interrupted(ctx, craftBegins, failures);
    if (!lost) return { failures, witness: null, observations: [], declaredErrors: [] };
    const { forge, host, frame, rolled, left } = lost;
    const call = { actorId: forge.smith.id, runId: host.runId };
    const finished = await groupCall(ctx, 'P', 'finish', 'finish', call);
    expect(failures, finished?.detail?.finished === true, 'the finish', finished);
    const after = await readSmith(ctx, { forge, runId: host.runId });
    const made = after.blades === 1 && after.oreStacks.join(',') === String(ORE_LEFT);
    expect(failures, made, 'one blade was due', after);
    const kept = closedAs(after, 'finished') && after.archived.contributions === 2;
    expect(failures, kept, 'the archived check', after);
    return answer(ctx, { failures, witness: frame && { frame: frame.ids, left, after }, rolled });
  },
});

export const groupCraftCutOffScenario = Object.freeze({
  id: 'ops.group-craft-cut-off',
  async run(ctx) {
    const failures = [];
    const lost = await interrupted(ctx, bladeIsMade, failures);
    if (!lost) return { failures, witness: null, observations: [], declaredErrors: [] };
    const { forge, host, frame, rolled, left } = lost;
    const call = { actorId: forge.smith.id, runId: host.runId };
    const finished = await groupCall(ctx, 'P', 'finish', 'finish', call);
    expect(failures, finished?.reason === 'check-recovering', "P's finish", finished);
    const refused = await groupCall(ctx, 'P', 'cancel', 'cancel', call);
    expect(failures, refused?.reason === 'check-recovering', "P's cancel", refused);
    const cancelled = await groupCall(ctx, 'B', 'cancel', 'cancel', call);
    const forfeited =
      cancelled?.cancelled === true &&
      cancelled.refunded === false &&
      cancelled.detail?.uncertain === true;
    expect(failures, forfeited, "B's cancel", cancelled);
    const after = await readSmith(ctx, { forge, runId: host.runId });
    const spent = after.blades === 0 && after.oreStacks.join(',') === String(ORE_LEFT);
    expect(failures, spent, 'the ore stays spent', after);
    const moved =
      after.archived?.journal === 'groupCancel' && after.archived.recovered === 'manual';
    expect(failures, closedAs(after, 'cancelled') && moved, 'the archived check', after);
    return answer(ctx, {
      failures,
      witness: frame && { type: frame.documentType, left, after },
      rolled,
    });
  },
});
