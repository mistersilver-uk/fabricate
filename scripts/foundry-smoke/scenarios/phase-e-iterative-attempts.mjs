/**
 * Phase E's Iterative Attempts: an iterative forge whose one-step recipe is started on the GM,
 * then taken three times through `game.fabricate.takeCraftingAction` from a second client joined
 * as the crafter's owning player, one attempt rolling its check. An observer's call is answered
 * with the "needs owner" message, and the player then reads the counters the GM wrote, the Journal
 * listing's workpiece at the GM's revision, and a stale press refused. A `feed` action then uses up
 * the crafter's one Coal under the player's material choice, and a second is refused
 * `material-short` with nothing written. The Session Supply and Post-goal Rest probes follow,
 * then the Action Difficulty and landed-take probe, the circumstance probe on its own forge, the
 * result-macro and prerequisite probes, the status probe, which reloads the player client, and
 * the GM page's dice-contract check. Asserted in every profile through `page.evaluate` alone;
 * screenshot profiles also capture the player's workpiece in the Journal and in Crafting.
 */

import { appendAllowedConsoleErrorPatterns } from '../../lib/foundrySmokeSignal.js';
import { openCraftingLibrary } from '../../lib/openCraftingLibrary.js';
import {
  ITERATIVE_SMOKE_FEED,
  ITERATIVE_SMOKE_RECIPE,
  ROUTED_D20_CHECK,
  forgeLibraryWithFeed,
} from '../fixtures/iterativeLibrary.mjs';
import { dismissStandingPrompts, withinTime } from '../pageOps/chatCardCrafts.mjs';
import {
  ITERATIVE_FORGE_CODES,
  cleanupRegister,
  seedForgeOn,
  seedWithRollback,
} from '../pageOps/iterativeForge.mjs';
import { awaitPageResponsive, openJoinedClient } from '../pageOps/joinedClient.mjs';
import {
  assertNoScreenshotOverlays,
  attachConsoleCapture,
  closeOpenApplications,
  suppressFoundryTours,
} from '../pageOps/pageLifecycle.mjs';
import { readAllowedConsoleErrorPatternsCsv } from '../profile.mjs';

import { proveCircumstances } from './phase-e-iterative-circumstance.mjs';
import { proveActionDifficulty } from './phase-e-iterative-difficulty.mjs';
import { proveResultMacros } from './phase-e-iterative-macros.mjs';
import { provePrerequisites } from './phase-e-iterative-prerequisites.mjs';
import { proveStatuses } from './phase-e-iterative-statuses.mjs';
import {
  proveRest,
  proveSessionSupply,
  startIterativeCraft,
} from './phase-e-iterative-supply-rest.mjs';

export const FORGE = Object.freeze({
  name: 'Smoke Iterative Forge',
  ingotName: 'Smoke Iterative Ingot',
  coalName: 'Smoke Iterative Coal',
  recipeName: 'Smoke iterative blade',
});
const PLAYER = 'Fabricate Gatherer';
const OBSERVER = 'Fabricate Observer';
const ATTEMPTS = Object.freeze(['stoke', 'hammer', 'stoke']);
const FEED = ITERATIVE_SMOKE_FEED;

async function runStep(ctx, step, body) {
  try {
    const detail = await body();
    ctx.results.steps.push({ step, passed: true, ...detail });
  } catch (error) {
    await dismissStandingPrompts(ctx.page);
    ctx.results.steps.push({ step, passed: false, error: String(error?.message ?? error) });
    process.stderr.write(`  ${step} failed: ${error?.message ?? error}\n`);
  }
}

/**
 * An iterative forge, its one-step recipe consuming one ingot, and one ingot on the crafter. Its
 * library is phase E's forge library plus `feed`, whose one material uses up one Coal, a
 * component of the system held once by the crafter, so the D0 studio never sees either.
 */
