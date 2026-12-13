/**
 * The parity matrix rows, in the one order the capture walks them. Player rows come
 * first, while the seeded workpieces stand; then the GM rows that read them; then the rows that
 * remove workpieces, rewrite the library or rewrite the check, each restoring what it changed.
 * A driver answers `{ page, root, size }` for the window to record, or `{ unreachable }`. A row
 * whose drive must start from the seeded terms is `startsFromSeed`, so the walk runs `restoreSeed`
 * before it; every writing row restores its own writes, and the faulty-actions row leaves its library for the check-strip row by design.
 */

import {
  GM_SIZE,
  MANAGER,
  PLAYER_APP,
  PLAYER_SIZE,
  craftingSection,
  leaveEditors,
  openPlayerApp,
  recipeTab,
  selectSystem,
  selectWorkpiece,
  showEveryRun,
} from './nav.mjs';
import { relativeCheck, takeSteps } from './world.mjs';

const M = '.fabricate-manager';
const range = (prefix, from, to) =>
  Array.from(
    { length: to - from + 1 },
    (_, index) => `${prefix}${String(from + index).padStart(2, '0')}`
  );

/** Fabricate's non-default themes the representative rows are also recorded in (none is light). */
export const ALTERNATIVE_THEMES = Object.freeze(['ironblood-forge', 'foundry-native']);
export const THEMED_ROWS = ['G01', 'G11', 'G17', 'G27', 'G32', 'P01', 'P02', 'C02'];

/** The posted matrix's ids, the row table's contract (the check row is split into its ten check variants). */
export const MATRIX_IDS = Object.freeze([
  ...range('G', 1, 15),
  ...'abcdefghij'.split('').map((letter) => `G16${letter}`),
  ...range('G', 17, 41),
  ...range('P', 1, 4),
  'P05a',
  'P05b',
  'P05c',
  ...range('P', 6, 14),
  ...range('C', 1, 9),
  ...THEMED_ROWS.flatMap((id) => ALTERNATIVE_THEMES.map((theme) => `${id}@${theme}`)),
]);

/** Rows the product has no state for, each with the reason the review page reports. */
export const EXPECTED_UNREACHABLE = Object.freeze({
  G02:
    'The product’s Recipes library has no list/grid presentation toggle; the prototype draws one ' +
    'beside the recipe count.',
  G40:
    'The product routes an iterative result by producedWhen end and counter rules, not by check ' +
    'tier, so it has no "unrouted tier" state to reach.',
});

/** The fewest reached rows a green run may have. */
export const MINIMUM_REACHED = MATRIX_IDS.length - Object.keys(EXPECTED_UNREACHABLE).length;

/** Stable conditions a row's drive throws, so a caller can tell them apart without the wording. */
export const PARITY_ROW_CODES = Object.freeze({
  STATE_MISSING: 'PARITY_ROW_STATE_MISSING',
  PICK_NOT_LANDED: 'PARITY_ROW_PICK_NOT_LANDED',
  VALIDATION_BLOCKED: 'PARITY_ROW_VALIDATION_BLOCKED',
  RESULT_NOT_FAILURE: 'PARITY_ROW_RESULT_NOT_FAILURE',
  DELETE_USES_UNUSED: 'PARITY_ROW_DELETE_USES_UNUSED',
  DELETE_USES_EMPTY: 'PARITY_ROW_DELETE_USES_EMPTY',
  DELETE_USES_MISMATCH: 'PARITY_ROW_DELETE_USES_MISMATCH',
});

const gm = (page) => ({ page, root: MANAGER, size: GM_SIZE });
const pl = (page) => ({ page, root: PLAYER_APP, size: PLAYER_SIZE });
const DIALOG = '.application.dialog';

/** The uses a counter row’s usage line counts: its actions, steps and other uses summed. */
const usesCounted = (usage) =>
  [...String(usage ?? '').matchAll(/\d+/g)].reduce((sum, [n]) => sum + Number(n), 0);

/** Why the delete dialog does not list each of Integrity’s counted uses (`{ code, message }`), or null when it does. */
async function deleteUsesFault(page, usage) {
  const counted = usesCounted(usage);
  if (counted === 0) {
    return {
      code: PARITY_ROW_CODES.DELETE_USES_UNUSED,
      message: 'Integrity must be in use for this row',
    };
  }
  const list = page.locator(`${DIALOG} ul[data-iterative-delete-uses="counter"]`);
  if ((await list.count()) === 0) {
    return {
      code: PARITY_ROW_CODES.DELETE_USES_EMPTY,
      message: 'Integrity’s delete lists no uses',
    };
  }
  const listed = await list.locator('li').count();
  if (listed === counted) return null;
  return {
    code: PARITY_ROW_CODES.DELETE_USES_MISMATCH,
    message: `Integrity’s row counts ${counted} uses but its delete lists ${listed}`,
  };
}

async function forge(c) {
  await selectSystem(c.gm, c.ids.systemId, 'Forgecraft');
}

/** Write `edit` of the seeded library; the row's `after` restores the seeded one. */
async function rewriteLibrary(c, edit) {
  const edited = edit(structuredClone(c.library));
  try {
    await restoreLibrary(c.gm, c.ids.systemId, edited);
  } catch (error) {
    // The GM document can navigate under a library write: wait for it to be ready, then retry.
    if (!/context was destroyed/.test(error.message)) throw error;
    await c.gm.waitForFunction(() => globalThis.game?.fabricate?.ready === true, null, {
      timeout: 120_000,
    });
    await restoreLibrary(c.gm, c.ids.systemId, edited);
  }
}

