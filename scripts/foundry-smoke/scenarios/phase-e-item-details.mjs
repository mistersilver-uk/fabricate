/**
 * Phase E's item details and hidden results, from a client joined as the crafter's owning player:
 * the player opens an ingredient's details on the Crafting tab, reads the GM's own text and opens
 * its Item sheet once the GM grants Observer, then crafts a recipe whose result is hidden until
 * made and finds the `discoveredResults` flag written under the recipe and the row unveiled. Asserted in every profile; nothing is captured.
 */

import { dismissStandingPrompts, withinTime } from '../pageOps/chatCardCrafts.mjs';
import {
  addComponent,
  cleanupRegister,
  createRecipe,
  createSystem,
  createWorldItems,
  giveHeld,
  grantKnowledge,
  heldCopy,
  patchSystem,
  recipeData,
  restoreLearnedRecipes,
  seedWithRollback,
} from '../pageOps/iterativeForge.mjs';
import { awaitPageResponsive } from '../pageOps/joinedClient.mjs';
import { closeOpenApplications } from '../pageOps/pageLifecycle.mjs';
import { openCraftingLibrary, openPlayerApp } from '../parity/nav.mjs';

import { assertCleanConsole, joinAs, runStep } from './phase-e-award-choice.mjs';

const DETAILS_FORGE = Object.freeze({
  name: 'Smoke Item Details Forge',
  tokenName: 'Smoke Details Token',
  prizeName: 'Smoke Hidden Prize',
  recipeName: 'Smoke item details recipe',
});
const PLAYER = 'Fabricate Gatherer';
const OWN_TEXT = 'Smoke own text: the GM wrote this line for the recipe.';
const HIDDEN_NAME = 'Smoke unknown prize';
const HIDDEN_HINT = 'Smoke hint: you will know it once it is made.';
const POLL_MS = 250;

/** The forge's settings: simple, no check, so a player's press crafts with no prompt. */
const DETAILS_SYSTEM_PATCH = Object.freeze({
  pick: ['craftingCheck'],
  apply: (current) => ({
    resolutionMode: 'simple',
    craftingCheck: { ...current.craftingCheck, enabled: false },
  }),
});

/** The disclosure the ingredient carries: the GM's own text, and the sheet allowed. */
export const INGREDIENT_DISCLOSURE = Object.freeze({
  description: 'own',
  text: OWN_TEXT,
  openSheet: true,
});

/** The disclosure the result carries: hidden until made, under a stand-in and a hint. */
export const RESULT_DISCLOSURE = Object.freeze({
  hidden: true,
  hiddenName: HIDDEN_NAME,
  hiddenHint: HIDDEN_HINT,
});

/** `data`'s ingredient option and its one result, each carrying its disclosure. */
export function withDisclosures(data) {
  const [set] = data.ingredientSets;
  const [group] = data.resultGroups;
  const [option] = set.ingredientGroups[0].options;
  const [result] = group.results;
  return {
    ...data,
    ingredientSets: [
      {
        ...set,
        ingredientGroups: [
          {
            ...set.ingredientGroups[0],
            options: [{ ...option, disclosure: INGREDIENT_DISCLOSURE }],
          },
        ],
      },
    ],
    resultGroups: [
      {
        ...group,
        results: [{ ...result, id: 'smoke-hidden-prize', disclosure: RESULT_DISCLOSURE }],
      },
    ],
  };
}

/** The first of `checks` that does not hold, as its message; null when all do. */
function firstFault(checks) {
  return checks.find(([holds]) => !holds)?.[1] ?? null;
}

/** What the details step asserts of the dialog the press opened; null when all of it holds. */
export function detailsFault(read) {
  return firstFault([
    [read.open, 'pressing the ingredient opened no details dialog'],
    [read.key.startsWith('ingredient:'), `the dialog is keyed ${read.key}`],
    [read.description === OWN_TEXT, `the dialog reads ${JSON.stringify(read.description)}`],
    [!read.veiled, 'the ingredient dialog is veiled'],
    [!read.sheetOffered, 'the sheet is offered to a player without Observer on the Item'],
  ]);
}

