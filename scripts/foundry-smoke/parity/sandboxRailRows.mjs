/**
 * The Checks › Gathering rail's sandbox in a real world. GA67: d100 with a trigger that fires on
 * every face, its Triggers tab and the rail after a roll, with the Fired chip and the drop rules hit
 * and missed. GA69: Routed with a margin trigger that fires on every roll, its Fired chip and the
 * rail's fired note. Each row reads the world before and after the roll and asserts the roll wrote
 * nothing, then restores the check and the mode once recorded.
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

/** In-page: everything a sandbox roll could write, as JSON. */
export function sandboxWorld({ systemId, actorId }) {
  const actor = game.actors.get(actorId);
  return JSON.stringify({
    config: game.settings.get('fabricate', 'gatheringConfig'),
    check: game.fabricate.getCraftingSystemManager().getSystem(systemId).gatheringCraftingCheck,
    flags: actor?.flags?.fabricate ?? null,
    messages: game.messages?.size ?? 0,
  });
}

/** `mode` with `trigger` stored, rolled once in the rail as the crafter; `expect` is the rail. */
const sandboxRow = (id, { mode, trigger, expect, what }) => ({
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
      const ids = { systemId, actorId: c.ids.actorId };
      const before = await c.gm.evaluate(sandboxWorld, ids);
      await c.gm.locator(`${RAIL} [data-checks-simulator-roll]`).first().click();
      const fired = `${M} [data-trigger="${trigger.id}"] [data-rule-row-status]`;
      await expectState(c.gm, fired, 'the Fired chip');
      await expectState(c.gm, `${RAIL} ${expect}`, what);
      const unchanged = (await c.gm.evaluate(sandboxWorld, ids)) === before;
      const note = expectFacts(
        { unchanged },
        { 'the roll wrote nothing to the world': unchanged },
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
    expect: '[data-checks-simulator-drop] ~ [data-checks-simulator-drop]',
    what: "the attempt's drop rules",
  }),
  sandboxRow('GA69', {
    mode: 'routed',
    trigger: always('parity-sandbox-margin', { type: 'margin', operator: '>=', value: -100 }),
    expect: '[data-checks-simulator-note="fired"]',
    what: 'the fired note',
  }),
]);