async function restoreLibrary(page, systemId, prior) {
  await page.evaluate(
    ({ systemId, prior }) =>
      game.fabricate.getCraftingSystemManager().updateSystem(systemId, { iterative: prior }),
    { systemId, prior }
  );
}

async function setRoutedCheck(page, systemId, routed, library = null) {
  await page.evaluate(
    async ({ systemId, routed, library }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const system = csm.getSystem(systemId);
      const update = { craftingCheck: { ...system.craftingCheck, routed } };
      if (library) update.iterative = library;
      await csm.updateSystem(systemId, update);
    },
    { systemId, routed, library }
  );
}

/** Wait for the selector that makes a row the state it is named for, or throw. */
async function expectState(page, selector, what) {
  await page
    .locator(selector)
    .first()
    .waitFor({ state: 'attached', timeout: 10_000 })
    .catch(() => {
      throw Object.assign(new Error(`the row never showed ${what} (${selector})`), {
        code: PARITY_ROW_CODES.STATE_MISSING,
        selector,
      });
    });
}

/** Expect `selector`; when it never shows, run `restore` before the row throws. */
async function expectOrRestore(page, selector, what, restore) {
  try {
    await expectState(page, selector, what);
  } catch (error) {
    await restore();
    throw error;
  }
}

/** Run `steps`; when one throws, run `restore` before the row rethrows. */
async function orRestore(restore, steps) {
  try {
    return await steps();
  } catch (error) {
    await restore();
    throw error;
  }
}

