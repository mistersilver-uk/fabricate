/**
 * GA84: the task editor's player preview. Dig Bitterroot opens on Overview with the rail showing
 * the task as the player's gathering list draws it: the preview row, inert, drawing and saying what
 * the player's own row does, with the d100 note under it and the environments that list the task.
 * The seed has no task with stamina or a node pool, and its one timed task has a run waiting, which
 * a preview's fresh character never has, so the open d100 task is the richest one to compare.
 */

import { OVERVIEW, restoring, seeded, shown, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { closeApplication, PLAYER_APP } from './nav.mjs';
import { reopenOnPlace, ROW } from './playerModeFactRows.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const ROOT = 'parity-gather-root';
const PREVIEW = '.fabricate-manager aside.manager-inspector [data-gathering-task-player-preview]';
const PREVIEW_ROW = `${PREVIEW} [data-gathering-task-preview-row] [data-task-id="${ROOT}"]`;

/**
 * In-page: a task row as it is drawn and spoken: its name, blocked flag and lock, image, chips,
 * description, chance or check strip, and all its text; and whether it sits inside `inert`.
 */
export function taskRowFacts({ row }) {
  const element = document.querySelector(row);
  const words = (node) => node?.textContent.replaceAll(/\s+/g, ' ').trim() ?? null;
  const all = (selector) => [...(element?.querySelectorAll(selector) ?? [])];
  return {
    name: element?.querySelector('.gathering-task-summary')?.getAttribute('aria-label') ?? null,
    inert: Boolean(element?.closest('[inert]')),
    drawn: {
      blocked: element?.dataset.blocked ?? null,
      locked: Boolean(element?.querySelector('.gathering-task-lock-overlay')),
      img: element?.querySelector('.gathering-task-thumb')?.getAttribute('src') ?? null,
      callouts: all('[data-gathering-callouts] > *').map(words),
      economy: all('[data-gathering-economy] > *').map((chip) => [chip.title, words(chip)]),
      description: words(element?.querySelector('[data-gathering-task-description]')),
      chance:
        element?.querySelector('[data-gathering-success-value]')?.dataset.gatheringSuccessValue ??
        null,
      check: element?.querySelector('[data-gathering-check-rolls]')?.dataset.gatheringCheckRolls,
      text: words(element),
    },
  };
}

/**
 * In-page: the preview's mode note, the names of the environments it lists and of the system's
 * environments that list `taskId`, and whether Overview still reads unsaved-free.
 */
export function previewFacts({ preview, systemId, taskId }) {
  const root = document.querySelector(preview);
  const save = document.querySelector('[data-gathering-task-back] ~ button:has(.fa-save)');
  const store = game.fabricate.getGatheringEnvironmentStore();
  return {
    note: root?.querySelector('[data-gathering-task-preview-note]')?.dataset
      .gatheringTaskPreviewNote,
    listed: [...(root?.querySelectorAll('[data-gathering-task-environment]') ?? [])].map((entry) =>
      entry.querySelector('.fabricate-list-row-name')?.textContent.trim()
    ),
    stored: store.listBySystem(systemId).map((environment) => environment.name),
    holding: store
      .listBySystem(systemId)
      .filter((environment) => environment.enabledTaskIds?.includes(taskId))
      .map((environment) => environment.name),
    saveOff: save?.disabled === true,
  };
}

const previewRow = {
  id: 'GA84',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const after = () => c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
    return restoring(c, after, async () => {
      await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, ROOT);
      await expectState(c.gm, OVERVIEW, "the task editor's Overview");
      await expectState(c.gm, PREVIEW_ROW, 'the player preview row');
      const preview = await c.gm.evaluate(taskRowFacts, { row: PREVIEW_ROW });
      const facts = await c.gm.evaluate(previewFacts, { preview: PREVIEW, systemId, taskId: ROOT });
      await reopenOnPlace(c);
      await expectState(c.player, ROW(ROOT), "the player's row");
      const player = await c.player.evaluate(taskRowFacts, { row: ROW(ROOT) });
      const note = expectFacts(
        { preview, player, ...facts },
        {
          "the preview row is named as the player's row is": preview.name === player.name,
          "it draws what the player's row draws, chip for chip":
            JSON.stringify(preview.drawn) === JSON.stringify(player.drawn),
          'the compared row is open and draws its chance':
            player.drawn.blocked === 'false' && player.drawn.chance != null,
          'it is inert, so nothing in it takes focus': preview.inert && !player.inert,
          'the d100 note is drawn': facts.note === 'd100',
          'it lists every environment that lists the task, and only stored ones':
            facts.holding.length > 0 &&
            facts.holding.every((name) => facts.listed.includes(name)) &&
            facts.listed.every((name) => facts.stored.includes(name)),
          'opening the preview leaves Save off': facts.saveOff,
        },
        "the task editor's player preview"
      );
      return shown(c, note);
    });
  },
};

export const TASK_PREVIEW_ROWS = Object.freeze([previewRow]);
