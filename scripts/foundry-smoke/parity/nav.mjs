/**
 * How the capture reaches a screen: open and size the manager or the player app, pick a system,
 * open a crafting section or a recipe tab. Selectors are the product's own hooks.
 */

import { PARITY_ROW_CODES, expectState } from './rowState.mjs';

export { openCraftingLibrary } from '../../lib/openCraftingLibrary.js';

export const MANAGER = '#fabricate-crafting-system-manager';
export const PLAYER_APP = '#fabricate-app';
const M = '.fabricate-manager';

/** The GM prototype's window, and the player prototype's. */
export const GM_SIZE = Object.freeze({ width: 1360, height: 900 });
export const PLAYER_SIZE = Object.freeze({ width: 1240, height: 880 });
const TALL_HEIGHT = 2400;

/** In-page: move and size the open application whose element is `selector`. */
async function placeApp({ selector, width, height }) {
  const app = [...foundry.applications.instances.values()].find((entry) =>
    entry.element?.matches?.(selector)
  );
  if (!app) throw new Error(`no open application matches ${selector}`);
  await app.setPosition({ left: 20, top: 10, width, height });
  return true;
}

/** Size the application `selector` to `size` at a fixed place, in a viewport that holds it. */
export async function sizeApp(page, selector, size) {
  await page.setViewportSize({ width: 1920, height: Math.max(1080, size.height + 40) });
  await page.evaluate(placeApp, { selector, ...size });
  await page.waitForTimeout(400);
}

/** A writer of the window's whole height as a PNG, restoring its size afterwards. */
export function tallShot(page, selector, size) {
  return async (path) => {
    await sizeApp(page, selector, { width: size.width, height: TALL_HEIGHT });
    await page.locator(selector).first().screenshot({ path, timeout: 20_000 });
    await sizeApp(page, selector, size);
  };
}

/** Open the manager if it is not open, sized to `size`, the GM prototype's window by default. */
export async function openManager(page, size = GM_SIZE) {
  if ((await page.locator(MANAGER).count()) === 0) {
    await page.evaluate(async () => {
      (await game.fabricate.api.loadCraftingSystemManagerAppClass()).show();
    });
    await page.locator(M).first().waitFor({ state: 'visible', timeout: 15_000 });
  }
  await sizeApp(page, MANAGER, size);
}

/** The systems library's own hook, drawn only while the library is the manager's page. */
export const SYSTEMS_LIBRARY = `${M} [data-manager-import-system]`;

/** Return the open manager to its systems library, from wherever it stands. */
export async function returnToLibrary(page) {
  const back = page.locator(`${M} .manager-scope-return`).first();
  if ((await back.count()) > 0 && !(await back.isDisabled().catch(() => true))) {
    await back.click();
    await page.locator(SYSTEMS_LIBRARY).first().waitFor({ state: 'visible', timeout: 10_000 });
  }
}

/** In-page: close the open application whose element id is `id`, if one is open. */
export async function closeApplication({ id }) {
  const app = [...foundry.applications.instances.values()].find(
    (entry) => entry.element?.id === id
  );
  await app?.close();
  return Boolean(app);
}

/**
 * Select the system named `name` in the manager, from wherever the manager stands, with the
 * window sized to `size` before the first press.
 */
export async function selectSystem(page, systemId, name, size = GM_SIZE) {
  await openManager(page, size);
  await returnToLibrary(page);
  const search = page.locator(`${M} .manager-main input[type="search"]`).first();
  if ((await search.count()) > 0) await search.fill(name);
  const row = page.locator(`${M} .manager-system-row[data-system-id="${systemId}"]`).first();
  await row.waitFor({ state: 'visible', timeout: 10_000 });
  await row.locator('.manager-system-identity').click();
  await page.waitForTimeout(500);
}

/** Open the Crafting rail group's `subitem` and wait for `view`. */
export async function craftingSection(page, subitem, view) {
  const sub = page.locator(`${M} #manager-crafting-nav-${subitem}`).first();
  if (!(await sub.isVisible().catch(() => false))) {
    await page.locator(`${M} #manager-nav-crafting`).click();
  }
  await sub.waitFor({ state: 'visible', timeout: 5000 });
  await sub.click();
  await page.locator(`${M}[data-manager-view="${view}"]`).first().waitFor({ timeout: 10_000 });
  await page.waitForTimeout(300);
}

/** Open the recipe named `name` from Crafting › Recipes, on `tab`. */
export async function recipeTab(page, name, tab) {
  if ((await page.locator(`${M}[data-manager-view="recipe-edit"]`).count()) === 0) {
    await craftingSection(page, 'recipes', 'recipes');
    await page
      .locator(`${M} .manager-recipe-row:has-text("${name}") [data-recipe-edit]`)
      .first()
      .click();
    await page
      .locator(`${M}[data-manager-view="recipe-edit"]`)
      .first()
      .waitFor({ timeout: 10_000 });
  }
  await page.locator(`${M} [data-recipe-tab-button="${tab}"]`).first().click();
  await page
    .locator(`${M} [data-recipe-tab="${tab}"], ${M} #recipe-panel-${tab}`)
    .first()
    .waitFor({ timeout: 10_000 });
  await page.waitForTimeout(300);
}

