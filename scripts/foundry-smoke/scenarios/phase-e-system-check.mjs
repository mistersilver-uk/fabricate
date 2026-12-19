/**
 * Phase E's System Check Roll from a player's own client: a one-slot crafting system is seeded,
 * and a second client joined as the crafter's owning player rolls it by reference on
 * `ownerAction`. A blind decision posts a GM-only card the player cannot read, whose total the
 * answer's grade and margin agree with; a dismissed prompt answers `cancelled` and posts nothing;
 * an unowned or unknown actor and a GM call site answer `gmOnly`; an unknown roll mode is refused.
 * A non-owning player answers `gmOnly` too, and the GM may roll on `ownerAction`. Asserted in every
 * profile; nothing is captured.
 */

import { appendAllowedConsoleErrorPatterns } from '../../lib/foundrySmokeSignal.js';
import { dismissStandingPrompts, ROLL_PROMPT, withinTime } from '../pageOps/chatCardCrafts.mjs';
import {
  cleanupRegister,
  createSystem,
  seedWithRollback,
  writeSystem,
} from '../pageOps/iterativeForge.mjs';
import { awaitPageResponsive, openJoinedClient } from '../pageOps/joinedClient.mjs';
import { attachConsoleCapture, suppressFoundryTours } from '../pageOps/pageLifecycle.mjs';
import { readAllowedConsoleErrorPatternsCsv } from '../profile.mjs';

const SYSTEM = Object.freeze({
  name: 'Smoke System Check Forge',
  description: 'A crafting system the System Check Roll references.',
});
const PLAYER = 'Fabricate Gatherer';
const OBSERVER = 'Fabricate Observer';
const DC = 10;
const ROLL_MS = 60_000;

/** One named step: its body's detail on success, its message on failure. */
export async function runStep(ctx, step, body) {
  try {
    const detail = await body();
    ctx.results.steps.push({ step, passed: true, ...detail });
  } catch (error) {
    ctx.results.steps.push({ step, passed: false, error: String(error?.message ?? error) });
    process.stderr.write(`  ${step} failed: ${error?.message ?? error}\n`);
  }
}

/** A system whose crafting check is one simple `1d20` slot against a fixed DC, with no modifiers. */
async function seedSystem(page, register) {
  return await seedWithRollback(page, register, async (track) => {
    const systemId = await createSystem(page, SYSTEM, track);
    await writeSystem(page, systemId, {
      resolutionMode: 'simple',
      craftingCheck: {
        defaultModifierPolicy: 'addAll',
        defaultModifierIds: [],
        simple: { rollFormula: '1d20', dc: DC },
      },
    });
    return systemId;
  });
}

/** A second client joined as `userLabel`, its console gated by the run's waivers. */
export async function joinAs(page, userLabel) {
  const sinks = { consoleErrors: [], waivedConsoleErrors: [], consoleLog: [] };
  const waivers = appendAllowedConsoleErrorPatterns(
    [/favicon/i],
    readAllowedConsoleErrorPatternsCsv()
  );
  const { context, clientPage } = await openJoinedClient(page, userLabel, {
    prepareContext: suppressFoundryTours,
    preparePage: (clientPage) => attachConsoleCapture(clientPage, waivers, sinks),
  });
  return { context, clientPage, errors: () => [...sinks.consoleErrors] };
}

/** `rollSystemCheck` on `clientPage` for `actorId`, with `request` over the seeded reference. */
function rollOn(clientPage, { systemId, actorId, request }) {
  return clientPage.evaluate(
    async ({ systemId, actorId, request }) =>
      await game.fabricate.rollSystemCheck({
        actorId,
        systemId,
        checkKind: 'crafting',
        callSite: 'ownerAction',
        ...request,
      }),
    { systemId, actorId, request }
  );
}

