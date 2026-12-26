/**
 * The Checks › Gathering rows for trigger and modifier authoring. GA68: Wildwood in Simple, its
 * check selecting three library modifiers under Highest, the How many apply stepper set to 2 in
 * the page. The row restores the world library, the check selection and the mode once recorded.
 * GA66, GA85, GA86 and GA87 save a trigger's world effects in Simple, Routed, Progressive and
 * d100: each adds a trigger through the Triggers tab's own controls, forces an event, refunds the
 * stamina and uses up the node, saves, and reopens the manager to read them back from the page and
 * the world setting, the rest of the mode's check kept. Each restores the check, the events and the
 * mode once recorded.
 */
import { M, gatheringChecks, restoring, seeded, shown } from './gatheringNav.mjs';
import { GATHERING_SYSTEM, restoreGatheringMode } from './gatheringSeed.mjs';
import { MANAGER, closeApplication } from './nav.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const PARITY_MODIFIERS = Object.freeze([
  { id: 'parity-mod-forage', label: 'Foraging', icon: 'fa-solid fa-leaf', expression: '3' },
  { id: 'parity-mod-track', label: 'Tracking', icon: 'fa-solid fa-paw', expression: '1' },
  { id: 'parity-mod-lore', label: 'Plant lore', icon: 'fa-solid fa-book', expression: '2' },
]);
const COUNT = `${M} [data-crafting-modifier-highest-count]`;

/** In-page: the world library and `systemId`'s gathering check, to restore after the row. */
export function storedSelection({ systemId }) {
  const csm = game.fabricate.getCraftingSystemManager();
  return {
    libraries: game.settings.get('fabricate', 'characterLibraries') ?? {},
    check: csm.getSystem(systemId).gatheringCraftingCheck,
  };
}

/** In-page: write back what `storedSelection` read. */
export async function restoreSelection({ systemId, previous }) {
  await game.settings.set('fabricate', 'characterLibraries', previous.libraries);
  const csm = game.fabricate.getCraftingSystemManager();
  await csm.updateSystem(systemId, { gatheringCraftingCheck: previous.check });
}

/** In-page: add `modifiers` to the world library and select them under Highest, count unset. */
export async function selectUnderHighest({ systemId, modifiers }) {
  const libraries = game.settings.get('fabricate', 'characterLibraries') ?? {};
  const kept = (libraries.modifiers ?? []).filter((entry) =>
    modifiers.every(({ id }) => id !== entry.id)
  );
  await game.settings.set('fabricate', 'characterLibraries', {
    ...libraries,
    modifiers: [...kept, ...modifiers],
  });
  const csm = game.fabricate.getCraftingSystemManager();
  const check = csm.getSystem(systemId).gatheringCraftingCheck;
  const { highestModifierCount: _count, ...rest } = check;
  await csm.updateSystem(systemId, {
    gatheringCraftingCheck: {
      ...rest,
      defaultModifierPolicy: 'highest',
      defaultModifierIds: modifiers.map(({ id }) => id),
    },
  });
}

/** In-page: the stored gathering check's count. */
export function storedCount({ systemId }) {
  const csm = game.fabricate.getCraftingSystemManager();
  return csm.getSystem(systemId).gatheringCraftingCheck.highestModifierCount ?? null;
}

const highestCountRow = {
  id: 'GA68',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const previous = await c.gm.evaluate(storedSelection, { systemId });
    const after = async () => {
      await c.gm.evaluate(restoreSelection, { systemId, previous });
      await restoreGatheringMode(c.gm, { systemId, mode: 'd100' });
    };
    return restoring(c, after, async () => {
      await restoreGatheringMode(c.gm, { systemId, mode: 'simple' });
      await c.gm.evaluate(selectUnderHighest, { systemId, modifiers: PARITY_MODIFIERS });
      await gatheringChecks(c, { id: systemId, name: GATHERING_SYSTEM });
      await c.gm.locator(`${M} [data-checks-section-button="modifiers"]`).first().click();
      await expectState(c.gm, `${COUNT}[data-crafting-modifier-highest-count="1"]`, 'count 1');
      await c.gm.locator(`${COUNT} [data-stepper-increment]`).first().click();
      await expectState(c.gm, `${COUNT}[data-crafting-modifier-highest-count="2"]`, 'count 2');
      const stored = await c.gm.evaluate(storedCount, { systemId });
      const note = expectFacts(
        { stored },
        { 'the stored count is 2': stored === 2 },
        'How many apply writes the Highest count'
      );
      await c.gm.locator(COUNT).first().scrollIntoViewIfNeeded();
      return shown(c, note);
    });
  },
};

const WOLVES = Object.freeze({ id: 'parity-event-wolves', name: 'Wolf Pack' });

/** In-page: `systemId`'s gathering check and its events, to restore after a saving row. */
export function storedTriggerWorld({ systemId }) {
  const check = game.fabricate
    .getCraftingSystemManager()
    .getSystem(systemId).gatheringCraftingCheck;
  const slice = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId] ?? {};
  return { check: foundry.utils.deepClone(check), events: slice.events ?? null };
}

