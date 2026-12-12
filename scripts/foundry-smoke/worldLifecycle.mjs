/**
 * Leaving the running world for the Setup page and coming back: shutting the world down, putting a
 * module on disk and making Foundry rescan it, creating and launching a world, and joining it. The
 * Setup page is reached as server administrator, which a joined session is not.
 */

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  authenticateIfRequired,
  clearBlockingOverlays,
  dismissFirstRunDialogs,
  getPathname,
  joinWorldSession,
  launchWorld,
} from '../lib/foundryBrowserBoot.js';

import { unzipBytes } from './publishBundle.mjs';

const GAME_READY_TIMEOUT = 120_000;

/** The `Data/modules` folder the container mounts, from this file's place in the repository. */
export function dataModulesDir() {
  return fileURLToPath(new URL('../../.foundry-e2e/data/Data/modules', import.meta.url));
}

/** Write every unzipped member under `modulesDir`, answering the member paths written. */
function writeMembers(members, modulesDir) {
  for (const [name, data] of members) {
    const destination = join(modulesDir, name);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, data);
  }
  return [...members.keys()];
}

/**
 * The manual unzip over: extract a module archive into `Data/modules` over whatever is there, as a
 * GM unzipping by hand would. A member overwrites its file and nothing is deleted, so a pack's
 * LevelDB folder from an earlier version survives beside the new `.db` and keeps masking it, and
 * only Fabricate's reconcile brings the packs level. Answers the member paths written.
 */
export function extractModuleZip(bytes, modulesDir = dataModulesDir()) {
  return writeMembers(unzipBytes(bytes), modulesDir);
}

/** The top-level folders an archive's members sit in, each a plain folder name. */
function archiveFolders(members) {
  const folders = new Set([...members.keys()].map((name) => name.split('/', 1)[0]));
  for (const folder of folders) {
    if (!/^[\w.-]+$/.test(folder) || folder === '.' || folder === '..') {
      throw new Error(`the module archive holds an unexpected top-level entry: ${folder}`);
    }
  }
  return [...folders];
}

/**
 * The faithful update: remove each module folder the archive carries, then extract it, as
 * Foundry's own package update does. No file of the earlier version survives, so each pack is
 * migrated afresh from the new `.db`. Answers the member paths written.
 */
export function replaceModuleFolder(bytes, modulesDir = dataModulesDir()) {
  const members = unzipBytes(bytes);
  for (const folder of archiveFolders(members)) {
    rmSync(join(modulesDir, folder), { recursive: true, force: true });
  }
  return writeMembers(members, modulesDir);
}

/**
 * Open the Setup page. The shut-down world also sends its clients to Setup, and that navigation
 * aborts this one, so an abort is retried until the page sits on Setup or the admin key page.
 */
async function gotoSetup(page, foundryUrl) {
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      await page.goto(`${foundryUrl}/setup`, { waitUntil: 'load', timeout: 60_000 });
    } catch (error) {
      if (!/ERR_ABORTED/.test(error.message)) throw error;
      await page.waitForLoadState('load');
    }
    if (/^\/(setup|auth)$/.test(getPathname(page.url()))) return;
  }
  throw new Error(`the Setup page was not reached; the page is at ${page.url()}`);
}

/**
 * Shut the running world down and reach the Setup page as administrator. A GM may shut the world
 * down; the Setup page then asks for the admin key, which only an admin session may follow.
 */
export async function returnToSetup(page, { foundryUrl, adminKey }) {
  await page.evaluate(async () => {
    await fetch(foundry.utils.getRoute('setup'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shutdown: true }),
      redirect: 'manual',
    });
  });
  await gotoSetup(page, foundryUrl);
  await authenticateIfRequired(page, { adminKey });
  await page.waitForURL(/\/setup(?:\?.*)?$/, { timeout: 30_000 });
  await page.waitForFunction(() => globalThis.game?.setupPackages !== undefined, null, {
    timeout: 30_000,
  });
  await dismissFirstRunDialogs(page);
  await clearBlockingOverlays(page);
}

/**
 * Make Foundry rescan its packages and reload the Setup page. Foundry memoises the package scan, so
 * a module folder added or overwritten while the server runs is only seen after this, with no world
 * active. `resetPackages` is a server-only, undocumented Setup action, verified on Foundry 14.365;
 * another major version may rename or drop it, which this answers as a thrown non-200.
 */
export async function resetPackages(page, { foundryUrl }) {
  const answer = await page.evaluate(async () => {
    const response = await fetch(foundry.utils.getRoute('setup'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'resetPackages' }),
    });
    return { status: response.status, text: await response.text() };
  });
  if (answer.status !== 200) {
    throw new Error(`resetPackages answered ${answer.status}: ${answer.text}`);
  }
  await page.goto(`${foundryUrl}/setup`, { waitUntil: 'networkidle', timeout: 60_000 });
  await page.waitForFunction(() => globalThis.game?.setupPackages !== undefined, null, {
    timeout: 30_000,
  });
  await clearBlockingOverlays(page);
}

/** Whether the Setup page knows a module, which proves the rescan saw it. */
export async function setupKnowsModule(page, moduleId) {
  return await page.evaluate((id) => globalThis.game.modules.has(id), moduleId);
}

/** Create a world of `systemId` from the Setup page's world form, and open its user page. */
export async function createWorld(page, { foundryUrl, id, title, systemId }) {
  await page.goto(`${foundryUrl}/create`, { waitUntil: 'networkidle', timeout: 60_000 });
  await page.locator('input[name="title"]').fill(title);
  await page.locator('input[name="world-id"]').fill(id);
  await page.locator(`li.package.system[data-package-id="${systemId}"]`).click();
  await page.locator('form#world-create button[type="submit"]').first().click();
  await page.waitForURL(/\/players(?:\?.*)?$/, { timeout: GAME_READY_TIMEOUT });
}

/** Accept the new world's user page, then join it as the Gamemaster. */
export async function joinCreatedWorld(page) {
  await page.locator('form#manage-players button[type="submit"]').click();
  await page.waitForURL(/\/(join|game)(?:\?.*)?$/, { timeout: GAME_READY_TIMEOUT });
  await joinGamemaster(page);
}

/** Launch an existing world from the Setup page and join it as the Gamemaster. */
export async function launchAndJoin(page, { foundryUrl, worldId }) {
  await launchWorld(page, { worldId, foundryUrl });
  await joinGamemaster(page);
}

/** Join as the Gamemaster, if the join page is up, and wait for the game and Fabricate to be ready. */
export async function joinGamemaster(page) {
  if (getPathname(page.url()) === '/join') {
    await joinWorldSession(page, { userLabel: 'Gamemaster' });
  }
  await page.waitForFunction(() => globalThis.game?.ready === true, null, {
    timeout: GAME_READY_TIMEOUT,
  });
}

/**
 * Enable `moduleIds` in the running world through its module configuration, then reload into the
 * world so they load. Answers once the game is ready again.
 */
export async function enableModules(page, moduleIds) {
  await page.evaluate(async (ids) => {
    const configuration = foundry.utils.deepClone(game.settings.get('core', 'moduleConfiguration'));
    for (const id of ids) configuration[id] = true;
    await game.settings.set('core', 'moduleConfiguration', configuration);
  }, moduleIds);
  await reloadIntoWorld(page);
}

/** Reload the page into the same world, joining again as the Gamemaster. */
export async function reloadIntoWorld(page) {
  await page.reload({ waitUntil: 'load', timeout: 60_000 });
  await joinGamemaster(page);
}