export async function seedAttemptsForge(page, crafterId, register) {
  const spec = {
    crafterId,
    system: { name: FORGE.name, description: 'Iterative smoke.' },
    routed: ROUTED_D20_CHECK,
    library: ([, coalComponentId]) => forgeLibraryWithFeed(coalComponentId, FEED),
    items: [
      { name: FORGE.ingotName, img: 'icons/commodities/metal/ingot-iron.webp' },
      { name: FORGE.coalName, img: 'icons/commodities/gems/gem-fragments-red.webp' },
    ],
    recipe: {
      name: FORGE.recipeName,
      description: 'Three attempts at the anvil.',
      resultName: 'Blade',
      iterative: ITERATIVE_SMOKE_RECIPE,
    },
  };
  return await seedWithRollback(page, register, async (track) => {
    const forge = await seedForgeOn(page, spec, track);
    // Foundry does not promise the reply keeps the request's order.
    const heldCoals = forge.held.filter((item) => item.name === FORGE.coalName);
    if (heldCoals.length !== 1) {
      throw Object.assign(
        new Error(`expected one held ${FORGE.coalName}, found ${heldCoals.length}`),
        { code: ITERATIVE_FORGE_CODES.HELD_NOT_ONE }
      );
    }
    return {
      systemId: forge.systemId,
      recipeId: forge.recipeId,
      itemIds: forge.itemIds,
      coalItemId: heldCoals[0].id,
    };
  });
}

/** The run's counters as `page` reads them, freshly from the actor flag. */
async function readCounters(page, { crafterId, runId }) {
  return await page.evaluate(
    ({ crafterId, runId }) => {
      const crafter = game.actors.get(crafterId);
      const manager = game.fabricate.getCraftingRunManager();
      manager.invalidateCache?.(crafter.id);
      const run = manager.getActiveRun(crafter, runId);
      return {
        counters: foundry.utils.deepClone(run?.steps?.[0]?.iterative?.counters ?? null),
        runRevision: run?.runRevision ?? null,
        log: run?.steps?.[0]?.iterative?.log?.length ?? 0,
      };
    },
    { crafterId, runId }
  );
}

