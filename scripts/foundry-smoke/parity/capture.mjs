/**
 * The Foundry parity capture: boots the running Foundry, seeds the Forgecraft world,
 * walks every matrix row in `rows.mjs` and records each under `test-results/parity/`. It needs no
 * prototype; the comparison runs where the prototypes live. Run between `foundry-test-up.mjs` and
 * `foundry-test-down.mjs`. Exits non-zero unless `manifestProblems` finds nothing.
 */

import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

import {
  acceptLicenseIfPresent,
  authenticateIfRequired,
  createBootReporter,
  getPathname,
  joinWorldSession,
  launchWorld,
} from '../../lib/foundryBrowserBoot.js';
import { deriveRunIdentity, reconcileFoundryEndpoint } from '../../lib/foundryRunIdentity.js';
import {
  awaitPageResponsive,
  disableCanvasBeforeLoad,
  openJoinedClient,
} from '../pageOps/joinedClient.mjs';
import { installNotificationHidingCss, suppressFoundryTours } from '../pageOps/pageLifecycle.mjs';

import { brokenRecipeSpecs, seedBrokenRecipes } from './brokenRecipes.mjs';
import { PIN_RUN_IDS, releaseRunIds, seedDice } from './determinism.mjs';
import { captureProblems, recordRowFailure } from './manifest.mjs';
import { openManager, sizeApp, tallShot } from './nav.mjs';
import { recordRow } from './record.mjs';
import {
  ALTERNATIVE_THEMES,
  EXPECTED_UNREACHABLE,
  MATRIX_IDS,
  MINIMUM_REACHED,
  ROW_IDS,
  ROWS,
  THEMED_ROWS,
  restoreSeed,
} from './rows.mjs';
import { WORLD_BUDGET_MS } from './rowState.mjs';
import { buildForgecraft, forgecraftIds } from './seed.mjs';
import { walkRow } from './walk.mjs';
import {
  PARITY_ROSTER,
  crafterIds,
  otherSystemIds,
  pinRoster,
  seedCrafter,
  seedOtherSystems,
  seedRoster,
  startRun,
  takeSteps,
} from './world.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const OUT = join(ROOT, 'test-results', 'parity');
const FOUNDRY_URL = reconcileFoundryEndpoint({
  url: process.env.FOUNDRY_URL,
  hostPort: process.env.FOUNDRY_HOST_PORT,
  fallbackPort: deriveRunIdentity(ROOT).port,
}).url;
const ADMIN_KEY = process.env.FOUNDRY_ADMIN_KEY ?? 'fabricate-test-admin';
const WORLD_ID = 'fabricate-smoke-ci';
const ACTOR = 'Akra';
const PLAYER = 'Akra’s player';
/** The rows whose live computed styles are recorded for the replay fidelity check. */
const PROBE_ROWS = new Set(['G04', 'P01']);

const KIT = [
  ['steel', 12],
  ['iron', 6],
  ['charcoal', 20],
  ['coal', 16],
  ['grip', 3],
  ['guard', 3],
  ['hammer', 1],
  ['anvil', 1],
];

const log = (message) => process.stdout.write(`${message}\n`);

async function boot(page) {
  const reporter = createBootReporter({ log: (message) => process.stdout.write(message) });
  await page.goto(`${FOUNDRY_URL}/setup`, { waitUntil: 'networkidle' });
  await acceptLicenseIfPresent(page, { reporter });
  await authenticateIfRequired(page, { adminKey: ADMIN_KEY, reporter });
  const path = getPathname(page.url());
  if (path !== '/join' && path !== '/game') {
    await launchWorld(page, { worldId: WORLD_ID, foundryUrl: FOUNDRY_URL, reporter });
  }
  await joinWorldSession(page, { userLabel: 'Gamemaster', reporter });
  await page.waitForFunction(() => globalThis.game?.ready === true, null, { timeout: 60_000 });
  const active = await page.evaluate(() => game.modules.get('fabricate')?.active === true);
  if (!active) {
    await page.evaluate(async () => {
      const config = game.settings.get('core', 'moduleConfiguration') || {};
      await game.settings.set('core', 'moduleConfiguration', { ...config, fabricate: true });
    });
    await page.reload({ waitUntil: 'load', timeout: 60_000 });
    await joinWorldSession(page, { userLabel: 'Gamemaster', reporter });
  }
  await page.waitForFunction(() => globalThis.game?.fabricate?.ready === true, null, {
    timeout: 60_000,
  });
  await installNotificationHidingCss(page);
  await page.evaluate(() => {
    if (game.paused) game.togglePause(false);
  });
}

