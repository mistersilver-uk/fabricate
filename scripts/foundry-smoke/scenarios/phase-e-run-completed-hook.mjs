/**
 * Phase E's public run completion hook, `fabricate.crafting.runCompleted`, recorded on the GM and on
 * a second client joined as the crafter's owning player. A player's versioned craft is announced
 * once on the GM and never on the player; an award choice is announced only once the player
 * settles it; a world-time stage is announced once, as timed, on the GM, though every client asks
 * the GM to resolve it; and a player's salvage is announced on the player's client only. Each
 * recorded payload is frozen and names created items that already exist. Asserted in every
 * profile; nothing is captured.
 */

import { dismissStandingPrompts, withinTime } from '../pageOps/chatCardCrafts.mjs';
import {
  cleanupRegister,
  createRecipe,
  giveHeld,
  grantKnowledge,
  heldCopy,
  restoreLearnedRecipes,
  seedWithRollback,
} from '../pageOps/iterativeForge.mjs';
import { awaitPageResponsive } from '../pageOps/joinedClient.mjs';
import { closeOpenApplications } from '../pageOps/pageLifecycle.mjs';

import { joinAs, runStep, seedAwardForge } from './phase-e-award-choice.mjs';

const HOOK_FORGE = Object.freeze({
  name: 'Smoke Run Hook Forge',
  tokenName: 'Smoke Run Hook Token',
  charmName: 'Smoke Run Hook Charm',
});
const PLAYER = 'Fabricate Gatherer';
const HOOK = 'fabricate.crafting.runCompleted';
const LOG = '__fabricateRunCompletedLog';
const PICK_ID = 'smoke-award-pick';
// One each for the player's craft and the salvage; the seed holds the choice's.
const EXTRA_TOKENS = 2;
const TIMED_SECONDS = 60;
const POLL_MS = 250;
const DWELL_MS = 1500;

/**
 * A recorder on `page` that snapshots each announcement when it fires: who published it, whether
 * it is frozen and whether its created items already resolve. Installed once per page.
 */
async function installRecorder(page) {
  await page.evaluate(
    ({ hook, log }) => {
      if (globalThis[log]) return;
      globalThis[log] = [];
      globalThis[`${log}Id`] = Hooks.on(hook, (payload) => {
        globalThis[log].push({
          runId: payload.runId,
          kind: payload.kind,
          status: payload.status,
          recipeId: payload.recipeId,
          sourceComponentId: payload.sourceComponentId ?? null,
          initiatedBy: payload.initiatedBy,
          viewerId: payload.viewerId,
          frozen: Object.isFrozen(payload) && Object.isFrozen(payload.createdItems),
          itemsResolve: payload.createdItems.every(
            (entry) => !entry.itemUuid || Boolean(fromUuidSync(entry.itemUuid))
          ),
          createdCount: payload.createdItems.length,
        });
      });
    },
    { hook: HOOK, log: LOG }
  );
}

/** Removes `page`'s recorder and its log, so a later scenario on the page records nothing here. */
async function removeRecorder(page) {
  await page.evaluate(
    ({ hook, log }) => {
      if (globalThis[`${log}Id`] !== undefined) Hooks.off(hook, globalThis[`${log}Id`]);
      delete globalThis[`${log}Id`];
      delete globalThis[log];
    },
    { hook: HOOK, log: LOG }
  );
}

/** The announcements `page` recorded that `match` (`recipeId` or `sourceComponentId`) names. */
async function recorded(page, match) {
  return await page.evaluate(
    ({ log, match }) =>
      (globalThis[log] ?? []).filter((entry) =>
        Object.entries(match).every(([key, value]) => entry[key] === value)
      ),
    { log: LOG, match }
  );
}

/**
 * Both pages' announcements for `match`, once `page`'s count reaches `expected` (or the timeout
 * passes) and then holds across a dwell, so a late duplicate on either client is seen.
 */
async function settledCounts(gm, player, match, expected, { onPlayer = false } = {}) {
  const watched = onPlayer ? player : gm;
  const started = Date.now();
  while ((await recorded(watched, match)).length < expected && Date.now() - started < 20_000) {
    await watched.waitForTimeout(POLL_MS);
  }
  await watched.waitForTimeout(DWELL_MS);
  return { gm: await recorded(gm, match), player: await recorded(player, match) };
}