/** The chat messages `userId` authored, as `clientPage` reads them. */
function authoredMessages(clientPage, userId) {
  return clientPage.evaluate(
    (userId) =>
      game.messages.contents
        .filter((message) => message.author?.id === userId)
        .map((message) => ({
          id: message.id,
          blind: message.blind === true,
          whisper: [...(message.whisper ?? [])].sort((a, b) => a.localeCompare(b)),
          visible: message.isContentVisible === true,
          total: message.rolls?.[0]?.total ?? null,
        })),
    userId
  );
}

/** Fail with `message` unless `held`. */
export function expect(held, message) {
  if (!held) throw new Error(message);
}

/** The blind roll: a GM-only card the player cannot read, graded as the answer reports. */
async function proveBlindRoll(player, { systemId, crafterId, playerId, gmIds }) {
  const before = await authoredMessages(player.clientPage, playerId);
  const answer = await withinTime(
    rollOn(player.clientPage, {
      systemId,
      actorId: crafterId,
      request: { interactive: true, rollDecision: { rollMode: 'blindroll' } },
    }),
    ROLL_MS,
    'the blind roll never answered'
  );
  expect(answer?.success === true, `the blind roll was refused: ${answer?.outcome}`);
  const priorIds = new Set(before.map((prior) => prior.id));
  const posted = (await authoredMessages(player.clientPage, playerId)).filter(
    (message) => !priorIds.has(message.id)
  );
  expect(posted.length === 1, `the blind roll posted ${posted.length} cards`);
  const [card] = posted;
  expect(card.blind, 'the card is not blind');
  expect(
    JSON.stringify(card.whisper) === JSON.stringify(gmIds),
    'the card is not whispered to the GMs'
  );
  expect(!card.visible, "the player can read the blind card's content");
  expect(
    card.total === answer.total,
    `the answer total ${answer.total} is not the card's ${card.total}`
  );
  expect(answer.margin === answer.total - DC, `margin ${answer.margin} is not total less ${DC}`);
  expect(answer.passed === answer.total >= DC, `passed ${answer.passed} disagrees with the total`);
  return { outcome: answer.outcome, total: answer.total, margin: answer.margin };
}

/** The prompt opens on the player's client, and dismissing it answers `cancelled` and posts nothing. */
async function proveDismissed(player, { systemId, crafterId, playerId }) {
  const { clientPage } = player;
  const before = await authoredMessages(clientPage, playerId);
  const pending = rollOn(clientPage, {
    systemId,
    actorId: crafterId,
    request: { interactive: true },
  });
  await clientPage.locator(ROLL_PROMPT).last().waitFor({ state: 'visible', timeout: 15_000 });
  await dismissStandingPrompts(clientPage);
  const answer = await withinTime(pending, ROLL_MS, 'the dismissed roll never answered');
  expect(answer?.outcome === 'cancelled', `a dismissed prompt answered ${answer?.outcome}`);
  const after = await authoredMessages(clientPage, playerId);
  expect(after.length === before.length, 'a dismissed prompt posted a card');
  return { outcome: answer.outcome };
}

/** The refusals a player meets: an unknown actor, a GM call site, and an unknown roll mode. */
async function proveRefusals(player, { systemId, crafterId }) {
  const ask = (actorId, request) =>
    withinTime(rollOn(player.clientPage, { systemId, actorId, request }), ROLL_MS, 'no answer');
  const unknown = await ask('smoke-no-such-actor', {});
  const gmSite = await ask(crafterId, { callSite: 'gmAction' });
  const mode = await ask(crafterId, { interactive: true, rollDecision: { rollMode: 'roll' } });
  expect(unknown?.outcome === 'gmOnly', `an unknown actor answered ${unknown?.outcome}`);
  expect(gmSite?.outcome === 'gmOnly', `a player on gmAction answered ${gmSite?.outcome}`);
  expect(mode?.outcome === 'invalidRollDecision', `an unknown roll mode answered ${mode?.outcome}`);
  return { refusals: [unknown.outcome, gmSite.outcome, mode.outcome] };
}

