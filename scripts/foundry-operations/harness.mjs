/**
 * The live side of the operations check: opens the sessions, prepares the world, resets between
 * scenarios, and gives each scenario its context. Infrastructure problems throw
 * `CannotCheck`, which the runner reports with exit 2.
 */

import { randomInt } from 'node:crypto';

import { bootToReadyWorld } from '../lib/foundryReadyWorld.js';
import {
  SESSION_USERS,
  electionOrderProblem,
  ensureSessionUsers,
  joinAs,
  openGameTab,
  openSessionContext,
  openSessionPage,
  waitForActiveGm,
  waitForGameReady,
} from '../lib/foundrySessions.js';
import { CLAIM_PAGE_ID, withDeadline } from '../lib/foundryWireGate.js';

import {
  CannotCheck,
  closeWindow,
  heldSubmission,
  submitFromPage,
  ledgerIsIdle,
  readServerLedgers,
  readTheLedger,
  leftBehind,
  LIVE_WINDOW_WITH_MARGIN_MS,
  wireLogLine,
} from './serverReads.mjs';
import { enableWorldModules } from './worldModules.mjs';

export { CannotCheck } from './serverReads.mjs';

const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const SUBMIT_HUNG_AFTER_MS = 60_000;
const LEDGER_TIMEOUT_MS = 60_000;

const BOOT_CLAIM_GRACE_MS = 15_000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Who `session`'s page is signed in as, or a `CannotCheck` if not the user wanted. */
async function requireIdentity(session, { id, gm }) {
  const seen = await session.page.evaluate(() => ({
    id: game.user?.id ?? null,
    gm: game.user?.isGM === true,
  }));
  if ((id && seen.id !== id) || seen.gm !== gm) {
    throw new CannotCheck(
      `${session.label} is signed in as ${seen.id ?? 'nobody'} (GM ${seen.gm}), not ${id ?? 'a GM'}`
    );
  }
  return seen.id;
}

/** A fresh 16-character Foundry id. */
export const freshId = () =>
  Array.from({ length: 16 }, () => ID_ALPHABET[randomInt(ID_ALPHABET.length)]).join('');

/** A one-effect plan that awards one unit of the check's component to `actorId`. */
export function awardPlan({ systemId, componentId, actorId, effectId }) {
  const award = { componentId, quantity: 1 };
  return {
    schemaVersion: 1,
    source: {
      namespace: 'fabricate-operations-check',
      occurrenceId: freshId(),
      kind: 'resolution',
    },
    decisions: [],
    effects: [
      {
        effectId,
        kind: 'componentAward',
        payload: { systemId, recipients: [{ actorId, awards: [award] }] },
        requiresDecisionIds: [],
      },
    ],
  };
}

/** Create the check's crafting system with one component, from a world item. */
function seedCraftingSystem(page) {
  return page.evaluate(async () => {
    const [item] = await globalThis.Item.createDocuments([
      {
        name: 'Operations check token',
        type: 'loot',
        img: 'icons/commodities/gems/gem-cut-blue.webp',
      },
    ]);
    const csm = game.fabricate.getCraftingSystemManager();
    const system = await csm.createSystem({ name: 'Operations check' });
    const added = await csm.addItemFromUuid(system.id, item.uuid);
    return { systemId: system.id, componentId: added.item.id };
  });
}

/**
 * The console errors a reset may show: when C leaves, both of A's tabs run their boot recovery at
 * once, and one tab's claim create can be refused with Foundry's own notice, at most once.
 */
export const RESET_ALLOWED_ERRORS = Object.freeze([
  Object.freeze({ label: ['A1', 'A2'], includes: CLAIM_PAGE_ID, max: 1 }),
]);

