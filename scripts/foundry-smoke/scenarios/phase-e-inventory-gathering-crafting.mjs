/** Phase E's first half: the shared app, the inventory and salvage captures, the gathering states and the Crafting tab; it returns the app-shell locator the second half continues against. */

import { openCraftingLibrary } from '../../lib/openCraftingLibrary.js';
import { assertProgressiveStageListSound, answerRollPrompt } from '../pageOps/managerViews.mjs';
import {
  assertNoScreenshotOverlays,
  assertPointerTarget,
  closeOpenApplications,
} from '../pageOps/pageLifecycle.mjs';
import { showItemsDirectoryAction } from '../pageOps/sidebarTabs.mjs';
import { ensureSlotOpen } from '../pageOps/toolStudio.mjs';

/**
 * The gathering attempts phase E clicks, with whether each opens the interactive roll prompt: an
 * untimed d100, routed or progressive task does, and a timed d100 gather does not. A Node test pins
 * every row against the d0 spine fixture and the engine.
 */
export const GATHERING_ATTEMPT_PROMPTS = [
  { taskId: 'smoke-meadow-herbs', resolutionMode: 'd100', prompts: true },
  { taskId: 'smoke-slow-bloom', resolutionMode: 'd100', prompts: false },
];

export async function runPhaseEInventoryGatheringAndCrafting(ctx) {
  const { page, results, screenshot } = ctx;
  const attemptPrompts = (taskId) =>
    GATHERING_ATTEMPT_PROMPTS.find((entry) => entry.taskId === taskId).prompts;
  const { executionFixtures } = ctx.shared;
  const { RUN_SCREENSHOT_PHASES, RUN_FULL_ONLY_GATHERING_STATES } = ctx.profile;
  // The "Craft Item" and "Gathering" sidebar actions both open one shared window
  // (#fabricate-app); "Craft Item" lands on the Crafting tab and "Gathering" focuses the same
  // window on the Gathering tab.
  process.stdout.write('  Opening shared Fabricate app via "Craft Item"...\n');
  await closeOpenApplications(page);
  // The craft button is the readiness signal — it lives in the Items directory header, so it
  // can only be visible once that panel is active.
  const craftButton = await showItemsDirectoryAction(page, 'craft');
  await craftButton.evaluate((button) => button.click());

  const appShell = page.locator('#fabricate-app').first();
  await appShell.waitFor({ state: 'visible', timeout: 10_000 });

  const navItems = appShell.locator('.fabricate-app-nav-item');
  await navItems.first().waitFor({ state: 'visible', timeout: 10_000 });

  // The shared actor-selection top bar mounts with the shell and flips [data-actor-bar-state] from
  // "loading" to "ready" once its selectable actor list and gathering conditions have loaded.
  await appShell
    .locator('[data-actor-bar-state="ready"]')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  // Crafting/Gathering/Journal/Inventory are always present; the Alchemy
  // tab is conditional (shown only when an enabled alchemy system has recipes).
  for (const label of ['Crafting', 'Gathering', 'Journal', 'Inventory']) {
    if ((await appShell.locator(`.fabricate-app-nav-item:has-text("${label}")`).count()) === 0) {
      throw new Error(`Shared Fabricate app is missing the ${label} nav tab.`);
    }
  }
  if ((await navItems.count()) < 4) {
    throw new Error('Shared Fabricate app should expose at least the four base nav tabs.');
  }
  if (
    (await appShell.locator('.fabricate-app-nav-item.active:has-text("Crafting")').count()) === 0
  ) {
    throw new Error('Shared Fabricate app did not open on the Crafting tab after "Craft Item".');
  }

  // "Gathering" focuses the SAME window and switches to the Gathering tab.
  const gatheringButton = await showItemsDirectoryAction(page, 'gathering');
  await gatheringButton.evaluate((button) => button.click());

  if ((await page.locator('#fabricate-app').count()) !== 1) {
    throw new Error(
      '"Gathering" opened a second window instead of focusing the shared Fabricate app.'
    );
  }
  await appShell
    .locator('.fabricate-app-nav-item.active:has-text("Gathering")')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  if (
    (await appShell.locator('.fabricate-app-nav-item.active:has-text("Crafting")').count()) !== 0
  ) {
    throw new Error('Shared Fabricate app did not switch off the Crafting tab after "Gathering".');
  }

  // The nav switch above only proves the Gathering tab is active; GatheringView then fires an
  // async services.listGatheringForActor() fetch and renders a [data-gathering-state]
  // container ("loading" -> "populated"/"empty"/"error").
  await appShell
    .locator('[data-gathering-state]:not([data-gathering-state="loading"])')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });

  // The populated layout now fills the center column with the environment detail (GatheringDetail).
  if ((await appShell.locator('[data-gathering-state="populated"]').count()) > 0) {
    await appShell
      .locator('[data-gathering-detail] [data-gathering-detail-state="selected"]')
      .first()
      .waitFor({ state: 'visible', timeout: 10_000 });
  }

  await assertNoScreenshotOverlays(page);
  // Dedicated player Gathering tab evidence: the same populated/selected state, captured
  // under its own label so changes under src/ui/svelte/apps/gathering/ map to a real
  // screenshot (see the 'player-gathering' VIEW_RECIPE in ui-pr-screenshot-evidence.mjs).
  await screenshot(page, 'player-gathering-environments');
  await screenshot(page, 'fabricate-app-shell');

  // Dedicated player Inventory tab evidence: switch the shared window to the Inventory tab
  // and wait for its listing to settle off "loading" so the captured frame shows the resolved
  // owned-materials grid (or the empty / no-actor state) rather than the spinner.
  await appShell.locator('.fabricate-app-nav-item:has-text("Inventory")').first().click();
  await appShell
    .locator('.fabricate-app-nav-item.active:has-text("Inventory")')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await appShell
    .locator('[data-inventory-state]:not([data-inventory-state="loading"])')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  // A selectable item auto-selects, so when the grid is populated wait for
  // the detail panel to render before capturing (mirrors the gathering
  // detail wait), so the frame shows the sources / used-by panel.
  if ((await appShell.locator('[data-inventory-state="populated"]').count()) > 0) {
    await appShell
      .locator('[data-inventory-detail]')
      .first()
      .waitFor({ state: 'visible', timeout: 10_000 });
  }
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'player-inventory');

  // Dedicated player salvage evidence: the player-facing salvage surface.
  const salvageSearch = appShell.locator('[data-inventory-filters] input').first();
  await salvageSearch.waitFor({ state: 'visible', timeout: 10_000 });
  await salvageSearch.fill('Smoke Cracked Amphora');
  await page.waitForTimeout(200);
  await appShell
    .locator('[data-inventory-card]')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await appShell.locator('[data-inventory-card]').first().click();
  const salvageTab = appShell.locator('[data-inventory-detail-tab="salvage"]').first();
  await salvageTab.waitFor({ state: 'visible', timeout: 10_000 });
  await salvageTab.click();
  await appShell
    .locator('[data-inventory-salvage-panel="progressive"]')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await appShell
    .locator('[data-progressive-stage-reorderable]')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'player-salvage');

  // The second salvage frame: the no-check body — Smoke Relic's real shape, and the shape
  // most real worlds have (a simple-mode salvage with no authored check formula recovers its
  // materials outright, with every result tagged "Guaranteed").
  await salvageSearch.fill('Smoke Relic');
  await page.waitForTimeout(200);
  await appShell
    .locator('[data-inventory-card]')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await appShell.locator('[data-inventory-card]').first().click();
  const relicSalvageTab = appShell.locator('[data-inventory-detail-tab="salvage"]').first();
  await relicSalvageTab.waitFor({ state: 'visible', timeout: 10_000 });
  await relicSalvageTab.click();
  await appShell
    .locator('[data-inventory-salvage-body="no-check"]')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'player-salvage-no-check');

  // The pre-roll required-tools disclosure.
  await salvageSearch.fill('Smoke Toolchest');
  await page.waitForTimeout(200);
  await appShell
    .locator('[data-inventory-card]')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await appShell.locator('[data-inventory-card]').first().click();
  const toolchestSalvageTab = appShell.locator('[data-inventory-detail-tab="salvage"]').first();
  await toolchestSalvageTab.waitFor({ state: 'visible', timeout: 10_000 });
  await toolchestSalvageTab.click();
  await appShell
    .locator('[data-inventory-salvage-tools]')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'player-salvage-tools');

  // One physical stack registered as salvageable in two systems must render as a
  // single inventory card, counted once, carrying a System selector that re-scopes the detail.
  const collapseSearch = appShell.locator('[data-inventory-filters] input').first();
  await collapseSearch.waitFor({ state: 'visible', timeout: 10_000 });
  await collapseSearch.fill('Smoke Air Shard');
  await page.waitForTimeout(200);
  // Exactly ONE card for the multi-system stack — the collapse contract.
  await appShell
    .locator('[data-inventory-card]')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await appShell.locator('[data-inventory-card]').first().click();
  // The multi-system selector drop-down is the visual proof of the collapse. The hook is
  // on the converted trigger, which is why this wait survived the conversion unchanged.
  await appShell
    .locator('[data-inventory-system-select]')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'player-inventory-multi-system');

  // The GM-facing Simple-mode misconfigured salvage cue. A stored Simple config
  // with more than one success result group is invalid (the engine awards only the first).
  await page.evaluate(
    ({ systemId, componentId }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const system = csm.getSystem(systemId);
      const component = system?.components?.find((c) => c.id === componentId);
      if (!component?.salvage) {
        throw new Error('salvage cue frame: Smoke Relic salvage not found for in-memory injection');
      }
      component.salvage.resultGroups.push({
        id: 'smoke-relic-surplus-764',
        name: 'Surplus Parts',
        results: [],
      });
    },
    {
      systemId: executionFixtures.simple.systemId,
      componentId: executionFixtures.simple.relicComponentId,
    }
  );

  // Tab out and back so InventoryView remounts and re-fetches the (now multi-group)
  // listing — each tab body is behind an {#if}, so switching unmounts and remounts it.
  await appShell.locator('.fabricate-app-nav-item:has-text("Gathering")').first().click();
  await appShell
    .locator('.fabricate-app-nav-item.active:has-text("Gathering")')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await appShell.locator('.fabricate-app-nav-item:has-text("Inventory")').first().click();
  await appShell
    .locator('.fabricate-app-nav-item.active:has-text("Inventory")')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await appShell
    .locator('[data-inventory-state]:not([data-inventory-state="loading"])')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });

  const misconfiguredSearch = appShell.locator('[data-inventory-filters] input').first();
  await misconfiguredSearch.waitFor({ state: 'visible', timeout: 10_000 });
  await misconfiguredSearch.fill('Smoke Relic');
  await page.waitForTimeout(200);
  await appShell
    .locator('[data-inventory-card]')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await appShell.locator('[data-inventory-card]').first().click();
  const misconfiguredTab = appShell.locator('[data-inventory-detail-tab="salvage"]').first();
  await misconfiguredTab.waitFor({ state: 'visible', timeout: 10_000 });
  await misconfiguredTab.click();
  await appShell
    .locator('[data-inventory-salvage-body="misconfigured"]')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'player-salvage-misconfigured');

  // Restore Smoke Relic's healthy single-group salvage so nothing downstream inherits
  // the injected invalid config.
  await page.evaluate(
    ({ systemId, componentId }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const system = csm.getSystem(systemId);
      const component = system?.components?.find((c) => c.id === componentId);
      if (component?.salvage) {
        component.salvage.resultGroups = component.salvage.resultGroups.filter(
          (g) => g.id !== 'smoke-relic-surplus-764'
        );
      }
    },
    {
      systemId: executionFixtures.simple.systemId,
      componentId: executionFixtures.simple.relicComponentId,
    }
  );

  // Clear the search so the tab is left in its browsable state for any later
  // inventory work (and so a re-entry does not inherit this filter).
  await salvageSearch.fill('');
  await page.waitForTimeout(150);

  // Restore the Gathering tab (the tab active before this inventory capture): the downstream
  // steps operate on the Gathering view (selecting the 'Azure Grove' environment, etc.), so
  // re-activate it and wait for its listing to settle off "loading" before continuing.
  await appShell.locator('.fabricate-app-nav-item:has-text("Gathering")').first().click();
  await appShell
    .locator('.fabricate-app-nav-item.active:has-text("Gathering")')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });
  await appShell
    .locator('[data-gathering-state]:not([data-gathering-state="loading"])')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 });

  async function clearGatheringEnvironmentSearch() {
    const search = appShell.locator('.gathering-env-search input').first();
    if ((await search.count()) === 0) return;
    await search.fill('');
    await page.waitForTimeout(150);
  }

  async function selectGatheringEnvironment(name) {
    const search = appShell.locator('.gathering-env-search input').first();
    if ((await search.count()) > 0) {
      await search.fill(name);
      await page.waitForTimeout(200);
    }
    const card = appShell
      .locator('.gathering-env-card[data-locked="false"]')
      .filter({ hasText: name })
      .first();
    await card.waitFor({ state: 'visible', timeout: 10_000 });
    await card.click();
    await appShell
      .locator('[data-gathering-detail-state="selected"]')
      .filter({ hasText: name })
      .first()
      .waitFor({ state: 'visible', timeout: 10_000 });
  }

  async function selectGatheringTask(name) {
    const row = appShell.locator('.gathering-task-row').filter({ hasText: name }).first();
    await row.waitFor({ state: 'visible', timeout: 10_000 });
    await row.scrollIntoViewIfNeeded();
    await row.click();
    await appShell
      .locator('[data-gathering-task-detail]')
      .filter({ hasText: name })
      .first()
      .waitFor({ state: 'visible', timeout: 10_000 });
    await appShell
      .locator('[data-gathering-drops-state="ready"], [data-gathering-drops-state="loading"]')
      .first()
      .waitFor({ state: 'visible', timeout: 10_000 })
      .catch(() => {});
    await page.waitForTimeout(250);
  }

  async function waitForGatheringAttempt(blocked) {
    await appShell
      .locator(`[data-gathering-attempt][data-gathering-attempt-blocked="${blocked}"]`)
      .first()
      .waitFor({ state: 'visible', timeout: 10_000 });
  }

  async function captureCurrentPlayerGathering(label) {
    await assertNoScreenshotOverlays(page);
    await screenshot(page, label);
  }

  async function captureSelectedGatheringTask({ environment, task, blocked, label }) {
    await selectGatheringEnvironment(environment);
    await selectGatheringTask(task);
    if (typeof blocked === 'boolean') {
      await waitForGatheringAttempt(blocked);
    }
    await captureCurrentPlayerGathering(label);
  }

  // `prompts` comes from GATHERING_ATTEMPT_PROMPTS: an untimed d100, routed or progressive task
  // opens the roll prompt, and a timed d100 gather starts without one.
  async function clickReadyGatheringAttempt({ prompts }) {
    await appShell
      .locator('[data-gathering-attempt][data-gathering-attempt-blocked="false"]')
      .first()
      .click();
    if (prompts) await answerRollPrompt(ctx, 'player-gathering-roll-prompt');
    // The attempt keeps a ready button busy (`aria-busy`, never `disabled`) until its listing
    // reload lands, and that reload re-keys the task rows; selecting a row before it settles races
    // a detached element.
    await page.waitForFunction(
      () => {
        const app = document.querySelector('#fabricate-app');
        return (
          Boolean(app?.querySelector('[data-gathering-state="populated"]')) &&
          !app.querySelector(
            '[data-gathering-attempt][data-gathering-attempt-blocked="false"]:is(:disabled, [aria-busy="true"])'
          )
        );
      },
      null,
      { timeout: 15_000 }
    );
  }

  // Documentation journey captures: exercise the user-visible gathering states the quickstart
  // and gathering docs discuss.
  if (RUN_FULL_ONLY_GATHERING_STATES) {
    await selectGatheringEnvironment('Azure Grove');
    await appShell.locator('[data-gathering-detail-tab="events"]').first().click();
    await appShell
      .locator('[data-gathering-event-section]')
      .first()
      .waitFor({ state: 'visible', timeout: 10_000 });
    await captureCurrentPlayerGathering('player-gathering-events');
    await appShell.locator('[data-gathering-detail-tab="tasks"]').first().click();
    await appShell
      .locator('[data-gathering-tasks-section]')
      .first()
      .waitFor({ state: 'visible', timeout: 10_000 });

    await captureSelectedGatheringTask({
      environment: 'Verdant Meadow',
      task: 'Gather Meadow Herbs',
      blocked: false,
      label: 'player-gathering-task-ready',
    });
    await clickReadyGatheringAttempt({ prompts: attemptPrompts('smoke-meadow-herbs') });
    await captureSelectedGatheringTask({
      environment: 'Verdant Meadow',
      task: 'Gather Meadow Herbs',
      label: 'player-gathering-after-success',
    });
    await captureSelectedGatheringTask({
      environment: 'Crystal Thicket',
      task: 'Bottle Crystal Dew',
      blocked: true,
      label: 'player-gathering-tool-blocked',
    });
    await captureSelectedGatheringTask({
      environment: 'Timed Orchard',
      task: 'Tend Slow Bloom',
      blocked: false,
      label: 'player-gathering-timed-ready',
    });
    await clickReadyGatheringAttempt({ prompts: attemptPrompts('smoke-slow-bloom') });
    await captureSelectedGatheringTask({
      environment: 'Timed Orchard',
      task: 'Tend Slow Bloom',
      blocked: true,
      label: 'player-gathering-timed-active',
    });

    await selectGatheringEnvironment('Moonlit Blind Grove');
    // The blind gather is the centre header's one primary.
    await appShell
      .locator('[data-gathering-blind-attempt]')
      .first()
      .waitFor({ state: 'visible', timeout: 10_000 });
    await captureCurrentPlayerGathering('player-gathering-blind');

    await clearGatheringEnvironmentSearch();
  }

  // Region-lock evidence: the locked "Hidden Hollow" env sorts last, so page forward
  // until it appears, then capture it.
  const lockedEnvCard = appShell.locator('.gathering-env-card[data-locked="true"]');
  const envNextPage = appShell.locator('.gathering-env-list [data-pagination-next]');
  for (
    let i = 0;
    i < 6 && (await lockedEnvCard.count()) === 0 && (await envNextPage.count()) > 0;
    i++
  ) {
    if (await envNextPage.isDisabled()) break;
    await envNextPage.click();
    await page.waitForTimeout(150);
  }
  if ((await lockedEnvCard.count()) > 0) {
    await lockedEnvCard
      .first()
      .scrollIntoViewIfNeeded({ timeout: 5000 })
      .catch(() => {});
    await assertNoScreenshotOverlays(page);
    await screenshot(page, 'player-gathering-realm-locked');
  }

  // Narrow-window stacked evidence: shrink the Fabricate window below the gathering
  // grid's stacking breakpoint so the three columns reflow into a single vertical stack
  // instead of clipping the side columns.
  const envPrevPage = appShell.locator('.gathering-env-list [data-pagination-prev]');
  for (let i = 0; i < 6 && (await envPrevPage.count()) > 0; i++) {
    if (await envPrevPage.isDisabled()) break;
    await envPrevPage.click();
    await page.waitForTimeout(150);
  }
  // Drive the window below the gathering grid's stacking breakpoint. This simulates the
  // small-screen case where Foundry constrains the window to a viewport narrower
  // than the CSS floor.
  const stackedSize = await page.evaluate(() => {
    const app = document.querySelector('#fabricate-app');
    if (!app) return null;
    Object.assign(app.style, {
      minWidth: '0px',
      minHeight: '0px',
      width: '780px',
      height: '760px',
      left: '20px',
      top: '20px',
    });
    return { width: app.getBoundingClientRect().width, height: app.getBoundingClientRect().height };
  });
  // Let the resize + container-query reflow settle before capturing so the
  // frame shows the fully stacked single-column layout, not a mid-transition.
  await page.waitForTimeout(600);
  await appShell
    .locator('[data-gathering-state="populated"]')
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 })
    .catch(() => {});
  await assertNoScreenshotOverlays(page);
  await screenshot(page, 'player-gathering-stacked');
  results.steps.push({ step: 'player-gathering-stacked', passed: true, size: stackedSize });

  // Switch the shared window to the Crafting tab and capture its states so changes under
  // src/ui/svelte/apps/crafting/ map to real screenshots (the 'player-crafting' VIEW_RECIPES
  // entry).
  if (RUN_SCREENSHOT_PHASES) {
    try {
      // Restore the window to a normal width before re-capturing the tab.
      await page.evaluate(() => {
        const app = document.querySelector('#fabricate-app');
        if (!app) return;
        Object.assign(app.style, { width: '1100px', height: '760px', left: '40px', top: '40px' });
      });
      await page.waitForTimeout(300);

      await appShell.locator('.fabricate-app-nav-item:has-text("Crafting")').first().click();
      await appShell
        .locator('[data-crafting-state]:not([data-crafting-state="loading"])')
        .first()
        .waitFor({ state: 'visible', timeout: 10_000 });
      // The tab opens on the workshop, and every step below reads the library's rows.
      await openCraftingLibrary(appShell);

      // Best-effort: select the recipe whose detail renders the given mode, so the captured
      // frame matches the label when that mode is seeded.
      async function selectCraftingRecipeByMode(mode) {
        const rows = appShell.locator('[data-recipe-id]');
        const count = await rows.count().catch(() => 0);
        for (let i = 0; i < count; i++) {
          await rows
            .nth(i)
            .locator('.crafting-recipe-row-main')
            .click()
            .catch(() => {});
          await page.waitForTimeout(150);
          if ((await appShell.locator(`[data-recipe-detail-mode="${mode}"]`).count()) > 0) break;
        }
      }

      async function selectCraftingRecipeByName(name) {
        const recipeSearch = appShell.locator('.crafting-browser-search input').first();
        await recipeSearch.fill(name);
        await page.waitForTimeout(350);
        const row = appShell.locator(`[data-recipe-id]:has-text("${name}")`).first();
        await row.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
        await row.locator('.crafting-recipe-row-main').click({ timeout: 5000 });
        return { recipeSearch, row };
      }

      await appShell.locator('[data-recipe-id] .crafting-recipe-row-main').first().click();
      await appShell.locator('[data-crafting-detail-pane]').waitFor({ state: 'visible' });
      await assertNoScreenshotOverlays(page);
      await screenshot(page, 'player-crafting-simple');

      await selectCraftingRecipeByMode('routedByIngredients');
      await assertNoScreenshotOverlays(page);
      await screenshot(page, 'player-crafting-ingredient-routed');

      await selectCraftingRecipeByMode('routedByCheck');
      await assertNoScreenshotOverlays(page);
      await screenshot(page, 'player-crafting-routed-by-check');

      // Produce a run-summary frame: craft the selected recipe (when craftable)
      // so the details pane opens on the run summary, then capture it.
      const craftButton = appShell
        .locator('[data-crafting-craft][data-crafting-craft-disabled="false"]')
        .first();
      if ((await craftButton.count()) > 0) {
        await craftButton.click();
        // A UI craft of this checked recipe opens the interactive roll prompt: capture it, then
        // click Roll so the run summary resolves and the overlay clears.
        await answerRollPrompt(ctx, 'player-crafting-roll-prompt');
        await appShell
          .locator('[data-crafting-run-summary]')
          .first()
          .waitFor({ state: 'visible', timeout: 10_000 })
          .catch(() => {});
      }
      await assertNoScreenshotOverlays(page);
      await screenshot(page, 'player-crafting-run-summary');

      // Roll-result box evidence: the run summary
      // only renders when a craft recorded a roll result, and it embeds the RollResultBox
      // (awarded pills + outcome).
      try {
        const rollResultBox = appShell
          .locator('[data-crafting-run-summary] [data-recipe-section="roll-result"]')
          .first();
        await rollResultBox.waitFor({ state: 'visible', timeout: 10_000 });
        await rollResultBox.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-roll-result');
        results.steps.push({ step: 'player-crafting-roll-result', passed: true });
      } catch (rollResultError) {
        results.steps.push({
          step: 'player-crafting-roll-result',
          passed: false,
          error: String(rollResultError?.message ?? rollResultError),
        });
        process.stdout.write(
          `  Player Crafting roll-result capture skipped: ${rollResultError?.message ?? rollResultError}\n`
        );
      }

      // Multi-option ingredient selector evidence: 'Smoke Weave Filigree' offers a
      // held component or an authored essence, so the detail renders the two-row radiogroup.
      try {
        // The recipe list is paginated (12/page); filter to the multi-option recipe via the browser
        // search so its row is in the DOM regardless of which page it would otherwise fall on.
        const recipeSearch = appShell.locator('.crafting-browser-search input').first();
        await recipeSearch.fill('Smoke Weave Filigree');
        await page.waitForTimeout(350);
        const altRecipeRow = appShell
          .locator('[data-recipe-id]:has-text("Smoke Weave Filigree")')
          .first();
        await altRecipeRow.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
        await altRecipeRow.locator('.crafting-recipe-row-main').click({ timeout: 5000 });
        // The open choice slot's panel holds its alternative tiles.
        await appShell
          .locator('[data-recipe-section="requirement-rail"]')
          .first()
          .waitFor({ state: 'visible', timeout: 10_000 });
        const altSlotTile = appShell
          .locator('[data-requirement-slot][data-slot-kind="choice"]')
          .first();
        await ensureSlotOpen(altSlotTile).catch(() => {});
        const altSection = appShell.locator('[data-requirement-panel]').first();
        await altSection.waitFor({ state: 'visible', timeout: 10_000 });
        // Pointer hit-test: the whole 80px slot-tile column is the control, under the
        // rail's wrapping flex row. happy-dom computes no cascade, so only a real frame can prove
        // Foundry's global button chrome is not swallowing the click.
        await assertPointerTarget(
          page,
          altSlotTile,
          '[data-requirement-slot]',
          'Requirement rail slot tile'
        );
        await appShell
          .locator('.crafting-alt-option')
          .first()
          .waitFor({ state: 'visible', timeout: 10_000 });
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-essence-alternative');
        await screenshot(page, 'player-crafting-alternatives');

        // The player presses the second alternative tile: a real hit-tested click, then its press.
        const altTile = appShell
          .locator('[data-requirement-panel] [data-requirement-alternative].crafting-alt-option')
          .nth(1);
        const altButton = altTile.locator('button');
        await assertPointerTarget(
          page,
          altButton,
          '[data-requirement-alternative] button',
          'Requirement chooser alternative tile'
        );
        await altButton.click({ timeout: 5000 });
        await altTile
          .locator('[aria-pressed="true"]')
          .first()
          .waitFor({ state: 'visible', timeout: 5000 });
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-alternatives-switched');
        // Restore the unfiltered recipe list for the subsequent stacked frame.
        await recipeSearch.fill('').catch(() => {});
        await page.waitForTimeout(200);
        results.steps.push({ step: 'player-crafting-alternatives', passed: true });
      } catch (altError) {
        results.steps.push({
          step: 'player-crafting-alternatives',
          passed: false,
          error: String(altError?.message ?? altError),
        });
        process.stdout.write(
          `  Player Crafting alternatives capture skipped: ${altError?.message ?? altError}\n`
        );
      }

      try {
        const legacy = await selectCraftingRecipeByName('Smoke Legacy Essence Seal');
        await appShell
          .locator('[data-io-group="essences"] .crafting-io-essence-icon')
          .first()
          .waitFor({ state: 'visible', timeout: 10_000 });
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-essence-legacy');
        await legacy.recipeSearch.fill('');

        const firstClass = await selectCraftingRecipeByName('Smoke First-Class Essence Draught');
        // A first-class essence requirement is a rail slot whose glyph carries the authored icon
        // and colour token, not a thumb inside the ingredient image grid.
        await appShell
          .locator(
            '[data-recipe-section="requirement-rail"] [data-slot-kind="essence"] [data-medallion]'
          )
          .first()
          .waitFor({ state: 'visible', timeout: 10_000 });
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-essence-ingredient');

        await firstClass.row.locator('.crafting-recipe-row-add').click({ timeout: 5000 });
        // The shopping list is its own page, opened from the left column.
        // The library's column holds only filters, so the page is reached through Workshop.
        await appShell.locator('[data-crafting-page-link="workshop"]').click({ timeout: 5000 });
        await appShell.locator('[data-crafting-page-link="shopping"]').click({ timeout: 5000 });
        // The acquire card's essence row draws the shared art tile in its glyph face.
        await appShell
          .locator('[data-shopping-acquire-components] [data-medallion="glyph"]')
          .first()
          .waitFor({ state: 'visible', timeout: 10_000 });
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-essence-shopping');
        await appShell.locator('[data-crafting-page-link="library"]').click({ timeout: 5000 });
        await firstClass.recipeSearch.fill('');
        results.steps.push({ step: 'player-crafting-essence-icons', passed: true });
      } catch (essenceIconError) {
        results.steps.push({
          step: 'player-crafting-essence-icons',
          passed: false,
          error: String(essenceIconError?.message ?? essenceIconError),
        });
      }

      // The redesign's own surfaces.
      try {
        // Set one carrier's allocation through its real stepper input rather than the store, so
        // what the frame shows is what a player's keystroke produces.
        const setCarrierUnits = async (carrierName, units) => {
          const input = appShell
            .locator(`[data-essence-carrier]:has-text("${carrierName}") [data-stepper-input]`)
            .first();
          await input.waitFor({ state: 'visible', timeout: 8000 });
          await input.fill(String(units));
          await input.blur().catch(() => {});
          await page.waitForTimeout(300);
        };
        // `ensureSlotOpen`: the tile is a real disclosure, and focus auto-advance
        // already opens the rail's first unsatisfied openable slot the moment a recipe is picked.
        const openEssencePool = async () => {
          await ensureSlotOpen(
            appShell.locator('[data-requirement-slot][data-slot-kind="essence"]').first()
          );
          await appShell
            .locator('[data-recipe-section="essence-pool"]')
            .first()
            .waitFor({ state: 'visible', timeout: 10_000 });
        };
        const readMeters = () =>
          page.evaluate(() =>
            [...document.querySelectorAll('#fabricate-app [data-essence-meter]')].map((node) => ({
              essenceId: node.dataset.essenceMeter,
              state: node.dataset.essenceMeterState,
              ratio: String(node.querySelector('[data-essence-total]')?.textContent ?? '').trim(),
            }))
          );
        // Container-level wait: the rail's slot row, not a particular tile. An over-specific
        // wait that times out fails the whole phase and reads as an unrelated later breakage.
        const railSlots = appShell
          .locator('[data-recipe-section="requirement-rail"] [data-requirement-rail-slots]')
          .first();

        // (1) The rail's three states in ONE frame: a met fixed slot, an UNCHOSEN choice slot in
        // accent (a to-do, never danger), and a zero-delivered essence slot in danger, with one
        // chooser open beneath it.
        const railRecipe = await selectCraftingRecipeByName('Smoke Runestaff Binding');
        await railSlots.waitFor({ state: 'visible', timeout: 10_000 });
        const railStates = await page.evaluate(() =>
          [...document.querySelectorAll('#fabricate-app [data-requirement-slot]')]
            .map((node) => `${node.dataset.slotKind}:${node.dataset.slotState}`)
            .sort((a, b) => a.localeCompare(b))
        );
        const expectedRailStates = ['choice:partial', 'essence:short', 'fixed:met'];
        if (railStates.join('|') !== expectedRailStates.join('|')) {
          throw new Error(
            `Requirement rail states were ${JSON.stringify(railStates)}, expected ${JSON.stringify(expectedRailStates)}`
          );
        }
        const openChoosers = await appShell.locator('[data-requirement-panel]').count();
        if (openChoosers !== 1) {
          throw new Error(
            `Requirement rail had ${openChoosers} choosers open, expected exactly one`
          );
        }
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-slot-rail');
        await railRecipe.recipeSearch.fill('');

        // (2) The item-bag fallback. Nothing in inventory carries the authored tag, so the
        // tile has no item image to borrow and must render its glyph — never Foundry's
        // `icons/svg/item-bag.svg`.
        const tagRecipe = await selectCraftingRecipeByName('Smoke Sigil Etching');
        await railSlots.waitFor({ state: 'visible', timeout: 10_000 });
        const tagReport = await page.evaluate(() => {
          const rail = document.querySelector(
            '#fabricate-app [data-recipe-section="requirement-rail"]'
          );
          if (!rail) return null;
          return {
            slots: rail.querySelectorAll('[data-requirement-slot]').length,
            bagImages: [...rail.querySelectorAll('img')].filter((img) =>
              String(img.getAttribute('src') ?? '').includes('item-bag')
            ).length,
            // The fallback glyph is the shared art tile's glyph face.
            glyphTiles: rail.querySelectorAll('[data-medallion="glyph"]').length,
            openChoosers: document.querySelectorAll('#fabricate-app [data-requirement-panel]')
              .length,
          };
        });
        if (!tagReport) throw new Error('Tag-requirement rail did not render');
        if (tagReport.bagImages > 0) {
          throw new Error(
            `Unmatched tag tile still renders the item-bag SVG: ${JSON.stringify(tagReport)}`
          );
        }
        if (tagReport.glyphTiles < 1) {
          throw new Error(
            `Unmatched tag tile rendered no fallback glyph: ${JSON.stringify(tagReport)}`
          );
        }
        if (tagReport.openChoosers !== 0) {
          throw new Error(`An all-fixed rail opened a chooser: ${JSON.stringify(tagReport)}`);
        }
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-tag-unmatched');
        await tagRecipe.recipeSearch.fill('');

        // (3) The pool at its simplest: one requirement, a partial allocation, exactly one
        // stepper left non-zero, and the "your selection" recap beneath it.
        const poolRecipe = await selectCraftingRecipeByName('Smoke First-Class Essence Draught');
        await railSlots.waitFor({ state: 'visible', timeout: 10_000 });
        await openEssencePool();
        const poolWand = appShell.locator('[data-requirement-pick-for-me]').first();
        // Pointer hit-test: a card-shaped pill button in the rail's own
        // header row, which no mounted test can evaluate for stacking.
        await assertPointerTarget(
          page,
          poolWand,
          '[data-requirement-pick-for-me]',
          'Requirement rail Pick for me'
        );
        await poolWand.click({ timeout: 5000 });
        await page.waitForTimeout(400);
        await setCarrierUnits('Smoke Tidebloom', 0);
        await setCarrierUnits('Smoke Starmote', 0);
        // Pointer hit-test: the `+` adjunct is a 24px icon-only control nested in a
        // list row inside a panel that only exists while its slot is open — a new stacking
        // arrangement no mounted test can evaluate.
        await assertPointerTarget(
          page,
          appShell
            .locator('[data-essence-carrier]:has-text("Smoke Tidebloom") [data-stepper-increment]')
            .first(),
          '[data-stepper-increment]',
          'Essence pool carrier increment'
        );
        const singleMeters = await readMeters();
        if (singleMeters.length !== 1 || singleMeters[0].state !== 'partial') {
          throw new Error(
            `Single-requirement pool was ${JSON.stringify(singleMeters)}, expected one partial meter`
          );
        }
        const trimmedRows = await appShell.locator('[data-essence-picked]').count();
        if (trimmedRows !== 1) {
          throw new Error(
            `Pool recap listed ${trimmedRows} carriers, expected exactly the one still allocated`
          );
        }
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-essence-pool');

        // (4) "Pick for me", captured on the same recipe immediately after (3) so the pair
        // reads as a genuine before/after: one carrier funding 2 of 6, then the wand restoring
        // the resolver's full suggestion.
        await poolWand.click({ timeout: 5000 });
        await page.waitForTimeout(400);
        const pickedRows = await appShell.locator('[data-essence-picked]').count();
        if (pickedRows <= trimmedRows) {
          throw new Error(
            `Pick for me left ${pickedRows} allocated carriers, no more than the ${trimmedRows} before it`
          );
        }
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-pick-for-me');
        await poolRecipe.recipeSearch.fill('');

        // (5) The D-ESS proof.
        const sharedRecipe = await selectCraftingRecipeByName('Smoke Tidecore Tempering');
        await railSlots.waitFor({ state: 'visible', timeout: 10_000 });
        await openEssencePool();
        await setCarrierUnits('Smoke Starmote', 1);
        await setCarrierUnits('Smoke Duskcrystal', 1);
        await setCarrierUnits('Smoke Starmote', 0);
        const sharedMeters = await readMeters();
        const sharedStates = sharedMeters
          .map((meter) => meter.state)
          .sort((a, b) => a.localeCompare(b))
          .join('|');
        if (sharedMeters.length !== 2 || sharedStates !== 'met|partial') {
          throw new Error(
            `Shared pool was ${JSON.stringify(sharedMeters)}, expected one met and one part-delivered meter`
          );
        }
        // The shared pool states a carrier's yield as one reading, `+N <essence>` per
        // pool it funds, so the dual carrier's row must name two contributions.
        const duskReading = await appShell
          .locator('[data-essence-carrier]:has-text("Smoke Duskcrystal")')
          .first()
          .textContent();
        const duskContributions = (String(duskReading).match(/\+\d/g) ?? []).length;
        if (duskContributions < 2) {
          throw new Error(
            `Dual carrier stated ${duskContributions} contributions, expected one per essence it funds`
          );
        }
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-essence-pool-shared');

        // (6) The same recipe and allocation framed on the consumption plan: a fixed row, an
        // essence-carrier row (one entry per item key), and the "still to choose" line.
        const planPanel = appShell.locator('[data-recipe-section="consumption-plan"]').first();
        await planPanel.waitFor({ state: 'visible', timeout: 10_000 });
        await planPanel.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
        const planReport = await page.evaluate(() => {
          const panel = document.querySelector(
            '#fabricate-app [data-recipe-section="consumption-plan"]'
          );
          if (!panel) return null;
          return {
            rows: panel.querySelectorAll('[data-consumption-row]').length,
            carrierRows: panel.querySelectorAll('[data-consumption-row^="carrier:"]').length,
            names: [...panel.querySelectorAll('.consumption-plan-name')].map((name) =>
              name.textContent.trim()
            ),
            pending: String(panel.querySelector('[data-consumption-pending]')?.textContent ?? '')
              .replaceAll(/\s+/g, ' ')
              .trim(),
          };
        });
        if (!planReport) throw new Error('Consumption plan panel did not render');
        if (planReport.rows < 2 || planReport.carrierRows < 1) {
          throw new Error(
            `Consumption plan showed ${JSON.stringify(planReport)}, expected a fixed row and a carrier row`
          );
        }
        if (planReport.pending.length === 0) {
          throw new Error(
            'Consumption plan showed no "still to choose" line for the unsettled requirement'
          );
        }
        // Fitting offers two components, so it draws a Choose one band, which is always on a pick:
        // its option is a row of the plan, and only the short essence is still to choose.
        if (planReport.names.every((name) => !name.includes('Smoke Anvil'))) {
          throw new Error(
            `Consumption plan did not list the option Fitting is on: ${JSON.stringify(planReport)}`
          );
        }
        if (!planReport.pending.includes('3x Smoke Tide Essence')) {
          throw new Error(
            `Consumption plan pending line did not name the short essence: ${JSON.stringify(planReport)}`
          );
        }
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-consumption-plan');

        await sharedRecipe.recipeSearch.fill('');
        await page.waitForTimeout(200);
        results.steps.push({
          step: 'player-crafting-requirement-rail',
          passed: true,
          railStates,
          tagReport,
          singleMeters,
          trimmedRows,
          pickedRows,
          sharedMeters,
          planReport,
        });
      } catch (railError) {
        results.steps.push({
          step: 'player-crafting-requirement-rail',
          passed: false,
          error: String(railError?.message ?? railError),
        });
        process.stdout.write(
          `  Player Crafting requirement-rail capture failed: ${railError?.message ?? railError}\n`
        );
      }

      // Select the seeded 'Smoke Raise Tent' recipe (a simple-mode recipe whose sets live on
      // steps[]).
      try {
        const recipeSearch = appShell.locator('.crafting-browser-search input').first();
        await recipeSearch.fill('Smoke Raise Tent');
        await page.waitForTimeout(350);
        const tentRow = appShell.locator('[data-recipe-id]:has-text("Smoke Raise Tent")').first();
        await tentRow.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
        await tentRow.locator('.crafting-recipe-row-main').click({ timeout: 5000 });
        // Wait for the ordered step list (a stable section marker, not leaf content).
        await appShell
          .locator('[data-recipe-section="steps"]')
          .first()
          .waitFor({ state: 'visible', timeout: 10_000 });
        const stepBlocks = await appShell
          .locator('[data-recipe-section="steps"] [data-recipe-step]')
          .count();
        const hasHint = await appShell.locator('[data-recipe-section="steps-hint"]').count();
        const hasCheck = await appShell.locator('[data-recipe-section="check"]').count();
        const totalDuration = String(
          await appShell
            .locator('[data-recipe-duration][data-recipe-duration-kind="total"]')
            .first()
            .textContent()
        )
          .replaceAll(/\s+/g, ' ')
          .trim();
        const stepDurationLabels = await appShell
          .locator('[data-recipe-section="steps"] [data-recipe-step]')
          .evaluateAll((steps) =>
            steps.map((step) =>
              String(step.querySelector('[data-recipe-step-duration]')?.textContent ?? '')
                .replaceAll(/\s+/g, ' ')
                .trim()
            )
          );
        if (
          totalDuration !== 'Total duration: 1 hr 30 min' ||
          stepDurationLabels[0] !== '30 min' ||
          stepDurationLabels[1] !== '1 hr'
        ) {
          throw new Error(
            `Unexpected multi-step durations: total="${totalDuration}", steps=${JSON.stringify(stepDurationLabels)}`
          );
        }
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-multistep');
        // Restore the unfiltered recipe list for the subsequent frames.
        await recipeSearch.fill('').catch(() => {});
        await page.waitForTimeout(200);
        results.steps.push({
          step: 'player-crafting-multistep',
          passed: stepBlocks >= 2 && hasHint > 0 && hasCheck === 0,
          stepBlocks,
          hasHint: hasHint > 0,
          checkCardShown: hasCheck > 0,
          totalDuration,
          stepDurationLabels,
        });
      } catch (multiStepError) {
        results.steps.push({
          step: 'player-crafting-multistep',
          passed: false,
          error: String(multiStepError?.message ?? multiStepError),
        });
        process.stdout.write(
          `  Player Crafting multi-step capture skipped: ${multiStepError?.message ?? multiStepError}\n`
        );
      }

      // The change's main new player surface.
      try {
        const recipeSearch = appShell.locator('.crafting-browser-search input').first();
        const selectRecipeByName = async (name) => {
          await recipeSearch.fill(name);
          await page.waitForTimeout(350);
          const row = appShell.locator(`[data-recipe-id]:has-text("${name}")`).first();
          await row.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
          await row.locator('.crafting-recipe-row-main').click({ timeout: 5000 });
          await appShell
            .locator('[data-recipe-section="progressive-stages"]')
            .first()
            .waitFor({ state: 'visible', timeout: 10_000 });
        };

        // (1) Flag ON — the default. Settles the rocker box: it renders whether or not
        // anything has moved, so its geometry is checkable at rest.
        await selectRecipeByName('Smoke Mold Brick');
        await assertProgressiveStageListSound(page, 'player-crafting-progressive');
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-progressive');

        // (2) Reordered.
        const moveDown = appShell
          .locator('[data-progressive-stage] [data-sortable-move="down"]')
          .first();
        await moveDown.click({ timeout: 5000 });
        await page.waitForTimeout(250);
        const reordered = await assertProgressiveStageListSound(
          page,
          'player-crafting-progressive-reordered',
          { expectAnnouncement: true }
        );
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-progressive-reordered');
        results.steps.push({
          step: 'player-crafting-progressive-reordered',
          passed: true,
          thresholds: reordered.thresholds,
          announcement: reordered.region?.text ?? '',
        });

        // (3) Flag off: no grips, no rocker, ordinals + difficulty kept, the muted
        // "Order set by your GM." line, and the one live region kept mounted and empty.
        // Default-true means an explicit false has to be authored to reach this state.
        await selectRecipeByName('Smoke Kiln Firing');
        const fixedReport = await page.evaluate(() => {
          const regions = [...document.querySelectorAll('[data-sortable-list-status]')].filter(
            (region) =>
              region.previousElementSibling?.matches('[data-recipe-section="progressive-stages"]')
          );
          return {
            rows: document.querySelectorAll('[data-progressive-stage-fixed]').length,
            grips: document.querySelectorAll('[data-progressive-stage] [data-sortable-grip]')
              .length,
            moves: document.querySelectorAll('[data-progressive-stage] [data-sortable-move]')
              .length,
            ordinals: document.querySelectorAll('[data-progressive-stage] [data-sortable-ordinal]')
              .length,
            difficulties: document.querySelectorAll('[data-progressive-stage-difficulty]').length,
            note:
              document.querySelector('[data-progressive-stage-fixed-note]')?.textContent?.trim() ??
              '',
            liveRegions: regions.length,
            regionText: regions.map((region) => region.textContent?.trim() ?? '').join(''),
          };
        });
        if (fixedReport.rows < 3) throw new Error(`fixed state rendered ${fixedReport.rows} rows`);
        if (fixedReport.grips > 0 || fixedReport.moves > 0) {
          throw new Error(
            `fixed state still offers reorder affordances: ${JSON.stringify(fixedReport)}`
          );
        }
        if (fixedReport.ordinals !== fixedReport.rows || fixedReport.difficulties < 3) {
          throw new Error(
            `fixed state dropped ordinals/difficulty: ${JSON.stringify(fixedReport)}`
          );
        }
        if (fixedReport.note.length === 0)
          throw new Error('fixed state shows no "Order set by your GM." line');
        if (fixedReport.liveRegions !== 1 || fixedReport.regionText.length > 0) {
          throw new Error(
            `fixed state needs exactly one empty live region after the list: ${JSON.stringify(fixedReport)}`
          );
        }
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-progressive-fixed');
        results.steps.push({
          step: 'player-crafting-progressive-fixed',
          passed: true,
          ...fixedReport,
        });

        // (4) Narrow: the long component name must ellipse while the difficulty and
        // "Reached at >=N" chips survive and the rocker stays on-row.
        await selectRecipeByName('Smoke Mold Brick');
        const progressiveStackedSize = await page.evaluate(() => {
          const app = document.querySelector('#fabricate-app');
          if (!app) return null;
          Object.assign(app.style, {
            minWidth: '0px',
            minHeight: '0px',
            width: '780px',
            height: '760px',
            left: '20px',
            top: '20px',
          });
          return {
            width: app.getBoundingClientRect().width,
            height: app.getBoundingClientRect().height,
          };
        });
        await page.waitForTimeout(600);
        const narrow = await assertProgressiveStageListSound(
          page,
          'player-crafting-progressive-stacked'
        );
        const narrowChips = await page.evaluate(() => {
          const visible = (selector) =>
            [...document.querySelectorAll(selector)].filter(
              (node) => node.getBoundingClientRect().width > 1
            ).length;
          const names = [
            ...document.querySelectorAll('[data-progressive-stage] .progressive-stage-name'),
          ];
          return {
            difficulties: visible('[data-progressive-stage-difficulty]'),
            thresholds: visible('[data-progressive-stage-threshold]'),
            ellipsed: names.filter((n) => n.scrollWidth > n.clientWidth + 1).length,
            rowOverflow: [
              ...document.querySelectorAll('.fabricate-sortable-list-row.progressive-stage-row'),
            ].filter((row) => row.scrollWidth > row.clientWidth + 2).length,
          };
        });
        if (narrowChips.difficulties < 3 || narrowChips.thresholds < 3) {
          throw new Error(`narrow layout squeezed out the chips: ${JSON.stringify(narrowChips)}`);
        }
        if (narrowChips.rowOverflow > 0) {
          throw new Error(
            `narrow layout overflows the row (rocker pushed off): ${JSON.stringify(narrowChips)}`
          );
        }
        await assertNoScreenshotOverlays(page);
        await screenshot(page, 'player-crafting-progressive-stacked');
        results.steps.push({
          step: 'player-crafting-progressive-stacked',
          passed: true,
          size: progressiveStackedSize,
          thresholds: narrow.thresholds,
          ...narrowChips,
        });

        // Restore width + the unfiltered list for the frames that follow.
        await page.evaluate(() => {
          const app = document.querySelector('#fabricate-app');
          if (app)
            Object.assign(app.style, {
              width: '1100px',
              height: '760px',
              left: '40px',
              top: '40px',
            });
        });
        await recipeSearch.fill('').catch(() => {});
        await page.waitForTimeout(300);
        results.steps.push({ step: 'player-crafting-progressive', passed: true });
      } catch (progressiveError) {
        results.steps.push({
          step: 'player-crafting-progressive',
          passed: false,
          error: String(progressiveError?.message ?? progressiveError),
        });
        process.stdout.write(
          `  Player Crafting progressive capture failed: ${progressiveError?.message ?? progressiveError}\n`
        );
      }

      // Narrow-window evidence: shrink to a content width of 960px or less so the layout shows
      // one pane at a time, with the left column waiting as a drawer.
      const craftingStackedSize = await page.evaluate(() => {
        const app = document.querySelector('#fabricate-app');
        if (!app) return null;
        Object.assign(app.style, {
          minWidth: '0px',
          minHeight: '0px',
          width: '780px',
          height: '760px',
          left: '20px',
          top: '20px',
        });
        return {
          width: app.getBoundingClientRect().width,
          height: app.getBoundingClientRect().height,
        };
      });
      await page.waitForTimeout(600);
      await assertNoScreenshotOverlays(page);
      const onePane = await page.evaluate(() => {
        const inert = (selector) => document.querySelector(selector)?.hasAttribute('inert');
        const pane = document.querySelector('[data-crafting-detail]');
        return {
          columnWaits: inert('[data-crafting-column]') === true,
          browseShown:
            getComputedStyle(document.querySelector('.crafting-view-bar') ?? document.body)
              .display !== 'none',
          // A pane never shares the window with the page.
          oneAtATime: !pane || inert('[data-crafting-page]') === true,
        };
      });
      if (!onePane.columnWaits || !onePane.browseShown || !onePane.oneAtATime) {
        throw new Error(`the narrow window is not one pane at a time: ${JSON.stringify(onePane)}`);
      }
      await screenshot(page, 'player-crafting-stacked');
      results.steps.push({
        step: 'player-crafting-stacked',
        passed: true,
        size: craftingStackedSize,
        ...onePane,
      });
    } catch (craftingTabError) {
      results.steps.push({
        step: 'player-crafting',
        passed: false,
        error: String(craftingTabError?.message ?? craftingTabError),
      });
      process.stdout.write(
        `  Player Crafting tab capture skipped: ${craftingTabError?.message ?? craftingTabError}\n`
      );
    }
  }
  return { appShell };
}
