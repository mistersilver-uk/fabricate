/**
 * GA119: a Progressive task's rail, on real Foundry. Wildwood stores Progressive under the equal
 * award, its check a bare 1d20, and Scrape Ridge Moss spends it down three steps of its components
 * at DC 3, 4 and 5. On Award steps the rail lists the three before a roll, each reached at ≥3, ≥7
 * and ≥12. Roll, with Foundry's dice pinned as gatherPinned pins them, reads an 8 as the total,
 * the first two steps Granted and the third Not reached with the cut before it; a 20 grants all
 * three with the cut under the last; a 2 grants nothing. Each roll is read once its own total is
 * drawn. No roll changed an actor, run, chat message or setting. The row closes the manager, then
 * puts back the systems and the gathering config.
 */

import { M, restoring, seeded, shown, TASK_EDITOR, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { closeApplication, MANAGER } from './nav.mjs';
import { captureStored, restoreStored } from './routedTierIdsRow.mjs';
import { worldSnapshot } from './routedTryRollRow.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const TASK = 'parity-gather-moss';
const RAIL = `${M} [data-gathering-task-results-rail="progressive"]`;
const ROLL = `${RAIL} [data-gathering-task-try-roll]`;
const DCS = Object.freeze([3, 4, 5]);

/** In-page (GM): store `systemId` Progressive under the equal award with a bare 1d20 check, and
 * `taskId` spending it down the system's first three components at `dcs`. */
export async function storeLadderWorld({ systemId, taskId, dcs }) {
  const systems = foundry.utils.deepClone(game.settings.get('fabricate', 'craftingSystems'));
  const system = systems.find((entry) => entry.id === systemId);
  const components = system.components.slice(0, dcs.length);
  for (const [index, component] of components.entries()) component.difficulty = dcs[index];
  system.gatheringCraftingCheck = {
    ...system.gatheringCraftingCheck,
    enabled: true,
    progressive: { rollFormula: '1d20', awardMode: 'equal' },
  };
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  slice.resolutionMode = 'progressive';
  const results = components.map((component, index) => ({
    id: `ga119-step-${index + 1}`,
    componentId: component.id,
    quantity: 1,
  }));
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId
      ? { ...task, enabled: true, resultGroups: [{ id: 'ga119-steps', name: '', results }] }
      : task
  );
  await game.settings.set('fabricate', 'craftingSystems', systems);
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/**
 * In-page: pin every Foundry die to `face` of a d20. Foundry rolls a face as
 * ceil((1 - randomUniform()) * faces), so the pin returns 1 - (face - 0.5) / 20: the middle of
 * that face's band read from the top, not the bottom.
 */
export function pinD20({ face }) {
  const before = CONFIG.Dice.randomUniform.before ?? CONFIG.Dice.randomUniform;
  CONFIG.Dice.randomUniform = Object.assign(() => 1 - (face - 0.5) / 20, { before });
}

/** In-page: put Foundry's dice back. */
export function unpinD20() {
  CONFIG.Dice.randomUniform = CONFIG.Dice.randomUniform.before ?? CONFIG.Dice.randomUniform;
}

/** In-page: the rail's readout. */
function readout({ rail }) {
  const all = (selector) => [...document.querySelectorAll(`${rail} ${selector}`)];
  const cut = document.querySelector(`${rail} [data-gathering-task-ladder-cut]`);
  return {
    total: Number(document.querySelector(`${rail} [data-gathering-task-try-total]`)?.textContent),
    chip:
      document.querySelector(`${rail} [data-gathering-task-try-chip]`)?.dataset
        .gatheringTaskTryChip ?? null,
    rows: all('[data-gathering-task-ladder-step]').length,
    thresholds: all('[data-gathering-task-ladder-threshold]').map((node) =>
      Number(node.textContent.match(/\d+/)?.[0])
    ),
    states: all('[data-gathering-task-ladder-step]').map(
      (row) => row.dataset.gatheringTaskLadderStepState ?? null
    ),
    cut: cut ? Number(cut.dataset.gatheringTaskLadderCut) : null,
  };
}

/** Roll once on a pinned d20; what the rail then reads. The earlier roll stays drawn until the
 * new one lands, so the dice stay pinned until the total reads `face`. */
async function rollPinned(c, face) {
  await c.gm.evaluate(pinD20, { face });
  try {
    await c.gm.locator(ROLL).first().click();
    await c.gm
      .waitForFunction(
        ({ rail, want }) =>
          Number(document.querySelector(`${rail} [data-gathering-task-try-total]`)?.textContent) ===
          want,
        { rail: RAIL, want: face },
        { timeout: 10_000 }
      )
      .catch(() => {});
  } finally {
    await c.gm.evaluate(unpinD20);
  }
  return c.gm.evaluate(readout, { rail: RAIL });
}

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

const progressiveTryRollRow = {
  id: 'GA119',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const stored = await c.gm.evaluate(captureStored);
    const after = async () => {
      // An open manager keeps the task and check it read, and would save them over those put back.
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) }).catch(() => {});
      await c.gm.evaluate(unpinD20).catch(() => {});
      await c.gm.evaluate(restoreStored, { stored });
    };
    return restoring(c, after, async () => {
      await c.gm.evaluate(storeLadderWorld, { systemId, taskId: TASK, dcs: DCS });
      await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, TASK);
      await c.gm.locator(`${TASK_EDITOR} [data-gathering-task-tab="results"]`).first().click();
      await expectState(c.gm, `${RAIL} [data-gathering-task-ladder-threshold]`, 'the ladder');
      const unrolled = await c.gm.evaluate(readout, { rail: RAIL });
      const before = await c.gm.evaluate(worldSnapshot);
      const eight = await rollPinned(c, 8);
      const twenty = await rollPinned(c, 20);
      const two = await rollPinned(c, 2);
      const unchanged = (await c.gm.evaluate(worldSnapshot)) === before;
      const note = expectFacts(
        { unrolled, eight, twenty, two, unchanged },
        {
          'before a roll the rail lists the three steps, reached at ≥3, ≥7 and ≥12':
            unrolled.rows === 3 &&
            same(unrolled.thresholds, [3, 7, 12]) &&
            unrolled.states.every((state) => state === null),
          'an 8 grants the first two steps, the third not reached past the cut':
            eight.total === 8 &&
            eight.chip === 'granted' &&
            same(eight.states, ['granted', 'granted', 'notReached']) &&
            eight.cut === 2 &&
            eight.rows === 3,
          'a 20 grants all three, the cut under the last':
            twenty.total === 20 &&
            same(twenty.states, ['granted', 'granted', 'granted']) &&
            twenty.cut === 3,
          'a 2 grants nothing':
            two.total === 2 &&
            two.chip === 'nothing' &&
            same(two.states, ['notReached', 'notReached', 'notReached']),
          'no roll changed an actor, run, message or setting': unchanged,
        },
        "a Progressive task's rail"
      );
      return shown(c, note);
    });
  },
};

export const PROGRESSIVE_TRY_ROLL_ROWS = Object.freeze([progressiveTryRollRow]);
