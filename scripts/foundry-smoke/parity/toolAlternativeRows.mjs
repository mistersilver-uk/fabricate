/**
 * Dig Bitterroot's any-one-of Tool group. GA94: the GM adds a Lens to the task's Required tools,
 * makes it a group with `or…` and a Trowel, and saves; after a reload the setting holds the one
 * group and the card draws it. GA97: on the player page, with only the Trowel held, the hint says
 * the Trowel is used, a start through the authority socket is accepted and, read after a GM reload,
 * the Trowel's item is worn; with both held and both certain to break, the hint names the Lens, the
 * Lens breaks and the Trowel is untouched. Each row puts back the setting, the actor and the
 * library it changed, after it is recorded.
 */

import { parityId } from './determinism.mjs';
import { captureFailureCosts, restoreFailureCosts } from './failureCostRow.mjs';
import { M, OVERVIEW, restoring, seeded, shown, SPEC, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { createParityItems } from './gatheringWrites.mjs';
import { closeApplication, PLAYER_APP, PLAYER_SIZE } from './nav.mjs';
import { reopenOnPlace, ROW } from './playerModeFactRows.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const TASK = 'parity-gather-root';
const LENS = 'parity-tool-lens';
const TROWEL = 'parity-tool-trowel';
const ITEMS = Object.freeze([
  {
    _id: parityId('item', 'gathering:lens'),
    name: 'Parity Lens',
    img: 'icons/tools/scribal/lens-blue.webp',
  },
  {
    _id: parityId('item', 'gathering:trowel'),
    name: 'Parity Trowel',
    img: 'icons/tools/hand/shovel-spade-steel-grey.webp',
  },
]);
const WEAR = Object.freeze({
  breakage: { mode: 'limitedUses', maxUses: 5 },
  onBreak: { mode: 'flagBroken' },
});
const CERTAIN = Object.freeze({
  breakage: { mode: 'breakageChance', breakageChance: 100 },
  onBreak: { mode: 'flagBroken' },
});
const CARD = `${OVERVIEW} [data-gathering-task-required-tools]`;
const SAVE_TASK = `${M} [data-gathering-task-back] ~ button:has(.fa-save)`;
const DETAIL = `${PLAYER_APP} [data-gathering-task-detail][data-detail-task-id="${TASK}"]`;
const GROUP_TOOL = `${DETAIL} [data-gathering-tool][data-tool-any-of]`;

/** In-page: register the Lens and the Trowel on the system over their world Items, with `rules`. */
export async function storeTools({ systemId, items, ids, rules }) {
  const csm = game.fabricate.getCraftingSystemManager();
  for (const [index, id] of ids.entries()) {
    const item = game.items.get(items[index]._id);
    await csm.upsertTool(systemId, { id, label: item.name, ...rules }, { itemUuid: item.uuid });
  }
}

/** In-page: the tools put back: the task names none, and the library and the world drop the two. */
export async function removeTools({ systemId, ids, madeItemIds }) {
  const csm = game.fabricate.getCraftingSystemManager();
  for (const id of ids) {
    if (csm.getSystem(systemId)?.tools?.some((tool) => tool.id === id)) {
      await csm.deleteTool(systemId, id);
    }
  }
  // A system's Tool is also a world catalogue record, which deleting it there leaves behind.
  const scope = foundry.utils.deepClone(game.settings.get('fabricate', 'toolScope'));
  scope.entities = scope.entities.filter((entry) => !ids.includes(entry.id));
  for (const id of ids) delete scope.defaults[id];
  scope.membership = Object.fromEntries(
    Object.entries(scope.membership).filter(([, record]) => !ids.includes(record.entityId))
  );
  await game.settings.set('fabricate', 'toolScope', scope);
  if (madeItemIds.length > 0) await Item.deleteDocuments(madeItemIds);
}

/** In-page: the task's stored `toolIds` and `toolAlternatives`, as JSON, once they hold a group. */
export function awaitStoredTools({ systemId, taskId }) {
  const read = () => {
    const tasks = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.tasks;
    const task = (tasks ?? []).find((entry) => entry.id === taskId) ?? {};
    return {
      toolIds: task.toolIds ?? [],
      groups: (task.toolAlternatives ?? []).map((g) => g.toolIds),
    };
  };
  return new Promise((resolve) => {
    const started = Date.now();
    const poll = () => {
      if (read().groups.length > 0 || Date.now() - started > 10_000) return resolve(read());
      setTimeout(poll, 100);
    };
    poll();
  });
}

/** In-page: the card's requirement boxes, as `[groupId, anyOneOf, [names]]`; a row that
 * holds none of `names` gives its text. */
export function cardGroups({ card, names }) {
  return [...document.querySelectorAll(`${card} [data-recipe-group-id]`)].map((box) => [
    box.dataset.recipeGroupId,
    box.querySelector('[data-recipe-any-one-of]') !== null,
    [...box.querySelectorAll('[data-recipe-option]')].map((row) => {
      const text = row.textContent.trim();
      return names.find((name) => text.includes(name)) ?? text;
    }),
  ]);
}

/** In-page: write the task's group, the Lens first, and give the actor a copy of each of `held`. */
export async function storeGroupAndStock({ systemId, taskId, actorId, ids, held }) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId
      ? { ...task, toolIds: [], toolAlternatives: [{ id: 'parity-lens-or-trowel', toolIds: ids }] }
      : task
  );
  await game.settings.set('fabricate', 'gatheringConfig', config);
  const actor = game.actors.get(actorId);
  const made = [];
  // One write each: Foundry may answer the items of one write in another order.
  for (const itemId of held) {
    const [item] = await actor.createEmbeddedDocuments('Item', [game.items.get(itemId).toObject()]);
    made.push(item.id);
  }
  return made;
}