async function joinAs(page, userLabel) {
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

/**
 * One `takeCraftingAction` from `clientPage`, answering the reply's facts, its attempt's `check`,
 * its `circumstance`, and the chat messages it added by id: `posted`, and the newest one's roll
 * count and author; `postedByMe`, `myLastRolls` and `formula` (the first roll's) read only those
 * `clientPage`'s user authored.
 */
export async function takeFrom(
  clientPage,
  { crafterId, runId, actionId, attemptId, expectedRevision, materialChoices }
) {
  return await clientPage.evaluate(
    async ({ crafterId, runId, actionId, attemptId, expectedRevision, materialChoices }) => {
      const before = new Set(game.messages.contents.map((message) => message.id));
      const reply = await game.fabricate.takeCraftingAction({
        actorId: crafterId,
        runId,
        actionId,
        attemptId,
        expectedRevision,
        materialChoices,
        interactive: false,
      });
      const added = game.messages.contents.filter((message) => !before.has(message.id));
      const last = added.at(-1);
      const mine = added.filter((message) => message.author?.id === game.user.id);
      const check = reply?.iterative?.attempt?.check ?? null;
      return {
        success: reply?.success ?? null,
        reason: reply?.reason ?? null,
        message: reply?.message ?? null,
        attempt: reply?.iterative?.attempt?.attempt ?? null,
        check,
        checked: check !== null,
        posted: added.length,
        lastRolls: last?.rolls?.length ?? 0,
        formula: mine.at(-1)?.rolls?.[0]?.formula ?? null,
        circumstance: reply?.iterative?.attempt?.circumstance ?? null,
        lastByMe: last?.author?.id === game.user.id,
        postedByMe: mine.length,
        myLastRolls: mine.at(-1)?.rolls?.length ?? 0,
        needsOwner: game.i18n.localize('FABRICATE.App.Journal.Actions.NeedsOwner'),
      };
    },
    { crafterId, runId, actionId, attemptId, expectedRevision, materialChoices }
  );
}

/** The workpiece the Journal listing offers `page`'s user, freshly read. */
async function readListing(page, { crafterId, runId }) {
  return await page.evaluate(
    ({ crafterId, runId }) => {
      game.fabricate.getCraftingRunManager().invalidateCache?.(crafterId);
      const listing = game.fabricate.listJournalForActor({ rememberedActorId: crafterId });
      const run = (listing?.activeRuns ?? []).find((entry) => entry.id === runId);
      return {
        found: Boolean(run),
        iterative: Boolean(run?.iterative),
        takeAction: run?.actions?.takeAction ?? null,
        attempts: run?.iterative?.attempts?.length ?? null,
        runRevision: run?.runRevision ?? null,
      };
    },
    { crafterId, runId }
  );
}

async function proveStarted(ctx, forge) {
  const { crafterId } = ctx.shared.cleanup;
  const started = await startIterativeCraft(ctx.page, { crafterId, recipeId: forge.recipeId });
  const read = await readCounters(ctx.page, { crafterId, runId: started.runId });
  if (
    JSON.stringify(read.counters) !==
    '[{"counterId":"heat","value":0},{"counterId":"fuel","value":6}]'
  ) {
    throw new Error(`the started state holds ${JSON.stringify(read.counters)}`);
  }
  return { runId: started.runId };
}

async function proveObserverRefused(ctx, staged) {
  const before = await readCounters(ctx.page, {
    ...staged,
    crafterId: ctx.shared.cleanup.crafterId,
  });
  const observer = await joinAs(ctx.page, OBSERVER);
  try {
    const reply = await takeFrom(observer.clientPage, {
      ...staged,
      crafterId: ctx.shared.cleanup.crafterId,
      actionId: 'stoke',
    });
    if (reply.success !== false || reply.message !== reply.needsOwner) {
      throw new Error(`the observer was answered ${JSON.stringify(reply)}`);
    }
    const errors = observer.errors();
    if (errors.length > 0) throw new Error(`the observer client logged: ${errors.join(' | ')}`);
    const after = await readCounters(ctx.page, {
      ...staged,
      crafterId: ctx.shared.cleanup.crafterId,
    });
    if (after.runRevision !== before.runRevision)
      throw new Error('the observer call changed the run');
    return { message: reply.message };
  } finally {
    await observer.context.close().catch(() => {});
  }
}

/** A checked attempt's roll is posted once, by the player; an unchecked one posts nothing. */
function assertPosted(actionId, reply) {
  const posted =
    actionId === 'hammer'
      ? reply.posted === 1 && reply.lastRolls === 1 && reply.lastByMe
      : reply.posted === 0;
  if (!posted) throw new Error(`${actionId} posted ${JSON.stringify(reply)}`);
}

/** The player's listing offers the workpiece, with its three attempts, at the GM's revision. */
function assertListing(listing, gm) {
  const ok =
    listing.found &&
    listing.iterative &&
    listing.takeAction === true &&
    listing.attempts === ATTEMPTS.length &&
    listing.runRevision === gm.runRevision;
  if (!ok) throw new Error(`the player's listing holds ${JSON.stringify(listing)}`);
}

/** A fresh attempt of the unchecked action at the pre-attempt revision is stale, and changes nothing. */
async function proveStale(ctx, player, staged, expectedRevision) {
  const { crafterId } = ctx.shared.cleanup;
  const before = await readCounters(ctx.page, { ...staged, crafterId });
  const reply = await withinTime(
    takeFrom(player.clientPage, {
      ...staged,
      crafterId,
      actionId: 'stoke',
      attemptId: `smoke-stale-${Date.now()}`,
      expectedRevision,
    }),
    60_000,
    'the stale attempt never answered'
  );
  const after = await readCounters(ctx.page, { ...staged, crafterId });
  if (
    reply.success !== false ||
    reply.reason !== 'stale-run' ||
    reply.posted !== 0 ||
    after.runRevision !== before.runRevision
  ) {
    throw new Error(`the stale attempt was answered ${JSON.stringify({ reply, before, after })}`);
  }
}

/**
 * What `feed` changes, as `page` reads it freshly: the counters and revision, the newest log
 * entry's `used`, the run's journal effects, and the crafter's Items. `journal` is the whole
 * `executionJournal`, to compare for no write; `coalHeld` is the one Items-collection check of
 * the Coal (no `fromUuid`).
 */
async function readMaterialState(page, { crafterId, runId, coalItemId }) {
  return await page.evaluate(
    ({ crafterId, runId, coalItemId }) => {
      const crafter = game.actors.get(crafterId);
      const manager = game.fabricate.getCraftingRunManager();
      manager.invalidateCache?.(crafter.id);
      const run = manager.getActiveRun(crafter, runId);
      const iterative = run?.steps?.[0]?.iterative;
      const journal = run?.executionJournal ?? null;
      return {
        counters: foundry.utils.deepClone(iterative?.counters ?? null),
        runRevision: run?.runRevision ?? null,
        log: iterative?.log?.length ?? 0,
        used: foundry.utils.deepClone(iterative?.log?.at(-1)?.used ?? null),
        journal: JSON.stringify(journal),
        journalStatus: journal?.status ?? null,
        consumed: (journal?.effects ?? [])
          .filter((effect) => effect?.effectId === 'consume-materials')
          .map((effect) => effect?.receipt?.items?.length ?? 0),
        itemCount: crafter.items.size,
        coalHeld: Boolean(crafter.items.get(coalItemId)),
      };
    },
    { crafterId, runId, coalItemId }
  );
}

/** Waits for `page`'s copy of the crafter to drop the Coal Item, which a GM's delete reaches late. */
async function awaitCoalGone(page, { crafterId, coalItemId }) {
  return await page.evaluate(
    async ({ crafterId, coalItemId }) => {
      const crafter = game.actors.get(crafterId);
      const deadline = Date.now() + 10_000;
      while (crafter.items.get(coalItemId) && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return !crafter.items.get(coalItemId);
    },
    { crafterId, coalItemId }
  );
}

const fuelPicks = () => [{ materialId: FEED.materialId, optionId: FEED.optionId }];

/** `feed`, taken once with the player's choice, used up the crafter's Coal and journaled doing so. */
async function proveMaterialUsed(ctx, player, staged, forge) {
  const { crafterId } = ctx.shared.cleanup;
  const ids = { ...staged, crafterId, coalItemId: forge.coalItemId };
  const before = await readMaterialState(ctx.page, ids);
  if (!before.coalHeld) throw new Error('the crafter holds no Coal to use up');
  const reply = await withinTime(
    takeFrom(player.clientPage, {
      ...staged,
      crafterId,
      actionId: FEED.actionId,
      attemptId: `smoke-feed-${Date.now()}`,
      expectedRevision: before.runRevision,
      materialChoices: fuelPicks(),
    }),
    60_000,
    'the feed attempt never answered'
  );
  if (reply.success !== true) throw new Error(`feed refused: ${reply.reason} ${reply.message}`);
  if (!(await awaitCoalGone(player.clientPage, ids))) {
    throw new Error('the player still sees the Coal Item after the feed');
  }
  const after = await readMaterialState(ctx.page, ids);
  const [row] = after.used ?? [];
  const usedOnce =
    after.used?.length === 1 &&
    row.materialId === FEED.materialId &&
    row.optionId === FEED.optionId &&
    row.quantity === 1;
  const journaled =
    after.journalStatus === 'committed' &&
    after.consumed.length > before.consumed.length &&
    after.consumed.every((items) => items > 0);
  if (after.coalHeld || after.log !== before.log + 1 || !usedOnce || !journaled) {
    throw new Error(`the feed left ${JSON.stringify({ before, after })}`);
  }
  return after;
}

/** A second `feed`, with no Coal left, is refused `material-short` and writes nothing. */
async function proveMaterialShort(ctx, player, staged, forge, used) {
  const { crafterId } = ctx.shared.cleanup;
  const ids = { ...staged, crafterId, coalItemId: forge.coalItemId };
  const reply = await withinTime(
    takeFrom(player.clientPage, {
      ...staged,
      crafterId,
      actionId: FEED.actionId,
      attemptId: `smoke-feed-short-${Date.now()}`,
      expectedRevision: used.runRevision,
      materialChoices: fuelPicks(),
    }),
    60_000,
    'the short feed attempt never answered'
  );
  const after = await readMaterialState(ctx.page, ids);
  const unchanged =
    after.runRevision === used.runRevision &&
    after.log === used.log &&
    after.itemCount === used.itemCount &&
    after.journal === used.journal;
  if (reply.success !== false || reply.reason !== 'material-short' || reply.posted !== 0) {
    throw new Error(`the short feed was answered ${JSON.stringify(reply)}`);
  }
  if (!unchanged) throw new Error(`the short feed wrote ${JSON.stringify({ used, after })}`);
}

/** Both pages read the run as the feed left it, with no reload. */
async function assertPagesAgree(ctx, player, staged, forge) {
  const ids = { ...staged, crafterId: ctx.shared.cleanup.crafterId, coalItemId: forge.coalItemId };
  const gm = await readMaterialState(ctx.page, ids);
  const seen = await readMaterialState(player.clientPage, ids);
  const same = [
    'counters',
    'runRevision',
    'log',
    'used',
    'itemCount',
    'journalStatus',
    'consumed',
  ].every((key) => JSON.stringify(gm[key]) === JSON.stringify(seen[key]));
  if (!same || seen.coalHeld) {
    throw new Error(`the player reads ${JSON.stringify(seen)} against ${JSON.stringify(gm)}`);
  }
}

/**
 * The material probe: `feed` uses up the crafter's one Coal under the player's choice, a second
 * `feed` is refused `material-short` with nothing written, and both pages read the same run.
 */
async function proveMaterials(ctx, player, staged, forge) {
  const started = Date.now();
  const { crafterId } = ctx.shared.cleanup;
  try {
    const used = await proveMaterialUsed(ctx, player, staged, forge);
    await proveMaterialShort(ctx, player, staged, forge, used);
    await assertPagesAgree(ctx, player, staged, forge);
  } finally {
    await ctx.page
      .evaluate(
        async ({ crafterId, coalItemId }) => {
          const left = game.actors.get(crafterId)?.items.get(coalItemId);
          if (left) await left.delete();
        },
        { crafterId, coalItemId: forge.coalItemId }
      )
      .catch(() => {});
  }
  const wallMs = Date.now() - started;
  process.stdout.write(`  Iterative materials probe: ${wallMs} ms\n`);
  return { wallMs };
}

/**
 * The player's own client: the workpiece's action cards in the Journal, then its Crafting detail.
 * A profile that takes no screenshots returns before touching the player's client.
 */
export async function capturePlayerWorkpiece(ctx, player, { crafterId, runId, recipeId }) {
  if (!ctx.profile.RUN_SCREENSHOT_PHASES) return;
  const { screenshot } = ctx;
  const page = player.clientPage;
  const app = page.locator('#fabricate-app');
  const open = (tab) =>
    page.evaluate(
      async ({ tab, crafterId }) => {
        await game.fabricate.setSelectedGatheringActorId(crafterId);
        await game.fabricate.api.getFabricateAppClass().show(tab);
      },
      { tab, crafterId }
    );
  await open('journal');
  await app.waitFor({ state: 'visible', timeout: 15_000 });
  await app
    .locator('[data-journal-state="populated"]')
    .first()
    .waitFor({ state: 'visible', timeout: 15_000 });
  await app.locator(`.journal-run-card[data-run-id="${runId}"]`).first().click();
  await app
    .locator('[data-workpiece] [data-iterative-action="hammer"] button')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'player-journal-iterative-cards');

  await open('crafting');
  await openCraftingLibrary(app);
  await app.locator('.crafting-browser-search input').first().fill(FORGE.recipeName);
  await app
    .locator(`.crafting-recipe-row[data-recipe-id="${recipeId}"] .crafting-recipe-row-main`)
    .first()
    .click({ timeout: 5000 });
  await app
    .locator(
      '[data-recipe-detail-mode="iterative"]:has([data-iterative-face="workpiece"]) [data-crafting-continue]'
    )
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'player-crafting-iterative-in-progress');
}