/**
 * Unpause the world for every client, then wait until the player's client reads it unpaused. The
 * pause is broadcast: an unpause on the GM's client alone leaves each player's still paused, and a
 * paused player's gathering listing blocks every task on the pause.
 */
async function unpauseEveryClient(page, playerPage) {
  await page.evaluate(() => game.togglePause(false, { broadcast: true }));
  await playerPage.waitForFunction(() => globalThis.game?.paused === false, null, {
    timeout: 30_000,
  });
}

/** Akra's workpieces at the states the Journal rows read, their run ids pinned. */
async function seedRuns(page, ids, extra) {
  await page.evaluate(PIN_RUN_IDS);
  try {
    return await driveSeedRuns(page, ids, extra);
  } finally {
    await page.evaluate(releaseRunIds);
  }
}

async function driveSeedRuns(page, ids, extra) {
  const start = (recipeId) => page.evaluate(startRun, { actorId: ids.actorId, recipeId });
  const take = async (runId, steps, systemId = ids.systemId, untilRefused = false) => {
    const result = await page.evaluate(takeSteps, {
      actorId: ids.actorId,
      runId,
      systemId,
      steps,
      untilRefused,
    });
    log(`  drove ${runId}: ${JSON.stringify(result)}`);
    return result;
  };
  const longsword = await start(ids.recipeIds.longsword);
  const runs = { longsword };
  await take(runs.longsword, [
    ['hammer'],
    ['stoke'],
    ['hammer|normalise'],
    ['power|hammer|normalise'],
    ['stoke'],
    ['hammer|normalise'],
    ['normalise|hammer'],
    ['hammer|normalise|stoke'],
  ]);
  runs.ward = await start(extra.wardRecipeId);
  await take(runs.ward, [['chant'], ['chant', null, 0.95], ['anchor']], extra.ritualId);
  runs.spear = await start(ids.recipeIds.spear);
  const STRIKE = 'power|hammer|normalise|stoke';
  await take(
    runs.spear,
    [['stoke'], [STRIKE], [STRIKE], ['stoke|normalise'], [STRIKE], [STRIKE], [STRIKE], [STRIKE]],
    ids.systemId,
    true
  );
  runs.horseshoes = await start(ids.recipeIds.horseshoes);
  await take(
    runs.horseshoes,
    [['stoke'], [STRIKE], [STRIKE], [STRIKE], [STRIKE], [STRIKE]],
    ids.systemId,
    true
  );
  runs.fail = await start(ids.recipeIds.horseshoes);
  runs.succeed = await start(ids.recipeIds.longsword);
  runs.cancel = await start(ids.recipeIds.longsword);
  return runs;
}

/** How long one row's drive, or its restore, may take before the walk moves on without it. */
const ROW_BUDGET_MS = 120_000;
/**
 * A world several rows share, made once before the first of them drives (`row.setup`): each world
 * has `WORLD_BUDGET_MS` of its own from when its make starts (`once`), and a row's setup a little
 * more, so the world's own timeout, which fails it for good and names it, comes first.
 */
const SETUP_BUDGET_MS = WORLD_BUDGET_MS + 30_000;
/** How long the walk waits for work a budget gave up on, before the next row starts anyway. */
const STRAGGLER_MS = 120_000;

/**
 * `promise`, or a rejection once `ms` has passed. A promise cannot be stopped, so the rejection
 * carries it as `straggler`: the walk waits for it to settle before the next row, so a timed-out
 * row's writes never interleave with the next row's.
 */
function withinRowBudget(promise, what, ms = ROW_BUDGET_MS) {
  let timer;
  const expiry = new Promise((_resolve, reject) => {
    timer = setTimeout(
      () =>
        reject(
          Object.assign(new Error(`${what} took over ${ms}ms`), {
            straggler: Promise.resolve(promise).catch(() => {}),
          })
        ),
      ms
    );
  });
  return Promise.race([promise, expiry]).finally(() => clearTimeout(timer));
}

/**
 * Wait, up to `STRAGGLER_MS`, for the work a budget gave up on; answers `{ settled, value }`, the
 * value what the work answered when it landed.
 */
async function settleStraggler(error) {
  if (!error?.straggler) return { settled: true, value: undefined };
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ settled: false }), STRAGGLER_MS);
  });
  const settled = await Promise.race([
    error.straggler.then((value) => ({ settled: true, value })),
    late,
  ]);
  clearTimeout(timer);
  return settled;
}

/**
 * Run a row's restore once its record is in. A GM document that navigates under the write is
 * waited for and the restore retried, so later rows see the seed.
 */
