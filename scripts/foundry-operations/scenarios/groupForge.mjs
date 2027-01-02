/**
 * What the group check scenarios share: a forge whose check always passes, the two Players'
 * characters, and their calls and reads.
 */

import { step } from './steps.mjs';

export const ORE = 7;
export const ORE_PER_BLADE = 2;

/** Seed, on A1, a system whose check always passes, its recipe, and a party the Players own. */
export function seedForge(page, { playerP, playerQ }) {
  return page.evaluate(
    async ({ ore, perBlade, ownerP, ownerQ }) => {
      const [oreItem, bladeItem] = await globalThis.Item.createDocuments([
        { name: 'Group check ore', type: 'loot' },
        { name: 'Group check blade', type: 'loot' },
      ]);
      const csm = game.fabricate.getCraftingSystemManager();
      const system = await csm.createSystem({ name: 'Group check forge' });
      const oreComponent = (await csm.addItemFromUuid(system.id, oreItem.uuid)).item;
      const bladeComponent = (await csm.addItemFromUuid(system.id, bladeItem.uuid)).item;
      await csm.updateSystem(system.id, {
        resolutionMode: 'simple',
        visibilityMode: 'global',
        features: { craftingChecks: true, refundOnPlayerCancel: true },
        craftingCheck: {
          enabled: true,
          simple: { rollFormula: '1d20 + 30', dc: 1, thresholdMode: 'meet' },
          consumption: { consumeIngredientsOnFail: false },
          group: { level: 'optional', help: { min: 1, max: 2 } },
        },
      });
      const match = { type: 'component', componentId: oreComponent.id };
      const recipe = await game.fabricate.getRecipeManager().createRecipe({
        name: 'Group check blade',
        craftingSystemId: system.id,
        enabled: true,
        ingredientSets: [
          {
            id: 'set',
            name: 'Ore',
            ingredientGroups: [{ id: 'ore', options: [{ quantity: perBlade, match }] }],
          },
        ],
        resultGroups: [
          {
            id: 'made',
            name: 'Blade',
            results: [{ id: 'blade', componentId: bladeComponent.id, quantity: 1 }],
          },
        ],
      });
      const character = (name, owner) => ({
        name,
        type: 'character',
        ownership: { default: 0, [owner]: 3 },
      });
      const [smith, bo, ana] = await globalThis.Actor.createDocuments([
        character('Group check smith', ownerP),
        character('Group check helper of P', ownerP),
        character('Group check helper of Q', ownerQ),
      ]);
      const stack = oreItem.toObject();
      delete stack._id;
      stack.system.quantity = ore;
      await smith.createEmbeddedDocuments('Item', [stack]);
      await game.fabricate.gatheringPartyStore.create({
        name: 'Group check party',
        enabled: true,
        memberActorUuids: [smith.uuid, bo.uuid, ana.uuid],
      });
      const reference = ({ id, uuid }) => ({ id, uuid });
      return {
        recipeId: recipe.id,
        smith: reference(smith),
        bo: reference(bo),
        ana: reference(ana),
        oreName: oreItem.name,
        bladeName: bladeItem.name,
      };
    },
    { ore: ORE, perBlade: ORE_PER_BLADE, ownerP: playerP, ownerQ: playerQ }
  );
}

/** One group check call on the page of `label`, answered as the reply's plain fields. */
export function groupCall(ctx, label, what, action, options) {
  const call = ctx.sessions[label].page.evaluate(
    async ({ verb, fields }) => {
      const reply = await game.fabricate.craftingGroupCheck(verb, fields);
      return JSON.parse(JSON.stringify(reply ?? null));
    },
    { verb: action, fields: options }
  );
  return step(ctx, `${label}'s ${what}`, call, { kind: 'product' });
}

/** The smith's server copy, read on B's socket: each ore stack, blades, and the run `runId`. */
export function readSmith(ctx, { forge, runId }) {
  const read = ctx.sessions.B.page.evaluate(
    async ({ actorId, oreName, bladeName, id }) => {
      const operation = { action: 'get', type: 'Actor', query: { _id: actorId }, broadcast: false };
      const reply = await new Promise((resolve) => {
        game.socket.emit('modifyDocument', { type: 'Actor', action: 'get', operation }, resolve);
      });
      const source = reply.result?.[0] ?? {};
      const quantities = (name) =>
        (source.items ?? [])
          .filter((item) => item.name === name)
          .map((item) => Number(item.system?.quantity ?? 1));
      const runs = source.flags?.fabricate?.fabricate?.craftingRuns ?? {};
      const archived = (runs.history ?? []).find((run) => run.id === id) ?? null;
      return {
        oreStacks: quantities(oreName),
        blades: quantities(bladeName).reduce((sum, count) => sum + count, 0),
        active: Object.hasOwn(runs.active ?? {}, id),
        archived: archived && {
          status: archived.status,
          checkStatus: archived.groupCheck?.status ?? null,
          contributions: archived.groupCheck?.contributions?.length ?? 0,
          journal: archived.executionJournal?.intent?.kind ?? null,
          recovered: archived.recoveredExecutionJournal?.intent?.trigger ?? null,
        },
      };
    },
    { actorId: forge.smith.id, oreName: forge.oreName, bladeName: forge.bladeName, id: runId }
  );
  return step(ctx, "the smith's server copy", read);
}

export const expect = (failures, holds, what, seen) => {
  if (!holds) failures.push(`${what}: ${JSON.stringify(seen)}`);
};

/** P's open of a check that asks `asked`; answers the host run's fields, or null. */
export async function openCheck(ctx, { forge, asked, failures }) {
  const reply = await groupCall(ctx, 'P', 'open', 'open', {
    actorId: forge.smith.id,
    recipeId: forge.recipeId,
    group: { asked: asked.map(({ uuid }) => uuid) },
  });
  expect(failures, reply?.success === true, 'the open', reply);
  return reply?.success === true ? { hostActorId: forge.smith.id, runId: reply.runId } : null;
}

export const help = (ctx, label, host, helper) =>
  groupCall(ctx, label, 'help', 'contribute', {
    ...host,
    actorId: helper.id,
    contributionKey: `help:${helper.uuid}`,
  });
