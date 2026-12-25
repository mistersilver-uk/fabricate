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
import { withDeadline } from '../lib/foundryWireGate.js';

import {
  CannotCheck,
  closeWindow,
  heldSubmission,
  submitFromPage,
  ledgerIsIdle,
  readServerLedgers,
  readTheLedger,
} from './serverReads.mjs';

export { CannotCheck } from './serverReads.mjs';

const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const SUBMIT_HUNG_AFTER_MS = 60_000;
const LEDGER_TIMEOUT_MS = 60_000;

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

/** The live harness over one browser; `expectedModules` are `{ id, version }`. */
export function createHarness({ browser, foundryUrl, worldId, adminKey, expectedModules, log }) {
  const consoleErrors = [];
  const consoleWaiters = new Set();
  const sessions = {};
  let contextA = null;
  let seed = null;
  const stuck = new Set();

  function onConsoleError(error) {
    consoleErrors.push(error);
    for (const waiter of consoleWaiters) waiter(error);
  }

  /** Open one of A's tabs; once A's id is known, require the tab to be A. */
  async function openTab(label, open) {
    sessions[label] = await openSessionPage(contextA, { label, onConsoleError });
    sessions[label].label = label;
    await open(sessions[label]);
    await requireIdentity(sessions[label], { id: sessions.A1?.userId ?? null, gm: true });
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
    const aId = await ensureSessionUsers(sessions.A1.page);
    const problem = electionOrderProblem({ aId, bId: SESSION_USERS.B.id, cId: SESSION_USERS.C.id });
    if (problem) throw new CannotCheck(problem);
    sessions.A1.userId = aId;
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
    for (const label of ['C', 'P']) {
      if (!sessions[label]) continue;
      await sessions[label].context.close();
      delete sessions[label];
    }
    for (const label of ['A1', 'A2']) {
      if (sessions[label].page.isClosed()) {
        await openTab(label, (session) => openGameTab(session, { foundryUrl }));
      } else if (stuck.has(label)) {
        await sessions[label].page.reload({ waitUntil: 'domcontentloaded' });
        await waitForGameReady(sessions[label].page);
        await requireIdentity(sessions[label], { id: sessions.A1.userId, gm: true });
      }
    }
    stuck.clear();
    const open = ['A1', 'A2', 'B'].map((label) => sessions[label]);
    await waitForActiveGm(open, sessions.A1.userId);
    if (!ledgerIsIdle(await readTheLedger(sessions.B))) {
      throw new CannotCheck('the server still shows a claim or a processing request');
    }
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
    consoleCursor: () => consoleErrors.length,
    consoleErrorsSince: (from) => consoleErrors.slice(from),
    foundryVersion: () => sessions.A1?.page.evaluate(() => game.version).catch(() => null) ?? null,
  };
}