async function restoreAfter(page, row, after) {
  try {
    await withinRowBudget(after(), `${row.id} restore`);
  } catch (error) {
    if (!/context was destroyed/.test(error.message)) throw error;
    log(`  ${row.id}: the page navigated during the restore; retrying it`);
    await page.waitForFunction(() => globalThis.game?.fabricate?.ready === true, null, {
      timeout: 120_000,
    });
    await withinRowBudget(after(), `${row.id} restore retry`);
  }
}

/** The theme rows a row also records, by id. */
const themedIdsOf = (rowId) =>
  THEMED_ROWS.includes(rowId) ? ALTERNATIVE_THEMES.map((theme) => `${rowId}@${theme}`) : [];

/** Answer any dialog a previous row left standing: Discard an unsaved prompt, else No. */
async function clearDialogs(page) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const dialog = page.locator('.application.dialog').first();
    if (!(await dialog.isVisible().catch(() => false))) return;
    const answer = dialog
      .locator('button')
      .filter({ hasText: /Discard|^\s*No\s*$|Cancel|Keep Editing/ })
      .first();
    await answer.click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(400);
  }
}

/** Re-theme every Fabricate root as the theme setting's own change does. */
function applyTheme(page, theme) {
  return page.evaluate((id) => {
    document.documentElement.dataset.fabricateTheme = id;
    for (const root of document.querySelectorAll('.fabricate')) {
      root.dataset.fabricateTheme = id;
    }
  }, theme);
}

/** Record `row` as `shown`, then each of its themes, onto `entries`. */
async function recordShown(row, shown, { entries, saved }) {
  if (shown.size !== null) await sizeApp(shown.page, shown.root, shown.size);
  const record = (id) =>
    recordRow({
      page: shown.page,
      row: { ...row, id },
      root: shown.root,
      outDir: OUT,
      saved,
      tall: shown.size === null ? null : tallShot(shown.page, shown.root, shown.size),
      probeRow: PROBE_ROWS.has(id),
      note: shown.note ?? null,
      pngOnly: shown.pngOnly === true,
    });
  entries.push(await withinRowBudget(record(row.id), `${row.id} record`));
  if (!THEMED_ROWS.includes(row.id)) return;
  for (const theme of ALTERNATIVE_THEMES) {
    const id = `${row.id}@${theme}`;
    try {
      await applyTheme(shown.page, theme);
      entries.push({ ...(await withinRowBudget(record(id), `${id} record`)), theme });
    } catch (error) {
      entries.push({ id, status: 'threw', error: error.message });
    } finally {
      await applyTheme(shown.page, 'fabricate');
    }
  }
}

/** The whole walk's budget, under the workflow step's own timeout, so the manifest is always written. */
const WALK_BUDGET_MS = 40 * 60_000;
const startedAt = Date.now();

/** A frame of `page` for a failed row, brought forward first and never allowed to hang the walk. */
async function failureEvidence(page, path) {
  await page.bringToFront().catch(() => {});
  await page.screenshot({ path, timeout: 10_000 }).catch(() => {});
}

/** The run ids the open player app lists, for a failed row's log. */
function listedRuns(page) {
  return page
    .evaluate(() =>
      [
        ...document.querySelectorAll(
          '#fabricate-app [data-run-id], #fabricate-app [data-history-run-id]'
        ),
      ]
        .map(
          (node) =>
            `${node.dataset.runId ?? node.dataset.historyRunId}:${node.className.split(' ', 1)[0]}`
        )
        .join(' ')
    )
    .catch((error) => `unreadable (${error.message})`);
}

