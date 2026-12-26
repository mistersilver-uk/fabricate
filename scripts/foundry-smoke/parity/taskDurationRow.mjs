/**
 * GA83: the task editor's Duration card. Dig Bitterroot, immediate, is given 2 hr on its hour
 * stepper and saved; the setting reads back `{ hours: 2 }` and the player's task detail names the
 * wait. Clear duration and Save then store null, and the detail names no wait. Each label is
 * compared with what the product's own helpers draw from the world's localized templates.
 */

import { readTaskDuration } from '../../../src/ui/svelte/apps/manager/gathering-task/gatheringTaskDurationModel.js';
import { formatAuthoredDuration } from '../../../src/ui/svelte/util/formatDuration.js';
import { fill } from '../../../src/utils/fillPlaceholders.js';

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
const WAIT = `${DETAIL} [data-gathering-duration]`;
const TWO_HOURS = { hours: 2 };
const PLAYER_WAIT = 'FABRICATE.App.Gathering.Detail.Duration';

/** The keys `draw` reads, by running it once against a translator that records them. */
function keysOf(draw) {
  const keys = [];
  draw((key, data) => {
    keys.push(key);
    return fill(key, data ?? {});
  });
  return keys;
}

/** The GM's chip labels and the player's wait line, drawn by the product's own helpers. */
const DRAW = {
  immediate: (t) => readTaskDuration(null, t).label,
  twoHours: (t) => readTaskDuration(TWO_HOURS, t).label,
  wait: (t) => fill(t(PLAYER_WAIT), { duration: formatAuthoredDuration(7200, { localize: t }) }),
};

/** In-page: each key's localized template. */
export function localizedTemplates({ keys }) {
  return Object.fromEntries(keys.map((key) => [key, game.i18n.localize(key)]));
}

/** The expected labels, from the world's own templates for the keys each helper reads. */
async function expectedLabels(page) {
  const keys = [...new Set(Object.values(DRAW).flatMap(keysOf))];
  const templates = await page.evaluate(localizedTemplates, { keys });
  const t = (key, data) => fill(templates[key] ?? key, data ?? {});
  return Object.fromEntries(Object.entries(DRAW).map(([name, draw]) => [name, draw(t)]));
}

/** Opens the root task's detail in the player's app, fresh from the saved setting. */
async function openPlayerDetail(c) {
  await reopenOnPlace(c);
  await c.player
    .locator(`${ROW(ROOT)} .gathering-task-summary`)
    .first()
    .click();
  await expectState(c.player, DETAIL, 'the task detail');
}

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

/** In-page: the card's head chip as drawn (its spoken name aside) and whether Save is off. */
export function durationCardFacts({ card }) {
  const save = document.querySelector('[data-gathering-task-back] ~ button:has(.fa-save)');
  const chip = document.querySelector(
    `${card} [data-gathering-task-duration-summary] span[aria-hidden="true"]`
  );
  return { chip: (chip?.textContent ?? '').trim(), saveOff: save?.disabled === true };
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
      const labels = await expectedLabels(c.gm);
      await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, ROOT);
      await expectState(c.gm, CARD, 'the Duration card');
      const opened = await c.gm.evaluate(durationCardFacts, { card: CARD });
      await c.gm.locator(HOUR_UP).first().click();
      await c.gm.locator(HOUR_UP).first().click();
      const edited = await c.gm.evaluate(durationCardFacts, { card: CARD });
      await c.gm.locator(SAVE_TASK).first().click();
      const saved = await c.gm.evaluate(awaitStoredDuration, {
        ...where,
        expected: JSON.stringify(TWO_HOURS),
      });
      await openPlayerDetail(c);
      await expectState(c.player, WAIT, "the task detail's wait");
      const wait = (await c.player.locator(WAIT).first().textContent()).trim();
      await c.gm.locator(`${CARD} [data-gathering-task-duration-clear]`).first().click();
      await c.gm.locator(SAVE_TASK).first().click();
      const cleared = await c.gm.evaluate(awaitStoredDuration, { ...where, expected: 'null' });
      await openPlayerDetail(c);
      const waitsAfterClear = await c.player.locator(WAIT).count();
      const note = expectFacts(
        { labels, opened, edited, saved, wait, cleared, waitsAfterClear },
        {
          'an immediate task opens reading Immediate, with Save off':
            opened.chip === labels.immediate && opened.saveOff,
          'two steps of the hour read 2 hr and turn Save on':
            edited.chip === labels.twoHours && !edited.saveOff,
          'Save stores { hours: 2 }': saved === JSON.stringify(TWO_HOURS),
          "the player's task detail names the 2 hr wait": wait === labels.wait,
          'Clear duration and Save store null': cleared === 'null',
          "the player's task detail then names no wait": waitsAfterClear === 0,
        },
        "the task editor's Duration card"
      );
      return shown(c, note);
    });
  },
};

export const TASK_DURATION_ROWS = Object.freeze([durationRow]);
