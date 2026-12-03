/**
 * Phase E's iterative result-macro probe on the Iterative Attempts forge (issue 3020), taken from
 * the player's client. A script macro linked on the recipe's result reads the step's final Heat,
 * tries to overwrite it with 999 and returns three flags for the produced Item: the archived final
 * Heat, how the step ended and whether the award ran on a GM client. The same craft with the
 * feature off writes none of them. A run record whose result a player rewrote to link a foreign
 * macro skips it, with a console warning on the GM page. Both Macros are deleted and the feature
 * is restored whatever happens.
 */

import { ITERATIVE_MACRO_SMOKE_RECIPE } from '../fixtures/iterativeLibrary.mjs';
import { withinTime } from '../pageOps/chatCardCrafts.mjs';

import { awaitRunSeen } from './phase-e-iterative-difficulty.mjs';
import { startIterativeCraft, withRestore } from './phase-e-iterative-supply-rest.mjs';

const MACRO = Object.freeze({
  ingotName: 'Smoke Macro Ingot',
  barName: 'Smoke Macro Bar',
  recipeName: 'Smoke iterative macro',
  linkedName: 'Smoke Result Macro',
  foreignName: 'Smoke Foreign Result Macro',
  ending: 'stoke',
});
export const MACRO_FLAGS = Object.freeze({
  heat: 'smokeHeat',
  end: 'smokeEnd',
  gm: 'smokeGm',
  forged: 'smokeForged',
});
const WARNING = /^\[warning\].*not linked by the live world data, so it was skipped/;

/** The linked macro: reads Heat, tries to overwrite it, and returns the three flags. */
export const LINKED_MACRO_COMMAND = `const heat = context.iterative.counters.heat;
context.iterative.counters.heat = 999;
return {
  "flags.world.${MACRO_FLAGS.heat}": heat,
  "flags.world.${MACRO_FLAGS.end}": context.iterative.terminal.kind,
  "flags.world.${MACRO_FLAGS.gm}": game.user.isGM,
};`;

/** The foreign macro a forged run record links: it would set one flag if it ever ran. */
export const FOREIGN_MACRO_COMMAND = `return { "flags.world.${MACRO_FLAGS.forged}": true };`;

function fail(what, read) {
  throw new Error(`${what} read ${JSON.stringify(read)}`);
}

/** The final Heat of an archived run's first step, else `null`. */
export function archivedHeat(archived) {
  const row = archived?.steps?.[0]?.iterative?.counters?.find(
    (entry) => entry?.counterId === 'heat'
  );
  return Number.isFinite(row?.value) ? row.value : null;
}

/**
 * Throws unless the Item's flags equal the archived final Heat, `'success'` and `true`, and that
 * Heat is not the 999 the macro tried to write back.
 */
export function judgeLinkedCraft(read) {
  const flags = read.flags ?? {};
  const ok =
    read.found === true &&
    Number.isFinite(read.archivedHeat) &&
    read.archivedHeat !== 999 &&
    flags[MACRO_FLAGS.heat] === read.archivedHeat &&
    flags[MACRO_FLAGS.end] === 'success' &&
    flags[MACRO_FLAGS.gm] === true;
  if (!ok) fail('the linked craft', read);
}

/** Throws unless the produced Item carries none of the macros' flags. */
export function judgeNoFlags(what, read) {
  const flags = read.flags ?? {};
  const set = Object.values(MACRO_FLAGS).filter((key) => key in flags);
  if (read.found !== true || set.length > 0) fail(what, read);
}

/** Throws unless the console lines added since the take hold the skipped-macro warning. */
export function judgeSkipWarning(lines) {
  if (lines.every((line) => !WARNING.test(line))) {
    throw new Error(`no skipped-macro warning in ${JSON.stringify(lines)}`);
  }
}

/** The recipe's result groups with `uuid` linked on the first group's first result. */
export function withLinkedResult(resultGroups, uuid) {
  const groups = structuredClone(resultGroups);
  groups[0].results[0].propertyMacroUuid = uuid;
  return groups;
}

/** The GM creates a script Macro; answers its uuid. */
async function createScriptMacro(page, name, command) {
  return await page.evaluate(
    async ({ name, command }) => {
      const macro = await Macro.create({ name, type: 'script', command });
      return { id: macro.id, uuid: macro.uuid };
    },
    { name, command }
  );
}

