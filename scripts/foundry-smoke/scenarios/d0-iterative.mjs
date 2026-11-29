/**
 * Phase D0's iterative section (issue 3046): a routed-by-check studio switched into Iterative from
 * Crafting Settings, its library, recipes and editors, the Multi-step disable confirm, then a switch
 * out refused while a workpiece is in progress and offered once it is gone. It is the walk's last
 * section, so it publishes `d0RequiredCapturesComplete`, the milestone the phase's tolerate-or-fail
 * `catch` reads, and it removes the studio before phase E so no player frame lists it.
 */

import {
  assertManagerLayoutStable,
  openManagerCraftingSection,
  openManagerRecipeEditor,
} from '../pageOps/managerViews.mjs';
import {
  assertNoScreenshotOverlays,
  assertPointerTarget,
  closeOpenApplications,
  dismissFoundryNotifications,
  selectSmokeSystemInManager,
  setManagerWindowSize,
} from '../pageOps/pageLifecycle.mjs';

const STUDIO = Object.freeze({
  name: 'Smoke Iterative Studio',
  ingot: 'Smoke Studio Ingot',
  ready: 'Smoke Studio Blade',
  twoStep: 'Smoke Studio Hinge',
  plain: 'Smoke Studio Rivet',
});
const IMG = 'icons/commodities/metal/ingot-iron.webp';
const M = '.fabricate-manager';
const SETTINGS_SIZE = Object.freeze({ width: 1280, height: 1000 });
const LIBRARY_SIZE = Object.freeze({ width: 1280, height: 900 });
const modeCard = (mode) => `${M} [data-crafting-resolution-mode-option="${mode}"]`;
const PANEL = (direction) => `${M} [data-crafting-mode-change="${direction}"]`;
const BLOCKED_REASON = `${M} [data-crafting-mode-blocked]`;
const KEEP = `${M} [data-crafting-mode-change-keep]`;
const APPLY = `${M} [data-crafting-mode-change-apply]`;
const MULTI_STEP_SWITCH = `${M} [data-crafting-feature-multi-step-recipes]`;
const D17_COPY = "can't be started until you turn multi-step recipes back on";

/** The studio in `routedByCheck` with Iterative's library, a start-ready, a two-step and a plain recipe. */
async function seedStudio(page, crafterId) {
  return await page.evaluate(
    async ({ crafterId, studio, img }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const rm = game.fabricate.getRecipeManager();
      const types = [...(game.documentTypes?.Item ?? [])];
      const type = types.includes('loot') ? 'loot' : types[0] || 'loot';
      const [ingot] = await Item.createDocuments([{ name: studio.ingot, type, img }]);
      const system = await csm.createSystem({ name: studio.name, description: 'Iterative smoke.' });
      const ingotId = (await csm.addItemFromUuid(system.id, ingot.uuid)).item.id;
      const created = csm.getSystem(system.id);
      const action = (id, extra) => ({
        id,
        label: id,
        categories: [],
        usesSession: true,
        availability: { combine: 'all', rules: [] },
        costs: [],
        check: 'none',
        effects: [],
        ...extra,
      });
      const heatUp = (id, when) => ({
        id,
        when,
        target: { kind: 'counter', counterId: 'heat' },
        op: 'add',
        amount: '1',
      });
      await csm.updateSystem(system.id, {
        resolutionMode: 'routedByCheck',
        features: { ...created.features, multiStepRecipes: true },
        craftingCheck: {
          ...created.craftingCheck,
          routed: {
            rollFormula: '1d20',
            type: 'fixed',
            fixedOutcomes: [
              { id: 'miss', name: 'Miss', success: false, start: 1, end: 9 },
              { id: 'hit', name: 'Hit', success: true, start: 10, end: 20 },
            ],
          },
        },
        iterative: {
          version: 1,
          counters: [
            { id: 'heat', label: 'Heat', limit: 'none' },
            { id: 'fuel', label: 'Fuel', limit: 'global', min: 0, max: 10 },
          ],
          actions: [
            action('stoke', {
              costs: [{ id: 'burn', counterId: 'fuel', amount: '1', needsEnough: true }],
              effects: [heatUp('warm', { combine: 'all' })],
            }),
            action('hammer', {
              check: 'roll',
              effects: [heatUp('strike', { combine: 'all', success: true })],
            }),
          ],
        },
      });
      const ingredients = (name) => [
        {
          name,
          ingredientGroups: [
            {
              name: studio.ingot,
              options: [{ quantity: 1, match: { type: 'component', componentId: ingotId } }],
            },
          ],
        },
      ];
      const results = (name, extra = {}) => [
        {
          name,
          checkOutcomeIds: ['hit'],
          results: [{ componentId: ingotId, quantity: 1 }],
          ...extra,
        },
      ];
      const make = (data) =>
        rm.createRecipe(
          { craftingSystemId: system.id, img, description: 'Iterative smoke.', ...data },
          { allowIncomplete: true, notify: false }
        );
      const ready = await make({
        name: studio.ready,
        ingredientSets: ingredients('Stock'),
        resultGroups: results('Blade', { producedWhen: [{ end: 'success', rules: [] }] }),
        iterative: {
          counters: [
            { counterId: 'heat', start: 0, visible: true },
            { counterId: 'fuel', start: 6, visible: true },
          ],
          step: {
            actions: { mode: 'all', actionIds: [] },
            hiddenCounterIds: [],
            lockedCounterIds: [],
            success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 10 }],
            failure: [],
          },
        },
      });
      const twoStep = await make({
        name: studio.twoStep,
        steps: ['Rough out', 'Finish'].map((name) => ({
          name,
          ingredientSets: ingredients(name),
          resultGroups: results(name),
        })),
      });
      const plain = await make({
        name: studio.plain,
        ingredientSets: ingredients('Stock'),
        resultGroups: results('Rivet'),
      });
      await game.actors
        .get(crafterId)
        .createEmbeddedDocuments('Item', [
          { name: ingot.name, type, img, flags: { core: { sourceId: ingot.uuid } } },
        ]);
      return {
        systemId: system.id,
        readyId: ready.id,
        recipeIds: [ready.id, twoStep.id, plain.id],
        itemIds: [ingot.id],
        ingotUuid: ingot.uuid,
      };
    },
    { crafterId, studio: STUDIO, img: IMG }
  );
}