/** In-page: the actor's copies `itemIds` deleted. */
export async function dropHeld({ actorId, itemIds }) {
  const actor = game.actors.get(actorId);
  const held = itemIds.filter((id) => actor?.items.get(id));
  if (held.length > 0) await actor.deleteEmbeddedDocuments('Item', held);
}

/** In-page: each held copy's wear and broken flag, keyed by `names`, as a broken copy is renamed. */
export function heldToolFacts({ actorId, itemIds, names }) {
  const actor = game.actors.get(actorId);
  return Object.fromEntries(
    itemIds.map((id, index) => {
      const item = actor.items.get(id);
      const usage = item?.getFlag('fabricate', 'fabricate.toolUsage') ?? null;
      const broken = item?.getFlag('fabricate', 'fabricate.toolBroken') === true;
      return [names[index], { used: Number(usage?.timesUsed ?? 0), broken }];
    })
  );
}

/** In-page (player): a start of `taskId` through the public API, as `accepted` or its refusal code. */
export async function playerStart({ environmentId, taskId }) {
  const result = await game.fabricate.startGatheringAttempt({ environmentId, taskId });
  if (result?.accepted === true) return 'accepted';
  return result?.blockedReasons?.[0]?.code ?? result?.code ?? 'unknown';
}

/** In-page: the group's entry in the open task detail, as its state, its hint line alone, and the
 * hint the world's own template draws for `name`. */
export function groupEntryFacts({ selector, name }) {
  const entry = document.querySelector(selector);
  const hint = entry?.querySelector('.fabricate-list-row-meta')?.textContent.trim() ?? null;
  const key = 'FABRICATE.App.Gathering.Detail.AnyOfToolHint.present';
  return entry
    ? { state: entry.dataset.toolState, hint, expected: game.i18n.format(key, { name }) }
    : null;
}