/** The component and recipe: single creates, three ingots on the crafter, none linked yet. */
async function seedMacroRecipe(page, { crafterId, systemId }) {
  return await page.evaluate(
    async ({ crafterId, systemId, names, recipeBlock }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const types = [...(game.documentTypes?.Item ?? [])];
      const type = types.includes('loot') ? 'loot' : types[0] || 'loot';
      const img = 'icons/commodities/metal/ingot-iron.webp';
      const create = async (name) => (await Item.createDocuments([{ name, type, img }]))[0];
      const ingot = await create(names.ingotName);
      const bar = await create(names.barName);
      const ingotId = (await csm.addItemFromUuid(systemId, ingot.uuid)).item.id;
      const barComponentId = (await csm.addItemFromUuid(systemId, bar.uuid)).item.id;
      const recipe = await game.fabricate.getRecipeManager().createRecipe({
        name: names.recipeName,
        description: 'One stoke ends the step.',
        craftingSystemId: systemId,
        img,
        ingredientSets: [
          {
            ingredientGroups: [
              {
                name: 'Ingot',
                options: [{ quantity: 1, match: { type: 'component', componentId: ingotId } }],
              },
            ],
          },
        ],
        resultGroups: [
          {
            name: 'Bar',
            producedWhen: [{ end: 'success', rules: [] }],
            results: [{ componentId: barComponentId, quantity: 1 }],
          },
        ],
        iterative: recipeBlock,
      });
      // One ingot per craft: linked, feature off, forged.
      const ingots = [1, 2, 3].map(() => ({
        name: ingot.name,
        type,
        img,
        flags: { core: { sourceId: ingot.uuid } },
      }));
      await game.actors.get(crafterId).createEmbeddedDocuments('Item', ingots);
      return { recipeId: recipe.id, itemIds: [ingot.id, bar.id], barName: bar.name };
    },
    { crafterId, systemId, names: MACRO, recipeBlock: ITERATIVE_MACRO_SMOKE_RECIPE }
  );
}

/** Writes `resultGroups` onto the live recipe (a GM write). */
async function writeResultGroups(page, recipeId, resultGroups) {
  await page.evaluate(
    async ({ recipeId, resultGroups }) => {
      await game.fabricate.getRecipeManager().updateRecipe(recipeId, { resultGroups });
    },
    { recipeId, resultGroups }
  );
}

async function readResultGroups(page, recipeId) {
  return await page.evaluate(
    (recipeId) =>
      foundry.utils.deepClone(
        game.fabricate.getRecipeManager().getRecipe(recipeId).toJSON().resultGroups
      ),
    recipeId
  );
}

async function setFeature(page, systemId, enabled) {
  await page.evaluate(
    async ({ systemId, enabled }) => {
      await game.fabricate
        .getCraftingSystemManager()
        .updateSystem(systemId, { features: { propertyMacros: enabled } });
    },
    { systemId, enabled }
  );
}

async function readFeature(page, systemId) {
  return await page.evaluate(
    async (systemId) =>
      (await game.fabricate.getCraftingSystemManager().getSystem(systemId)).features
        ?.propertyMacros === true,
    systemId
  );
}

/**
 * Takes the ending action from the player, then reads (on the GM page, until the run is archived
 * and its awarded Bar exists) that Bar's `world` flags and the archived run. The Bar is the one the
 * archived run's `createdResults` names, never one matched by name: an award stacks onto a held
 * Bar of the same component, so each craft starts with none held (see `deleteBar`).
 */
async function endAndRead(ctx, player, { crafterId, runId, takeFrom }) {
  const reply = await withinTime(
    takeFrom(player.clientPage, { crafterId, runId, actionId: MACRO.ending }),
    60_000,
    'the ending take never answered'
  );
  if (reply.success !== true) throw new Error(`the ending take refused: ${reply.reason}`);
  return await ctx.page.evaluate(
    async ({ crafterId, runId }) => {
      const crafter = game.actors.get(crafterId);
      const read = () => {
        const runs = crafter.getFlag('fabricate', 'fabricate.craftingRuns') ?? {};
        const archived = (runs.history ?? []).find((run) => run?.id === runId) ?? null;
        const awardedUuid = archived?.steps?.[0]?.createdResults?.[0]?.itemUuid ?? null;
        const bar = awardedUuid
          ? (crafter.items.find((item) => item.uuid === awardedUuid) ?? null)
          : null;
        return { archived, bar };
      };
      const deadline = Date.now() + 20_000;
      let state = read();
      while ((!state.archived || !state.bar) && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 200));
        state = read();
      }
      // A skipped macro writes nothing, so settle once more before judging an absence.
      await new Promise((resolve) => setTimeout(resolve, 1000));
      state = read();
      return foundry.utils.deepClone({
        found: Boolean(state.bar),
        itemId: state.bar?.id ?? null,
        flags: state.bar?.flags?.world ?? {},
        archived: state.archived,
      });
    },
    { crafterId, runId }
  );
}

/** Deletes the judged Bar, so the next craft's award creates a fresh one instead of stacking. */
async function deleteBar(page, crafterId, itemId) {
  if (!itemId) return;
  await page.evaluate(
    async ({ crafterId, itemId }) => {
      await game.actors.get(crafterId)?.items.get(itemId)?.delete();
    },
    { crafterId, itemId }
  );
}

