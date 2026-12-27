/**
 * GA117: the task editor's try-out roll on a Routed task, on real Foundry with dnd5e and its own
 * dice. Wildwood stores Routed; on Fronds' Results tab the GM previews as a character whose Nature
 * modifier the row makes +3, and presses Roll. The rail's total is the dice plus that modifier, its Outcome
 * row names the tier the stored check's bands give for that total, and its Awards row the set that
 * tier is assigned to, or nothing for the failing tier. The roll changed no actor, run, chat
 * message, stamina or setting. A rename of the set, not saved, drops the held roll. Then Fronds'
 * Success set is stored paying gold with the system's currency switched off: a player's start
 * would refuse it, so the rail reads Refused in the engine's words, never Granted. The row closes
 * the manager without saving, then puts the stored task, currency switch, mode and
 * the character's Intelligence back.
 */

import { M, restoring, seeded, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM, restoreGatheringMode } from './gatheringSeed.mjs';
import { MANAGER } from './nav.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const TASK_ID = 'parity-gather-frond';
const RAIL = `${M} [data-gathering-task-results-rail="routed"]`;
const RESULT = `${RAIL} [data-gathering-task-try-result]`;
const SUCCESS_SET = 'parity-frond-success';
const SET_NAME = `${M} [data-recipe-result-set-id="${SUCCESS_SET}"] [data-recipe-result-set-field="name"]`;

/**
 * In-page (GM): store `intelligence` as `actorId`'s Intelligence score, the ability its Nature
 * skill rolls, handing back the character, its Nature total now, and the score stored before.
 */
export async function storeIntelligence({ actorId, intelligence }) {
  const actor = game.actors.get(actorId);
  const before = actor.toObject().system.abilities.int.value;
  await actor.update({ 'system.abilities.int.value': intelligence });
  return { id: actor.id, before, modifier: Number(actor.system.skills.nat.total) || 0 };
}

/** In-page: record every Roll Foundry evaluates from now on, its dice and total, unchanged. */
export function watchRolls() {
  const proto = foundry.dice.Roll.prototype;
  if (proto.__ga117Evaluate) return;
  const original = proto.evaluate;
  const rolls = [];
  proto.__ga117Rolls = rolls;
  proto.__ga117Evaluate = original;
  proto.evaluate = async function evaluate(...args) {
    const roll = await original.apply(this, args);
    rolls.push({
      formula: roll.formula,
      total: roll.total,
      dice: roll.dice.reduce((sum, die) => sum + Number(die.total ?? 0), 0),
    });
    return roll;
  };
}

/** In-page: stop recording and hand back what was rolled. */
export function unwatchRolls() {
  const proto = foundry.dice.Roll.prototype;
  if (proto.__ga117Evaluate) proto.evaluate = proto.__ga117Evaluate;
  delete proto.__ga117Evaluate;
  const rolls = proto.__ga117Rolls ?? [];
  delete proto.__ga117Rolls;
  return rolls;
}

/** In-page: every actor, chat message and Fabricate world setting, as JSON. */
export function worldSnapshot() {
  const settings = game.settings.storage
    .get('world')
    .contents.filter((setting) => setting.key.startsWith('fabricate.'))
    .map((setting) => [setting.key, setting.value])
    .sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify({
    actors: game.actors.contents.map((actor) => actor.toObject()),
    messages: game.messages.contents.map((message) => message.id),
    settings,
  });
}

/** In-page: the tier the stored Routed check's bands give `total`, by name, and its success. */
export function tierFor({ systemId, total }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const check = csm.getSystem(systemId).gatheringCraftingCheck.routed;
  const dc = Number(check.dc);
  const reached = [...check.relativeOutcomes]
    .sort((a, b) => b.dc - a.dc)
    .find((tier) => total >= dc + tier.dc);
  return reached ? { name: reached.name, success: reached.success === true } : null;
}

/**
 * In-page (GM): store `systemId`'s currency switched off and `taskId`'s `setId` paying 25 gold,
 * handing back what was stored before.
 */
export async function storeUnpayableGold({ systemId, taskId, setId }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const requirements = foundry.utils.deepClone(csm.getSystem(systemId).requirements ?? {});
  await csm.updateSystem(systemId, {
    requirements: { ...requirements, currency: { enabled: false } },
  });
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const task = config.systems[systemId].tasks.find((entry) => entry.id === taskId);
  const resultGroups = foundry.utils.deepClone(task.resultGroups);
  const gold = { id: `${setId}-gold`, kind: 'currency', unit: 'gp', quantity: 25 };
  task.resultGroups = task.resultGroups.map((group) =>
    group.id === setId ? { ...group, results: [...(group.results ?? []), gold] } : group
  );
  await game.settings.set('fabricate', 'gatheringConfig', config);
  return { requirements, resultGroups };
}