/** The first fault in one announcement list, measured against its expected count and fields. */
function announcementFault(label, entries, expected, fields = {}) {
  if (entries.length !== expected) {
    return `${label} recorded ${entries.length} announcements, not ${expected}`;
  }
  for (const entry of entries) {
    if (!entry.frozen) return `${label} recorded a payload that is not frozen`;
    if (!entry.itemsResolve) return `${label} recorded created items that do not resolve`;
    if (fields.created && entry.createdCount === 0) return `${label} recorded no created items`;
    const wrong = Object.entries(fields).find(
      ([key, value]) => key !== 'created' && entry[key] !== value
    );
    if (wrong) return `${label} recorded ${wrong[0]} ${entry[wrong[0]]}, not ${wrong[1]}`;
  }
  return null;
}

function assertAnnouncements(checks) {
  const fault = checks.map((check) => announcementFault(...check)).find(Boolean);
  if (fault) throw new Error(fault);
}

/** The crafter's latest run of `recipeId`, active or archived, as `page` reads it. */
async function latestRun(page, crafterId, recipeId) {
  return await page.evaluate(
    ({ crafterId, recipeId }) => {
      const crafter = game.actors.get(crafterId);
      const manager = game.fabricate.getCraftingRunManager();
      manager.invalidateCache?.(crafter.id);
      const run = [...manager.getActiveRuns(crafter), ...manager.getRunHistory(crafter)].findLast(
        (entry) => entry?.recipeId === recipeId
      );
      return run ? { id: run.id, status: run.status, runRevision: run.runRevision } : null;
    },
    { crafterId, recipeId }
  );
}

/** Craft `recipeId` for the crafter from `page`, through the public facade. */
async function craftFrom(page, crafterId, recipeId) {
  return await withinTime(
    page.evaluate(
      async ({ crafterId, recipeId }) => {
        const crafter = game.actors.get(crafterId);
        const recipe = game.fabricate.getRecipeManager().getRecipe(recipeId);
        const result = await game.fabricate.craft(crafter, recipe, {
          interactive: false,
          componentSourceActors: [crafter],
        });
        return { success: result?.success ?? null, message: result?.message ?? null };
      },
      { crafterId, recipeId }
    ),
    60_000,
    'the craft never settled'
  );
}

/** One Journal command for the crafter's run, sent from `page`; resolves to its reply. */
async function commandFrom(page, crafterId, command) {
  return await withinTime(
    page.evaluate(
      async ({ crafterId, command }) =>
        await game.fabricate.executeJournalRunCommand(
          { actorUuid: game.actors.get(crafterId).uuid, runType: 'crafting', ...command },
          { interactive: false }
        ),
      { crafterId, command }
    ),
    60_000,
    `the ${command.action} command never answered`
  );
}

/** Case one: the player's versioned craft is announced once on the GM and never on the player. */
async function provePlayerCraft(ctx, forge, player) {
  const { page } = ctx;
  const answer = await craftFrom(player.clientPage, forge.crafterId, forge.loreId);
  if (answer.success !== true) throw new Error(`the player's craft failed: ${answer.message}`);
  const match = { recipeId: forge.loreId };
  const seen = await settledCounts(page, player.clientPage, match, 1);
  const gmId = await page.evaluate(() => game.user.id);
  assertAnnouncements([
    [
      'the GM',
      seen.gm,
      1,
      { status: 'succeeded', initiatedBy: 'immediate', viewerId: gmId, created: true },
    ],
    ['the player', seen.player, 0],
  ]);
  return { runId: seen.gm[0].runId };
}

/** Case two: the stage that owes the pick announces nothing, and the player's settle does. */
async function proveAwardAfterSettle(ctx, forge, player) {
  const { page } = ctx;
  const answer = await craftFrom(page, forge.crafterId, forge.recipeId);
  if (answer.success !== true) throw new Error(`the choice craft failed: ${answer.message}`);
  const match = { recipeId: forge.recipeId };
  const staged = await settledCounts(page, player.clientPage, match, 0);
  assertAnnouncements([
    ['the GM before the pick', staged.gm, 0],
    ['the player before the pick', staged.player, 0],
  ]);
  const run = await latestRun(page, forge.crafterId, forge.recipeId);
  const settled = await commandFrom(player.clientPage, forge.crafterId, {
    runId: run.id,
    expectedRevision: run.runRevision,
    action: 'chooseAward',
    requestId: `smoke-run-hook-choose-${Date.now()}`,
    payload: { choiceId: PICK_ID, picks: ['charm'] },
  });
  if (settled?.success !== true) throw new Error(`the settle was refused: ${settled?.reason}`);
  const seen = await settledCounts(page, player.clientPage, match, 1);
  assertAnnouncements([
    ['the GM after the pick', seen.gm, 1, { runId: run.id, status: 'succeeded', created: true }],
    ['the player after the pick', seen.player, 0],
  ]);
  return { runId: run.id };
}