/** The player's rewrite of the run record: the foreign macro linked on the first result. */
async function forgeRunRecord(player, { crafterId, runId, foreignUuid }) {
  await player.clientPage.evaluate(
    async ({ crafterId, runId, foreignUuid }) => {
      const actor = game.actors.get(crafterId);
      const runs = actor.getFlag('fabricate', 'fabricate.craftingRuns') ?? {};
      const groups = foundry.utils.deepClone(runs.active[runId].termsSnapshot.recipe.resultGroups);
      groups[0].results[0].propertyMacroUuid = foreignUuid;
      await actor.update({
        [`flags.fabricate.fabricate.craftingRuns.active.${runId}.termsSnapshot.recipe.resultGroups`]:
          groups,
      });
    },
    { crafterId, runId, foreignUuid }
  );
}

/** Polls the GM page until its run record reads `foreignUuid`, then drops its cache. */
async function awaitForgedOnGm(page, { crafterId, runId, foreignUuid }) {
  const seen = await page.evaluate(
    async ({ crafterId, runId, foreignUuid }) => {
      const crafter = game.actors.get(crafterId);
      const manager = game.fabricate.getCraftingRunManager();
      const read = () => {
        manager.invalidateCache?.(crafterId);
        const run = manager.getActiveRun(crafter, runId);
        return run?.termsSnapshot?.recipe?.resultGroups?.[0]?.results?.[0]?.propertyMacroUuid;
      };
      const deadline = Date.now() + 15_000;
      while (read() !== foreignUuid && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      manager.invalidateCache?.(crafterId);
      return read() === foreignUuid;
    },
    { crafterId, runId, foreignUuid }
  );
  if (!seen) throw new Error('the GM never read the forged macro uuid');
}

async function startRun(ctx, player, { crafterId, recipeId }) {
  const { runId } = await startIterativeCraft(ctx.page, { crafterId, recipeId });
  if (!(await awaitRunSeen(player.clientPage, { crafterId, runId }))) {
    throw new Error(`the player never read run ${runId}`);
  }
  return runId;
}

/** The result-macro probe; `takeFrom(page, request)` is the walk's one take. */
export async function proveResultMacros(ctx, player, forge, takeFrom) {
  const started = Date.now();
  const { cleanup } = ctx.shared;
  const { crafterId } = cleanup;
  const { systemId } = forge;
  const created = { macros: [] };
  let priorFeature = null;
  await withRestore(
    async () => {
      priorFeature = await readFeature(ctx.page, systemId);
      const seeded = await seedMacroRecipe(ctx.page, { crafterId, systemId });
      cleanup.executionItemIds = [...(cleanup.executionItemIds || []), ...seeded.itemIds];
      cleanup.recipeIds = [...(cleanup.recipeIds || []), seeded.recipeId];
      const base = { crafterId, takeFrom };
      await setFeature(ctx.page, systemId, true);
      const linked = await createScriptMacro(ctx.page, MACRO.linkedName, LINKED_MACRO_COMMAND);
      created.macros.push(linked.id);
      const foreign = await createScriptMacro(ctx.page, MACRO.foreignName, FOREIGN_MACRO_COMMAND);
      created.macros.push(foreign.id);
      const authored = await readResultGroups(ctx.page, seeded.recipeId);
      await writeResultGroups(ctx.page, seeded.recipeId, withLinkedResult(authored, linked.uuid));

      const linkedRun = await startRun(ctx, player, { crafterId, recipeId: seeded.recipeId });
      const read = await endAndRead(ctx, player, {
        ...base,
        runId: linkedRun,
      });
      judgeLinkedCraft({ ...read, archivedHeat: archivedHeat(read.archived) });
      await deleteBar(ctx.page, crafterId, read.itemId);

      await setFeature(ctx.page, systemId, false);
      const offRun = await startRun(ctx, player, { crafterId, recipeId: seeded.recipeId });
      const off = await endAndRead(ctx, player, {
        ...base,
        runId: offRun,
      });
      judgeNoFlags('the feature-off craft', off);
      await deleteBar(ctx.page, crafterId, off.itemId);

      await setFeature(ctx.page, systemId, true);
      const forgedRun = await startRun(ctx, player, { crafterId, recipeId: seeded.recipeId });
      await forgeRunRecord(player, { crafterId, runId: forgedRun, foreignUuid: foreign.uuid });
      await awaitForgedOnGm(ctx.page, { crafterId, runId: forgedRun, foreignUuid: foreign.uuid });
      const logged = ctx.consoleLog.length;
      const forged = await endAndRead(ctx, player, {
        ...base,
        runId: forgedRun,
      });
      judgeNoFlags('the forged craft', forged);
      judgeSkipWarning(ctx.consoleLog.slice(logged));
      await deleteBar(ctx.page, crafterId, forged.itemId);
    },
    async () => {
      await ctx.page.evaluate(async (ids) => {
        const held = ids.filter((id) => game.macros.has(id));
        if (held.length > 0) await Macro.deleteDocuments(held);
      }, created.macros);
      if (priorFeature !== null) await setFeature(ctx.page, systemId, priorFeature);
    }
  );
  const wallMs = Date.now() - started;
  process.stdout.write(`  Iterative result-macro probe: ${wallMs} ms\n`);
  return { wallMs };
}
