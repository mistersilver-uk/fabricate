/**
 * The Checks › Gathering rows for a setting changed elsewhere while the page is open (#3847), on
 * Wildwood in Simple with its check rolling 1d20 against DC 12. In both rows the change made
 * elsewhere is a raw write of the `craftingSystems` setting in the page, as another client's or a
 * macro's save lands. GA153 is the issue's case: the GM adds a trigger, the formula and DC change
 * elsewhere, and Save checks writes the trigger and keeps the formula and DC it did not edit, with
 * no "Changed elsewhere" chip, since the GM edited neither. GA154: a page with nothing staged
 * follows the DC changed elsewhere, reads nothing unsaved, and draws no chip or Notice. Each row
 * restores the check, the events and the mode once recorded.
 */
import { restoreTriggerWorld, storedSlot, storedTriggerWorld } from './checksTriggerRows.mjs';
import { M, gatheringChecks, restoring, seeded, shown } from './gatheringNav.mjs';
import { GATHERING_SYSTEM, restoreGatheringMode } from './gatheringSeed.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const OPENED = Object.freeze({ rollFormula: '1d20', dc: 12 });
const ELSEWHERE = Object.freeze({ rollFormula: '1d8 + 2', dc: 15 });
const CLASH = `${M} [data-checks-clash-chip], ${M} [data-checks-clash-notice]`;

/** In-page: store `simple` over `systemId`'s Simple check through the manager, as the Studio does. */
export async function storeSimple({ systemId, simple }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const check = csm.getSystem(systemId).gatheringCraftingCheck;
  await csm.updateSystem(systemId, {
    gatheringCraftingCheck: { ...check, enabled: true, simple: { ...check.simple, ...simple } },
  });
}

/** In-page: write `patch` into `systemId`'s stored Simple check as a raw settings write. */
export async function writeElsewhere({ systemId, patch }) {
  const systems = foundry.utils.deepClone(game.settings.get('fabricate', 'craftingSystems') ?? []);
  const system = systems.find(({ id }) => id === systemId);
  const check = system.gatheringCraftingCheck;
  system.gatheringCraftingCheck = { ...check, simple: { ...check.simple, ...patch } };
  await game.settings.set('fabricate', 'craftingSystems', systems);
}

/** In-page: the Checks page's staged state, as `{ saveOff, clash, dc }`. */
export function pageFacts({ manager }) {
  const root = document.querySelector(manager);
  return {
    saveOff: root?.querySelector(':scope [data-checks-save]')?.disabled === true,
    clash:
      root?.querySelector(':scope [data-checks-clash-chip], :scope [data-checks-clash-notice]') !==
      null,
    dc:
      root?.querySelector(':scope [data-checks-panel="gathering"] [data-check-dc]')?.value ?? null,
  };
}

/** In-page: wait up to `waitMs` for the DC field to read `dc`; answers whether it did. */
export async function dcReads({ manager, dc, waitMs = 5000 }) {
  const field = () =>
    document.querySelector(`${manager} [data-checks-panel="gathering"] [data-check-dc]`);
  for (let waited = 0; waited < waitMs; waited += 100) {
    if (field()?.value === String(dc)) return true;
    await new Promise((settle) => setTimeout(settle, 100));
  }
  return false;
}

/** A Simple row over Wildwood: `act(c, systemId)` runs on the opened page and answers the note. */
const clashRow = (id, act) => ({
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
      await restoreGatheringMode(c.gm, { systemId, mode: 'simple' });
      await c.gm.evaluate(storeSimple, { systemId, simple: OPENED });
      await gatheringChecks(c, { id: systemId, name: GATHERING_SYSTEM });
      return shown(c, await act(c, systemId));
    });
  },
});

/** GA153: a trigger added while the formula and DC change elsewhere; Save keeps both. */
const issueRow = clashRow('GA153', async (c, systemId) => {
  await c.gm.locator(`${M} [data-checks-section-button="triggers"]`).first().click();
  await c.gm.locator(`${M} [data-add-trigger]`).first().click();
  await c.gm.evaluate(writeElsewhere, { systemId, patch: ELSEWHERE });
  await c.gm.locator(`${M} [data-checks-save]`).first().click();
  const saved = await c.gm.evaluate(storedSlot, { systemId, mode: 'simple', waitMs: 8000 });
  await expectState(c.gm, `${M} [data-checks-save]:disabled`, 'nothing left to save');
  const page = await c.gm.evaluate(pageFacts, { manager: M });
  return expectFacts(
    { saved, page },
    {
      'the added trigger is stored': saved.checkBreakage?.triggers?.length === 1,
      'the formula changed elsewhere is kept': saved.rollFormula === ELSEWHERE.rollFormula,
      'the DC changed elsewhere is kept': saved.dc === ELSEWHERE.dc,
      'nothing reads changed elsewhere, since the GM edited neither': !page.clash,
    },
    "a trigger saved beside a formula and DC changed elsewhere (the issue's case)"
  );
});

/** GA154: a page with nothing staged follows the DC changed elsewhere and says nothing. */
const followRow = clashRow('GA154', async (c, systemId) => {
  await c.gm.locator(`${M} [data-checks-section-button="roll"]`).first().click();
  await c.gm.evaluate(writeElsewhere, { systemId, patch: { dc: ELSEWHERE.dc } });
  const followed = await c.gm.evaluate(dcReads, { manager: M, dc: ELSEWHERE.dc });
  const page = await c.gm.evaluate(pageFacts, { manager: M });
  const clash = await c.gm.locator(CLASH).count();
  return expectFacts(
    { followed, page, clash },
    {
      'the DC field shows the DC stored elsewhere': followed && page.dc === String(ELSEWHERE.dc),
      'nothing reads unsaved': page.saveOff,
      'no chip or Notice is drawn': !page.clash && clash === 0,
    },
    'a clean Checks page following a DC changed elsewhere'
  );
});

export const CHECKS_SAVE_CLASH_ROWS = Object.freeze([issueRow, followRow]);