async function provePlayerAttempts(ctx, staged, forge) {
  const { crafterId } = ctx.shared.cleanup;
  const player = await joinAs(ctx.page, PLAYER);
  const started = Date.now();
  try {
    const preAttempt = await readCounters(ctx.page, { ...staged, crafterId });
    const replies = [];
    for (const actionId of ATTEMPTS) {
      const reply = await withinTime(
        takeFrom(player.clientPage, { ...staged, crafterId, actionId }),
        60_000,
        `the ${actionId} attempt never answered`
      );
      if (reply.success !== true) throw new Error(`${actionId} refused: ${reply.reason}`);
      assertPosted(actionId, reply);
      replies.push(reply);
    }
    if (!replies[1].checked) throw new Error('the hammer attempt carried no check');
    const gm = await readCounters(ctx.page, { ...staged, crafterId });
    const seen = await readCounters(player.clientPage, { ...staged, crafterId });
    if (
      gm.log !== ATTEMPTS.length ||
      JSON.stringify(seen.counters) !== JSON.stringify(gm.counters)
    ) {
      throw new Error(`the player reads ${JSON.stringify(seen)} against ${JSON.stringify(gm)}`);
    }
    assertListing(await readListing(player.clientPage, { ...staged, crafterId }), gm);
    await proveStale(ctx, player, staged, preAttempt.runRevision);
    await capturePlayerWorkpiece(ctx, player, { ...staged, crafterId, recipeId: forge.recipeId });
    await runStep(ctx, 'iterative-attempts-materials', () =>
      proveMaterials(ctx, player, staged, forge)
    );
    await runStep(ctx, 'iterative-attempts-supply', () =>
      proveSessionSupply(ctx, player, staged, forge)
    );
    await runStep(ctx, 'iterative-attempts-rest', () => proveRest(ctx, player, forge));
    await runStep(ctx, 'iterative-attempts-difficulty', () =>
      proveActionDifficulty(ctx, player, forge, takeFrom)
    );
    await runStep(ctx, 'iterative-attempts-circumstance', () =>
      proveCircumstances(ctx, player, takeFrom)
    );
    await runStep(ctx, 'iterative-attempts-macros', () =>
      proveResultMacros(ctx, player, forge, takeFrom)
    );
    await runStep(ctx, 'iterative-attempts-prerequisites-and-start-rules', () =>
      provePrerequisites(ctx, player, takeFrom)
    );
    // The statuses step reloads the player client, so it runs last.
    await runStep(ctx, 'iterative-attempts-statuses', () =>
      proveStatuses(ctx, player, forge, staged, takeFrom)
    );
    const errors = player.errors();
    if (errors.length > 0) throw new Error(`the player client logged: ${errors.join(' | ')}`);
    const wallMs = Date.now() - started;
    process.stdout.write(`  Iterative attempts walk: ${wallMs} ms\n`);
    return { wallMs, counters: gm.counters };
  } finally {
    await player.context.close().catch(() => {});
  }
}