/** In-page: write back what `storedTriggerWorld` read. */
export async function restoreTriggerWorld({ systemId, previous }) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig') || {});
  const slice = config.systems[systemId];
  if (previous.events === null) delete slice.events;
  else slice.events = previous.events;
  await game.settings.set('fabricate', 'gatheringConfig', config);
  const csm = game.fabricate.getCraftingSystemManager();
  await csm.updateSystem(systemId, { gatheringCraftingCheck: previous.check });
}

/** In-page: add `event` to `systemId`'s events, enabled. */
export async function addTriggerEvent({ systemId, event }) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig') || {});
  const slice = config.systems[systemId];
  const entry = { ...event, description: `${event.name}.`, enabled: true, weight: 20 };
  slice.events = [...(slice.events ?? []), { ...entry, craftingSystemId: systemId }];
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/** In-page: `mode`'s slot of `systemId`'s check in the world setting, once triggered if `waitMs`. */
export async function storedSlot({ systemId, mode, waitMs = 0 }) {
  const systems = () => game.settings.get('fabricate', 'craftingSystems') ?? [];
  const slot = () =>
    systems().find(({ id }) => id === systemId)?.gatheringCraftingCheck?.[mode] ?? {};
  for (let waited = 0; waited < waitMs; waited += 200) {
    if ((slot().checkBreakage?.triggers ?? []).length > 0) break;
    await new Promise((settle) => setTimeout(settle, 200));
  }
  return foundry.utils.deepClone(slot());
}

/** Whether `after` keeps every field of `before` but its triggers. */
function keptSlot(before, after) {
  const { checkBreakage: _before, ...rest } = before;
  return Object.entries(rest).every(
    ([key, value]) => JSON.stringify(after[key]) === JSON.stringify(value)
  );
}

/** Checks › Gathering's Triggers tab of `systemId`, opened afresh. */
async function triggersTab(c, systemId) {
  await gatheringChecks(c, { id: systemId, name: GATHERING_SYSTEM });
  await c.gm.locator(`${M} [data-checks-section-button="triggers"]`).first().click();
}

/** `mode`: add a trigger with world effects through the page's controls, save, and reopen. */
const savingTriggerRow = (id, mode) => ({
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
      await c.gm.evaluate(addTriggerEvent, { systemId, event: WOLVES });
      const before = await c.gm.evaluate(storedSlot, { systemId, mode });
      await triggersTab(c, systemId);
      await c.gm.locator(`${M} [data-add-trigger]`).first().click();
      await c.gm.locator(`${M} [data-gathering-trigger-event]`).first().click();
      await c.gm.locator(`[data-popover-option="${WOLVES.id}"]`).first().click({ timeout: 10_000 });
      await c.gm.locator(`${M} [data-gathering-trigger-stamina="refundAll"]`).first().click();
      await c.gm.locator(`${M} [data-gathering-trigger-node]`).first().click();
      await c.gm.locator(`${M} [data-checks-save]`).first().click();
      const saved = await c.gm.evaluate(storedSlot, { systemId, mode, waitMs: 8000 });
      await expectState(c.gm, `${M} [data-checks-save]:disabled`, 'nothing left to save');
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      await triggersTab(c, systemId);
      await c.gm.locator(`${M} [data-trigger] [data-rule-row-disclosure]`).first().click();
      const row = `${M} [data-gathering-trigger-world]`;
      await expectState(
        c.gm,
        `${row} [data-gathering-trigger-event]:has-text("${WOLVES.name}")`,
        'the event'
      );
      await expectState(
        c.gm,
        `${row} [data-gathering-trigger-stamina="refundAll"].is-active`,
        'the refund'
      );
      await expectState(
        c.gm,
        `${M} [data-gathering-trigger-node][aria-pressed="true"]`,
        'the node'
      );
      const [trigger] = saved.checkBreakage?.triggers ?? [];
      const note = expectFacts(
        { trigger, count: saved.checkBreakage?.triggers?.length },
        {
          'one trigger is stored': saved.checkBreakage?.triggers?.length === 1,
          'it forces the event': trigger?.forceEventId === WOLVES.id,
          'it refunds the stamina': trigger?.stamina?.mode === 'refundAll',
          'it uses up the node': trigger?.depletesNode === true,
          "the mode's check keeps its other fields": keptSlot(before, saved),
        },
        `${mode}'s trigger world effects, saved and reopened`
      );
      return shown(c, note);
    });
  },
});

export const CHECKS_TRIGGER_ROWS = Object.freeze([
  highestCountRow,
  savingTriggerRow('GA66', 'simple'),
  savingTriggerRow('GA85', 'routed'),
  savingTriggerRow('GA86', 'progressive'),
  savingTriggerRow('GA87', 'd100'),
]);
