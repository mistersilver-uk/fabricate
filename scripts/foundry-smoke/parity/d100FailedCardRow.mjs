/**
 * GA124: a d100 task's failed-attempt card on the Failure rail, for a GM on real Foundry. Wildwood
 * stores d100 under a natural 1 with results on failure set explicitly, since an upgraded world is
 * seeded with `never`, and Scrape Ridge Moss keeps a one-result Failure set, a Pack tied to failing
 * as `forced` and a Squall tied as a 25 chance. The card's items match the stored Failure set by
 * name and quantity; the Pack is named, and the Squall is not, only counted. With results on
 * failure off, the card reads "Awards nothing." while the stored set still holds its result.
 * Then the row stores half stamina and no node spent, a 4 stamina cost, and a 3-node pool taken on
 * start, reads the card's stamina and node chips and its note, and fails one real attempt with
 * every die on its lowest face: the stamina chip is the pool's real fall, the node chip says kept
 * and the node count is as it was, the chance line is the stored words, and no failing trigger's
 * label is in the card. The row closes the manager, then puts back all it changed.
 */

import { storeD100FailureSet } from './d100FailureAwardRow.mjs';
import { captureFailureCosts, failOnce, restoreFailureCosts } from './failureCostRow.mjs';
import { M, restoring, seeded, shown, SPEC, TASK_EDITOR, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { closeApplication, MANAGER } from './nav.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const TASK = 'parity-gather-moss';
const SOURCE = 'parity-gather-frond';
const FAILURE_SET = 'parity-moss-failure-ga124';
const PACK = Object.freeze({ id: 'parity-event-ga124-pack', name: 'Ridge Wolf Pack', dropRate: 0 });
const SQUALL = Object.freeze({
  id: 'parity-event-ga124-squall',
  name: 'Ridge Squall',
  dropRate: 30,
});
const RAIL = `${M} [data-gathering-task-results-rail="d100"]`;
const CARD = `${RAIL} [data-gathering-task-failed-card]`;
const COST = 4;
const POOL = 10;
const NODES = 3;
const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.';
const TAB = (tab) => `${TASK_EDITOR} [data-gathering-task-tab="${tab}"]`;

/** In-page (GM): add `events` to the slice and tie the first to `taskId`'s failure as forced and
 * the second as a 25 chance. */
export async function tieCardEvents({ systemId, taskId, events }) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  const entries = events.map((event) => ({
    ...event,
    description: `${event.name}.`,
    enabled: true,
    craftingSystemId: systemId,
  }));
  slice.events = [...(slice.events ?? []), ...entries];
  const [forced, chance] = events;
  const ties = [
    { id: `ga124-${forced.id}`, eventId: forced.id, mode: 'forced' },
    { id: `ga124-${chance.id}`, eventId: chance.id, mode: 'chance', value: 25 },
  ];
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId ? { ...task, failureEvents: ties } : task
  );
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/** In-page (GM): store results on failure as `policy`, the rest of the check kept. */
export async function storeFailurePolicy({ systemId, policy }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const check = foundry.utils.deepClone(csm.getSystem(systemId).gatheringCraftingCheck);
  await csm.updateSystem(systemId, {
    gatheringCraftingCheck: { ...check, failureResultPolicy: policy },
  });
}

/** In-page (GM): half stamina and no node spent on a failure, the stamina and node economies on,
 * and `taskId` costing `cost` from a pool of `nodes` taken on start, the d100 check kept. */
export async function storeCardCosts({ systemId, taskId, cost, pool, nodes }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const check = foundry.utils.deepClone(csm.getSystem(systemId).gatheringCraftingCheck);
  await csm.updateSystem(systemId, {
    gatheringCraftingCheck: { ...check, failureStamina: 'half', failureDepletesNode: false },
  });
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  slice.economy = {
    stamina: { enabled: true, max: String(pool), start: String(pool) },
    nodes: { enabled: true },
  };
  const node = {
    enabled: true,
    max: nodes,
    depletionTiming: 'onStart',
    respawn: { policy: 'manual' },
  };
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId ? { ...task, staminaCost: cost, nodes: node } : task
  );
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/** In-page: every Foundry die on its lowest face, `ceil((1 - u) * faces)` at 0.999, or put back. */
export function pinLowestFaces({ pinned }) {
  CONFIG.Dice.parityOriginal ??= CONFIG.Dice.randomUniform;
  CONFIG.Dice.randomUniform = pinned ? () => 0.999 : CONFIG.Dice.parityOriginal;
}

/** In-page: the stored words under `key` the card's chips, note and chance line should read. */
function cardWords({ key, systemId, net, charged }) {
  const check = game.fabricate
    .getCraftingSystemManager()
    .getSystem(systemId).gatheringCraftingCheck;
  const triggers = check?.d100?.checkBreakage?.triggers ?? [];
  return {
    stamina: game.i18n.format(`${key}Stamina`, { spent: net }),
    node: game.i18n.localize(`${key}NodeKept`),
    half: game.i18n.format(`${key}NoteStaminaHalf`, { charged, back: charged - net }),
    kept: game.i18n.localize(`${key}NoteNodeKept`),
    chanceOne: game.i18n.localize(`${key}ChanceOne`),
    triggerLabels: triggers.map((trigger) => trigger?.label).filter(Boolean),
  };
}

/** In-page: the stored Failure set's results, as `name ×quantity` by the system's components. */
export function storedFailureItems({ systemId, taskId, setId }) {
  const system = game.fabricate.getCraftingSystemManager().getSystem(systemId);
  const slice = game.settings.get('fabricate', 'gatheringConfig').systems[systemId];
  const task = slice.tasks.find((entry) => entry.id === taskId);
  const set = (task?.resultGroups ?? []).find((group) => group.id === setId);
  return (set?.results ?? []).map((result) => {
    const component = system.components.find((entry) => entry.id === result.componentId);
    return `${component?.name ?? ''} ×${result.quantity}`;
  });
}