/**
 * Foundry's dice contract the Preview relies on, read on the GM page alone: a seeded twister is
 * deterministic and bounded, the die mapping is stated inline (the smoke cannot import module
 * source), and a twister draw never reaches `CONFIG.Dice.randomUniform`, which a `Roll` does.
 */
async function proveDiceContract(page) {
  const facts = await page.evaluate(async () => {
    const FACES = 20;
    const draw = (seed, count) => {
      const twister = new foundry.dice.MersenneTwister(seed);
      return Array.from({ length: count }, () => twister.random());
    };
    const face = (u) => Math.ceil((1 - u) * FACES);
    const json = (values) => JSON.stringify(values);
    const [first, again, other] = [draw(7, 5), draw(7, 5), draw(8, 5)];
    const original = CONFIG.Dice.randomUniform;
    let calls = 0;
    CONFIG.Dice.randomUniform = (...args) => {
      calls += 1;
      return original.apply(CONFIG.Dice, args);
    };
    let counted;
    try {
      await new Roll('1d20').evaluate({ allowInteractive: false });
      const afterRoll = calls;
      draw(7, 10);
      counted = { afterRoll, afterDraws: calls };
    } finally {
      CONFIG.Dice.randomUniform = original;
    }
    return {
      same: json(first) === json(again),
      inRange: [...first, ...other].every((u) => u >= 0 && u < 1),
      otherDiffers: json(first) !== json(other),
      facesSame: json(first.map(face)) === json(again.map(face)),
      facesInRange: first.every((u) => face(u) >= 1 && face(u) <= FACES),
      ...counted,
      restored: CONFIG.Dice.randomUniform === original,
    };
  });
  const ok =
    facts.same &&
    facts.inRange &&
    facts.otherDiffers &&
    facts.facesSame &&
    facts.facesInRange &&
    facts.afterRoll === 1 &&
    facts.afterDraws === 1 &&
    facts.restored;
  if (!ok) throw new Error(`the dice contract read ${JSON.stringify(facts)}`);
  return facts;
}