async function main() {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  await context.addInitScript(disableCanvasBeforeLoad);
  await suppressFoundryTours(context);
  const page = await context.newPage();
  // Fabricate's console lines on the GM client, kept across reloads: the upgrade rows read the
  // migration notices' detail here.
  const gmConsole = [];
  page.on('console', (message) => {
    const text = message.text();
    if (text.startsWith('Fabricate |')) gmConsole.push(text);
  });
  const entries = [];
  /** Asset paths already written under `assets/`, shared by every row's bundle. */
  const savedAssets = new Set();
  const fatal = [];
  let player = null;
  try {
    await boot(page);
    log('booted');
    await seedDice(page, 'seed');
    const names = { actorName: ACTOR, userName: PLAYER };
    const crafter = await page.evaluate(seedCrafter, { ...names, ids: crafterIds(names) });
    const forge = await page.evaluate(buildForgecraft, {
      actorId: crafter.actorId,
      kit: KIT,
      ids: forgecraftIds(KIT),
    });
    const ids = { ...forge, ...crafter };
    const extra = await page.evaluate(seedOtherSystems, {
      actorId: crafter.actorId,
      ids: otherSystemIds(),
    });
    const broken = await page.evaluate(seedBrokenRecipes, {
      systemId: ids.systemId,
      specs: brokenRecipeSpecs(ids.componentIds),
    });
    await page.evaluate(seedRoster, { roster: pinRoster(PARITY_ROSTER) });
    const seeded = await page.evaluate((id) => {
      const system = game.fabricate.getCraftingSystemManager().getSystem(id);
      return { library: system.iterative, check: system.craftingCheck };
    }, ids.systemId);
    const runs = await seedRuns(page, ids, extra);
    log(`seeded: ${JSON.stringify({ ids: { ...ids, componentIds: undefined }, extra, runs })}`);
    player = await openJoinedClient(page, PLAYER, {
      prepareContext: (playerContext) => suppressFoundryTours(playerContext),
    });
    await installNotificationHidingCss(player.clientPage);
    await unpauseEveryClient(page, player.clientPage);
    await seedDice(player.clientPage, 'seed');
    await openManager(page);
    const c = {
      gm: page,
      player: player.clientPage,
      ids,
      extra,
      broken,
      library: seeded.library,
      check: seeded.check,
      runs,
      reloadPlayer: async () => {
        await player.clientPage.reload({ waitUntil: 'domcontentloaded' });
        await player.clientPage.waitForFunction(
          () => globalThis.game?.fabricate?.ready === true,
          null,
          {
            timeout: 120_000,
          }
        );
        await installNotificationHidingCss(player.clientPage);
      },
      awaitGm: async () => {
        await page.bringToFront();
        await awaitPageResponsive(page);
      },
      // Reload the GM client as a GM restarting Foundry would, so the module boots and runs any
      // pending migration; Foundry's toasts stay visible until `hideNotifications`.
      reloadGm: async () => {
        await page.reload({ waitUntil: 'load', timeout: 60_000 });
        await joinWorldSession(page, { userLabel: 'Gamemaster' });
        await page.waitForFunction(() => globalThis.game?.fabricate?.ready === true, null, {
          timeout: 120_000,
        });
        await awaitPageResponsive(page);
        await unpauseEveryClient(page, player.clientPage);
      },
      hideNotifications: () => installNotificationHidingCss(page),
      gmConsole: () => [...gmConsole],
    };
    for (const row of ROWS) {
      if (Date.now() - startedAt > WALK_BUDGET_MS) {
        recordRowFailure(
          entries,
          row.id,
          'not walked: the capture ran out of time',
          themedIdsOf(row.id)
        );
        continue;
      }
      log(`row ${row.id}`);
      await seedDice(page, row.id);
      await seedDice(c.player, row.id);
      try {
        await clearDialogs(page);
        await clearDialogs(c.player);
        await walkRow(row, {
          entries,
          reseed: () => restoreAfter(page, { id: `${row.id} seed` }, () => restoreSeed(c)),
          setup: () => withinRowBudget(row.setup(c), `${row.id} setup`, SETUP_BUDGET_MS),
          drive: () => withinRowBudget(row.drive(c), `${row.id} drive`),
          settle: settleStraggler,
          record: (shown) => recordShown(row, shown, { entries, saved: savedAssets }),
          restore: (after) => restoreAfter(page, row, after),
        });
      } catch (error) {
        log(`  ${row.id} threw: ${error.message}`);
        if (!(await settleStraggler(error)).settled) {
          log(`  ${row.id}: its timed-out work still runs after ${STRAGGLER_MS}ms; walking on`);
        }
        recordRowFailure(entries, row.id, error.message, themedIdsOf(row.id));
        await failureEvidence(page, join(OUT, `${row.id}.failure-gm.png`));
        await failureEvidence(player.clientPage, join(OUT, `${row.id}.failure-player.png`));
        log(`  player app runs: ${await listedRuns(player.clientPage)}`);
      }
    }
  } catch (error) {
    fatal.push(error.message);
    log(`fatal: ${error.stack}`);
    await page.screenshot({ path: join(OUT, 'fatal.png') }).catch(() => {});
  } finally {
    if (player) await player.context.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  const problems = captureProblems({
    fatal,
    rowIds: ROW_IDS,
    matrixIds: MATRIX_IDS,
    expectedUnreachable: Object.keys(EXPECTED_UNREACHABLE),
    entries,
    minimumReached: MINIMUM_REACHED,
    exists: (file) => existsSync(join(OUT, file)),
  });
  await writeFile(
    join(OUT, 'manifest.json'),
    `${JSON.stringify({ foundryUrlPath: '/game', structureVersion: 1, entries, problems }, null, 2)}\n`
  );
  if (problems.length > 0) {
    log(`PARITY CAPTURE FAILED (${problems.length})\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  log(
    `parity capture: ${entries.filter((entry) => entry.status === 'reached').length} rows recorded`
  );
  process.exit(0);
}

await main();
