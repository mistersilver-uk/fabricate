/**
 * The Checks › Gathering rail's sandbox in a real world. GA67: d100 with a trigger that fires on
 * every face, its Triggers tab and the rail after a roll: the attempt, its one drop rule with a Hit
 * or Miss badge, and the Fired chip. GA69: Routed on a task whose every tier has a result set, with
 * a margin trigger that fires on every roll: the attempt, the rail's fired note and the Fired chip.
 * Each row reads the stored world before and after the roll and asserts the roll wrote nothing and
 * left Save disabled, then restores the check and the mode once recorded.
 */
import { restoreTriggerWorld, storedTriggerWorld } from './checksTriggerRows.mjs';
import { M, gatheringChecks, restoring, seeded, shown } from './gatheringNav.mjs';
import { GATHERING_SYSTEM, restoreGatheringMode } from './gatheringSeed.mjs';
import { MANAGER, closeApplication, previewAs } from './nav.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const RAIL = `${M} [data-checks-rail="gathering"]`;

/** In-page: give `mode`'s slot of `systemId`'s check the one `trigger`. */
export async function storeSandboxTrigger({ systemId, mode, trigger }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const check = csm.getSystem(systemId).gatheringCraftingCheck;
  const slot = { ...check[mode], checkBreakage: { triggers: [trigger] } };
  await csm.updateSystem(systemId, { gatheringCraftingCheck: { ...check, [mode]: slot } });
}

/** In-page: everything a sandbox roll could write, as JSON, read from the stored settings. */
export function sandboxWorld({ systemId, actorId }) {
  const actor = game.actors.get(actorId);
  const systems = game.settings.get('fabricate', 'craftingSystems') ?? [];
  return JSON.stringify({
    config: game.settings.get('fabricate', 'gatheringConfig'),
    check: systems.find(({ id }) => id === systemId)?.gatheringCraftingCheck ?? null,
    flags: actor?.flags?.fabricate ?? null,
    messages: game.messages?.size ?? 0,
  });
}

/** Pick `taskId` in the rail's Task picker. */
async function chooseTask(page, taskId) {
  await page.locator(`${RAIL} [data-checks-sandbox-task]`).first().click();
  await page.locator(`[data-popover-option="${taskId}"]`).first().click({ timeout: 10_000 });
}

/**
 * `mode` with `trigger` stored, rolled once in the rail as the crafter on `taskId` (the first
 * offered without one); `expect` is the rail's part that shows, `count` how many of it.
 */
const sandboxRow = (id, { mode, trigger, taskId = null, expect, count, what }) => ({
  id,
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const previous = await c.gm.evaluate(storedTriggerWorld, { systemId });
    const after = async () => {
      await c.gm.evaluate(restoreTriggerWorld, { systemId, previous });
      await restoreGatheringMode(c.gm, { systemId, mode: 'd100' });
    };
    return restoring(c, after, async () => {
      if (mode !== 'd100') await restoreGatheringMode(c.gm, { systemId, mode });
      await c.gm.evaluate(storeSandboxTrigger, { systemId, mode, trigger });
      // An open manager keeps the check it read, so the row reads the stored one afresh.
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      await gatheringChecks(c, { id: systemId, name: GATHERING_SYSTEM });
      await c.gm.locator(`${M} [data-checks-section-button="triggers"]`).first().click();
      await previewAs(c.gm, c.ids.actorId);
      if (taskId) await chooseTask(c.gm, taskId);
      const ids = { systemId, actorId: c.ids.actorId };
      const before = await c.gm.evaluate(sandboxWorld, ids);
      await c.gm.locator(`${RAIL} [data-checks-simulator-roll]`).first().click();
      // The attempt first, so a roll that never ran names itself and not the chip it never drew.
      await expectState(c.gm, `${RAIL} [data-checks-simulator-readout]`, 'the attempt');
      const band = await c.gm
        .locator(`${RAIL} [data-checks-simulator-band]`)
        .first()
        .getAttribute('data-checks-simulator-band');
      await expectState(c.gm, `${RAIL} ${expect}`, what);
      const shownCount = await c.gm.locator(`${RAIL} ${expect}`).count();
      const fired = `${M} [data-trigger="${trigger.id}"] [data-rule-row-status]`;
      await expectState(c.gm, fired, 'the Fired chip');
      const saveIdle = (await c.gm.locator(`${M} [data-checks-save]:disabled`).count()) > 0;
      const unchanged = (await c.gm.evaluate(sandboxWorld, ids)) === before;
      const note = expectFacts(
        { band, shownCount, saveIdle, unchanged },
        {
          'the attempt resolved': band !== 'refused',
          [`the rail shows ${count} of ${what}`]: shownCount === count,
          'Save stays disabled': saveIdle,
          'the roll wrote nothing to the world': unchanged,
        },
        `${mode}'s sandbox attempt`
      );
      return shown(c, note);
    });
  },
});

const always = (id, condition) => ({ id, condition, outcome: 'none', breakTools: false });

export const SANDBOX_RAIL_ROWS = Object.freeze([
  sandboxRow('GA67', {
    mode: 'd100',
    trigger: always('parity-sandbox-face', { type: 'd100Face', operator: '>=', value: 1 }),
    expect: '[data-checks-simulator-drop] [data-icon-fact-badge]',
    count: 1,
    what: "the attempt's drop rule with its Hit or Miss badge",
  }),
  sandboxRow('GA69', {
    mode: 'routed',
    trigger: always('parity-sandbox-margin', { type: 'margin', operator: '>=', value: -100 }),
    // Fronds hold a Success set, so each of the seeded check's tiers resolves.
    taskId: 'parity-gather-frond',
    expect: '[data-checks-simulator-note="fired"]',
    count: 1,
    what: 'the fired note',
  }),
]);
