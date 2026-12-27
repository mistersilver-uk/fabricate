/**
 * GA118: a d100 task's rail, on real Foundry. Wildwood stores d100 under a natural 1, and Scrape
 * Ridge Moss's drop rules are a 90% and a 40% of its moss. On Drops the rail lists both, one row
 * each, before a roll. Roll, with Foundry's dice pinned as gatherPinned pins them (and the event
 * throws too, though a draft rolls in no place), reads a 50 as the total, the 90% granted and the
 * 40% missed, each verdict on its rule's own row; a 70 hits both, and the Rewards rule keeps both
 * or one; a 1 fails and reads no rule. Each roll is read once its own face is drawn.
 * No roll changed an actor, run, chat message or setting. Failure reads what a failure does with
 * no roll. The row closes the manager, then puts back the check, the config and the actor.
 */

import { restoreFailureCosts, captureFailureCosts } from './failureCostRow.mjs';
import { M, restoring, seeded, shown, TASK_EDITOR, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { closeApplication, MANAGER } from './nav.mjs';
import { worldSnapshot } from './routedTryRollRow.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const TASK = 'parity-gather-moss';
const RAIL = `${M} [data-gathering-task-results-rail="d100"]`;
const ROLL = `${RAIL} [data-gathering-task-try-roll]`;
const TAB = (tab) => `${TASK_EDITOR} [data-gathering-task-tab="${tab}"]`;

/** In-page (GM): store the natural-1 rule, Wildwood in d100, and `taskId`'s rules as a 90% and a
 * 40% of its first rule's component; answers the stored Rewards rule. */
export async function storeTwoRules({ systemId, taskId }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const check = foundry.utils.deepClone(csm.getSystem(systemId).gatheringCraftingCheck);
  await csm.updateSystem(systemId, {
    gatheringCraftingCheck: { ...check, d100: { ...check.d100, failureRule: 'natural1' } },
  });
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  // Stored here, so the row holds whatever mode an earlier row left behind.
  slice.resolutionMode = 'd100';
  slice.tasks = slice.tasks.map((task) => {
    if (task.id !== taskId) return task;
    const [first] = task.dropRows;
    const rule = (id, dropRate) => ({ ...first, id, dropRate, characterModifiers: [] });
    return { ...task, dropRows: [rule('ga118-common', 90), rule('ga118-rare', 40)] };
  });
  await game.settings.set('fabricate', 'gatheringConfig', config);
  return slice.rules?.rewardSelectionMode ?? null;
}

/** In-page: pin Foundry's dice to `uniform` and the event throws to a 50, as gatherPinned does. */
export function pinDice({ uniform }) {
  CONFIG.Dice.parityOriginal ??= CONFIG.Dice.randomUniform;
  CONFIG.Dice.randomUniform = () => uniform;
  CONFIG.Dice.parityRandom ??= Math.random;
  Math.random = () => 0.495;
}

/** In-page: put Foundry's dice and the event throws back. */
export function unpinDice() {
  if (CONFIG.Dice.parityOriginal) CONFIG.Dice.randomUniform = CONFIG.Dice.parityOriginal;
  if (CONFIG.Dice.parityRandom) Math.random = CONFIG.Dice.parityRandom;
  delete CONFIG.Dice.parityRandom;
}

/** In-page: the rail's readout. */
function readout({ rail }) {
  const all = (selector) => [...document.querySelectorAll(`${rail} ${selector}`)];
  return {
    total: Number(document.querySelector(`${rail} [data-gathering-task-try-total]`)?.textContent),
    chip:
      document.querySelector(`${rail} [data-gathering-task-try-chip]`)?.dataset
        .gatheringTaskTryChip ?? null,
    rows: all('[data-gathering-task-chance]').length,
    verdicts: all('[data-gathering-task-try-rule]').map((row) => row.dataset.gatheringTaskTryRule),
    // Each verdict's row carries the face it hits on: one row per rule, never a second list.
    needs: all('[data-gathering-task-try-rule]').map((row) =>
      Boolean(row.querySelector('[data-gathering-task-try-needs]'))
    ),
    chances: all('[data-gathering-task-chance] [role="meter"]').map((meter) =>
      Number(meter.getAttribute('aria-valuenow'))
    ),
    roll: Boolean(document.querySelector(`${rail} [data-gathering-task-try]`)),
    tab: document.querySelector(rail)?.dataset.gatheringTaskRailTab ?? null,
    facts: all('[data-gathering-task-failure-fact]').map(
      (row) => row.dataset.gatheringTaskFailureFact
    ),
  };
}

/** Roll once on a pinned face; what the rail then reads. The earlier roll's chip stays drawn
 * until the new one lands, so the dice stay pinned until the total reads `face`. */
async function rollPinned(c, uniform, face) {
  await c.gm.evaluate(pinDice, { uniform });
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
    await c.gm.evaluate(unpinDice);
  }
  return c.gm.evaluate(readout, { rail: RAIL });
}

