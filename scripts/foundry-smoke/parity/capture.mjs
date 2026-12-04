/**
 * The Foundry parity capture (issue 3187): boots the running Foundry, seeds the Forgecraft world,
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

import { manifestProblems } from './manifest.mjs';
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
} from './rows.mjs';
import { buildForgecraft } from './seed.mjs';
import { seedCrafter, seedOtherSystems, startRun, takeSteps } from './world.mjs';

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

/** Recipes in Forgecraft whose step carries one authoring fault each, for G37–G41. */
async function seedBrokenRecipes(page, ids) {
  return await page.evaluate(
    async ({ systemId, componentIds }) => {
      const rm = game.fabricate.getRecipeManager();
      const group = {
        ingredientSets: [
          {
            ingredientGroups: [
              {
                name: 'Iron ingot',
                options: [
                  { quantity: 1, match: { type: 'component', componentId: componentIds.iron } },
                ],
              },
            ],
          },
        ],
      };
      const produce = [
        {
          name: 'Horseshoe',
          producedWhen: [{ end: 'success', rules: [] }],
          results: [{ componentId: componentIds.horseshoe, quantity: 1 }],
        },
      ];
      const step = (extra = {}) => ({
        actions: { mode: 'only', actionIds: ['hammer'] },
        hiddenCounterIds: [],
        lockedCounterIds: [],
        success: [{ source: 'counter', counterId: 'shape', op: '>=', value: 40 }],
        failure: [],
        ...extra,
      });
      const shape = [{ counterId: 'shape', start: 0, visible: true, target: 40 }];
      const specs = {
        empty: {
          name: 'Parity: empty step',
          iterative: {
            counters: [],
            step: step({ actions: { mode: 'only', actionIds: [] }, success: [] }),
          },
          resultGroups: produce,
        },
        bounds: {
          name: 'Parity: bad bounds',
          iterative: {
            counters: [{ counterId: 'heat', start: 90, visible: true, max: 80 }, ...shape],
            step: step(),
          },
          resultGroups: produce,
        },
        missing: {
          name: 'Parity: missing counter',
          iterative: {
            counters: shape,
            step: step({ success: [{ source: 'counter', counterId: 'fit', op: '>=', value: 40 }] }),
          },
          resultGroups: produce,
        },
        nothing: {
          name: 'Parity: produces nothing',
          iterative: { counters: shape, step: step() },
          resultGroups: [],
        },
      };
      const names = {};
      for (const [key, spec] of Object.entries(specs)) {
        const made = await rm.createRecipe(
          { craftingSystemId: systemId, img: 'icons/svg/item-bag.svg', ...group, ...spec },
          { allowIncomplete: true, notify: false }
        );
        if (!made) throw new Error(`the broken recipe ${key} was not created`);
        names[key] = spec.name;
      }
      return names;
    },
    { systemId: ids.systemId, componentIds: ids.componentIds }
  );
}

/** Akra's workpieces at the states the Journal rows read. */
async function seedRuns(page, ids, extra) {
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

function withinRowBudget(promise, what) {
  let timer;
  const expiry = new Promise((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${what} took over ${ROW_BUDGET_MS}ms`)),
      ROW_BUDGET_MS
    );
  });
  return Promise.race([promise, expiry]).finally(() => clearTimeout(timer));
}

/**
 * Run a row's restore once its record is in. A GM document that navigates under the write (seen
 * after a library rewrite) is waited for and the restore retried, so later rows see the seed.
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
  const entries = [];
  /** Asset paths already written under `assets/`, shared by every row's bundle. */
  const savedAssets = new Set();
  const fatal = [];
  let player = null;
  try {
    await boot(page);
    log('booted');
    const crafter = await page.evaluate(seedCrafter, { actorName: ACTOR, userName: PLAYER });
    const forge = await page.evaluate(buildForgecraft, { actorId: crafter.actorId, kit: KIT });
    const ids = { ...forge, ...crafter };
    const extra = await page.evaluate(seedOtherSystems, { actorId: crafter.actorId });
    const broken = await seedBrokenRecipes(page, ids);
    const library = await page.evaluate(
      (id) => game.fabricate.getCraftingSystemManager().getSystem(id).iterative,
      ids.systemId
    );
    const runs = await seedRuns(page, ids, extra);
    log(`seeded: ${JSON.stringify({ ids: { ...ids, componentIds: undefined }, extra, runs })}`);
    player = await openJoinedClient(page, PLAYER, {
      prepareContext: (playerContext) => suppressFoundryTours(playerContext),
    });
    await installNotificationHidingCss(player.clientPage);
    await openManager(page);
    const c = {
      gm: page,
      player: player.clientPage,
      ids,
      extra,
      broken,
      library,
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
    };
    for (const row of ROWS) {
      if (Date.now() - startedAt > WALK_BUDGET_MS) {
        entries.push({
          id: row.id,
          status: 'threw',
          error: 'not walked: the capture ran out of time',
        });
        continue;
      }
      log(`row ${row.id}`);
      try {
        await clearDialogs(page);
        await clearDialogs(c.player);
        const shown = await withinRowBudget(row.drive(c), `${row.id} drive`);
        if (shown.unreachable) {
          entries.push({ id: row.id, status: 'unreachable', reason: shown.unreachable });
          continue;
        }
        if (shown.size !== null) await sizeApp(shown.page, shown.root, shown.size);
        const record = (id) =>
          recordRow({
            page: shown.page,
            row: { ...row, id },
            root: shown.root,
            outDir: OUT,
            saved: savedAssets,
            tall: shown.size === null ? null : tallShot(shown.page, shown.root, shown.size),
            probeRow: PROBE_ROWS.has(id),
            note: shown.note ?? null,
          });
        entries.push(await withinRowBudget(record(row.id), `${row.id} record`));
        if (THEMED_ROWS.includes(row.id)) {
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
        if (shown.after) await restoreAfter(page, row, shown.after);
      } catch (error) {
        log(`  ${row.id} threw: ${error.message}`);
        const recorded = entries.find((entry) => entry.id === row.id);
        if (recorded) {
          // The record is in; only its restore failed, which a later row may feel.
          recorded.status = 'threw';
          recorded.error = `restore failed after recording: ${error.message}`;
        } else {
          entries.push({ id: row.id, status: 'threw', error: error.message });
        }
        if (THEMED_ROWS.includes(row.id)) {
          for (const theme of ALTERNATIVE_THEMES) {
            const id = `${row.id}@${theme}`;
            if (entries.every((entry) => entry.id !== id)) {
              entries.push({ id, status: 'threw', error: `${row.id} threw first` });
            }
          }
        }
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

  const problems = [
    ...fatal.map((message) => `the capture stopped: ${message}`),
    ...manifestProblems({
      rowIds: ROW_IDS,
      matrixIds: MATRIX_IDS,
      expectedUnreachable: Object.keys(EXPECTED_UNREACHABLE),
      entries,
      minimumReached: MINIMUM_REACHED,
      exists: (file) => existsSync(join(OUT, file)),
    }),
  ];
  await writeFile(
    join(OUT, 'manifest.json'),
    `${JSON.stringify({ foundryUrlPath: '/game', entries, problems }, null, 2)}\n`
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