/** What the row reads before the craft: veiled, under its stand-in, with no discovery recorded. */
export function veiledFault(read) {
  return firstFault([
    [read.row, 'the hidden result has no openable row'],
    [read.veiledGlyph, 'the hidden result row is not drawn veiled'],
    [read.name === HIDDEN_NAME, `the row names ${JSON.stringify(read.name)}`],
    [read.discovered === null, 'a discovery was recorded before the craft'],
  ]);
}

/** What the craft step asserts of the flag and the row once it has settled; null when all holds. */
export function discoveryFault(read, { prizeName, componentId }) {
  return firstFault([
    [read.discovered !== null, 'no discoveredResults entry was written for the recipe'],
    [
      Object.keys(read.discovered ?? {}).join(',') === componentId,
      `the entry names ${Object.keys(read.discovered ?? {}).join(',')}, not ${componentId}`,
    ],
    [read.row, 'the result has no openable row after the craft'],
    [!read.veiledGlyph, 'the row is still veiled after the craft'],
    [read.name === prizeName, `the unveiled row names ${JSON.stringify(read.name)}`],
  ]);
}

/**
 * A forge of one simple, unchecked recipe: a token ingredient the GM describes in their own words
 * and a hidden prize; the crafter knows the recipe and holds the token. Each id is registered as it
 * is made and rolled back on a throw.
 */
export async function seedDetailsForge(page, crafterId, forge, register) {
  const learned = await page.evaluate(
    (id) =>
      foundry.utils.deepClone(
        game.actors.get(id).getFlag('fabricate', 'fabricate.learnedRecipes') ?? null
      ),
    crafterId
  );
  return await seedWithRollback(page, register, async (track, onRollback) => {
    const [token, prize] = await createWorldItems(
      page,
      [
        { name: forge.tokenName, img: 'icons/commodities/gems/gem-fragments-red.webp' },
        { name: forge.prizeName, img: 'icons/equipment/neck/amulet-round-engraved-gold.webp' },
      ],
      track
    );
    const systemId = await createSystem(
      page,
      { name: forge.name, description: 'A hidden result.' },
      track
    );
    const tokenId = await addComponent(page, systemId, token.uuid);
    const prizeId = await addComponent(page, systemId, prize.uuid);
    await patchSystem(page, systemId, DETAILS_SYSTEM_PATCH);
    const recipeId = await createRecipe(
      page,
      withDisclosures(
        recipeData({
          name: forge.recipeName,
          description: 'One token for a prize the player has not yet made.',
          systemId,
          img: prize.img,
          ingredientName: 'Token',
          ingredientComponentId: tokenId,
          result: { name: 'Prize', componentId: prizeId },
        })
      ),
      track
    );
    onRollback(() => restoreLearnedRecipes(page, crafterId, learned));
    await grantKnowledge(page, { actorId: crafterId, recipeId });
    await giveHeld(page, crafterId, [heldCopy(token)], track);
    return {
      learned,
      systemId,
      recipeId,
      prizeId,
      prizeName: forge.prizeName,
      tokenId: token.id,
      itemIds: [token.id, prize.id],
    };
  });
}

/** The crafter's flag entry under `recipeId`, read from the GM page; null when none. */
async function readDiscovered(page, { crafterId, recipeId }) {
  return await page.evaluate(
    ({ crafterId, recipeId }) =>
      foundry.utils.deepClone(
        game.actors.get(crafterId).getFlag('fabricate', 'fabricate.discoveredResults')?.[
          recipeId
        ] ?? null
      ),
    { crafterId, recipeId }
  );
}

const RECIPE_ROW = (recipeId) =>
  `.crafting-recipe-row[data-recipe-id="${recipeId}"] .crafting-recipe-row-main`;
const RESULT_ROW = '[data-details-key^="result:"]';

