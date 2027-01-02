/**
 * A crafting group check across clients: the Player opens a check for their character, the
 * observer GM helps with a party member from a second client, the Player's completing roll crafts
 * once through the elected GM, and a second check the Player cancels returns its materials.
 */

import { SESSION_USERS } from '../../lib/foundrySessions.js';
import { ledgerIsIdle } from '../serverReads.mjs';

import { step } from './steps.mjs';

const ORE = 4;

/** Seed, on A1, the forge: a system whose check always passes, a recipe and a party of two. */
function seedForge(page, playerId) {
  return page.evaluate(
    async ({ ore, playerId: owner }) => {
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
        features: { craftingChecks: true, refundOnPlayerCancel: true },
        craftingCheck: {
          enabled: true,
          simple: { rollFormula: '1d20 + 30', dc: 1, thresholdMode: 'meet' },
          consumption: { consumeIngredientsOnFail: false },
          group: { level: 'optional', help: { min: 1 } },
        },
      });
      const recipe = await game.fabricate.getRecipeManager().createRecipe({
        name: 'Group check blade',
        craftingSystemId: system.id,
        enabled: true,
        ingredientSets: [
          {
            id: 'set',
            name: 'Ore',
            ingredientGroups: [
              {
                id: 'ore',
                options: [
                  { quantity: 2, match: { type: 'component', componentId: oreComponent.id } },
                ],
              },
            ],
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
      const ownedBy = { default: 0, [owner]: 3 };
      const [smith, ana] = await globalThis.Actor.createDocuments([
        { name: 'Group check smith', type: 'character', ownership: ownedBy },
        { name: 'Group check helper', type: 'character' },
      ]);
      const stack = oreItem.toObject();
      delete stack._id;
      stack.system.quantity = ore;
      await smith.createEmbeddedDocuments('Item', [stack]);
      await game.fabricate.gatheringPartyStore.create({
        name: 'Group check party',
        enabled: true,
        memberActorUuids: [smith.uuid, ana.uuid],
      });
      return {
        recipeId: recipe.id,
        smith: { id: smith.id, uuid: smith.uuid },
        ana: { id: ana.id, uuid: ana.uuid },
        oreName: oreItem.name,
        bladeName: bladeItem.name,
      };
    },
    { ore: ORE, playerId }
  );
}

/** One group check call on `session`'s page, answered as the reply's plain fields. */
function groupCall(session, action, options) {
  return session.page.evaluate(
    async ({ verb, fields }) => {
      const reply = await game.fabricate.craftingGroupCheck(verb, fields);
      return JSON.parse(JSON.stringify(reply ?? null));
    },
    { verb: action, fields: options }
  );
}

/** The smith as B's copy shows it: ore and blades held, and the status of the run `runId`. */
function readSmith(session, { forge, runId }) {
  return session.page.evaluate(
    ({ actorId, oreName, bladeName, id }) => {
      const actor = game.actors.get(actorId);
      const count = (name) =>
        actor.items
          .filter((item) => item.name === name)
          .reduce((sum, item) => sum + Number(item.system?.quantity ?? 0), 0);
      const manager = game.fabricate.craftingRunManager;
      manager.invalidateCache?.(actorId);
      const archived = manager.getRunHistory(actor).find((run) => run.id === id) ?? null;
      return {
        ore: count(oreName),
        blades: count(bladeName),
        archived: archived && {
          status: archived.status,
          checkStatus: archived.groupCheck?.status ?? null,
          closeReason: archived.groupCheck?.closeReason ?? null,
          contributions: archived.groupCheck?.contributions?.length ?? 0,
        },
      };
    },
    { actorId: forge.smith.id, oreName: forge.oreName, bladeName: forge.bladeName, id: runId }
  );
}

/** The first check: opened by P, helped from B, finished by P's completing roll. */
async function finishedCheck(ctx, forge) {
  const { P, B } = ctx.sessions;
  const opened = await step(
    ctx,
    "P's open",
    groupCall(P, 'open', {
      actorId: forge.smith.id,
      recipeId: forge.recipeId,
      group: { asked: [forge.ana.uuid] },
    })
  );
  const failures = [];
  if (opened?.success !== true) return { failures: [`the open failed: ${opened?.reason}`] };
  const onHost = { hostActorId: forge.smith.id, runId: opened.runId };
  const helped = await step(
    ctx,
    "B's help",
    groupCall(B, 'contribute', {
      ...onHost,
      actorId: forge.ana.id,
      contributionKey: `help:${forge.ana.uuid}`,
    })
  );
  if (helped?.success !== true) failures.push(`the help failed: ${helped?.reason}`);
  const rolled = await step(
    ctx,
    "P's completing roll",
    groupCall(P, 'contribute', { ...onHost, actorId: forge.smith.id, contributionKey: 'final' })
  );
  if (rolled?.detail?.finished !== true) {
    failures.push(`the completing roll did not finish: ${rolled?.detail?.finishReason}`);
  }
  const after = await step(
    ctx,
    "B's read of the smith",
    readSmith(B, { forge, runId: opened.runId })
  );
  if (after.blades !== 1) failures.push(`the smith holds ${after.blades} blades, not 1`);
  if (after.ore !== ORE - 2) failures.push(`the smith holds ${after.ore} ore, not ${ORE - 2}`);
  if (after.archived?.checkStatus !== 'finished' || after.archived.contributions !== 2) {
    failures.push(`the archived check reads ${JSON.stringify(after.archived)}`);
  }
  return { failures, checkId: opened.detail?.checkId ?? null, after };
}

/** The second check: opened by P, then cancelled by P, returning its two ore. */
async function cancelledCheck(ctx, forge) {
  const { P, B } = ctx.sessions;
  const opened = await step(
    ctx,
    "P's second open",
    groupCall(P, 'open', {
      actorId: forge.smith.id,
      recipeId: forge.recipeId,
      group: { asked: [forge.ana.uuid] },
    })
  );
  if (opened?.success !== true) return { failures: [`the second open failed: ${opened?.reason}`] };
  const cancelled = await step(
    ctx,
    "P's cancel",
    groupCall(P, 'cancel', { actorId: forge.smith.id, runId: opened.runId })
  );
  const failures = [];
  if (cancelled?.cancelled !== true || cancelled.refunded !== true) {
    failures.push(`the cancel answered ${JSON.stringify(cancelled)}`);
  }
  const after = await step(
    ctx,
    "B's read after the cancel",
    readSmith(B, { forge, runId: opened.runId })
  );
  if (after.ore !== ORE - 2) failures.push(`the cancel left ${after.ore} ore, not ${ORE - 2}`);
  if (after.archived?.checkStatus !== 'cancelled') {
    failures.push(`the cancelled check reads ${JSON.stringify(after.archived)}`);
  }
  return { failures, cancelled, after };
}

export const groupCheckScenario = Object.freeze({
  id: 'ops.group-check-open-finish-cancel',
  async run(ctx) {
    await step(ctx, 'the Player joins', ctx.join('P'));
    const forge = await step(ctx, 'the forge', seedForge(ctx.sessions.A1.page, SESSION_USERS.P.id));
    const finished = await finishedCheck(ctx, forge);
    const cancelled = await cancelledCheck(ctx, forge);
    const ledger = await step(ctx, 'the server ledger', ctx.readLedger());
    const failures = [...finished.failures, ...cancelled.failures];
    if (!ledgerIsIdle(ledger)) failures.push('the claim or a processing request was left');
    const witnessed = finished.after?.archived?.checkStatus === 'finished' && cancelled.after;
    return {
      failures,
      witness: witnessed
        ? { checkId: finished.checkId, finished: finished.after, cancelled: cancelled.after }
        : null,
      observations: [{ finished: finished.after ?? null, cancelled: cancelled.after ?? null }],
      declaredErrors: [],
    };
  },
});