/**
 * Case three: a world-time stage is announced once, as timed, on the GM, while the joined player
 * client also asks the GM to resolve it.
 */
async function proveTimedStage(ctx, forge, player) {
  const { page } = ctx;
  const answer = await craftFrom(player.clientPage, forge.crafterId, forge.timedId);
  if (answer.success === false) throw new Error(`the timed craft failed: ${answer.message}`);
  let run = await latestRun(page, forge.crafterId, forge.timedId);
  const mode = await commandFrom(player.clientPage, forge.crafterId, {
    runId: run.id,
    expectedRevision: run.runRevision,
    action: 'setCompletionMode',
    payload: { completionMode: 'worldTime' },
  });
  if (mode?.success !== true) throw new Error(`the completion mode was refused: ${mode?.reason}`);
  run = await latestRun(page, forge.crafterId, forge.timedId);
  if (run.status === 'inProgress') {
    const begin = await commandFrom(player.clientPage, forge.crafterId, {
      runId: run.id,
      expectedRevision: run.runRevision,
      action: 'beginStep',
    });
    if (begin?.success !== true) throw new Error(`the stage did not begin: ${begin?.reason}`);
    run = await latestRun(page, forge.crafterId, forge.timedId);
  }
  if (run.status !== 'waitingTime') {
    throw new Error(`the timed run is ${run.status}, not waitingTime`);
  }
  const match = { recipeId: forge.timedId };
  const early = await settledCounts(page, player.clientPage, match, 0);
  assertAnnouncements([['the GM before time passes', early.gm, 0]]);
  await page.evaluate((seconds) => game.time.advance(seconds), TIMED_SECONDS * 2);
  const seen = await settledCounts(page, player.clientPage, match, 1);
  assertAnnouncements([
    ['the GM', seen.gm, 1, { runId: run.id, status: 'succeeded', initiatedBy: 'timed' }],
    ['the player', seen.player, 0],
  ]);
  return { runId: run.id };
}

/** Case four: the player's salvage runs on the player's client, which alone announces it. */
async function provePlayerSalvage(ctx, forge, player) {
  const { page } = ctx;
  const result = await withinTime(
    player.clientPage.evaluate(
      async ({ crafterId, systemId, componentId }) => {
        const answer = await game.fabricate.salvageComponent({
          actorId: crafterId,
          systemId,
          componentId,
        });
        return { success: answer?.success ?? null, message: answer?.message ?? null };
      },
      { crafterId: forge.crafterId, systemId: forge.systemId, componentId: forge.tokenComponentId }
    ),
    60_000,
    'the player salvage never settled'
  );
  if (result.success !== true) throw new Error(`the salvage failed: ${result.message}`);
  const match = { kind: 'salvage', sourceComponentId: forge.tokenComponentId };
  const seen = await settledCounts(page, player.clientPage, match, 1, { onPlayer: true });
  assertAnnouncements([
    ['the player', seen.player, 1, { status: 'succeeded', initiatedBy: 'immediate' }],
    ['the GM', seen.gm, 0],
  ]);
  return { runId: seen.player[0].runId };
}

/**
 * On top of the award forge: a timed recipe, knowledge of every recipe, two more held tokens,
 * and the token salvaging into one charm with no check. Answers the ids the cases read. The award
 * seed rolls itself back; a throw after it deletes what both made and restores the world.
 */
async function seedHookForge(ctx) {
  const { page } = ctx;
  const { cleanup } = ctx.shared;
  return await seedWithRollback(page, cleanupRegister(cleanup), async (track, onRollback) => {
    const forge = {
      ...HOOK_FORGE,
      crafterId: cleanup.crafterId,
      ...(await seedAwardForge(page, cleanup.crafterId, HOOK_FORGE, track)),
    };
    onRollback(() => restoreWorld(ctx, forge));
    await extendForge(page, forge, track);
    return forge;
  });
}

/**
 * A minute at the bench for one charm. World time completes only a stage that takes no input, and
 * only an explicit step may hold an ingredient set with nothing in it.
 */
export function timedRecipeData({ systemId, charmComponentId }, img) {
  return {
    name: 'Smoke run hook timed',
    description: 'A minute at the bench, one charm.',
    craftingSystemId: systemId,
    img,
    steps: [
      {
        name: 'Bench',
        ingredientSets: [{ ingredientGroups: [] }],
        resultGroups: [
          { name: 'Charm', results: [{ componentId: charmComponentId, quantity: 1 }] },
        ],
        timeRequirement: { minutes: TIMED_SECONDS / 60, hours: 0, days: 0, months: 0, years: 0 },
      },
    ],
  };
}

