/**
 * Consumer handler scenarios: a consumer effect submitted while its handler is missing waits with
 * nothing written, and runs once when the fixture module registers the handler after a reload,
 * either in its own `ready` hook or once Fabricate announces `fabricate.ready`.
 */

import { waitForGameReady } from '../../lib/foundrySessions.js';

import { STEP_TIMEOUT_MS, effectPhases, step } from './steps.mjs';

const FIXTURE_ID = 'fabricate-operations-fixture';
const HANDLER = Object.freeze({ module: FIXTURE_ID, handler: 'markActor', version: 1 });
const EFFECT_ID = 'mark';
const RUN_TIMEOUT_MS = 60_000;
const POLL_MS = 500;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A plan with one consumer effect that the fixture's handler applies to `actorId`. */
function consumerPlan({ actorId, occurrenceId }) {
  return {
    schemaVersion: 1,
    source: { namespace: 'fabricate-operations-check', occurrenceId, kind: 'resolution' },
    decisions: [],
    effects: [
      {
        effectId: EFFECT_ID,
        kind: 'consumerEffect',
        payload: { ...HANDLER, data: { actorId } },
        requiresDecisionIds: [],
      },
    ],
  };
}

/** What the fixture module saw on `session`'s page: its hooks' times and its registration. */
const fixtureEvidence = (session) =>
  session.page.evaluate(() => structuredClone(globalThis.fabricateOperationsFixture ?? null));

/** Set the fixture's world setting from `session`, a GM's page. */
const setRegistration = (session, value) =>
  session.page.evaluate(
    ([id, wanted]) => game.settings.set(id, 'registration', wanted),
    [FIXTURE_ID, value]
  );

async function reload(session) {
  await session.page.reload({ waitUntil: 'domcontentloaded' });
  await waitForGameReady(session.page);
}

/** Turn registration off, and reload each of A's tabs that registered the handler before. */
async function withoutTheHandler(ctx) {
  await setRegistration(ctx.sessions.A1, { when: 'off', operationId: null });
  for (const label of ['A1', 'A2']) {
    const seen = await fixtureEvidence(ctx.sessions[label]);
    if (seen === null) throw new Error(`the fixture module is not loaded on ${label}`);
    if (seen.registration !== null) await reload(ctx.sessions[label]);
  }
}

/** Read the server ledger until the record leaves `pending`, or the deadline passes. */
async function untilRecordSettles(ctx, operationId) {
  const deadline = Date.now() + (ctx.settleTimeoutMs ?? RUN_TIMEOUT_MS);
  let ledger = await ctx.readLedger();
  while (Date.now() < deadline) {
    const state = ledger.operations[operationId]?.state;
    if (!ledger.claim && state !== undefined && !['accepted', 'pending'].includes(state)) break;
    await sleep(POLL_MS);
    ledger = await ctx.readLedger();
  }
  return ledger;
}

/** The fixture's mark of `operationId` on the server copy of `actorId`, read on `session`. */
function serverMark(session, { actorId, operationId }) {
  return session.page.evaluate(
    async ([id, opId, fixture]) => {
      const answer = await new Promise((resolve) => {
        const request = { type: 'Actor', action: 'get', operation: { query: { _id: id } } };
        game.socket.emit('modifyDocument', request, resolve);
      });
      const [actor] = answer?.result ?? [];
      return actor?.flags?.[fixture]?.applied?.[opId] ?? null;
    },
    [actorId, operationId, FIXTURE_ID]
  );
}

/** The Actor writes `label`'s page sent, or broadcasts it received, that carry `operationId`. */
function actorUpdates(ctx, label, { actorId, operationId, from, direction }) {
  return ctx.sessions[label].wire.select((entry) => {
    const { frame } = entry;
    if (entry.direction !== direction) return false;
    if (frame.documentType !== 'Actor' || frame.action !== 'update') return false;
    return frame.ids.includes(actorId) && JSON.stringify(frame.entries).includes(operationId);
  }, from);
}

/** The submission, made while no tab of A holds the handler, and the record it leaves. */
async function submitWithoutHandler(ctx, { actor, operationId }) {
  const plan = consumerPlan({ actorId: actor.id, occurrenceId: ctx.freshId() });
  const answer = await step(ctx, "tab 1's submission", ctx.submit('A1', { operationId, plan }));
  const ledger = await step(ctx, 'the record after it', untilRecordSettles(ctx, operationId));
  return { answer, waiting: ledger.operations[operationId] ?? null };
}

/** Whether the registration happened where `when` says, against the fixture's own hook times. */
export function timingProblem(when, seen) {
  const { registration, readyAt, fabricateReadyAt } = seen ?? {};
  if (!registration || registration.when !== when)
    return `the handler was not registered at ${when}`;
  if (registration.answer?.outcome !== 'registered') {
    return `the registration answered ${registration.answer?.outcome ?? 'nothing'}`;
  }
  // In `ready` Fabricate has not composed its services yet; on `fabricate.ready` it has.
  if (registration.composed !== (when === 'fabricateReady')) {
    return `Fabricate was ${registration.composed ? '' : 'not '}composed when the handler registered at ${when}`;
  }
  if (
    when === 'fabricateReady' &&
    (fabricateReadyAt === null || registration.at < fabricateReadyAt)
  ) {
    return 'the handler was registered before fabricate.ready';
  }
  if (when === 'ready' && (readyAt === null || registration.at > (fabricateReadyAt ?? Infinity))) {
    return 'the handler was not registered in the ready hook, before fabricate.ready';
  }
  return null;
}