/** Preview the Checks Studio as `actorId`, so the histogram draws; throws when the pick never lands. */
async function previewAs(page, actorId) {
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

async function openHammer(c) {
  await leaveEditors(c.gm);
  await forge(c);
  await craftingSection(c.gm, 'actions', 'iterative-actions');
  await c.gm
    .locator(`${M} [data-iterative-action="hammer"] .fabricate-list-row-open`)
    .first()
    .click();
  await c.gm
    .locator(`${M}[data-manager-view="iterative-action-edit"]`)
    .first()
    .waitFor({ timeout: 10_000 });
  await c.gm.waitForTimeout(400);
  return gm(c.gm);
}

/** The player's Journal on `runId`, freshly opened. */
async function journal(c, runId) {
  await c.awaitGm();
  await openPlayerApp(c.player, c.ids.actorId, 'journal');
  await c.player.locator(`${PLAYER_APP} [data-journal-state]`).first().waitFor({ timeout: 15_000 });
  await showEveryRun(c.player);
  if (runId) await selectWorkpiece(c.player, runId);
  return pl(c.player);
}

async function closePlayerApp(page) {
  await page.evaluate(async () => {
    const app = [...foundry.applications.instances.values()].find(
      (entry) => entry.element?.id === 'fabricate-app'
    );
    await app?.close();
  });
  await page.waitForTimeout(400);
}

/** Make the player client's next Fabricate socket write hang (`'hold'`) or throw (`'reject'`). */
async function interceptWrites(page, mode) {
  await page.evaluate((mode) => {
    game.socket.parityEmit ??= game.socket.emit.bind(game.socket);
    game.socket.emit = (channel, ...rest) => {
      if (!String(channel).includes('fabricate')) return game.socket.parityEmit(channel, ...rest);
      if (mode === 'reject') throw new Error('parity capture: the write was refused');
      return game.socket;
    };
  }, mode);
}

async function restoreWrites(page) {
  await page.evaluate(() => {
    if (game.socket.parityEmit) game.socket.emit = game.socket.parityEmit;
  });
}

/** Undo any row's leftovers: the player's held writes, then the seeded library and check. */
export async function restoreSeed(c) {
  await restoreWrites(c.player);
  await c.awaitGm();
  await c.gm.evaluate(
    ({ systemId, library, check }) =>
      game.fabricate
        .getCraftingSystemManager()
        .updateSystem(systemId, { iterative: library, craftingCheck: check }),
    { systemId: c.ids.systemId, library: c.library, check: c.check }
  );
}

/** The Roll button of the player's crafting-check prompt, once the press has raised it. */
async function rollPrompt(page, timeout = 10_000) {
  const roll = page
    .locator(`${PLAYER_APP} button`)
    .filter({ hasText: /^\s*Roll\s*$/ })
    .first();
  await roll.waitFor({ state: 'visible', timeout });
  return roll;
}

/** Roll from the player's crafting-check prompt, when the press raised one. */
async function answerRollPrompt(page, timeout = 10_000) {
  await (await rollPrompt(page, timeout)).click();
}

/** Whether a Journal card is the selected one, as its ListRow button states it. */
async function isSelected(card) {
  const pressed = await card.getAttribute('aria-pressed');
  const current = await card.getAttribute('aria-current');
  return pressed === 'true' || (current !== null && current !== 'false');
}

/**
 * Set fields of the accepted routed check of Akra's run `runId` on the GM; answers the fields it
 * replaced, an absent one as `null`, which a later write removes again.
 */
async function writeRunCheck(c, runId, fields) {
  await c.awaitGm();
  return c.gm.evaluate(
    async ({ actorId, runId, fields }) => {
      const manager = game.fabricate.getCraftingRunManager();
      const actor = game.actors.get(actorId);
      const run = structuredClone(manager.getActiveRun(actor, runId));
      const routed = run?.termsSnapshot?.craftingCheck?.routed;
      if (!routed) throw new Error(`run ${runId} has no accepted routed check`);
      const prior = {};
      for (const [key, value] of Object.entries(fields)) {
        prior[key] = routed[key] ?? null;
        if (value === null) delete routed[key];
        else routed[key] = value;
      }
      await manager.updateRun(actor, run, { expectedRevision: run.runRevision });
      return prior;
    },
    { actorId: c.ids.actorId, runId, fields }
  );
}

/** A roll-under on a character value Akra does not have, so the check cannot set its target. */
const UNRESOLVABLE_TARGET = {
  evaluation: {
    direction: 'under',
    target: { source: 'attribute', expression: '@abilities.parity.value' },
  },
};

async function pressAction(page, actionId) {
  await page
    .locator(
      `${PLAYER_APP} [data-workpiece] [data-iterative-action="${actionId}"] button.fabricate-list-row-open`
    )
    .first()
    .click({ timeout: 10_000 });
}

/** The check variants of the check row, as routed checks; `off` switches the library's check off instead. */
const pool = (direction) => ({
  product: 'count',
  ...(direction === 'under' && { direction: 'under' }),
  pool: { die: 10, base: '4', threshold: '6', required: 2 },
});
const passFail = (check) => ({
  ...check,
  relativeOutcomes: check.relativeOutcomes.slice(0, 2),
  fixedOutcomes: [],
});
/** A character-value roll-under on Akra's Strength score, as the prototype's `sumUnder*`. */
const characterValue = (check) => ({
  ...check,
  rollFormula: '1d100',
  evaluation: {
    direction: 'under',
    target: { source: 'attribute', expression: '@abilities.str.value' },
  },
});
const FAILURE = 'Failure';
// Named as the seed names it, so every check row and restore keeps "Rolls the Smithing check".
const SYSTEM_CHECK = {
  name: 'Smithing check',
  ...relativeCheck('1d20 + @abilities.str.mod + @prof', [FAILURE, 'Success', 'Great Success']),
};
export const CHECK_VARIANTS = Object.freeze({
  G16a: { routed: SYSTEM_CHECK },
  G16b: { routed: SYSTEM_CHECK, off: true },
  G16c: { routed: SYSTEM_CHECK },
  G16d: { routed: passFail(SYSTEM_CHECK) },
  G16e: { routed: { ...characterValue(SYSTEM_CHECK), name: 'Smithing skill test' } },
  G16f: { routed: { ...characterValue(passFail(SYSTEM_CHECK)), name: 'Smithing skill test' } },
  G16g: {
    routed: {
      ...SYSTEM_CHECK,
      rollFormula: '4d10',
      evaluation: pool('over'),
      name: 'Smithing dice pool',
    },
  },
  G16h: {
    routed: {
      ...passFail(SYSTEM_CHECK),
      rollFormula: '4d10',
      evaluation: pool('over'),
      name: 'Smithing dice pool',
    },
  },
  G16i: {
    routed: {
      ...SYSTEM_CHECK,
      rollFormula: '4d10',
      evaluation: pool('under'),
      name: 'Forge-sense pool',
    },
  },
  G16j: {
    routed: {
      ...passFail(SYSTEM_CHECK),
      rollFormula: '4d10',
      evaluation: pool('under'),
      name: 'Forge-sense pool',
    },
  },
});

/** The faulty actions: `smelt` pays an unknown counter and rolls, so the next row draws the check strip. */
export const FAULTY_ACTIONS = Object.freeze([
  {
    id: 'smelt',
    label: 'Smelt ore',
    categories: [],
    usesSession: true,
    availability: { combine: 'all', rules: [] },
    costs: [{ id: 'smeltOre', counterId: 'ore', amount: '2', needsEnough: true }],
    check: 'roll',
    effects: [],
  },
  {
    id: 'refine',
    label: 'Refine ore',
    categories: [],
    usesSession: true,
    availability: { combine: 'all', rules: [] },
    costs: [{ id: 'refineHeat', counterId: 'heat', amount: '2 +', needsEnough: true }],
    check: 'none',
    effects: [],
  },
]);

/** The library a variant rolls with: its check off, else no effect naming a tier it lacks. */
export function variantLibrary(variant, library) {
  if (variant.off) return { ...library, check: { enabled: false, landingOutcomeId: 'success' } };
  const tiers = new Set(variant.routed.relativeOutcomes.map((outcome) => outcome.id));
  const known = (effect) => (effect.when?.checkOutcomeIds ?? []).every((id) => tiers.has(id));
  return {
    ...library,
    actions: library.actions.map((action) => ({
      ...action,
      effects: action.effects.filter(known),
    })),
  };
}

const checkRow = (id) => ({
  id,
  app: 'gm',
  startsFromSeed: true,
  async drive(c) {
    const variant = CHECK_VARIANTS[id];
    const library = variantLibrary(variant, c.library);
    const restore = () => setRoutedCheck(c.gm, c.ids.systemId, SYSTEM_CHECK, c.library);
    const shown = await orRestore(restore, async () => {
      await setRoutedCheck(c.gm, c.ids.systemId, variant.routed, library);
      return openHammer(c);
    });
    if (!variant.off) {
      await expectOrRestore(c.gm, `${M} [data-iterative-check-facts]`, 'the check facts', restore);
      await c.gm.locator(`${M} [data-iterative-check-facts]`).first().scrollIntoViewIfNeeded();
    }
    return { ...shown, after: restore };
  },
});

const recipeRow = (id, tab, extra = null) => ({
  id,
  app: 'gm',
  async drive(c) {
    await leaveEditors(c.gm);
    await forge(c);
    await recipeTab(c.gm, 'Forge a Longsword', tab);
    if (extra) await extra(c);
    return gm(c.gm);
  },
});

const brokenRecipeRow = (id, key) => ({
  id,
  app: 'gm',
  async drive(c) {
    await leaveEditors(c.gm);
    await forge(c);
    await craftingSection(c.gm, 'recipes', 'recipes');
    await recipeTab(c.gm, c.broken[key], 'overview');
    return gm(c.gm);
  },
});

export const ROWS = Object.freeze([
  // ── Player Journal, as Akra's player ──────────────────────────────────────────────────────────
  { id: 'P01', app: 'player', drive: (c) => journal(c, c.runs.longsword) },
  {
    id: 'P12',
    app: 'player',
    async drive(c) {
      const shown = await journal(c, c.runs.longsword);
      await c.player.locator(`${PLAYER_APP} [data-stage-nav-index="1"]`).first().click();
      await c.player
        .locator(`${PLAYER_APP} [data-iterative-step-view="future"]`)
        .first()
        .waitFor({ timeout: 5000 });
      return shown;
    },
  },
  {
    id: 'P13',
    app: 'player',
    async drive(c) {
      const shown = await journal(c, c.runs.longsword);
      await c.player
        .locator(`${PLAYER_APP} [data-iterative-sessions]`)
        .first()
        .scrollIntoViewIfNeeded();
      return {
        ...shown,
        note: 'PNG only: scrolled to the sessions table, which the page bundle cannot keep.',
        pngOnly: true,
      };
    },
  },
  {
    id: 'P11',
    app: 'player',
    async drive(c) {
      const shown = await journal(c, c.runs.cancel);
      await c.player.locator(`${PLAYER_APP} [data-run-action="cancel-arm"]`).first().click();
      await c.player
        .locator(`${PLAYER_APP} [data-run-action="cancel-keep"]`)
        .first()
        .waitFor({ timeout: 5000 });
      return {
        ...shown,
        after: () =>
          c.player.locator(`${PLAYER_APP} [data-run-action="cancel-keep"]`).first().click(),
      };
    },
  },
  { id: 'P08', app: 'player', drive: (c) => journal(c, c.runs.ward) },
  { id: 'P09', app: 'player', drive: (c) => journal(c, c.runs.spear) },
  { id: 'P10', app: 'player', drive: (c) => journal(c, c.runs.horseshoes) },
  {
    id: 'P05a',
    app: 'player',
    startsFromSeed: true,
    // Walked before P02, whose Hammer spends the Heat Hammer needs; its held roll writes nothing.
    async drive(c) {
      const shown = await journal(c, c.runs.longsword);
      // A held write leaves the window's saving state behind it, so the client is reloaded.
      const restore = () => restoreWrites(c.player).then(() => c.reloadPlayer());
      await pressAction(c.player, 'hammer');
      const roll = await rollPrompt(c.player);
      await orRestore(restore, async () => {
        await interceptWrites(c.player, 'hold');
        await roll.click();
      });
      await expectOrRestore(
        c.player,
        `${PLAYER_APP} [data-iterative-card-state="busy"]`,
        'a card waiting for its save',
        restore
      );
      return { ...shown, after: restore };
    },
  },
  {
    id: 'P02',
    app: 'player',
    async drive(c) {
      const shown = await journal(c, c.runs.longsword);
      const title = `${PLAYER_APP} [data-iterative-notice="result"] .fab-notice-title`;
      // The check rolls on the GM's client. From V12 Foundry maps u to ceil((1 - u) * faces), as
      // iterativeRollDie.js does, so 0.999 is a die's lowest face.
      await c.awaitGm();
      await c.gm.evaluate(() => {
        CONFIG.Dice.parityOriginal ??= CONFIG.Dice.randomUniform;
        CONFIG.Dice.randomUniform = () => 0.999;
      });
      try {
        await pressAction(c.player, 'hammer');
        await answerRollPrompt(c.player);
        await c.player.locator(title).first().waitFor({ timeout: 30_000 });
      } finally {
        await c.gm.evaluate(() => {
          CONFIG.Dice.randomUniform = CONFIG.Dice.parityOriginal;
        });
      }
      const read = (await c.player.locator(title).first().textContent()) ?? '';
      if (!read.includes(` · ${FAILURE} (`)) {
        throw Object.assign(
          new Error(`the result notice reads "${read}", not the ${FAILURE} outcome`),
          { code: PARITY_ROW_CODES.RESULT_NOT_FAILURE }
        );
      }
      return shown;
    },
  },
  // ── Product-only rows: chat cards and the GM's Session Supply top-up ───────────────────────────
  { id: 'C04', app: 'gm', drive: (c) => chatLog(c, 'the last session card (the player’s Hammer)') },
  {
    id: 'P05b',
    app: 'player',
    startsFromSeed: true,
    async drive(c) {
      const shown = await journal(c, c.runs.longsword);
      await c.awaitGm();
      await c.gm.evaluate(takeSteps, {
        actorId: c.ids.actorId,
        runId: c.runs.longsword,
        systemId: c.ids.systemId,
        steps: [['normalise|stoke']],
      });
      await pressAction(c.player, 'normalise');
      await c.player.waitForTimeout(1500);
      const notice = await c.player
        .locator(`${PLAYER_APP} [data-iterative-notice]`)
        .first()
        .evaluate((node) => node.dataset.iterativeNotice, null, { timeout: 2000 })
        .catch(() => null);
      return {
        ...shown,
        note:
          'The GM took an action while this window was open, then Normalise was pressed; the ' +
          `window then showed the notice "${notice ?? 'none'}".`,
      };
    },
  },
  {
    id: 'P05c',
    app: 'player',
    startsFromSeed: true,
    // Live check edits never reach a begun run, so its accepted terms are rewritten instead. A
    // blank formula reads as no check at all, so the target is made unresolvable.
    async drive(c) {
      const prior = await writeRunCheck(c, c.runs.longsword, UNRESOLVABLE_TARGET);
      const restore = () => writeRunCheck(c, c.runs.longsword, prior);
      const shown = await orRestore(restore, async () => {
        const opened = await journal(c, c.runs.longsword);
        await pressAction(c.player, 'hammer');
        await answerRollPrompt(c.player, 5000).catch((error) => {
          if (error?.name !== 'TimeoutError') throw error;
        });
        return opened;
      });
      await expectOrRestore(
        c.player,
        `${PLAYER_APP} [data-iterative-notice="check"]`,
        'the check notice',
        restore
      );
      return { ...shown, after: restore };
    },
  },
  {
    id: 'P06',
    app: 'player',
    // Selecting a workpiece clears the resume notice, so the resumed card is selected only if not already.
    async drive(c) {
      await closePlayerApp(c.player);
      const shown = await journal(c, null);
      const card = c.player.locator(`${PLAYER_APP} [data-run-id="${c.runs.longsword}"]`).first();
      await card.waitFor({ state: 'visible', timeout: 15_000 });
      if (!(await isSelected(card))) await selectWorkpiece(c.player, c.runs.longsword);
      return shown;
    },
  },
  {
    id: 'P03',
    app: 'player',
    async drive(c) {
      await c.awaitGm();
      await c.gm.evaluate(takeSteps, {
        actorId: c.ids.actorId,
        runId: c.runs.succeed,
        systemId: c.ids.systemId,
        steps: Array.from({ length: 16 }, (_, index) => [
          index % 3 === 0 ? 'stoke|normalise' : 'power|hammer|normalise|stoke',
        ]),
        untilRefused: true,
      });
      return await journal(c, c.runs.succeed);
    },
  },
  {
    id: 'C05',
    app: 'gm',
    drive: (c) => chatLog(c, 'the step-end card (Longsword step 1 succeeded)'),
  },
  {
    id: 'P04',
    app: 'player',
    async drive(c) {
      const steps = Array.from({ length: 6 }, () => ['power', null, 0.95]);
      await c.awaitGm();
      const ended = await c.gm.evaluate(
        async (args) => {
          for (const step of args.steps) {
            const run = game.fabricate
              .getCraftingRunManager()
              .getActiveRun(game.actors.get(args.actorId), args.runId);
            if (!run || run.iterative?.terminal || run.status === 'failed') return true;
            await game.fabricate.adjustCraftingSessions({
              systemId: args.systemId,
              adjustments: [{ actorId: args.actorId, delta: 1 }],
            });
            CONFIG.Dice.parityOriginal ??= CONFIG.Dice.randomUniform;
            CONFIG.Dice.randomUniform = () => step[2];
            let reply;
            try {
              reply = await game.fabricate.takeCraftingAction({
                actorId: args.actorId,
                runId: args.runId,
                actionId: step[0],
                interactive: false,
              });
            } finally {
              CONFIG.Dice.randomUniform = CONFIG.Dice.parityOriginal;
            }
            if (reply?.success !== true) return reply?.reason ?? reply?.message ?? 'refused';
          }
          return false;
        },
        { actorId: c.ids.actorId, runId: c.runs.fail, systemId: c.ids.systemId, steps }
      );
      if (ended !== true) throw new Error(`Horseshoes never failed: ${ended}`);
      return await journal(c, c.runs.fail);
    },
  },
  {
    id: 'P14',
    app: 'player',
    async drive(c) {
      await c.awaitGm();
      await c.gm.evaluate(() => game.time.advance(86_400));
      await c.gm.waitForTimeout(1500);
      return await journal(c, c.runs.spear);
    },
  },
  {
    id: 'C06',
    app: 'gm',
    drive: (c) => chatLog(c, 'the finish card (the Spearhead after its rest)'),
  },
  {
    id: 'P07',
    app: 'player',
    startsFromSeed: true,
    async drive(c) {
      await c.awaitGm();
      await c.gm.evaluate(
        ({ systemId, library }) =>
          game.fabricate.getCraftingSystemManager().updateSystem(systemId, {
            iterative: { ...library, check: { enabled: false, landingOutcomeId: 'success' } },
          }),
        { systemId: c.ids.systemId, library: c.library }
      );
      const shown = await journal(c, c.runs.longsword);
      return { ...shown, after: () => restoreLibrary(c.gm, c.ids.systemId, c.library) };
    },
  },
  // ── Player Crafting tab (no prototype counterpart) ────────────────────────────────────────────
  {
    id: 'C01',
    app: 'player',
    async drive(c) {
      await openPlayerApp(c.player, c.ids.actorId, 'crafting');
      return await craftingRecipe(c, c.ids.recipeIds.horseshoes);
    },
  },
  {
    id: 'C02',
    app: 'player',
    async drive(c) {
      await openPlayerApp(c.player, c.ids.actorId, 'crafting');
      return await craftingRecipe(c, c.ids.recipeIds.longsword);
    },
  },
  {
    id: 'C03',
    app: 'player',
    async drive(c) {
      await c.awaitGm();
      await c.gm.evaluate(
        (id) => game.actors.get(id).update({ 'system.tools.smith.value': 0 }),
        c.ids.actorId
      );
      await openPlayerApp(c.player, c.ids.actorId, 'crafting');
      const shown = await craftingRecipe(c, c.ids.recipeIds.spear);
      return {
        ...shown,
        after: () =>
          c.gm.evaluate(
            (id) => game.actors.get(id).update({ 'system.tools.smith.value': 1 }),
            c.ids.actorId
          ),
      };
    },
  },

  // ── GM manager, with Akra's workpieces standing ───────────────────────────────────────────────
  {
    id: 'G01',
    app: 'gm',
    async drive(c) {
      await forge(c);
      await craftingSection(c.gm, 'recipes', 'recipes');
      return gm(c.gm);
    },
  },
  {
    id: 'G02',
    app: 'gm',
    async drive(c) {
      await forge(c);
      await craftingSection(c.gm, 'recipes', 'recipes');
      const toggle = c.gm.locator(
        `${M} [data-iterative-view-option="grid"], ${M} [data-view-option="grid"]`
      );
      if ((await toggle.count()) > 0) {
        await toggle.first().click();
        return gm(c.gm);
      }
      return { unreachable: EXPECTED_UNREACHABLE.G02 };
    },
  },
  {
    id: 'G04',
    app: 'gm',
    async drive(c) {
      await forge(c);
      await craftingSection(c.gm, 'counters', 'iterative-counters');
      return gm(c.gm);
    },
  },
  {
    id: 'G08',
    app: 'gm',
    async drive(c) {
      await forge(c);
      await craftingSection(c.gm, 'actions', 'iterative-actions');
      return gm(c.gm);
    },
  },
  { id: 'G15', app: 'gm', drive: (c) => openHammer(c) },
  {
    id: 'G17',
    app: 'gm',
    async drive(c) {
      await leaveEditors(c.gm);
      await forge(c);
      await craftingSection(c.gm, 'sessions', 'iterative-sessions');
      return gm(c.gm);
    },
  },
  {
    id: 'C07',
    app: 'gm',
    async drive(c) {
      const table = c.gm.locator(`${M} .manager-iterative-sessions-table`).first();
      await table.scrollIntoViewIfNeeded({ timeout: 10_000 });
      return {
        ...gm(c.gm),
        note: 'PNG only: Crafting › Sessions scrolled to the per-character supply table.',
        pngOnly: true,
      };
    },
  },
  {
    id: 'G19',
    app: 'gm',
    async drive(c) {
      await forge(c);
      await craftingSection(c.gm, 'settings', 'crafting-settings');
      return gm(c.gm);
    },
  },
  {
    id: 'G21',
    app: 'gm',
    async drive(c) {
      await forge(c);
      await craftingSection(c.gm, 'settings', 'crafting-settings');
      await c.gm.locator(`${M} [data-crafting-resolution-mode-option="simple"]`).first().click();
      await c.gm
        .locator(`${M} [data-crafting-mode-change="out"]`)
        .first()
        .waitFor({ timeout: 5000 });
      return {
        ...gm(c.gm),
        note: 'Workpieces are in progress, so the switch out is shown blocked.',
        after: () => c.gm.locator(`${M} [data-crafting-mode-change-keep]`).first().click(),
      };
    },
  },
  {
    id: 'C08',
    app: 'gm',
    async drive(c) {
      await forge(c);
      await systemValidation(c);
      return gm(c.gm);
    },
  },
  {
    id: 'G24',
    app: 'gm',
    async drive(c) {
      await forge(c);
      await c.gm.locator(`${M} #manager-nav-component-rules`).first().click();
      await c.gm.waitForTimeout(800);
      return gm(c.gm);
    },
  },
  {
    id: 'G25',
    app: 'gm',
    async drive(c) {
      await forge(c);
      await c.gm.locator(`${M} #manager-nav-component-rules`).first().click();
      await c.gm
        .locator(`${M} .manager-component-row:has-text("Steel ingot") .manager-component-row-open`)
        .first()
        .click();
      await c.gm
        .locator(`${M}[data-manager-view="component-edit"]`)
        .first()
        .waitFor({ timeout: 10_000 });
      return gm(c.gm);
    },
  },
  {
    id: 'G26',
    app: 'gm',
    async drive(c) {
      await forge(c);
      await c.gm.locator(`${M} #manager-nav-checks`).first().click();
      await c.gm.locator(`${M} #manager-checks-nav-crafting`).first().click();
      await c.gm.locator(`${M} [data-checks-editor]`).first().waitFor({ timeout: 10_000 });
      await previewAs(c.gm, c.ids.actorId);
      return gm(c.gm);
    },
  },
  recipeRow('G27', 'overview'),
  recipeRow('G28', 'ingredients'),
  recipeRow('G29', 'tools'),
  recipeRow('G30', 'requirements'),
  recipeRow('G31', 'results'),
  recipeRow('G32', 'preview'),
  recipeRow('G33', 'preview', async (c) => {
    await c.gm.locator(`${M} [data-iterative-preview-start]`).first().click({ timeout: 10_000 });
    await c.gm.waitForTimeout(600);
    // The cards sit beside the actions heading, each tagged with its action id.
    for (const actionId of ['normalise', 'hammer']) {
      await c.gm
        .locator(
          `${M} .iterative-preview-cards [data-iterative-action="${actionId}"] button.fabricate-list-row-open`
        )
        .first()
        .click({ timeout: 10_000 });
      await c.gm.waitForTimeout(500);
    }
    await c.gm.locator(`${M} [data-iterative-preview-last]`).first().waitFor({ timeout: 10_000 });
  }),
  recipeRow('G34', 'preview', async (c) => {
    await c.gm
      .locator(`${M} [data-iterative-preview-step-chip="1"]`)
      .first()
      .click({ timeout: 10_000 });
    await c.gm.waitForTimeout(500);
  }),
  recipeRow('G35', 'validation'),
  recipeRow('G36', 'overview'),
  brokenRecipeRow('G37', 'empty'),
  brokenRecipeRow('G38', 'bounds'),
  brokenRecipeRow('G39', 'missing'),
  {
    id: 'G22',
    app: 'gm',
    async drive(c) {
      await craftingValidation(c, () => selectSystem(c.gm, c.extra.ritualId, 'Ritual Circle'));
      if ((await c.gm.locator(VALIDATION_BADGE).count()) > 0) {
        throw Object.assign(
          new Error('G22: Ritual Circle’s Crafting › Validation report has blocking issues'),
          { code: PARITY_ROW_CODES.VALIDATION_BLOCKED }
        );
      }
      await expectState(c.gm, `${VALIDATION_ROUTE} [data-system-overview-empty]`, 'a clean report');
      return {
        ...gm(c.gm),
        note: 'Captured on Ritual Circle: Forgecraft carries the faulty Parity recipes G37–G41 need.',
      };
    },
  },
  {
    id: 'G40',
    app: 'gm',
    drive: () => ({ unreachable: EXPECTED_UNREACHABLE.G40 }),
  },
  brokenRecipeRow('G41', 'nothing'),

  // ── The switch-in system and the empty forge ──────────────────────────────────────────────────
  {
    id: 'G20',
    app: 'gm',
    async drive(c) {
      await leaveEditors(c.gm);
      await selectSystem(c.gm, c.extra.switchInId, 'Forgecraft (switch-in)');
      await craftingSection(c.gm, 'settings', 'crafting-settings');
      await c.gm.locator(`${M} [data-crafting-resolution-mode-option="iterative"]`).first().click();
      await c.gm
        .locator(`${M} [data-crafting-mode-change="into"]`)
        .first()
        .waitFor({ timeout: 5000 });
      return gm(c.gm);
    },
  },
  {
    id: 'G03',
    app: 'gm',
    async drive(c) {
      await c.gm.locator(`${M} [data-crafting-mode-change-apply]`).first().click();
      await c.gm.waitForFunction(
        (id) =>
          game.fabricate.getCraftingSystemManager().getSystem(id)?.resolutionMode === 'iterative',
        c.extra.switchInId,
        { timeout: 30_000 }
      );
      await craftingSection(c.gm, 'recipes', 'recipes');
      await c.gm.locator(`${M} [data-iterative-setup-notice]`).first().waitFor({ timeout: 10_000 });
      return gm(c.gm);
    },
  },
  {
    id: 'G05',
    app: 'gm',
    async drive(c) {
      await selectSystem(c.gm, c.extra.emptyId, 'Empty forge');
      await craftingSection(c.gm, 'counters', 'iterative-counters');
      return gm(c.gm);
    },
  },
  {
    id: 'G09',
    app: 'gm',
    async drive(c) {
      await selectSystem(c.gm, c.extra.emptyId, 'Empty forge');
      await craftingSection(c.gm, 'actions', 'iterative-actions');
      return gm(c.gm);
    },
  },
  {
    id: 'C09',
    app: 'gm',
    async drive(c) {
      await selectSystem(c.gm, c.extra.emptyId, 'Empty forge');
      await systemValidation(c);
      return gm(c.gm);
    },
  },

  // ── Forgecraft with no workpiece in progress ──────────────────────────────────────────────────
  {
    id: 'G18',
    app: 'gm',
    async drive(c) {
      await closePlayerApp(c.player);
      await c.awaitGm();
      await c.gm.evaluate(
        (id) => game.fabricate.getCraftingRunManager().removeRunsForSystem(id),
        c.ids.systemId
      );
      await c.gm.waitForTimeout(1000);
      await forge(c);
      await craftingSection(c.gm, 'settings', 'crafting-settings');
      return gm(c.gm);
    },
  },
  { id: 'G11', app: 'gm', drive: (c) => openHammer(c) },
  {
    id: 'G07',
    app: 'gm',
    async drive(c) {
      await leaveEditors(c.gm);
      await forge(c);
      await craftingSection(c.gm, 'counters', 'iterative-counters');
      const row = `${M} [data-iterative-counter="integrity"]`;
      const usage = await c.gm
        .locator(`${row} [data-iterative-counter-usage]`)
        .first()
        .textContent();
      await c.gm.locator(`${row} [data-iterative-counter-delete]`).first().click();
      await c.gm.locator(DIALOG).first().waitFor({ timeout: 10_000 });
      const dismiss = () => c.gm.locator(`${DIALOG} button[data-action="no"]`).first().click();
      const fault = await deleteUsesFault(c.gm, usage);
      if (fault) {
        await dismiss();
        throw Object.assign(new Error(fault.message), { code: fault.code });
      }
      return {
        ...gm(c.gm),
        note: 'The delete confirmation stands over the Counters screen.',
        after: dismiss,
      };
    },
  },

  // ── Library rewrites, each restored ───────────────────────────────────────────────────────────
  {
    id: 'G06',
    app: 'gm',
    startsFromSeed: true,
    async drive(c) {
      await rewriteLibrary(c, (library) => ({
        ...library,
        counters: [
          ...library.counters,
          {
            id: 'heatAgain',
            label: 'heat ',
            description: 'Working heat.',
            limit: 'perRecipe',
            min: 0,
          },
        ],
      }));
      await forge(c);
      await craftingSection(c.gm, 'counters', 'iterative-counters');
      const restore = () => restoreLibrary(c.gm, c.ids.systemId, c.library);
      await expectOrRestore(
        c.gm,
        `${M} [data-iterative-duplicate-chip]`,
        'the duplicate-name chip',
        restore
      );
      return { ...gm(c.gm), after: restore };
    },
  },
  {
    id: 'G10',
    app: 'gm',
    // Not reseeded, and leaves its faulty library standing: the next row reads it and the one after restores it.
    async drive(c) {
      await rewriteLibrary(c, (library) => ({
        ...library,
        actions: [...library.actions, ...FAULTY_ACTIONS],
      }));
      await forge(c);
      await craftingSection(c.gm, 'actions', 'iterative-actions');
      await expectOrRestore(
        c.gm,
        `${M} [data-iterative-action="smelt"] [data-iterative-blocking-chip]`,
        'the blocking chip on the faulty action',
        () => restoreLibrary(c.gm, c.ids.systemId, c.library)
      );
      return gm(c.gm);
    },
  },
  {
    id: 'G12',
    app: 'gm',
    async drive(c) {
      await c.gm
        .locator(`${M} [data-iterative-action="smelt"] .fabricate-list-row-open`)
        .first()
        .click();
      await c.gm
        .locator(`${M}[data-manager-view="iterative-action-edit"]`)
        .first()
        .waitFor({ timeout: 10_000 });
      await expectOrRestore(
        c.gm,
        `${M} [data-issue-code="iterativeUnknownCounter"]`,
        'the unknown-counter fault',
        () => restoreLibrary(c.gm, c.ids.systemId, c.library)
      );
      return gm(c.gm);
    },
  },
  {
    id: 'G13',
    app: 'gm',
    async drive(c) {
      const restore = () => restoreLibrary(c.gm, c.ids.systemId, c.library);
      await orRestore(restore, async () => {
        await leaveEditors(c.gm);
        await craftingSection(c.gm, 'actions', 'iterative-actions');
        await c.gm
          .locator(`${M} [data-iterative-action="refine"] .fabricate-list-row-open`)
          .first()
          .click();
        await c.gm
          .locator(`${M}[data-manager-view="iterative-action-edit"]`)
          .first()
          .waitFor({ timeout: 10_000 });
      });
      await expectOrRestore(
        c.gm,
        `${M} [data-issue-code="iterativeInvalidExpression"]`,
        'the malformed-expression fault',
        restore
      );
      return { ...gm(c.gm), after: restore };
    },
  },
  {
    id: 'G14',
    app: 'gm',
    startsFromSeed: true,
    async drive(c) {
      const restore = () => setRoutedCheck(c.gm, c.ids.systemId, SYSTEM_CHECK);
      const shown = await orRestore(restore, async () => {
        await setRoutedCheck(c.gm, c.ids.systemId, { ...SYSTEM_CHECK, rollFormula: '' });
        return openHammer(c);
      });
      await expectOrRestore(
        c.gm,
        `${M} [data-iterative-check-missing]`,
        'the check-missing notice',
        restore
      );
      return { ...shown, after: restore };
    },
  },
  {
    id: 'G23',
    app: 'gm',
    // Like checkRow: a failed restore is a known limit, and the check rows rewrite the check next.
    async drive(c) {
      await setRoutedCheck(c.gm, c.ids.systemId, { ...SYSTEM_CHECK, rollFormula: '' });
      const restore = () => setRoutedCheck(c.gm, c.ids.systemId, SYSTEM_CHECK);
      try {
        await craftingValidation(c);
      } catch (error) {
        await restore();
        throw error;
      }
      await expectOrRestore(c.gm, VALIDATION_BADGE, 'the Validation blocking badge', restore);
      await expectOrRestore(
        c.gm,
        `${VALIDATION_ROUTE} [data-overview-issue="iterativeCheckUnavailable"]`,
        'the check-unavailable blocker',
        restore
      );
      return { ...gm(c.gm), after: restore };
    },
  },
  ...Object.keys(CHECK_VARIANTS).map((id) => checkRow(id)),
]);

const VALIDATION_ROUTE = `${M}[data-manager-view="iterative-validation"]`;
const VALIDATION_BADGE = `${M} [data-crafting-nav-issues="validation"]`;

/** The Crafting › Validation report of the system `select` picks (Forgecraft by default). */
async function craftingValidation(c, select = () => forge(c)) {
  await leaveEditors(c.gm);
  await select();
  await craftingSection(c.gm, 'validation', 'iterative-validation');
  await c.gm
    .locator(`${VALIDATION_ROUTE} [data-system-overview]`)
    .first()
    .waitFor({ timeout: 10_000 });
}

/** The GM's chat sidebar, opened on the log, showing its newest cards. */
async function chatLog(c, note) {
  await c.awaitGm();
  await c.gm.evaluate(async () => {
    await ui.sidebar.expand?.();
    ui.sidebar.changeTab?.('chat', 'primary');
    const log = document.querySelector('#chat .chat-scroll, #chat-log, #chat .chat-log');
    if (log) log.scrollTop = log.scrollHeight;
  });
  await c.gm.waitForTimeout(800);
  return { page: c.gm, root: '#sidebar', size: null, note: `Chat log: ${note}.` };
}

/** Select `recipeId` in the open Crafting tab and wait for its detail. */
async function craftingRecipe(c, recipeId) {
  await c.player
    .locator(
      `${PLAYER_APP} .crafting-recipe-row[data-recipe-id="${recipeId}"] .crafting-recipe-row-main`
    )
    .first()
    .click({ timeout: 10_000 });
  await c.player
    .locator(`${PLAYER_APP} [data-recipe-detail-mode="iterative"]`)
    .first()
    .waitFor({ timeout: 10_000 });
  return pl(c.player);
}

/** The selected system's System Overview, on its Validation tab. */
async function systemValidation(c) {
  await leaveEditors(c.gm);
  await c.gm.locator(`${M} .manager-nav-button[data-nav-system-edit]`).first().click();
  await c.gm.locator(`${M}[data-manager-view="system-edit"]`).first().waitFor({ timeout: 10_000 });
  await c.gm.locator(`${M} [data-system-tab="validation"]`).first().click();
  await c.gm.waitForTimeout(500);
}

/** Every id the capture records: the row table, then each themed row in each alternative theme. */
export const ROW_IDS = Object.freeze([
  ...ROWS.map((row) => row.id),
  ...THEMED_ROWS.flatMap((id) => ALTERNATIVE_THEMES.map((theme) => `${id}@${theme}`)),
]);