/** The studio's saved resolution mode, read from the system manager. */
function savedMode(page, systemId) {
  return page.evaluate(
    (id) => game.fabricate.getCraftingSystemManager().getSystem(id)?.resolutionMode,
    systemId
  );
}

/** The manager opened on the studio's Crafting Settings at `size`. */
async function openStudioSettings(page, systemId, size = SETTINGS_SIZE) {
  await closeOpenApplications(page);
  await page.evaluate(async () => {
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- a page handle the walk re-assigns and deletes; defineProperty would freeze it.
    globalThis.__fabricateSmokeManagerApp = (
      await game.fabricate.api.loadCraftingSystemManagerAppClass()
    ).show();
  });
  await page.locator(M).first().waitFor({ state: 'visible', timeout: 10_000 });
  await setManagerWindowSize(page, size);
  await selectSmokeSystemInManager(page, systemId);
  await showStudioSettings(page);
}

/** Crafting Settings of the selected system, with its cards drawn. */
async function showStudioSettings(page) {
  await openManagerCraftingSection(page, 'settings', 'crafting-settings');
  await page.locator(modeCard('simple')).first().waitFor({ state: 'visible', timeout: 5000 });
}

/** Press `mode`'s card and wait for the warning of `direction` to show under the cards. */
async function stageMode(page, mode, direction) {
  await page.locator(modeCard(mode)).first().click();
  await page.locator(PANEL(direction)).first().waitFor({ state: 'visible', timeout: 5000 });
  await page
    .locator(APPLY)
    .first()
    .scrollIntoViewIfNeeded({ timeout: 5000 })
    .catch(() => {});
}

/** Keep the saved mode: the warning goes, and the saved card is still the chosen one. */
async function keepSavedMode(page, direction, saved) {
  await page.locator(KEEP).first().click();
  await page.locator(PANEL(direction)).first().waitFor({ state: 'detached', timeout: 5000 });
  const chosen = await page
    .locator(`${modeCard(saved)}.is-active input[type="radio"]`)
    .first()
    .isChecked()
    .catch(() => false);
  if (!chosen) throw new Error(`Keep left ${saved} unchosen on Crafting Settings.`);
}