/** In-page: the card's facts. */
function cardFacts({ card }) {
  const text = (node) => (node?.textContent ?? '').replaceAll(/\s+/g, ' ').trim();
  const root = document.querySelector(card);
  const yields = root?.querySelector('[data-gathering-task-failed-yields]');
  const chip = (id) =>
    text(root?.querySelector(`[data-gathering-task-failed-chip="${CSS.escape(id)}"]`));
  return {
    found: root !== null,
    whole: text(root),
    stamina: chip('stamina'),
    node: chip('node'),
    note: text(root?.querySelector('[data-gathering-task-failed-note]')),
    chance: text(root?.querySelector('[data-gathering-task-failed-chance]')),
    items: [...(yields?.querySelectorAll('[data-outcome-yield]') ?? [])].map((chip) =>
      [
        chip.querySelector('.fab-outcome-yield-name'),
        chip.querySelector('.fab-outcome-yield-quantity'),
      ]
        .map(text)
        .join(' ')
    ),
    empty: text(yields?.querySelector('[data-outcome-empty]')),
    named: [...(root?.querySelectorAll('[data-gathering-task-failed-event]') ?? [])].map(
      (event) => event.dataset.gatheringTaskFailedEvent
    ),
    counted: root?.querySelector('[data-gathering-task-failed-chance]') !== null,
    emptyWords: game.i18n.localize('FABRICATE.App.Gathering.Detail.OutcomeEmpty'),
  };
}

/** Open Scrape Ridge Moss's Failure tab afresh and read its card. */
async function readCard(c, systemId) {
  await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) }).catch(() => {});
  await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, TASK);
  await c.gm.locator(TAB('failure')).first().click();
  await expectState(c.gm, CARD, 'the failed-attempt card');
  return c.gm.evaluate(cardFacts, { card: CARD });
}

const d100FailedCardRow = {
  id: 'GA124',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const where = { systemId, actorId: c.ids.actorId, taskId: TASK };
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    const after = async () => {
      // An open manager keeps the task and check it read, and would save them over those put back.
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) }).catch(() => {});
      const failed = await c.gm.evaluate(restoreFailureCosts, { ...where, prior });
      if (failed.length > 0) throw new Error(`GA124 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      const set = { systemId, taskId: TASK, sourceId: SOURCE, setId: FAILURE_SET };
      await c.gm.evaluate(storeD100FailureSet, { ...set, policy: 'perRecord' });
      await c.gm.evaluate(tieCardEvents, { systemId, taskId: TASK, events: [PACK, SQUALL] });
      const stored = await c.gm.evaluate(storedFailureItems, set);
      const on = await readCard(c, systemId);
      await c.gm.evaluate(storeFailurePolicy, { systemId, policy: 'never' });
      const off = await readCard(c, systemId);
      const storedOff = await c.gm.evaluate(storedFailureItems, set);
      const costs = { ...where, cost: COST, pool: POOL, nodes: NODES };
      await c.gm.evaluate(storeCardCosts, costs);
      const priced = await readCard(c, systemId);
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) }).catch(() => {});
      await c.gm.evaluate(pinLowestFaces, { pinned: true });
      let failed;
      try {
        failed = await c.gm.evaluate(failOnce, {
          ...where,
          environmentId: SPEC.environmentId,
          nodes: NODES,
        });
      } finally {
        await c.gm.evaluate(pinLowestFaces, { pinned: false });
      }
      // A pool nothing has charged yet stores no value, and starts full.
      const net = (failed.before.pool ?? POOL) - failed.after.pool;
      const words = await c.gm.evaluate(cardWords, {
        key: KEY,
        systemId,
        net,
        charged: COST,
      });
      const note = expectFacts(
        {
          stored,
          on: { ...on, whole: undefined },
          off: { ...off, whole: undefined },
          storedOff,
          priced: { ...priced, whole: undefined },
          failed,
          words,
        },
        {
          'the card is drawn on the Failure rail': on.found && off.found,
          "with results on failure on, its items are the stored set's, by name and quantity":
            stored.length === 1 && JSON.stringify(on.items) === JSON.stringify(stored),
          'the forced event is named':
            JSON.stringify(on.named) === JSON.stringify([`ga124-${PACK.id}`]) &&
            on.whole.includes(PACK.name),
          'the chance event is only counted, never named':
            on.counted && !on.whole.includes(SQUALL.name),
          'with results on failure off, it awards nothing':
            off.items.length === 0 && off.empty === off.emptyWords,
          'while the stored set still holds its result': storedOff.length === 1,
          'the chance line is the stored words': on.chance === words.chanceOne,
          'a real attempt on a natural 1 fails': failed.accepted && failed.status === 'failed',
          "the stamina chip is the pool's real fall, the half of the cost kept":
            net === Math.ceil(COST / 2) && priced.stamina === words.stamina,
          'the note says the half refund of the whole cost': priced.note.includes(words.half),
          'the pool is taken on start, and the node chip and note say kept, as the count is':
            priced.node === words.node &&
            priced.note.includes(words.kept) &&
            failed.after.node === failed.before.node,
          "no failing trigger's label is in the card": words.triggerLabels.every(
            (label) => !on.whole.includes(label) && !priced.whole.includes(label)
          ),
        },
        "a d100 task's failed-attempt card"
      );
      // The attempt ran with the manager closed; the frame shows the priced card again.
      await readCard(c, systemId);
      return shown(c, note);
    });
  },
};

export const D100_FAILED_CARD_ROWS = Object.freeze([d100FailedCardRow]);