const editorGroupRow = {
  id: 'GA94',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const where = { systemId, actorId: c.ids.actorId, taskId: TASK };
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    let madeItemIds = [];
    const after = async () => {
      const failed = await c.gm.evaluate(restoreFailureCosts, { ...where, prior });
      await c.gm.evaluate(removeTools, { systemId, ids: [LENS, TROWEL], madeItemIds });
      if (failed.length > 0) throw new Error(`GA94 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      madeItemIds = await c.gm.evaluate(createParityItems, { items: ITEMS });
      await c.gm.evaluate(storeTools, { systemId, items: ITEMS, ids: [LENS, TROWEL], rules: WEAR });
      const system = { id: systemId, name: GATHERING_SYSTEM };
      await taskEditor(c, system, TASK);
      await expectState(c.gm, CARD, 'the Required tools card');
      const choose = async (trigger, id, name) => {
        await c.gm.locator(trigger).first().click();
        await c.gm.locator(`${CARD} [data-recipe-option-search]`).last().fill(name);
        await c.gm.locator(`[data-recipe-option-suggestion="${id}"]`).first().click();
      };
      await choose(`${CARD} [data-recipe-add="tool"]`, LENS, ITEMS[0].name);
      const single = `${CARD} [data-recipe-group-id="single:${LENS}"]`;
      await expectState(c.gm, single, 'the Lens as a single requirement');
      await choose(`${single} .manager-recipe-or-trigger`, TROWEL, ITEMS[1].name);
      await c.gm.locator(SAVE_TASK).first().click();
      await c.gm.evaluate(awaitStoredTools, { systemId, taskId: TASK });
      // What a fresh client reads from the stored setting, not the page's memory.
      await c.reloadGm();
      const stored = await c.gm.evaluate(awaitStoredTools, { systemId, taskId: TASK });
      await taskEditor(c, system, TASK);
      await expectState(c.gm, `${CARD} [data-recipe-any-one-of]`, 'the reloaded group');
      const reloaded = await c.gm.evaluate(cardGroups, {
        card: CARD,
        names: ITEMS.map((item) => item.name),
      });
      const note = expectFacts(
        { stored, reloaded },
        {
          'Save stores no single Tool and the one group, the Lens first':
            stored.toolIds.length === 0 &&
            JSON.stringify(stored.groups) === JSON.stringify([[LENS, TROWEL]]),
          'after a reload the card draws one any-one-of box holding both':
            reloaded.length === 1 &&
            reloaded[0][1] === true &&
            JSON.stringify(reloaded[0][2]) === JSON.stringify(ITEMS.map((item) => item.name)),
        },
        "the Required tools card's any-one-of group"
      );
      await c.gm.locator(CARD).first().scrollIntoViewIfNeeded();
      return shown(c, note);
    });
  },
};

/** Store the group, stock `held`, open the detail on the player page and start once; the held
 * copies are read back after a GM reload, so the facts are what the world stored. */
async function attemptHolding(c, systemId, held, usedName) {
  const itemIds = await c.gm.evaluate(storeGroupAndStock, {
    systemId,
    taskId: TASK,
    actorId: c.ids.actorId,
    ids: [LENS, TROWEL],
    held,
  });
  await reopenOnPlace(c);
  await c.player
    .locator(`${ROW(TASK)} .gathering-task-summary`)
    .first()
    .click();
  await expectState(c.player, GROUP_TOOL, "the group's entry");
  const entry = await c.player.evaluate(groupEntryFacts, { selector: GROUP_TOOL, name: usedName });
  const start = await c.player.evaluate(playerStart, {
    environmentId: SPEC.environmentId,
    taskId: TASK,
  });
  await c.reloadGm();
  const facts = await c.gm.evaluate(heldToolFacts, {
    actorId: c.ids.actorId,
    itemIds,
    names: held.map((id) => ITEMS.find((item) => item._id === id).name),
  });
  await c.gm.evaluate(dropHeld, { actorId: c.ids.actorId, itemIds });
  return { entry, start, facts };
}

const playerSecondAlternativeRow = {
  id: 'GA97',
  app: 'player',
  async drive(c) {
    const { systemId } = await seeded(c);
    const where = { systemId, actorId: c.ids.actorId, taskId: TASK };
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    let madeItemIds = [];
    let frameIds = [];
    const after = async () => {
      // The world is put back even when the player page cannot close its app.
      const closed = await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) }).then(
        () => null,
        (error) => `player app: ${error?.message ?? error}`
      );
      const failed = await c.gm.evaluate(restoreFailureCosts, { ...where, prior });
      await c.gm.evaluate(dropHeld, { actorId: c.ids.actorId, itemIds: frameIds });
      await c.gm.evaluate(removeTools, { systemId, ids: [LENS, TROWEL], madeItemIds });
      if (closed) failed.push(closed);
      if (failed.length > 0) throw new Error(`GA97 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      madeItemIds = await c.gm.evaluate(createParityItems, { items: ITEMS });
      const [lens, trowel] = ITEMS.map((item) => item._id);
      const ids = [LENS, TROWEL];
      await c.gm.evaluate(storeTools, { systemId, items: ITEMS, ids, rules: WEAR });
      const [lensName, trowelName] = ITEMS.map((item) => item.name);
      const second = await attemptHolding(c, systemId, [trowel], trowelName);
      await c.gm.evaluate(storeTools, { systemId, items: ITEMS, ids, rules: CERTAIN });
      const both = await attemptHolding(c, systemId, [lens, trowel], lensName);
      // The frame: the detail with the Trowel alone held again, left open.
      await c.gm.evaluate(storeTools, { systemId, items: ITEMS, ids, rules: WEAR });
      frameIds = await c.gm.evaluate(storeGroupAndStock, { ...where, ids, held: [trowel] });
      await reopenOnPlace(c);
      await c.player
        .locator(`${ROW(TASK)} .gathering-task-summary`)
        .first()
        .click();
      await expectState(c.player, GROUP_TOOL, "the group's entry");
      const note = expectFacts(
        { second, both, frameIds },
        {
          "with the Trowel alone held the entry is present and its hint reads You'll use the Trowel":
            second.entry?.state === 'present' && second.entry.hint === second.entry.expected,
          'and a start from the player page is accepted': second.start === 'accepted',
          "and the Trowel's item is worn once": second.facts[trowelName]?.used === 1,
          "with both held the hint reads You'll use the Lens":
            both.entry?.hint === both.entry?.expected,
          'with both held and both certain to break, the start is accepted':
            both.start === 'accepted',
          'the Lens, authored first, breaks': both.facts[lensName]?.broken === true,
          'the Trowel is untouched':
            both.facts[trowelName]?.broken === false && both.facts[trowelName]?.used === 0,
        },
        'a group met by its second alternative, and the first one used when both are held'
      );
      return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
    });
  },
};

export const TOOL_ALTERNATIVE_EDITOR_ROWS = Object.freeze([editorGroupRow]);
export const TOOL_ALTERNATIVE_PLAYER_ROWS = Object.freeze([playerSecondAlternativeRow]);