/** Fail on any unwaived console or page error a joined client raised. */
export function assertCleanConsole(client, label) {
  const errors = client.errors();
  if (errors.length > 0) throw new Error(`the ${label} client logged: ${errors.join(' | ')}`);
}

/** The player's three proofs on one joined client. */
async function provePlayer(ctx, seeded) {
  let player = null;
  await runStep(ctx, 'system-check-player-join', async () => {
    player = await joinAs(ctx.page, PLAYER);
    return {};
  });
  if (!player) return;
  try {
    await runStep(ctx, 'system-check-blind', () => proveBlindRoll(player, seeded));
    await runStep(ctx, 'system-check-dismissed', () => proveDismissed(player, seeded));
    await runStep(ctx, 'system-check-refusals', () => proveRefusals(player, seeded));
    await runStep(ctx, 'system-check-player-console', async () => {
      assertCleanConsole(player, 'player');
      return {};
    });
  } finally {
    await dismissStandingPrompts(player.clientPage).catch(() => {});
    await player.context.close().catch(() => {});
  }
}

/** A player who does not own the crafter answers `gmOnly`. */
async function proveObserver(ctx, { systemId, crafterId }) {
  const observer = await joinAs(ctx.page, OBSERVER);
  try {
    const answer = await withinTime(
      rollOn(observer.clientPage, { systemId, actorId: crafterId, request: {} }),
      ROLL_MS,
      'the observer roll never answered'
    );
    expect(answer?.outcome === 'gmOnly', `a non-owner answered ${answer?.outcome}`);
    assertCleanConsole(observer, 'observer');
    return { outcome: answer.outcome };
  } finally {
    await observer.context.close().catch(() => {});
  }
}

/** The GM may roll on `ownerAction` too. */
async function proveGm(ctx, { systemId, crafterId }) {
  const answer = await withinTime(
    rollOn(ctx.page, { systemId, actorId: crafterId, request: {} }),
    ROLL_MS,
    'the GM roll never answered'
  );
  expect(answer?.success === true, `the GM on ownerAction answered ${answer?.outcome}`);
  return { outcome: answer.outcome };
}

/** Each card posted since `since`, which only this scenario's rolls post, deleted from the GM page. */
async function deletePostedCards(page, since) {
  await page.evaluate(async (since) => {
    const ids = game.messages.contents
      .filter((message) => message.timestamp >= since)
      .map((message) => message.id);
    if (ids.length > 0) await ChatMessage.deleteDocuments(ids);
  }, since);
}

export async function runSystemCheckOwner(ctx) {
  const { page } = ctx;
  const { cleanup } = ctx.shared;
  process.stdout.write('  Proving the System Check Roll from an owner client...\n');
  await dismissStandingPrompts(page);
  let systemId;
  try {
    systemId = await seedSystem(page, cleanupRegister(cleanup));
  } catch (error) {
    ctx.results.steps.push({ step: 'system-check-seed', passed: false, error: error.message });
    return;
  }
  const since = Date.now();
  try {
    const users = await page.evaluate((name) => {
      const player = game.users.find((user) => user.name === name);
      const gmIds = game.users.filter((user) => user.isGM).map((user) => user.id);
      return { playerId: player?.id ?? null, gmIds: gmIds.sort((a, b) => a.localeCompare(b)) };
    }, PLAYER);
    const seeded = { systemId, crafterId: cleanup.crafterId, ...users };
    await provePlayer(ctx, seeded);
    await runStep(ctx, 'system-check-non-owner', () => proveObserver(ctx, seeded));
    await runStep(ctx, 'system-check-gm-owner-action', () => proveGm(ctx, seeded));
  } finally {
    await deletePostedCards(page, since).catch(() => {});
    await awaitPageResponsive(page).catch((error) => {
      ctx.results.steps.push({
        step: 'system-check-gm-responsive',
        passed: false,
        error: error.message,
      });
    });
  }
}