/** The player's Crafting tab opened on the forge's recipe. */
async function openRecipe(clientPage, { crafterId, recipeId, recipeName }) {
  await openPlayerApp(clientPage, crafterId, 'crafting');
  await openCraftingLibrary(clientPage.locator('#fabricate-app'));
  const search = clientPage.locator('#fabricate-app .crafting-browser-search input').first();
  await search.fill(recipeName);
  await clientPage
    .locator(`#fabricate-app ${RECIPE_ROW(recipeId)}`)
    .first()
    .click({ timeout: 15_000 });
  await clientPage
    .locator('#fabricate-app [data-recipe-section]')
    .first()
    .waitFor({ timeout: 15_000 });
}

/** What the result row draws now: its presence, glyph and name. */
async function readRow(clientPage) {
  return await clientPage.evaluate((selector) => {
    const row = document.querySelector(`#fabricate-app ${selector}`);
    return {
      row: Boolean(row),
      veiledGlyph: Boolean(row?.querySelector('i.fa-question')),
      name:
        row?.textContent
          ?.replaceAll(/\s+/g, ' ')
          .trim()
          .replace(/\s*×?\d+$/, '') ?? '',
    };
  }, RESULT_ROW);
}

const DETAILS_DIALOG = '[data-item-details]';
const SHEET_BUTTON = '[data-item-details-sheet]';

/** Press the ingredient row and answer its open dialog. */
async function openIngredientDetails(clientPage) {
  await clientPage.locator('#fabricate-app [data-details-key^="ingredient:"]').first().click();
  const dialog = clientPage.locator(DETAILS_DIALOG).first();
  await dialog.waitFor({ state: 'visible', timeout: 15_000 });
  return dialog;
}

/** Wait until the GM's Observer grant has reached the player's client. */
async function waitForObserver(clientPage, tokenId) {
  await clientPage.waitForFunction(
    (id) => game.items.get(id)?.testUserPermission(game.user, 'OBSERVER') === true,
    tokenId,
    { timeout: 15_000 }
  );
}

/** Grant Observer as the GM, then open the token's sheet from the dialog and close it. */
async function proveSheetOpens(page, clientPage, tokenId) {
  await page.evaluate(async (id) => {
    await game.items.get(id).update({ 'ownership.default': 2 });
  }, tokenId);
  await waitForObserver(clientPage, tokenId);
  const dialog = await openIngredientDetails(clientPage);
  await clientPage.locator(SHEET_BUTTON).first().click({ timeout: 15_000 });
  await dialog.waitFor({ state: 'hidden', timeout: 10_000 });
  await clientPage.waitForFunction((id) => game.items.get(id)?.sheet?.rendered === true, tokenId, {
    timeout: 15_000,
  });
  await clientPage.evaluate(async (id) => {
    await game.items.get(id).sheet.close();
  }, tokenId);
}

/**
 * The details step: press the ingredient, read the dialog the player is shown and close it, then
 * open the Item sheet from it once the GM grants Observer.
 */
async function proveDetailsOpen(ctx, forge) {
  const { crafterId } = ctx.shared.cleanup;
  const player = await joinAs(ctx.page, PLAYER);
  try {
    const { clientPage } = player;
    await openRecipe(clientPage, { crafterId, ...forge });
    const dialog = await openIngredientDetails(clientPage);
    // The sheet lookup is asynchronous, so an unwanted button is given time to appear.
    await clientPage.waitForTimeout(1000);
    const read = await dialog.evaluate((element) => ({
      open: true,
      key: element.dataset.itemDetails ?? '',
      description:
        element.querySelector('[data-item-details-description]')?.textContent?.trim() ?? '',
      veiled: Boolean(element.querySelector('.fa-question')),
    }));
    // The button is the dialog's footer, outside the element read above.
    read.sheetOffered = (await clientPage.locator(SHEET_BUTTON).count()) > 0;
    const fault = detailsFault(read);
    if (fault) throw new Error(fault);
    await clientPage.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden', timeout: 10_000 });
    await proveSheetOpens(ctx.page, clientPage, forge.tokenId);
    assertCleanConsole(player, 'player');
    return { key: read.key };
  } finally {
    await player.context.close().catch(() => {});
  }
}

