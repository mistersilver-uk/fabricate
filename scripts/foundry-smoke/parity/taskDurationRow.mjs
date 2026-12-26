/**
 * GA83: the task editor's Duration card. Dig Bitterroot, immediate, is given 2 hr on its hour
 * stepper and saved; the setting reads back `{ hours: 2 }` and the player's task detail names the
 * wait. Clear duration and Save then store null. Facts come from the world setting and the pages.
 */

import { M, OVERVIEW, restoring, seeded, shown, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { patchGatheringSlice } from './gatheringWrites.mjs';
import { closeApplication, PLAYER_APP } from './nav.mjs';
import { reopenOnPlace, ROW } from './playerModeFactRows.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const ROOT = 'parity-gather-root';
const CARD = `${OVERVIEW} [data-gathering-task-duration]`;
const HOUR_UP = `${CARD} [data-recipe-duration-unit="hours"] [data-stepper-increment]`;
const SAVE_TASK = `${M} [data-gathering-task-back] ~ button:has(.fa-save)`;
const DETAIL = `${PLAYER_APP} [data-gathering-task-detail][data-detail-task-id="${ROOT}"]`;

/** In-page: the task's stored duration as JSON, once it reads `expected` or 10 s pass. */
export function awaitStoredDuration({ systemId, taskId, expected }) {
  const read = () =>
    JSON.stringify(
      (game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.tasks ?? []).find(
        (entry) => entry.id === taskId
      )?.timeRequirement ?? null
    );
  return new Promise((resolve) => {
    const started = Date.now();
    const poll = () => {
      if (read() === expected || Date.now() - started > 10_000) return resolve(read());
      setTimeout(poll, 100);
    };
    poll();
  });
}

/** In-page: the card's head chip and whether Save is off. */
export function durationCardFacts({ card }) {
  const save = document.querySelector('[data-gathering-task-back] ~ button:has(.fa-save)');
  return {
    chip: (
      document.querySelector(`${card} [data-gathering-task-duration-summary]`)?.textContent ?? ''
    ).trim(),
    saveOff: save?.disabled === true,
  };
}

const durationRow = {
  id: 'GA83',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const where = { systemId, taskId: ROOT };
    const after = async () => {
      try {
        await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
      } finally {
        const tasks = { [ROOT]: { timeRequirement: null } };
        await c.gm.evaluate(patchGatheringSlice, { systemId, tasks });
      }
    };
    return restoring(c, after, async () => {
      await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, ROOT);
      await expectState(c.gm, CARD, 'the Duration card');
      const opened = await c.gm.evaluate(durationCardFacts, { card: CARD });
      await c.gm.locator(HOUR_UP).first().click();
      await c.gm.locator(HOUR_UP).first().click();
      const edited = await c.gm.evaluate(durationCardFacts, { card: CARD });
      await c.gm.locator(SAVE_TASK).first().click();
      const saved = await c.gm.evaluate(awaitStoredDuration, {
        ...where,
        expected: JSON.stringify({ hours: 2 }),
      });
      await reopenOnPlace(c);
      await c.player
        .locator(`${ROW(ROOT)} .gathering-task-summary`)
        .first()
        .click();
      await expectState(c.player, `${DETAIL} [data-gathering-duration]`, "the task detail's wait");
      const wait = await c.player
        .locator(`${DETAIL} [data-gathering-duration]`)
        .first()
        .textContent();
      await c.gm.locator(`${CARD} [data-gathering-task-duration-clear]`).first().click();
      await c.gm.locator(SAVE_TASK).first().click();
      const cleared = await c.gm.evaluate(awaitStoredDuration, { ...where, expected: 'null' });
      const note = expectFacts(
        { opened, edited, saved, wait, cleared },
        {
          'an immediate task opens with no duration and Save off':
            opened.chip !== '' && opened.saveOff,
          'two steps of the hour read 2 hr and turn Save on':
            edited.chip !== opened.chip && !edited.saveOff,
          'Save stores { hours: 2 }': saved === JSON.stringify({ hours: 2 }),
          "the player's task detail names the wait": String(wait ?? '').trim() !== '',
          'Clear duration and Save store null': cleared === 'null',
        },
        "the task editor's Duration card"
      );
      return shown(c, note);
    });
  },
};

export const TASK_DURATION_ROWS = Object.freeze([durationRow]);