const d100TryRollRow = {
  id: 'GA118',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const where = { systemId, actorId: c.ids.actorId, taskId: TASK };
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    const after = async () => {
      // An open manager keeps the task and check it read, and would save them over those put back.
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) }).catch(() => {});
      await c.gm.evaluate(unpinDice).catch(() => {});
      const failed = await c.gm.evaluate(restoreFailureCosts, { ...where, prior });
      if (failed.length > 0) throw new Error(`GA118 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      const rewards = await c.gm.evaluate(storeTwoRules, where);
      await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, TASK);
      await c.gm.locator(TAB('results')).first().click();
      await expectState(c.gm, ROLL, 'the Drops rail');
      const unrolled = await c.gm.evaluate(readout, { rail: RAIL });
      const before = await c.gm.evaluate(worldSnapshot);
      // Foundry rolls `ceil((1 - u) * faces)`: 0.505 is a 50, 0.305 a 70 and 0.995 a 1.
      const fifty = await rollPinned(c, 0.505, 50);
      const seventy = await rollPinned(c, 0.305, 70);
      const one = await rollPinned(c, 0.995, 1);
      const unchanged = (await c.gm.evaluate(worldSnapshot)) === before;
      await c.gm.locator(TAB('failure')).first().click();
      await expectState(
        c.gm,
        `${RAIL}[data-gathering-task-rail-tab="failure"]`,
        'the Failure rail'
      );
      const failure = await c.gm.evaluate(readout, { rail: RAIL });
      const keepsBoth = rewards === 'allDrops';
      const note = expectFacts(
        { rewards, unrolled, fifty, seventy, one, unchanged, failure },
        {
          'before a roll the rail lists both rules, one row each, at 90% and 40%':
            unrolled.rows === 2 && JSON.stringify(unrolled.chances) === JSON.stringify([90, 40]),
          'a 50 is the total, the 90% granted and the 40% missed':
            fifty.total === 50 &&
            fifty.chip === 'granted' &&
            JSON.stringify(fifty.verdicts) === JSON.stringify(['granted', 'missed']) &&
            fifty.rows === 2 &&
            fifty.needs.every(Boolean),
          'a 70 hits both, and the Rewards rule keeps both or one':
            seventy.total === 70 &&
            JSON.stringify(seventy.verdicts) ===
              JSON.stringify(['granted', keepsBoth ? 'granted' : 'unkept']),
          'a 1 fails under the natural 1 and reads no rule':
            one.total === 1 && one.chip === 'failed' && one.verdicts.length === 0,
          'no roll changed an actor, run, message or setting': unchanged,
          'Failure reads what a failure does, with no roll':
            failure.tab === 'failure' &&
            !failure.roll &&
            JSON.stringify(failure.facts) === JSON.stringify(['fails', 'awards']),
        },
        "a d100 task's rail"
      );
      return shown(c, note);
    });
  },
};

export const D100_TRY_ROLL_ROWS = Object.freeze([d100TryRollRow]);
