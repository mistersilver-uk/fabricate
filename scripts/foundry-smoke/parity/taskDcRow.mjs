/**
 * GA82: a Routed system's relative tiers and the Task DC card's Difficulty source switch. Scrape
 * Ridge Moss picks the check's Hard tier. The Overview draws its cards in the one order; opening
 * the card writes nothing, so Save stays off; the Override side seeds the tier's DC,
 * and Save stores that number beside the kept tier. Facts come from hooks and the world setting.
 */

import { M, TASK_EDITOR, restoring, seeded, shown, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM, restoreGatheringMode, storeRoutedTiers } from './gatheringSeed.mjs';
import { patchGatheringSlice } from './gatheringWrites.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const MOSS = 'parity-gather-moss';
const HARD = Object.freeze({ id: 'parity-tier-hard', name: 'Hard', dc: 19 });
const CARD = `${M} [data-gathering-task-panel="overview"] [data-gathering-task-dc]`;
const SOURCE = (side) => `${CARD} [data-gathering-task-dc-source="${side}"]`;
const SAVE_TASK = `${M} [data-gathering-task-back] ~ button:has(.fa-save)`;
const RELATIVE_HINT = 'FABRICATE.Admin.Manager.Gathering.TaskDcRelativeHint';
// The Overview's cards in their one order; a mode or an economy may leave some out.
const CARDS = Object.freeze({
  identity: '[data-gathering-task-core-editor]',
  biomes: '[data-gathering-task-biomes]',
  when: '[data-gathering-task-availability]',
  node: '[data-gathering-task-nodes], [data-gathering-task-nodes-hint]',
  dc: '[data-gathering-task-dc]',
  checkModifiers: '[data-gathering-task-check-modifiers]',
  stamina: '[data-gathering-task-stamina]',
  duration: '[data-gathering-task-duration]',
  tools: '[data-gathering-task-required-tools]',
});

const pick = (systemId, fields) => ({ systemId, tasks: { [MOSS]: fields } });

/** In-page: Moss as stored, as JSON, and its tier and own DC. */
export function storedMoss({ systemId, taskId }) {
  const tasks = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.tasks ?? [];
  const task = tasks.find((entry) => entry.id === taskId) ?? null;
  return {
    json: JSON.stringify(task),
    checkTierId: task?.checkTierId ?? null,
    dcOverride: task?.dcOverride ?? null,
  };
}

/** In-page: the Overview's card names in drawn order, the switch, the stepper and the hint. */
export function taskDcFacts({ cards, card, hintKey }) {
  const panel = document.querySelector('[data-gathering-task-panel="overview"]');
  const names = Object.keys(cards);
  const order = [...(panel?.querySelectorAll(Object.values(cards).join(', ')) ?? [])].map(
    (node) => names.find((name) => node.matches(cards[name])) ?? 'unknown'
  );
  const dc = document.querySelector(card);
  const checked = [...(dc?.querySelectorAll('[data-gathering-task-dc-source]') ?? [])].find(
    (option) => option.querySelector('input')?.checked
  );
  const stepper = dc?.querySelector('[data-gathering-task-dc-override]');
  const saveOff = document.querySelector('[data-gathering-task-back] ~ button:has(.fa-save)');
  return {
    order,
    source: checked?.dataset.gatheringTaskDcSource,
    stepper: stepper ? Number(stepper.value) : null,
    tierSelect: Boolean(dc?.querySelector('[data-gathering-task-check-tier]')),
    relativeHint: Boolean(dc?.textContent.includes(game.i18n.localize(hintKey))),
    saveOff: saveOff?.disabled === true,
  };
}

/** In-page: answer once Moss stores `dcOverride`. */
export function awaitOwnDc({ systemId, taskId, dcOverride }) {
  const read = () =>
    (game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.tasks ?? []).find(
      (entry) => entry.id === taskId
    )?.dcOverride;
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const poll = () => {
      if (read() === dcOverride) return resolve(true);
      if (Date.now() - started > 10_000) return reject(new Error('the own DC never stored'));
      setTimeout(poll, 100);
    };
    poll();
  });
}

const inOrder = (order) => {
  const ranks = order.map((name) => Object.keys(CARDS).indexOf(name));
  return ranks.every((rank, index) => rank >= 0 && (index === 0 || rank > ranks[index - 1]));
};

const taskDcRow = {
  id: 'GA82',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const where = { systemId, taskId: MOSS };
    const after = async () => {
      await c.gm.evaluate(storeRoutedTiers, { systemId, tiers: [] });
      await c.gm.evaluate(
        patchGatheringSlice,
        pick(systemId, { checkTierId: null, dcOverride: null })
      );
      await restoreGatheringMode(c.gm, { systemId, mode: 'd100' });
    };
    return restoring(c, after, async () => {
      await restoreGatheringMode(c.gm, { systemId, mode: 'routed' });
      await c.gm.evaluate(storeRoutedTiers, { systemId, tiers: [{ ...HARD }] });
      await c.gm.evaluate(
        patchGatheringSlice,
        pick(systemId, { checkTierId: HARD.id, dcOverride: null })
      );
      await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, MOSS);
      await expectState(c.gm, `${SOURCE('tier')} input:checked`, 'the tier side chosen');
      const before = await c.gm.evaluate(storedMoss, where);
      const read = () =>
        c.gm.evaluate(taskDcFacts, { cards: CARDS, card: CARD, hintKey: RELATIVE_HINT });
      const opened = await read();
      await c.gm.locator(SOURCE('tier')).first().click();
      await c.gm.waitForTimeout(800);
      const again = await read();
      const unchanged = await c.gm.evaluate(storedMoss, where);
      await c.gm.locator(SOURCE('override')).first().click();
      await expectState(c.gm, `${CARD} [data-gathering-task-dc-override]`, 'the Override stepper');
      const override = await read();
      await c.gm.locator(SAVE_TASK).first().click();
      await c.gm.evaluate(awaitOwnDc, { ...where, dcOverride: HARD.dc }).catch(() => {});
      const saved = await c.gm.evaluate(storedMoss, where);
      await c.gm
        .waitForSelector(`${TASK_EDITOR} ${SOURCE('override')} input:checked`, { timeout: 10_000 })
        .catch(() => {});
      const reread = await read();
      const note = expectFacts(
        { opened, again, override, before, unchanged, saved, reread },
        {
          'the Overview draws its cards in the one order, Task DC among them':
            inOrder(opened.order) && opened.order.includes('dc'),
          "the card names Routed's relative tiers": opened.relativeHint,
          'the card opens on the tier side, its select drawn':
            opened.source === 'tier' && opened.tierSelect && opened.stepper === null,
          'opening the card writes nothing, so Save stays off':
            unchanged.json === before.json && again.source === 'tier' && again.saveOff,
          "Override seeds the tier's DC":
            override.source === 'override' && override.stepper === HARD.dc,
          'Save stores the own DC and keeps the tier':
            saved.dcOverride === HARD.dc && saved.checkTierId === HARD.id,
          'the saved card reads Override and its DC':
            reread.source === 'override' && reread.stepper === HARD.dc,
        },
        "the Task DC card's Difficulty source"
      );
      return shown(c, note);
    });
  },
};

export const TASK_DC_ROWS = Object.freeze([taskDcRow]);
