/**
 * The browser sessions the operations check drives against one world: A's two tabs, the observer
 * B, the late GM C and the Players P and Q, each on its own routed wire, and the waits that tell when
 * Foundry's GM election has moved. Every page runs without a canvas.
 */

import { createBootReporter, joinWorldSession } from './foundryBrowserBoot.js';
import { suppressTours } from './foundryReadyWorld.js';
import { BarrierTimeout, createPageWire, routePageWire } from './foundryWireGate.js';

/**
 * The users besides A, who is the world's own Gamemaster. Foundry elects the active GM with the
 * lowest id, so B's id sorts after A's and C's before it. The join form matches a user by
 * substring either way, so no name holds another.
 */
export const SESSION_USERS = Object.freeze({
  A: Object.freeze({ name: 'Gamemaster', id: null, gm: true }),
  B: Object.freeze({ name: 'Overseer', id: 'zzzzzzzzzzzzzzzz', gm: true }),
  C: Object.freeze({ name: 'Usurper', id: '0000000000000000', gm: true }),
  P: Object.freeze({ name: 'Wanderer', id: 'wandererPlayer01', gm: false }),
  Q: Object.freeze({ name: 'Drifter', id: 'drifterPlayer001', gm: false }),
});

export const READY_TIMEOUT_MS = 180_000;
export const ELECTION_TIMEOUT_MS = 60_000;

/** Whether both ids are text and the first sorts first, by code unit. */
const sortsBefore = (first, second) =>
  typeof first === 'string' && typeof second === 'string' && first < second;

/** Why the ids cannot give the planned elections, or `null`: C's id < A's id < B's id, by code unit. */
export function electionOrderProblem({ aId, bId, cId }) {
  if (typeof aId !== 'string' || aId.length === 0) return 'A has no user id';
  if (!sortsBefore(cId, aId)) return `C (${cId}) does not sort before A (${aId})`;
  if (!sortsBefore(aId, bId)) return `A (${aId}) does not sort before B (${bId})`;
  return null;
}

/** The pairs of names the join form could confuse, as `[a, b]` where `b` holds `a`. */
export function joinNameClashes(names) {
  const lower = names.map((name) => name.toLowerCase());
  return lower.flatMap((name, i) =>
    lower.filter((other, j) => i !== j && other.includes(name)).map((other) => [name, other])
  );
}

/** Create the session users that are missing, each under its fixed id; answer A's id. */
export async function ensureSessionUsers(page) {
  const wanted = ['B', 'C', 'P', 'Q'].map((key) => SESSION_USERS[key]);
  return page.evaluate(async (users) => {
    const missing = users.filter((user) => !game.users.get(user.id));
    if (missing.length > 0) {
      const { GAMEMASTER, PLAYER } = CONST.USER_ROLES;
      await globalThis.User.createDocuments(
        missing.map((user) => ({
          _id: user.id,
          name: user.name,
          role: user.gm ? GAMEMASTER : PLAYER,
          password: '',
        })),
        { keepId: true }
      );
    }
    return game.user.id;
  }, wanted);
}

/** A browser context whose pages start without tours and without a canvas. */
export async function openSessionContext(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await suppressTours(context);
  await context.addInitScript(() => {
    try {
      globalThis.localStorage.setItem('core.noCanvas', 'true');
    } catch {
      // A page that cannot store the setting still loads, with a canvas.
    }
  });
  return context;
}

/** A page of `context` on its own routed wire, its console errors sent to `onConsoleError`. */
export async function openSessionPage(context, { label, onConsoleError }) {
  const page = await context.newPage();
  const wire = createPageWire({ label });
  await routePageWire(page, wire);
  page.on('console', (message) => {
    if (message.type() === 'error') onConsoleError({ label, text: message.text() });
  });
  page.on('pageerror', (error) => onConsoleError({ label, text: String(error?.message ?? error) }));
  return { label, page, wire, context };
}

/** Wait until the page's game and Fabricate are both ready. */
export async function waitForGameReady(page, timeout = READY_TIMEOUT_MS) {
  await page.waitForFunction(() => globalThis.game?.ready === true, null, { timeout });
  await page.waitForFunction(() => globalThis.game?.fabricate?.ready === true, null, { timeout });
}

/** Join the running world as `userName` from the join page. */
export async function joinAs(session, { foundryUrl, userName, log }) {
  await session.page.goto(`${foundryUrl}/join`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  const reporter = createBootReporter({ log });
  await joinWorldSession(session.page, { userLabel: userName, reporter });
  await waitForGameReady(session.page);
}

/**
 * Open another tab of an already joined login straight on the game page: loading the join page
 * would log the shared session out of the world.
 */
export async function openGameTab(session, { foundryUrl }) {
  await session.page.goto(`${foundryUrl}/game`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await waitForGameReady(session.page);
}

/** Wait until every page reports `userId` as the active GM; a move that never comes exits 2. */
export async function waitForActiveGm(sessions, userId, timeout = ELECTION_TIMEOUT_MS) {
  try {
    await Promise.all(
      sessions.map(({ page }) =>
        page.waitForFunction((id) => globalThis.game?.users?.activeGM?.id === id, userId, {
          timeout,
        })
      )
    );
  } catch {
    throw new BarrierTimeout(`every page to elect ${userId}`, 'infrastructure');
  }
}
