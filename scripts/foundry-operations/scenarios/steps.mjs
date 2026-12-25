/**
 * The steps the fault scenarios share: named steps with their own deadline, a fresh actor and
 * operation, and the server's view of the outcome.
 */

import { withDeadline } from '../../lib/foundryWireGate.js';
import { serverAward } from '../serverReads.mjs';

export const STEP_TIMEOUT_MS = 90_000;

/** Await `promise` as a named step with its own deadline, logging how long it took. */
export async function step(
  ctx,
  what,
  promise,
  { ms = STEP_TIMEOUT_MS, kind = 'infrastructure' } = {}
) {
  const started = Date.now();
  ctx.log(`  ${what}...\n`);
  const value = await withDeadline(promise, ms, { what, kind });
  ctx.log(`  ${what}: ${Date.now() - started} ms\n`);
  return value;
}

/** What the server shows once the release has run: the ledger and the markers on the actor. */
export async function readTheOutcome(ctx, { actor, operationId }) {
  const settled = await step(ctx, 'the server read after the release', ctx.readLedger());
  const award = await step(
    ctx,
    'the server copy of the actor',
    serverAward(ctx.sessions.B, { actorId: actor.id, operationId })
  );
  return { settled, markers: award.markers, items: award.items };
}

export const effectPhases = (record) =>
  record?.effectStates?.map(({ effectId, phase }) => ({ effectId, phase })) ?? null;

/** A fresh actor, operation id and award plan, and B's wire cursor before any of it is sent. */
export async function begin(ctx, name) {
  const actor = await step(ctx, 'the actor', ctx.createActor(name));
  const operationId = ctx.freshId();
  const plan = ctx.awardPlan({ actorId: actor.id, effectId: 'award' });
  return { actor, operationId, plan, fromB: ctx.sessions.B.wire.cursor() };
}