/** Press Iterative, capture its warning, Save, and land on Counters with the mode written. */
async function switchIntoIterative(ctx, studio) {
  const { page, screenshot } = ctx;
  await openStudioSettings(page, studio.systemId);
  const card = page.locator(modeCard('iterative')).first();
  await assertPointerTarget(page, card, modeCard('iterative'), 'the Iterative card');
  await stageMode(page, 'iterative', 'into');
  await page
    .locator(`${PANEL('into')} [data-crafting-mode-change-row="next"]`)
    .first()
    .waitFor({ state: 'visible', timeout: 5000 });
  await assertPointerTarget(
    page,
    page.locator(KEEP).first(),
    KEEP,
    'Keep on the switch-in warning'
  );
  await assertPointerTarget(page, page.locator(APPLY).first(), APPLY, 'Switch to Iterative');
  if ((await savedMode(page, studio.systemId)) !== 'routedByCheck') {
    throw new Error('Pressing Iterative wrote the resolution mode before Save.');
  }
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'manager-crafting-settings-iterative-switch-in');
  await page.locator(APPLY).first().click();
  await page.waitForFunction(
    (id) => game.fabricate.getCraftingSystemManager().getSystem(id)?.resolutionMode === 'iterative',
    studio.systemId,
    { timeout: 30_000 }
  );
  await page
    .locator(`${M}[data-manager-view="iterative-counters"]`)
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await dismissFoundryNotifications(page);
}

/** The settings of an iterative system, then the Recipes library's setup notice. */
async function captureSettingsAndNotice(ctx) {
  const { page, screenshot } = ctx;
  await showStudioSettings(page);
  const features = page.locator(`${M} [data-crafting-features-section]`).first();
  await features.scrollIntoViewIfNeeded({ timeout: 5000 });
  await page
    .locator(`${M} [data-crafting-check-section] [data-iterative-check-facts]`)
    .first()
    .waitFor({ state: 'visible', timeout: 5000 });
  await assertPointerTarget(
    page,
    page.locator(`${M} [data-crafting-open-checks]`).first(),
    '[data-crafting-open-checks]',
    'Open Checks on Crafting Settings'
  );
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'manager-crafting-settings-iterative');

  await setManagerWindowSize(page, LIBRARY_SIZE);
  await openManagerCraftingSection(page, 'recipes', 'recipes');
  const notice = page.locator(`${M} .manager-recipe-notice [data-iterative-setup-notice]`).first();
  await notice.waitFor({ state: 'visible', timeout: 5000 });
  const noticeText = await notice.textContent();
  if (!noticeText?.includes('2 recipes need iterative setup.')) {
    throw new Error(
      `The setup notice should count the two plain recipes; it reads "${noticeText}".`
    );
  }
  await assertPointerTarget(page, notice, '[data-iterative-setup-notice]', 'the setup notice');
  await assertManagerLayoutStable(page, 'iterative recipes');
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'manager-recipes-iterative-setup-notice');
}

/** Counters, Actions and the action editor, then the start-ready recipe's Overview and Results. */
async function captureLibraryAndEditors(ctx, studio) {
  const { page, screenshot } = ctx;
  const wait = (selector) =>
    page.locator(`${M} ${selector}`).first().waitFor({ state: 'visible', timeout: 5000 });
  const scrollTo = (selector) =>
    page.locator(`${M} ${selector}`).first().scrollIntoViewIfNeeded({ timeout: 5000 });

  await openManagerCraftingSection(page, 'counters', 'iterative-counters');
  await wait('[data-iterative-counter-list] [data-iterative-counter="fuel"]');
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'manager-iterative-counters');

  await openManagerCraftingSection(page, 'actions', 'iterative-actions');
  await wait('[data-iterative-action="stoke"]');
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'manager-iterative-actions');

  await page
    .locator(`${M} [data-iterative-action="hammer"] .fabricate-list-row-open`)
    .first()
    .click();
  await wait('[data-iterative-check-facts]');
  await scrollTo('[data-iterative-open-checks]');
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'manager-iterative-action-edit');

  await openManagerRecipeEditor(page, STUDIO.ready);
  await wait('[data-recipe-section="iterative-counters"] [data-iterative-counter-row="heat"]');
  await scrollTo('[data-recipe-section="iterative-counters"]');
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'manager-recipe-edit-iterative');

  await page.locator(`${M} [data-recipe-tab-button="results"]`).first().click();
  await wait(
    '[data-recipe-tab="results"] [data-iterative-result-set] [data-produced-when-line="0"]'
  );
  await scrollTo('[data-recipe-tab="results"] [data-produced-when-line="0"]');
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'manager-recipe-edit-iterative-results');
  if ((await savedMode(page, studio.systemId)) !== 'iterative') {
    throw new Error('The iterative editors changed the saved resolution mode.');
  }
}