/** Leave any recipe editor or dialog, answering a discard prompt with Discard. */
export async function leaveEditors(page) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const discard = page.locator('.application.dialog button:has-text("Discard")');
    if ((await discard.count()) === 0) break;
    await discard
      .first()
      .click({ timeout: 2000 })
      .catch(() => {});
    await page.waitForTimeout(300);
  }
}

/** Open the player app on `tab` for `actorId`, sized to the player prototype's window. */
export async function openPlayerApp(page, actorId, tab) {
  await page.evaluate(
    async ({ actorId, tab }) => {
      await game.fabricate.setSelectedGatheringActorId(actorId);
      await game.fabricate.api.getFabricateAppClass().show(tab);
    },
    { actorId, tab }
  );
  await page.locator(PLAYER_APP).first().waitFor({ state: 'visible', timeout: 15_000 });
  await sizeApp(page, PLAYER_APP, PLAYER_SIZE);
}

/** The page size that fits every seeded Active run on one page (`PAGE_SIZES` is 4, 6, 12, 25). */
export const JOURNAL_PAGE_SIZE = 12;

/** The Journal's Active list, so the History list's own persistent pager is never read. */
export const ACTIVE_LIST = '[data-journal-list="active"]';
export const ACTIVE_SIZE_OPTION = `${ACTIVE_LIST} [data-pagination-size] [data-pagination-size-option="${JOURNAL_PAGE_SIZE}"]`;
export const ACTIVE_SIZE_CHECKED = `${ACTIVE_LIST} [data-pagination-size] input[type="radio"][value="${JOURNAL_PAGE_SIZE}"]:checked`;
export const ACTIVE_NEXT = `${ACTIVE_LIST} [data-pagination-next]:enabled`;

/**
 * Show every Active run on the Journal's first page. The soonest-ready sort breaks ties by the
 * runs' random ids, so a paged list would put the selected run on a different page each capture;
 * with one page the page cannot flip. Throws when the size control is absent or a next page remains.
 */
export async function showEveryRun(page) {
  const option = page.locator(`${PLAYER_APP} ${ACTIVE_SIZE_OPTION}`);
  await option.waitFor({ state: 'attached', timeout: 15_000 });
  await option.click();
  await page.locator(`${PLAYER_APP} ${ACTIVE_SIZE_CHECKED}`).waitFor({ timeout: 15_000 });
  if ((await page.locator(`${PLAYER_APP} ${ACTIVE_NEXT}`).count()) > 0) {
    throw new Error('the Journal still pages its Active runs');
  }
}

/** Select the Journal's workpiece `runId` (in progress or finished) and wait for its body. */
export async function selectWorkpiece(page, runId) {
  const card = page
    .locator(
      `${PLAYER_APP} [data-run-id="${runId}"], ${PLAYER_APP} [data-history-run-id="${runId}"]`
    )
    .first();
  // The Journal's lists page a few cards at a time and keep their page: back to the first page,
  // then forward until the card shows.
  const previous = page.locator(
    `${PLAYER_APP} [data-pagination-prev]:enabled, ${PLAYER_APP} button[aria-label*="revious"]:enabled`
  );
  for (let turn = 0; turn < 12 && (await previous.count()) > 0; turn += 1) {
    await previous
      .first()
      .click()
      .catch(() => {});
    await page.waitForTimeout(300);
  }
  for (let turn = 0; turn < 6 && !(await card.isVisible().catch(() => false)); turn += 1) {
    const next = page.locator(
      `${PLAYER_APP} [data-pagination-next]:enabled, ${PLAYER_APP} button[aria-label*="ext"]:enabled`
    );
    if ((await next.count()) === 0) break;
    await next
      .first()
      .click()
      .catch(() => {});
    await page.waitForTimeout(400);
  }
  await card.waitFor({ state: 'visible', timeout: 15_000 });
  await card.click();
  await page.waitForTimeout(500);
}

/** Preview the Checks Studio as `actorId`, so the histogram draws; throws when the pick never lands. */
export async function previewAs(page, actorId) {
  const trigger = `${M} [data-checks-preview-actor]`;
  const summary = `${M} [data-checks-preview-actor-summary]`;
  await expectState(page, trigger, 'the Preview as picker');
  await expectState(page, summary, 'the no-actor summary');
  await page.locator(trigger).first().click();
  await page.locator(`[data-popover-option="${actorId}"]`).first().click({ timeout: 10_000 });
  // The summary speaks only while no actor is chosen, so its leaving is the pick landing.
  await page
    .locator(summary)
    .first()
    .waitFor({ state: 'detached', timeout: 10_000 })
    .catch(() => {
      throw Object.assign(new Error(`the row never previewed as the crafter (${summary} stayed)`), {
        code: PARITY_ROW_CODES.PICK_NOT_LANDED,
      });
    });
}