/** The craft step: craft as the player, then find the flag written and the row unveiled. */
async function proveDiscovery(ctx, forge) {
  const { page } = ctx;
  const { crafterId } = ctx.shared.cleanup;
  const player = await joinAs(page, PLAYER);
  try {
    const { clientPage } = player;
    await openRecipe(clientPage, { crafterId, ...forge });
    await clientPage.locator(`#fabricate-app ${RESULT_ROW}`).first().waitFor({ timeout: 15_000 });
    const before = {
      ...(await readRow(clientPage)),
      discovered: await readDiscovered(page, { crafterId, ...forge }),
    };
    const beforeFault = veiledFault(before);
    if (beforeFault) throw new Error(beforeFault);
    await clientPage
      .locator('[data-crafting-craft][data-crafting-craft-disabled="false"]')
      .first()
      .click();
    const read = await withinTime(
      settle(page, clientPage, { crafterId, ...forge }),
      60_000,
      'the hidden result was never discovered'
    );
    const fault = discoveryFault(read, { prizeName: forge.prizeName, componentId: forge.prizeId });
    if (fault) throw new Error(fault);
    assertCleanConsole(player, 'player');
    return { componentIds: Object.keys(read.discovered) };
  } finally {
    await player.context.close().catch(() => {});
  }
}

/** Poll the flag and the player's row until the flag is written and the row has changed, or return the last read. */
async function settle(page, clientPage, args) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const read = { ...(await readRow(clientPage)), discovered: await readDiscovered(page, args) };
    if (read.discovered !== null && read.row && !read.veiledGlyph) return read;
    await page.waitForTimeout(POLL_MS);
  }
  return { ...(await readRow(clientPage)), discovered: await readDiscovered(page, args) };
}

/** The crafter as they were: learned recipes restored, this recipe's discovery and Items gone. */
async function restoreWorld(ctx, { crafterId, recipeId, learned, prizeName, tokenName }) {
  try {
    await restoreLearnedRecipes(ctx.page, crafterId, learned);
    await ctx.page.evaluate(
      async ({ crafterId, recipeId, names }) => {
        const crafter = game.actors.get(crafterId);
        // The forced form matches `forcedDeletionEntry` in src/config/flags.js.
        const Forced = foundry.data?.operators?.ForcedDeletion;
        const parent = 'flags.fabricate.fabricate.discoveredResults';
        await crafter.update(
          Forced
            ? { [`${parent}.${recipeId}`]: new Forced() }
            : { [`${parent}.-=${recipeId}`]: null }
        );
        const made = crafter.items.contents.filter((item) => names.includes(item.name));
        if (made.length > 0) {
          await crafter.deleteEmbeddedDocuments(
            'Item',
            made.map((item) => item.id)
          );
        }
      },
      { crafterId, recipeId, names: [prizeName, tokenName] }
    );
  } catch (error) {
    ctx.results.steps.push({ step: 'item-details-restore', passed: false, error: error.message });
  }
}

export async function runItemDetails(ctx) {
  const { page } = ctx;
  const { cleanup } = ctx.shared;
  process.stdout.write('  Proving item details and a hidden result...\n');
  await dismissStandingPrompts(page);
  let forge;
  try {
    forge = {
      ...DETAILS_FORGE,
      ...(await seedDetailsForge(page, cleanup.crafterId, DETAILS_FORGE, cleanupRegister(cleanup))),
    };
  } catch (error) {
    ctx.results.steps.push({ step: 'item-details-seed', passed: false, error: error.message });
    return;
  }
  try {
    await runStep(ctx, 'player-item-details-open', () => proveDetailsOpen(ctx, forge));
    await runStep(ctx, 'player-hidden-result-discovery', () => proveDiscovery(ctx, forge));
  } finally {
    await restoreWorld(ctx, { crafterId: cleanup.crafterId, ...forge });
    await closeOpenApplications(page).catch(() => {});
    await awaitPageResponsive(page).catch((error) => {
      ctx.results.steps.push({
        step: 'item-details-gm-responsive',
        passed: false,
        error: error.message,
      });
    });
  }
}