/** Turn Multi-step off from Features, capture the iterative confirm, and keep it on. */
async function captureMultiStepConfirm(ctx, studio) {
  const { page, screenshot } = ctx;
  await setManagerWindowSize(page, SETTINGS_SIZE);
  await showStudioSettings(page);
  const toggle = page.locator(`${MULTI_STEP_SWITCH}[aria-pressed="true"]`).first();
  await toggle.scrollIntoViewIfNeeded({ timeout: 5000 });
  await toggle.click();
  const dialog = page
    .locator('.application.dialog:has(button[data-action="yes"]):has(button[data-action="no"])')
    .filter({ hasText: D17_COPY })
    .first();
  await dialog.waitFor({ state: 'visible', timeout: 10_000 });
  await dialog.getByText(STUDIO.twoStep).first().waitFor({ state: 'visible', timeout: 5000 });
  // The dialog is the intended overlay, so only stray toasts are cleared.
  await dismissFoundryNotifications(page);
  await screenshot(page, 'manager-crafting-settings-iterative-multistep-disable-confirm');
  await dialog.locator('button[data-action="no"]').first().click();
  await dialog.waitFor({ state: 'detached', timeout: 10_000 });
  await page
    .locator(`${MULTI_STEP_SWITCH}[aria-pressed="true"]`)
    .first()
    .waitFor({ state: 'visible', timeout: 5000 });
  const kept = await page.evaluate(
    (id) =>
      game.fabricate.getCraftingSystemManager().getSystem(id)?.features?.multiStepRecipes === true,
    studio.systemId
  );
  if (!kept) throw new Error('Keep on still turned Multi-step recipes off.');
}

/** Start a workpiece on the GM, so a switch out of Iterative is refused. */
async function startWorkpiece(page, studio, crafterId) {
  const started = await page.evaluate(
    async ({ crafterId, recipeId }) => {
      const rm = game.fabricate.getRecipeManager();
      if (rm.getRecipe(recipeId)?.enabled !== true) {
        await rm.updateRecipe(recipeId, { enabled: true }, { notify: false });
      }
      const crafter = game.actors.get(crafterId);
      const result = await game.fabricate.craft(crafter, rm.getRecipe(recipeId), {
        interactive: false,
        componentSourceActors: [crafter],
      });
      return {
        success: result?.success ?? null,
        runId: result?.runId ?? null,
        message: result?.message,
      };
    },
    { crafterId, recipeId: studio.readyId }
  );
  if (started.success !== true || !started.runId) {
    throw new Error(`The studio workpiece did not start: ${started.message}`);
  }
  return started.runId;
}

/** With a workpiece in progress: every other card says so, and the switch out is blocked. */
async function captureBlockedSwitch(ctx, studio) {
  const { page, screenshot } = ctx;
  await startWorkpiece(page, studio, ctx.shared.cleanup.crafterId);
  const reason = `${modeCard('simple')} [data-crafting-mode-blocked]`;
  await page.locator(reason).first().waitFor({ state: 'visible', timeout: 15_000 });
  if ((await page.locator(`${modeCard('iterative')} [data-crafting-mode-blocked]`).count()) > 0) {
    throw new Error('The saved Iterative card states the run block it does not meet.');
  }
  await stageMode(page, 'simple', 'out');
  await page
    .locator(`${PANEL('out')} [data-crafting-mode-change-blocked]`)
    .first()
    .waitFor({ state: 'visible', timeout: 5000 });
  if ((await page.locator(`${APPLY}[aria-disabled="true"]`).count()) === 0) {
    throw new Error('Save stays available while a workpiece is in progress.');
  }
  await assertPointerTarget(page, page.locator(reason).first(), reason, 'the Simple card reason');
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'manager-crafting-settings-iterative-blocked');
  await keepSavedMode(page, 'out', 'iterative');
}