export async function runIterativeAttempts(ctx) {
  const { page } = ctx;
  const { cleanup } = ctx.shared;
  process.stdout.write('  Proving Iterative Attempts...\n');
  await dismissStandingPrompts(page);
  let forge;
  try {
    forge = await seedAttemptsForge(page, cleanup.crafterId, cleanupRegister(cleanup));
  } catch (error) {
    ctx.results.steps.push({
      step: 'iterative-attempts-seed',
      passed: false,
      error: error.message,
    });
    return;
  }
  try {
    let staged = null;
    await runStep(ctx, 'iterative-attempts-start', async () => {
      staged = await proveStarted(ctx, forge);
      return staged;
    });
    await runStep(ctx, 'iterative-attempts-observer-refused', () => {
      if (!staged) throw new Error('the iterative run never started');
      return proveObserverRefused(ctx, staged);
    });
    await runStep(ctx, 'iterative-attempts-player', () => {
      if (!staged) throw new Error('the iterative run never started');
      return provePlayerAttempts(ctx, staged, forge);
    });
    await runStep(ctx, 'iterative-preview-dice', () => proveDiceContract(page));
  } finally {
    await closeOpenApplications(page).catch(() => {});
    await awaitPageResponsive(page).catch((error) => {
      ctx.results.steps.push({
        step: 'iterative-attempts-gm-responsive',
        passed: false,
        error: error.message,
      });
    });
  }
}
