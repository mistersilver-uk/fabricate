/**
 * GA124: a d100 task's failed-attempt card on the Failure rail, for a GM on real Foundry. Wildwood
 * stores d100 under a natural 1 with results on failure set explicitly, since an upgraded world is
 * seeded with `never`, and Scrape Ridge Moss keeps a one-result Failure set, a Pack tied to failing
 * as `forced` and a Squall tied as a 25 chance. The card's items match the stored Failure set by
 * name and quantity; the Pack is named, and the Squall is not, only counted. With results on
 * failure off, the card reads "Awards nothing." while the stored set still holds its result.
 * The row closes the manager, then puts back all it changed.
 */

import { storeD100FailureSet } from './d100FailureAwardRow.mjs';
import { captureFailureCosts, restoreFailureCosts } from './failureCostRow.mjs';
import { M, restoring, seeded, shown, TASK_EDITOR, taskEditor } from './gatheringNav.mjs';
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
const TAB = (tab) => `${TASK_EDITOR} [data-gathering-task-tab="${tab}"]`;

/** In-page (GM): add `events` to the slice and tie the first to `taskId`'s failure as forced and
 * the second as a 25 chance. */
export async function tieFailureEvents({ systemId, taskId, events }) {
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
  return {
    found: root !== null,
    whole: text(root),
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
      await c.gm.evaluate(tieFailureEvents, { systemId, taskId: TASK, events: [PACK, SQUALL] });
      const stored = await c.gm.evaluate(storedFailureItems, set);
      const on = await readCard(c, systemId);
      await c.gm.evaluate(storeFailurePolicy, { systemId, policy: 'never' });
      const off = await readCard(c, systemId);
      const storedOff = await c.gm.evaluate(storedFailureItems, set);
      const note = expectFacts(
        { stored, on: { ...on, whole: undefined }, off: { ...off, whole: undefined }, storedOff },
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
        },
        "a d100 task's failed-attempt card"
      );
      return shown(c, note);
    });
  },
};

export const D100_FAILED_CARD_ROWS = Object.freeze([d100FailedCardRow]);