/** The live harness over one browser; `expectedModules` are `{ id, version }`. */
export function createHarness({ browser, foundryUrl, worldId, adminKey, expectedModules, log }) {
  const consoleErrors = [];
  const consoleWaiters = new Set();
  const sessions = {};
  let contextA = null;
  let seed = null;
  const stuck = new Set();

  function onConsoleError(error) {
    // `seq` places the error in the run, so a declaration can be bounded to a scenario's phase.
    Object.assign(error, { seq: consoleErrors.length });
    consoleErrors.push(error);
    for (const waiter of consoleWaiters) waiter(error);
  }

  /** Open one of A's tabs; once A's id is known, require the tab to be A. */
  // A's user id, kept here so a tab opened again carries it as the first one did.
  let gmId = null;
  // The wires of closed sessions and of A's tabs opened again, kept for the wire log.
  const retired = [];

  async function openTab(label, open) {
    if (sessions[label]) retired.push(sessions[label].wire);
    sessions[label] = await openSessionPage(contextA, { label, onConsoleError });
    Object.assign(sessions[label], { label, userId: gmId });
    await open(sessions[label]);
    await requireIdentity(sessions[label], { id: gmId, gm: true });
  }

  async function openUser(label, user) {
    const context = await openSessionContext(browser);
    sessions[label] = await openSessionPage(context, { label, onConsoleError });
    sessions[label].label = label;
    await joinAs(sessions[label], { foundryUrl, userName: user.name, log });
    await requireIdentity(sessions[label], user);
  }

  async function checkModules(labels) {
    for (const label of labels) {
      const found = await sessions[label].page.evaluate(
        (ids) =>
          ids.map((id) => ({
            id,
            active: game.modules.get(id)?.active === true,
            version: game.modules.get(id)?.version ?? null,
          })),
        expectedModules.map((module) => module.id)
      );
      for (const module of expectedModules) {
        const seen = found.find((entry) => entry.id === module.id);
        if (!seen?.active || seen.version !== module.version) {
          throw new CannotCheck(
            `${module.id} is not active at ${module.version} on ${label} (found ${seen?.version ?? 'none'}); rebuild and relaunch the container`
          );
        }
      }
    }
  }

  /** The guard: the server copy holds no operation, no claim and no processing request yet. */
  async function requireCleanWorld() {
    const ledgers = await readServerLedgers(sessions.A1);
    const dirty =
      ledgers.length > 1 ||
      ledgers.some((l) => !ledgerIsIdle(l) || Object.keys(l.operations).length > 0);
    if (dirty)
      throw new CannotCheck('the world already holds Run Authority work; start from a fresh `up`');
  }

  /**
   * Wait until the elected GM's boot has made the one ledger and every page holds it, so no
   * scenario's first write is the ledger itself.
   */
  async function awaitTheLedger() {
    const showsOneLedger = (session, id) =>
      session.page.waitForFunction(
        (wanted) => {
          const ids = game.journal
            .filter((entry) => entry.getFlag('fabricate', 'journalRunAuthorityLedger') === true)
            .map((entry) => entry.id);
          return ids.length === 1 && (wanted === null || ids[0] === wanted);
        },
        id,
        { timeout: LEDGER_TIMEOUT_MS }
      );
    try {
      await showsOneLedger(sessions.A1, null);
      const ledger = await readTheLedger(sessions.B);
      for (const label of ['A1', 'A2', 'B']) await showsOneLedger(sessions[label], ledger.id);
    } catch (error) {
      throw new CannotCheck(`the one Run Authority ledger did not appear: ${error.message}`);
    }
  }

  async function prepare() {
    contextA = await openSessionContext(browser);
    await openTab('A1', ({ page }) =>
      bootToReadyWorld(page, { foundryUrl, worldId, adminKey, log })
    );
    // Before any other session joins, so each page that opens loads the enabled modules.
    const wanted = expectedModules.map((module) => module.id).filter((id) => id !== 'fabricate');
    const enabled = await enableWorldModules(sessions.A1, wanted);
    if (enabled.length > 0) log(`Enabled in the world: ${enabled.join(', ')}\n`);
    const aId = await ensureSessionUsers(sessions.A1.page);
    const problem = electionOrderProblem({ aId, bId: SESSION_USERS.B.id, cId: SESSION_USERS.C.id });
    if (problem) throw new CannotCheck(problem);
    gmId = aId;
    for (const label of ['A1', 'A2']) if (sessions[label]) sessions[label].userId = aId;
    await requireIdentity(sessions.A1, { id: aId, gm: true });
    await requireCleanWorld();
    await openTab('A2', (session) => openGameTab(session, { foundryUrl }));
    await openUser('B', SESSION_USERS.B);
    await waitForActiveGm([sessions.A1, sessions.A2, sessions.B], aId);
    await checkModules(['A1', 'A2', 'B']);
    seed = await seedCraftingSystem(sessions.A1.page);
    await awaitTheLedger();
  }

  /**
   * Clear every wire's holds, close the late sessions, reopen or reload A's tabs, and require A
   * elected and the ledger idle. A scenario that threw, or a wire still holding frames, leaves
   * A's tabs in an unknown state, so both are reloaded.
   */
  async function reset({ threw = false } = {}) {
    for (const [label, session] of Object.entries(sessions)) {
      if (session.wire.reset() > 0 || threw) stuck.add(label);
    }
    for (const label of ['C', 'P', 'Q']) {
      if (!sessions[label]) continue;
      retired.push(sessions[label].wire);
      await sessions[label].context.close();
      delete sessions[label];
    }
    for (const label of ['A1', 'A2']) {
      if (sessions[label].page.isClosed()) {
        await openTab(label, (session) => openGameTab(session, { foundryUrl }));
      } else if (stuck.has(label)) {
        await sessions[label].page.reload({ waitUntil: 'domcontentloaded' });
        await waitForGameReady(sessions[label].page);
        await requireIdentity(sessions[label], { id: gmId, gm: true });
      }
    }
    stuck.clear();
    const open = ['A1', 'A2', 'B'].map((label) => sessions[label]);
    await waitForActiveGm(open, gmId);
    // A's tabs run their boot recovery when the election comes back to A; its claim lasts a moment.
    let ledger = await readTheLedger(sessions.B);
    const settleBy = Date.now() + BOOT_CLAIM_GRACE_MS;
    while (!ledgerIsIdle(ledger) && Date.now() < settleBy) {
      await sleep(500);
      ledger = await readTheLedger(sessions.B);
    }
    if (!ledgerIsIdle(ledger)) throw new CannotCheck(await notIdle(ledger));
  }

  /**
   * The reset's report of a ledger left unidle: what it holds and who made the claim, then
   * whether it clears with nobody acting through one live window and its margin.
   */
  async function notIdle(ledger) {
    const names = { [gmId]: 'A', [SESSION_USERS.B.id]: 'B', [SESSION_USERS.C.id]: 'C' };
    const held = leftBehind(ledger, { wire: sessions.B.wire, names });
    const started = Date.now();
    const deadline = started + LIVE_WINDOW_WITH_MARGIN_MS;
    let cleared = null;
    while (cleared === null && Date.now() < deadline) {
      await sleep(2000);
      if (ledgerIsIdle(await readTheLedger(sessions.B))) cleared = Date.now();
    }
    const after = cleared
      ? `it cleared by itself after ${Math.round((cleared - started) / 1000)} s`
      : `it was still there after ${LIVE_WINDOW_WITH_MARGIN_MS / 1000} s`;
    return `the server still shows a claim or a processing request, ${after}: ${JSON.stringify(held)}`;
  }

  /** Every wire this run opened, closed sessions' included, as kept log lines. */
  function wireLog() {
    const wires = [...retired, ...Object.values(sessions).map((session) => session.wire)];
    return wires.flatMap((wire) => wire.log.map((entry) => wireLogLine(entry)));
  }

  function waitForConsoleError(predicate, { from = 0, timeoutMs }) {
    const found = consoleErrors.slice(from).find((entry) => predicate(entry));
    if (found) return Promise.resolve(found);
    let waiter;
    const arrival = new Promise((resolve) => {
      waiter = (error) => predicate(error) && resolve(error);
      consoleWaiters.add(waiter);
    });
    return withDeadline(arrival, timeoutMs, { what: 'a console error', kind: 'product' }).finally(
      () => consoleWaiters.delete(waiter)
    );
  }

  const submissionState = (label, operationId) => heldSubmission(sessions[label].page, operationId);
  const submit = (label, input) => submitFromPage(sessions[label].page, input);

  function scenarioContext() {
    const gm = () =>
      Object.fromEntries(['A1', 'A2', 'C'].filter((l) => sessions[l]).map((l) => [l, sessions[l]]));
    return {
      sessions,
      freshId,
      log,
      awardPlan: (fields) => awardPlan({ ...seed, ...fields }),
      submit,
      submissionState,
      async createActor(name) {
        const actor = await sessions.A1.page.evaluate(async (actorName) => {
          const created = await globalThis.Actor.create({ name: actorName, type: 'character' });
          return { id: created.id, uuid: created.uuid };
        }, name);
        await sessions.A2.page.waitForFunction((id) => Boolean(game.actors.get(id)), actor.id);
        return actor;
      },
      readLedger: () => readTheLedger(sessions.B),
      /** Join late user `label` (`C`, `P` or `Q`), whom the reset closes again. */
      async join(label) {
        await openUser(label, SESSION_USERS[label]);
        return sessions[label];
      },
      consoleCursor: () => consoleErrors.length,
      consoleErrorsSince: (from) => consoleErrors.slice(from),
      waitForConsoleError,
      async closeWindow({ submissions, claimWasLive }) {
        const closed = await closeWindow({
          submissions,
          sessions: gm(),
          claimWasLive,
          hungAfterMs: SUBMIT_HUNG_AFTER_MS,
          sleep,
        });
        for (const label of closed.hung) stuck.add(label);
        return closed;
      },
    };
  }

  return {
    sessions,
    prepare,
    reset,
    scenarioContext,
    wireLog,
    consoleCursor: () => consoleErrors.length,
    consoleErrorsSince: (from) => consoleErrors.slice(from),
    foundryVersion: () => sessions.A1?.page.evaluate(() => game.version).catch(() => null) ?? null,
  };
}
