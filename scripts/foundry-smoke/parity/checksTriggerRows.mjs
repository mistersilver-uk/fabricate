/**
 * The Checks › Gathering rows for trigger and modifier authoring. GA68: Wildwood in Simple, its
 * check selecting three library modifiers under Highest, the How many apply stepper set to 2 in
 * the page. The row restores the world library, the check selection and the mode once recorded.
 */
import { M, gatheringChecks, restoring, seeded, shown } from './gatheringNav.mjs';
import { GATHERING_SYSTEM, restoreGatheringMode } from './gatheringSeed.mjs';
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

export const CHECKS_TRIGGER_ROWS = Object.freeze([highestCountRow]);
