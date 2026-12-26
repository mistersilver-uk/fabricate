/**
 * GA84: the task editor's player preview. Dig Bitterroot opens on Overview with the rail showing
 * the task as the player's gathering list draws it: the preview row, inert and named as the
 * player's own row for the task is named, with the d100 note under it and its environment listed.
 */

import { OVERVIEW, restoring, seeded, shown, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { closeApplication, PLAYER_APP } from './nav.mjs';
import { reopenOnPlace, ROW } from './playerModeFactRows.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const ROOT = 'parity-gather-root';
const PREVIEW = '.fabricate-manager aside.manager-inspector [data-gathering-task-player-preview]';
const PREVIEW_ROW = `${PREVIEW} [data-gathering-task-preview-row] [data-task-id="${ROOT}"]`;

/** In-page: a task row's spoken name, its blocked flag and whether it sits inside `inert`. */
export function taskRowFacts({ row }) {
  const element = document.querySelector(row);
  return {
    name: element?.querySelector('.gathering-task-summary')?.getAttribute('aria-label') ?? null,
    blocked: element?.dataset.blocked ?? null,
    inert: Boolean(element?.closest('[inert]')),
  };
}

/** In-page: the preview's mode note, environments, and whether Overview still reads unsaved-free. */
export function previewFacts({ preview }) {
  const root = document.querySelector(preview);
  const save = document.querySelector('[data-gathering-task-back] ~ button:has(.fa-save)');
  return {
    note: root?.querySelector('[data-gathering-task-preview-note]')?.dataset
      .gatheringTaskPreviewNote,
    environments: [...(root?.querySelectorAll('[data-gathering-task-environment]') ?? [])].length,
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
      const facts = await c.gm.evaluate(previewFacts, { preview: PREVIEW });
      await reopenOnPlace(c);
      await expectState(c.player, ROW(ROOT), "the player's row");
      const player = await c.player.evaluate(taskRowFacts, { row: ROW(ROOT) });
      const note = expectFacts(
        { preview, player, ...facts },
        {
          "the preview row is named as the player's row is": preview.name === player.name,
          "it is blocked as the player's row is": preview.blocked === player.blocked,
          'it is inert, so nothing in it takes focus': preview.inert && !player.inert,
          'the d100 note is drawn': facts.note === 'd100',
          'it lists an environment the task is available in': facts.environments > 0,
          'opening the preview leaves Save off': facts.saveOff,
        },
        "the task editor's player preview"
      );
      return shown(c, note);
    });
  },
};

export const TASK_PREVIEW_ROWS = Object.freeze([previewRow]);