/** Once the workpiece is gone, the switch out is offered; Keep leaves Iterative saved. */
async function captureSwitchOut(ctx, studio) {
  const { page, screenshot } = ctx;
  await page.evaluate(async (systemId) => {
    await game.fabricate.getCraftingRunManager().removeRunsForSystem(systemId);
  }, studio.systemId);
  await page.waitForFunction(
    (systemId) => {
      const runs = game.fabricate.getCraftingRunManager();
      return [...game.actors].every((actor) =>
        (runs.getActiveRuns(actor) ?? []).every((run) => run?.craftingSystemId !== systemId)
      );
    },
    studio.systemId,
    { timeout: 15_000 }
  );
  await page.waitForFunction(
    (selector) => document.querySelectorAll(selector).length === 0,
    BLOCKED_REASON,
    { timeout: 15_000 }
  );
  await stageMode(page, 'simple', 'out');
  await page
    .locator(`${PANEL('out')} [data-crafting-mode-change-row="runs"]`)
    .first()
    .waitFor({ state: 'visible', timeout: 5000 });
  if ((await page.locator(`${M} [data-crafting-mode-change-blocked]`).count()) > 0) {
    throw new Error('The switch out is still blocked after the workpiece was removed.');
  }
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'manager-crafting-settings-iterative-switch-out');
  // Milestone (issue #807): the last load-bearing D0 capture has landed.
  ctx.shared.d0RequiredCapturesComplete = true;
  await keepSavedMode(page, 'out', 'iterative');
  if ((await savedMode(page, studio.systemId)) !== 'iterative') {
    throw new Error('Keep Iterative changed the saved resolution mode.');
  }
}

/** Remove the studio, its workpiece, its item and the crafter's copy, so phase E never lists it. */
async function removeStudio(page, studio) {
  await page.evaluate(async ({ systemId, recipeIds, itemIds, ingotUuid }) => {
    const settle = (work) =>
      Promise.resolve()
        .then(work)
        .catch(() => {});
    await settle(() => game.fabricate.getCraftingRunManager().removeRunsForSystem(systemId));
    const rm = game.fabricate.getRecipeManager();
    for (const id of recipeIds) await settle(() => rm.deleteRecipe(id));
    await settle(() => game.fabricate.getCraftingSystemManager().deleteSystem(systemId));
    await settle(() => Item.deleteDocuments(itemIds));
    for (const actor of game.actors) {
      const copies = actor.items.filter((item) => item.flags?.core?.sourceId === ingotUuid);
      if (copies.length > 0) {
        await settle(() =>
          actor.deleteEmbeddedDocuments(
            'Item',
            copies.map((item) => item.id)
          )
        );
      }
    }
  }, studio);
}

/** One step: `body` runs only once `ready` holds, and a failure is recorded, never thrown. */
async function runStep(ctx, step, ready, body) {
  try {
    if (!ready) throw new Error('the switch into Iterative never landed');
    await body();
    ctx.results.steps.push({ step, passed: true });
    return true;
  } catch (error) {
    ctx.results.steps.push({ step, passed: false, error: error.message });
    process.stderr.write(`  ${step} failed: ${error.message}\n`);
    await dismissFoundryNotifications(ctx.page).catch(() => {});
    return false;
  }
}

export default {
  id: 'iterative',
  phase: 'phase-D0',
  section: 'iterative',
  publishes: ['d0RequiredCapturesComplete'],
  consumes: ['cleanup'],
  async run(ctx) {
    const { page } = ctx;
    const { cleanup } = ctx.shared;
    let studio;
    try {
      await closeOpenApplications(page);
      studio = await seedStudio(page, cleanup.crafterId);
    } catch (error) {
      ctx.results.steps.push({ step: 'iterative-seed', passed: false, error: error.message });
      return;
    }
    cleanup.executionSystemIds = [...(cleanup.executionSystemIds || []), studio.systemId];
    cleanup.executionItemIds = [...(cleanup.executionItemIds || []), ...studio.itemIds];
    cleanup.recipeIds = [...(cleanup.recipeIds || []), ...studio.recipeIds];
    try {
      const switched = await runStep(ctx, 'iterative-switch-in', true, () =>
        switchIntoIterative(ctx, studio)
      );
      await runStep(ctx, 'iterative-settings-and-notice', switched, () =>
        captureSettingsAndNotice(ctx)
      );
      await runStep(ctx, 'iterative-library-and-editors', switched, () =>
        captureLibraryAndEditors(ctx, studio)
      );
      await runStep(ctx, 'iterative-multistep-disable-confirm', switched, () =>
        captureMultiStepConfirm(ctx, studio)
      );
      // Save is never pressed while blocked: the refusal's notification is a console error.
      const blocked = await runStep(ctx, 'iterative-switch-blocked', switched, async () => {
        await showStudioSettings(page);
        await captureBlockedSwitch(ctx, studio);
      });
      await runStep(ctx, 'iterative-switch-out', blocked, () => captureSwitchOut(ctx, studio));
      process.stdout.write('  D0: iterative studio screenshotted\n');
    } finally {
      await closeOpenApplications(page).catch(() => {});
      await removeStudio(page, studio).catch(() => {});
    }
  },
};
