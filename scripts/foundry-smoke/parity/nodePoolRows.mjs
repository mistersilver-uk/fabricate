/**
 * GA77, the task's Resource node card: with resource nodes on and node pool defaults stored,
 * Dig Bitterroot has no pool, Add node pool copies the defaults into it, and the saved task keeps
 * its copy when the defaults then change. The row restores Wildwood's slice after it is recorded.
 * The Economy tab's rows walk around it: GA75 and GA76 before, GA78 after.
 */

import { ECONOMY_ROWS } from './economyRows.mjs';
import { OVERVIEW, restoring, seeded, shown, taskEditor, TASK_EDITOR } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { storedSlice, storeGatheringSlices } from './gatheringWrites.mjs';
import { leaveEditors } from './nav.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const ROOT = 'parity-gather-root';
const CARD = `${OVERVIEW} [data-gathering-task-nodes]`;
// The task editor's Save, the header's primary button with the save glyph.
const SAVE = '.fabricate-manager .manager-header button.is-primary:has(.fa-save)';
// Six nodes, used on success, refilled every 12 hours; then a single manual node.
const DEFAULTS = Object.freeze({
  max: 6,
  depletionTiming: 'onSuccess',
  respawn: { policy: 'overTime', gainMode: 'refill', intervalUnit: 'hours', intervalAmount: 12 },
});
const BACK = `${TASK_EDITOR} [data-gathering-task-back]`;
const CHANGED = Object.freeze({
  max: 1,
  depletionTiming: 'onStart',
  respawn: { policy: 'manual' },
});

/** In-page: store `defaults` with resource nodes on, through the public economy write. */
export async function storeNodeDefaults({ systemId, defaults }) {
  await game.fabricate.setGatheringEconomy({
    systemId,
    patch: { nodes: { enabled: true, defaults } },
  });
}

/** Leave the task editor, discarding a draft a failed step left unsaved. */
async function leaveTaskEditor(page) {
  const back = page.locator(BACK).first();
  if (await back.isVisible().catch(() => false)) {
    await back.click({ timeout: 2000 }).catch(() => {});
    await leaveEditors(page);
  }
}

/** In-page: the stored pool of `taskId` in `systemId`, or null. */
export function storedPool({ systemId, taskId }) {
  const slice = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId];
  return slice?.tasks?.find((task) => task.id === taskId)?.nodes ?? null;
}

const addNodePoolRow = {
  id: 'GA77',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const previous = await c.gm.evaluate(storedSlice, { systemId });
    const after = async () => {
      await leaveTaskEditor(c.gm);
      await c.gm.evaluate(storeGatheringSlices, { slices: { [systemId]: previous } });
    };
    return restoring(c, after, async () => {
      await c.gm.evaluate(storeNodeDefaults, { systemId, defaults: DEFAULTS });
      await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, ROOT);
      await expectState(c.gm, `${OVERVIEW} [data-gathering-task-nodes-hint="no-pool"]`, 'no pool');
      await c.gm.locator(`${OVERVIEW} [data-gathering-task-node-add]`).first().click();
      await expectState(c.gm, `${CARD} [data-gathering-task-node-count]`, 'the added pool');
      await c.gm.locator(SAVE).first().click();
      await expectState(c.gm, `${SAVE}:disabled`, 'the saved task');
      const saved = await c.gm.evaluate(storedPool, { systemId, taskId: ROOT });
      await c.gm.evaluate(storeNodeDefaults, { systemId, defaults: CHANGED });
      const kept = await c.gm.evaluate(storedPool, { systemId, taskId: ROOT });
      const count = await c.gm
        .locator(`${CARD} [data-gathering-task-node-count]`)
        .first()
        .inputValue();
      const note = expectFacts(
        { saved, kept, count },
        {
          'the saved pool is the defaults':
            saved?.max === 6 && saved?.respawn?.gainMode === 'refill',
          'the card shows 6 nodes': count === '6',
          'changing the defaults leaves the task': JSON.stringify(kept) === JSON.stringify(saved),
        },
        'Add node pool copies the defaults'
      );
      return shown(c, note);
    });
  },
};

const { refillRow, diceRow, worldTimeRow } = ECONOMY_ROWS;
export const NODE_POOL_ROWS = Object.freeze([refillRow, diceRow, addNodePoolRow, worldTimeRow]);