/** In-page (GM): put back what {@link storeUnpayableGold} handed back. */
export async function restoreUnpayableGold({ systemId, taskId, saved }) {
  if (!saved) return;
  const csm = game.fabricate.getCraftingSystemManager();
  await csm.updateSystem(systemId, { requirements: saved.requirements });
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const task = config.systems[systemId].tasks.find((entry) => entry.id === taskId);
  task.resultGroups = saved.resultGroups;
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/** In-page: close the application whose element is `#id` without its unsaved-draft prompt. */
export async function closeForced({ id }) {
  const app = [...foundry.applications.instances.values()].find(
    (entry) => entry.element?.id === id
  );
  await app?.close({ force: true });
}

/** In-page: the rail's readout. */
function readout({ rail }) {
  const text = (selector) =>
    document.querySelector(`${rail} ${selector}`)?.textContent.trim().replaceAll(/\s+/g, ' ') ??
    null;
  const fact = (id) =>
    document.querySelector(`${rail} [data-gathering-task-try-fact="${CSS.escape(id)}"]`) ?? null;
  return {
    refusal: text('[data-gathering-task-try-refusal]'),
    total: Number(text('[data-gathering-task-try-total]')),
    chip:
      document.querySelector(`${rail} [data-gathering-task-try-chip]`)?.dataset
        .gatheringTaskTryChip ?? null,
    outcome: fact('outcome')?.textContent.trim().replaceAll(/\s+/g, ' ') ?? '',
    awards: fact('awards')?.textContent.trim().replaceAll(/\s+/g, ' ') ?? '',
    awardsDanger: fact('awards')?.classList.contains('is-danger') ?? null,
  };
}

const routedTryRollRow = {
  id: 'GA117',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const actorId = c.ids.actorId;
    let saved = null;
    let character = null;
    const after = async () => {
      // An open manager keeps the draft it read: closed first, then the stored state is put back.
      await c.gm.evaluate(closeForced, { id: MANAGER.slice(1) });
      await c.gm.evaluate(unwatchRolls);
      if (character) {
        await c.gm.evaluate(storeIntelligence, { actorId, intelligence: character.before });
      }
      await c.gm.evaluate(restoreUnpayableGold, { systemId, taskId: TASK_ID, saved });
      await restoreGatheringMode(c.gm, { systemId, mode: 'd100' });
    };
    // Fronds' Results rail, previewed as the character.
    const openRail = async () => {
      await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, TASK_ID);
      await c.gm.locator(`${M} [data-gathering-task-tab="results"]`).first().click();
      await expectState(c.gm, `${RAIL} [data-gathering-task-try-roll]`, 'the Results rail');
      await c.gm.locator(`${RAIL} [data-gathering-task-try-actor]`).first().click();
      await c.gm
        .locator(`[data-popover-option="${character.id}"]`)
        .first()
        .click({ timeout: 10_000 });
    };
    return restoring(c, after, async () => {
      await restoreGatheringMode(c.gm, { systemId, mode: 'routed' });
      character = await c.gm.evaluate(storeIntelligence, { actorId, intelligence: 16 });
      await c.gm.evaluate(closeForced, { id: MANAGER.slice(1) });
      await openRail();
      const before = await c.gm.evaluate(worldSnapshot);
      await c.gm.evaluate(watchRolls);
      await c.gm.locator(`${RAIL} [data-gathering-task-try-roll]`).first().click();
      await expectState(c.gm, RESULT, 'the rolled total');
      const rolls = await c.gm.evaluate(unwatchRolls);
      const shown = await c.gm.evaluate(readout, { rail: RAIL });
      const unchanged = (await c.gm.evaluate(worldSnapshot)) === before;
      const tier = await c.gm.evaluate(tierFor, { systemId, total: shown.total });
      // The check's own roll is the last Foundry evaluated before the total was drawn.
      const roll = rolls.at(-1);
      // Renamed and not saved: the draft moved, so the roll it was made for is dropped.
      await c.gm.locator(SET_NAME).first().fill('Success, renamed');
      await c.gm.locator(SET_NAME).first().press('Tab');
      const dropped = await c.gm
        .locator(RESULT)
        .first()
        .waitFor({ state: 'detached', timeout: 10_000 })
        .then(() => true)
        .catch(() => false);
      // Paying gold the world cannot credit: a player's start refuses it before anything is spent.
      await c.gm.evaluate(closeForced, { id: MANAGER.slice(1) });
      saved = await c.gm.evaluate(storeUnpayableGold, {
        systemId,
        taskId: TASK_ID,
        setId: SUCCESS_SET,
      });
      await openRail();
      const unpaid = await c.gm.evaluate(worldSnapshot);
      await c.gm.locator(`${RAIL} [data-gathering-task-try-roll]`).first().click();
      await expectState(c.gm, `${RAIL} [data-gathering-task-try-refusal]`, 'the refused draft');
      const refused = await c.gm.evaluate(readout, { rail: RAIL });
      const refusedUnchanged = (await c.gm.evaluate(worldSnapshot)) === unpaid;
      const note = expectFacts(
        { character, rolls, shown, tier, unchanged, dropped, refused, refusedUnchanged },
        {
          "the character's Nature modifier is not 0": character.modifier !== 0,
          'Foundry rolled the check': rolls.length > 0,
          'the total is the dice plus the modifier':
            roll !== undefined &&
            shown.total === roll.total &&
            shown.total === roll.dice + character.modifier,
          "the Outcome row names the tier the check's bands give":
            tier !== null && shown.outcome.includes(tier.name),
          'the Awards row names the set that tier awards': tier?.success
            ? shown.chip === 'granted' && shown.awards.includes('Success')
            : shown.chip === 'failed' && !shown.awards.includes('Success'),
          'the roll changed no actor, run, message, stamina or setting': unchanged,
          'an unsaved change to the draft drops the held roll': dropped,
          'a draft paying gold while currency is off reads Refused, never Granted':
            Boolean(refused.refusal) && refused.chip === null && refusedUnchanged,
        },
        "a Routed task's try-out roll"
      );
      await c.gm.evaluate(closeForced, { id: MANAGER.slice(1) });
      return { page: c.gm, root: '#sidebar', size: null, note };
    });
  },
};

export const ROUTED_TRY_ROLL_ROWS = Object.freeze([routedTryRollRow]);