/**
 * The effect waiting with nothing written before the reload, from the server copy, and from tab
 * 1's own read just before it registered when Fabricate was composed by then.
 */
export function waitedBefore(waiting, seen) {
  const stored = waiting?.effectStates?.find((entry) => entry.effectId === EFFECT_ID);
  if (stored?.phase !== 'pending' || waiting.state === 'completed') return null;
  const before = seen?.registration?.before;
  const read = before?.operation?.effects?.find((entry) => entry.effectId === EFFECT_ID) ?? null;
  if (read && !(read.awaitingHandler === true && read.phase === 'pending')) return null;
  return { stored: stored.phase, readByTab1: read ? { awaitingHandler: true } : null };
}

export function outcomeFailures({ after, mark, operationId, appliedAtB, aWrites }) {
  const failures = [];
  const record = after.operations[operationId];
  if (record?.state !== 'completed') failures.push(`the record is ${record?.state ?? 'missing'}`);
  const subwrite = record?.effectStates?.[0]?.evidence?.subwrites?.[0] ?? null;
  const receipt = subwrite?.receipt?.handlerReceipt ?? null;
  if (subwrite?.phase !== 'applied' || receipt === null) {
    failures.push(
      `the effect's write is ${subwrite?.phase ?? 'missing'}, not applied with a receipt`
    );
  }
  if (mark === null) failures.push('the server copy of the actor holds no mark');
  else if (receipt?.at !== mark) failures.push("the receipt is not the actor's mark");
  if (appliedAtB.length !== 1) {
    failures.push(`the actor was marked ${appliedAtB.length} times at the observer, not once`);
  }
  if (aWrites.A2.length > 0) failures.push('A2, which has no handler, marked the actor');
  if (aWrites.A1.length !== 1) failures.push(`A1 marked the actor ${aWrites.A1.length} times`);
  return failures;
}

/** Submit with no handler, then register it at `when` in tab 1's reload; it runs exactly once. */
/**
 * Turn registration off again and reload tab 1, which registered, so later scenarios start with
 * no handler; answers why that failed, or `null`.
 */
async function restoreRegistration(ctx) {
  try {
    await setRegistration(ctx.sessions.A1, { when: 'off', operationId: null });
    await step(ctx, 'the reload that drops the handler', reload(ctx.sessions.A1), {
      ms: STEP_TIMEOUT_MS * 2,
    });
    return null;
  } catch (error) {
    return `the fixture's registration was not turned off again: ${error?.message ?? error}`;
  }
}

/** The scenario, then the restore; a failed restore fails it without hiding its first failure. */
async function handlerAfterReload(ctx, when) {
  let result = null;
  let thrown = null;
  try {
    result = await registerAfterReload(ctx, when);
  } catch (error) {
    thrown = error;
  }
  const restoreProblem = await restoreRegistration(ctx);
  if (thrown) throw thrown;
  if (restoreProblem) result.failures.push(restoreProblem);
  return result;
}

async function registerAfterReload(ctx, when) {
  const actor = await step(ctx, 'the actor', ctx.createActor(`Consumer handler ${when}`));
  const operationId = ctx.freshId();
  await step(ctx, 'tabs without the handler', withoutTheHandler(ctx));
  const fromB = ctx.sessions.B.wire.cursor();
  const from = { A1: ctx.sessions.A1.wire.cursor(), A2: ctx.sessions.A2.wire.cursor() };
  const submitted = await submitWithoutHandler(ctx, { actor, operationId });
  const failures = [];
  if (submitted.waiting?.state === 'completed')
    failures.push('the record completed with no handler');

  await setRegistration(ctx.sessions.A1, { when, operationId });
  await step(ctx, 'the reload of tab 1', reload(ctx.sessions.A1), { ms: STEP_TIMEOUT_MS * 2 });
  const after = await step(ctx, 'the run after registration', untilRecordSettles(ctx, operationId));
  const seen = await fixtureEvidence(ctx.sessions.A1);
  const mark = await serverMark(ctx.sessions.B, { actorId: actor.id, operationId });
  const updates = (label, direction, start) =>
    actorUpdates(ctx, label, { actorId: actor.id, operationId, from: start, direction });
  const appliedAtB = updates('B', 'in', fromB);
  const aWrites = { A1: updates('A1', 'out', from.A1), A2: updates('A2', 'out', from.A2) };

  const timing = timingProblem(when, seen);
  if (timing) failures.push(timing);
  failures.push(...outcomeFailures({ after, mark, operationId, appliedAtB, aWrites }));
  const waited = waitedBefore(submitted.waiting, seen);
  const witness =
    waited && !timing && aWrites.A1.length > 0
      ? { waitedBefore: waited, registration: seen.registration.when, applied: aWrites.A1[0].seq }
      : null;
  return {
    failures,
    witness,
    observations: {
      operationId,
      answer: submitted.answer,
      waiting: effectPhases(submitted.waiting),
      effect: effectPhases(after.operations[operationId]),
      fixture: seen,
      mark,
      appliedAtB: appliedAtB.map((entry) => entry.seq),
    },
  };
}

export const consumerHandlerAfterReadyScenario = Object.freeze({
  id: 'ops.consumer-handler-after-ready',
  run: (ctx) => handlerAfterReload(ctx, 'fabricateReady'),
});

export const consumerHandlerAtReadyScenario = Object.freeze({
  id: 'ops.consumer-handler-at-ready',
  run: (ctx) => handlerAfterReload(ctx, 'ready'),
});