/** The timed recipe, the knowledge, the extra tokens and the salvage the cases need. */
async function extendForge(page, forge, track) {
  const token = await page.evaluate((id) => {
    const { name, type, img, uuid } = game.items.get(id);
    return { name, type, img, uuid };
  }, forge.itemIds[0]);
  forge.timedId = await createRecipe(page, timedRecipeData(forge, token.img), track);
  for (const recipeId of [forge.loreId, forge.timedId]) {
    await grantKnowledge(page, { actorId: forge.crafterId, recipeId });
  }
  await giveHeld(
    page,
    forge.crafterId,
    Array.from({ length: EXTRA_TOKENS }, () => heldCopy(token)),
    track
  );
  await armTokenSalvage(page, forge);
}

/** Salvage on for the forge, with no check, and its token salvaging into one charm. */
async function armTokenSalvage(page, forge) {
  await page.evaluate(
    async ({ systemId, tokenComponentId, charmComponentId }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const system = csm.getSystem(systemId);
      const check = system.salvageCraftingCheck ?? {};
      await csm.updateSystem(systemId, {
        features: { ...system.features, salvage: true },
        salvageResolutionMode: 'simple',
        salvageCraftingCheck: { ...check, enabled: false, simple: { ...check.simple } },
      });
      await csm.updateItem(systemId, tokenComponentId, {
        salvage: {
          enabled: true,
          ingredientQuantity: 1,
          resultGroups: [
            { name: 'Charm', results: [{ componentId: charmComponentId, quantity: 1 }] },
          ],
        },
      });
    },
    {
      systemId: forge.systemId,
      tokenComponentId: forge.tokenComponentId,
      charmComponentId: forge.charmComponentId,
    }
  );
}

/** The currency ladder, the crafter's gp and learned recipes, its charms and left tokens, restored. */
async function restoreWorld(ctx, forge) {
  try {
    const { snapshot, crafterId } = forge;
    await restoreLearnedRecipes(ctx.page, crafterId, snapshot.learned);
    await ctx.page.evaluate(
      async ({ crafterId, snapshot, names }) => {
        await game.settings.set('fabricate', 'currencyConfig', snapshot.currency);
        await game.fabricate.getCurrencyConfigStore?.()?.load?.();
        const crafter = game.actors.get(crafterId);
        if (snapshot.gp !== null) await crafter.update({ 'system.currency.gp': snapshot.gp });
        const left = crafter.items.contents.filter((item) => names.includes(item.name));
        if (left.length > 0) {
          await crafter.deleteEmbeddedDocuments(
            'Item',
            left.map((item) => item.id)
          );
        }
      },
      { crafterId, snapshot, names: [forge.charmName, forge.tokenName] }
    );
  } catch (error) {
    ctx.results.steps.push({ step: 'run-hook-restore', passed: false, error: error.message });
  }
}

export async function runRunCompletedHook(ctx) {
  const { page } = ctx;
  process.stdout.write('  Proving the run completion hook...\n');
  await dismissStandingPrompts(page);
  let forge;
  try {
    forge = await seedHookForge(ctx);
  } catch (error) {
    ctx.results.steps.push({ step: 'run-hook-seed', passed: false, error: error.message });
    return;
  }
  let player = null;
  try {
    await installRecorder(page);
    player = await joinAs(page, PLAYER);
    await installRecorder(player.clientPage);
    await runStep(ctx, 'run-hook-player-craft', () => provePlayerCraft(ctx, forge, player));
    await runStep(ctx, 'run-hook-award-after-settle', () =>
      proveAwardAfterSettle(ctx, forge, player)
    );
    await runStep(ctx, 'run-hook-timed-stage', () => proveTimedStage(ctx, forge, player));
    await runStep(ctx, 'run-hook-player-salvage', () => provePlayerSalvage(ctx, forge, player));
    await runStep(ctx, 'run-hook-player-console', () => {
      const errors = player.errors();
      if (errors.length > 0) throw new Error(`the player client logged: ${errors.join(' | ')}`);
      return {};
    });
  } finally {
    await player?.context.close().catch(() => {});
    await removeRecorder(page).catch(() => {});
    await restoreWorld(ctx, forge);
    await closeOpenApplications(page).catch(() => {});
    await awaitPageResponsive(page).catch((error) => {
      ctx.results.steps.push({
        step: 'run-hook-gm-responsive',
        passed: false,
        error: error.message,
      });
    });
  }
}
