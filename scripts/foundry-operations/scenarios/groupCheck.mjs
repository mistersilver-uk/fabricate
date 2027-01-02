/**
 * A crafting group check across clients: two Players roll for their own characters, the elected
 * GM changes while a check is open, and a cancelled check returns what it took.
 */

import { SESSION_USERS, waitForActiveGm } from '../../lib/foundrySessions.js';
import { CLAIM_PAGE_ID, isClaimCreate } from '../../lib/foundryWireGate.js';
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

/** The two tabs of the elected GM, which both claim every command. */
const GM_TABS = ['A1', 'A2'];

/** The claims the server refused to `label`'s tab since `from`: each shows that tab one notice. */
function refusedClaims(ctx, label, from) {
  return ctx.sessions[label].wire.select(
    ({ frame, request }) =>
      frame.kind === 'ack' && frame.error && isClaimCreate(request?.frame ?? {}),
    from
  ).length;
}

/** P's final roll on `host`, which must craft the blade numbered `made` from the ore left. */
async function finishCheck(ctx, { forge, host, contributions, made, failures }) {
  const roll = { ...host, actorId: forge.smith.id, contributionKey: 'final' };
  const rolled = await groupCall(ctx, 'P', 'final roll', 'contribute', roll);
  expect(failures, rolled?.detail?.finished === true, 'the final roll did not finish', rolled);
  const after = await readSmith(ctx, { forge, runId: host.runId });
  const ore = ORE - made * ORE_PER_BLADE;
  expect(failures, after.blades === made, `the smith should hold ${made} blades`, after);
  expect(
    failures,
    after.oreStacks.join(',') === String(ore),
    `one stack of ${ore} ore was due`,
    after
  );
  const closed =
    after.archived?.checkStatus === 'finished' && after.archived.contributions === contributions;
  expect(failures, closed && !after.active, 'the archived check', after);
  return after;
}

/** The first check: both Players help at once, and Q may not act for P's character. */
async function playersTogether(ctx, forge, failures) {
  const host = await openCheck(ctx, { forge, asked: [forge.bo, forge.ana], failures });
  if (!host) return null;
  const helped = await Promise.all([
    help(ctx, 'P', host, forge.bo),
    help(ctx, 'Q', host, forge.ana),
  ]);
  for (const reply of helped) expect(failures, reply?.success === true, 'a help roll', reply);
  const forSmith = { ...host, actorId: forge.smith.id };
  for (const action of ['contribute', 'finish', 'cancel']) {
    const fields = { ...forSmith, ...(action === 'contribute' && { contributionKey: 'final' }) };
    const refused = await groupCall(ctx, 'Q', `${action} for P's character`, action, fields);
    expect(failures, refused?.success === false, `Q's ${action} was taken`, refused);
  }
  return finishCheck(ctx, { forge, host, contributions: 3, made: 1, failures });
}

/** The second check: opened through A, then helped and finished through C once C is elected. */
async function acrossGms(ctx, forge, failures) {
  const host = await openCheck(ctx, { forge, asked: [forge.ana], failures });
  if (!host) return null;
  await step(ctx, 'C joins', ctx.join('C'));
  const pages = ['A1', 'A2', 'B', 'C', 'P', 'Q'].map((label) => ctx.sessions[label]);
  await step(ctx, 'C elected', waitForActiveGm(pages, SESSION_USERS.C.id));
  const from = ctx.sessions.C.wire.cursor();
  const helped = await help(ctx, 'Q', host, forge.ana);
  expect(failures, helped?.success === true, "Q's help through C", helped);
  const after = await finishCheck(ctx, { forge, host, contributions: 2, made: 2, failures });
  const claims = ctx.sessions.C.wire.select(({ frame }) => isClaimCreate(frame), from).length;
  expect(failures, claims > 0, 'C claimed no command', claims);
  return claims > 0 ? { ...after, claimsByC: claims } : null;
}

/** The third check: opened and cancelled by P, its ore back on the stack it came from. */
async function cancelledCheck(ctx, forge, failures) {
  const host = await openCheck(ctx, { forge, asked: [forge.ana], failures });
  if (!host) return null;
  const left = ORE - 2 * ORE_PER_BLADE;
  const taken = await readSmith(ctx, { forge, runId: host.runId });
  const held = taken.oreStacks.join(',') === String(left - ORE_PER_BLADE) && taken.active;
  expect(failures, held, 'the open did not set the ore aside', taken);
  const cancelled = await groupCall(ctx, 'P', 'cancel', 'cancel', {
    actorId: forge.smith.id,
    runId: host.runId,
  });
  const returned = cancelled?.cancelled === true && cancelled.refunded === true;
  expect(failures, returned, 'the cancel', cancelled);
  const after = await readSmith(ctx, { forge, runId: host.runId });
  expect(
    failures,
    after.oreStacks.join(',') === String(left),
    `one stack of ${left} was due`,
    after
  );
  const closed = after.archived?.checkStatus === 'cancelled' && !after.active;
  expect(failures, closed && after.blades === 2, 'the cancelled check', after);
  return after;
}

export const groupCheckScenario = Object.freeze({
  id: 'ops.group-check-open-finish-cancel',
  async run(ctx) {
    const failures = [];
    await step(ctx, 'P joins', ctx.join('P'));
    await step(ctx, 'Q joins', ctx.join('Q'));
    const owners = { playerP: SESSION_USERS.P.id, playerQ: SESSION_USERS.Q.id };
    const forge = await step(ctx, 'the forge', seedForge(ctx.sessions.A1.page, owners));
    const from = GM_TABS.map((label) => ctx.sessions[label].wire.cursor());
    const together = await playersTogether(ctx, forge, failures);
    const handedOver = await acrossGms(ctx, forge, failures);
    const cancelled = await cancelledCheck(ctx, forge, failures);
    const ledger = await step(ctx, 'the server ledger', ctx.readLedger());
    expect(failures, ledgerIsIdle(ledger), 'the claim or a request was left', ledger.claim);
    return {
      failures,
      witness: together && handedOver && cancelled ? { together, handedOver, cancelled } : null,
      observations: [],
      declaredErrors: GM_TABS.map((label, tab) => ({
        label,
        includes: CLAIM_PAGE_ID,
        max: refusedClaims(ctx, label, from[tab]),
      })),
    };
  },
});
