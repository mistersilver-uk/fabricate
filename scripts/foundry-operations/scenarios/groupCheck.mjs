/**
 * A crafting group check across clients: two Players roll for their own characters, the elected
 * GM changes while a check is open, and a cancelled check returns what it took.
 */

import { SESSION_USERS, waitForActiveGm } from '../../lib/foundrySessions.js';
import { CLAIM_PAGE_ID, isClaimCreate } from '../../lib/foundryWireGate.js';
import { ledgerIsIdle } from '../serverReads.mjs';

import { step } from './steps.mjs';

const ORE = 7;
const ORE_PER_BLADE = 2;

/** The two tabs of the elected GM, which both claim every command. */
const GM_TABS = ['A1', 'A2'];

/** The claims the server refused to `label`'s tab since `from`: each shows that tab one notice. */
function refusedClaims(ctx, label, from) {
  return ctx.sessions[label].wire.select(
    ({ frame, request }) =>
      frame.kind === 'ack' && frame.error && isClaimCreate(request?.frame ?? {}),
    from
  ).length;
}

/** Seed, on A1, a system whose check always passes, its recipe, and a party the Players own. */
function seedForge(page, { playerP, playerQ }) {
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
function groupCall(ctx, label, what, action, options) {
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
function readSmith(ctx, { forge, runId }) {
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
        },
      };
    },
    { actorId: forge.smith.id, oreName: forge.oreName, bladeName: forge.bladeName, id: runId }
  );
  return step(ctx, "the smith's server copy", read);
}

const expect = (failures, holds, what, seen) => {
  if (!holds) failures.push(`${what}: ${JSON.stringify(seen)}`);
};

/** P's open of a check that asks `asked`; answers the host run's fields, or null. */
async function openCheck(ctx, { forge, asked, failures }) {
  const reply = await groupCall(ctx, 'P', 'open', 'open', {
    actorId: forge.smith.id,
    recipeId: forge.recipeId,
    group: { asked: asked.map(({ uuid }) => uuid) },
  });
  expect(failures, reply?.success === true, 'the open', reply);
  return reply?.success === true ? { hostActorId: forge.smith.id, runId: reply.runId } : null;
}

const help = (ctx, label, host, helper) =>
  groupCall(ctx, label, 'help', 'contribute', {
    ...host,
    actorId: helper.id,
    contributionKey: `help:${helper.uuid}`,
  });

/** P's final roll on `host`, which must craft the blade numbered `made` from the ore left. */
async function finishCheck(ctx, { forge, host, contributions, made, failures }) {
  const roll = { ...host, actorId: forge.smith.id, contributionKey: 'final' };
  const rolled = await groupCall(ctx, 'P', 'final roll', 'contribute', roll);
  expect(failures, rolled?.detail?.finished === true, 'the final roll did not finish', rolled);
  const after = await readSmith(ctx, { forge, runId: host.runId });
  const ore = ORE - made * ORE_PER_BLADE;
  expect(failures, after.blades === made, `the smith should hold ${made} blades`, after);
  expect(
    failures,
    after.oreStacks.join(',') === String(ore),
    `one stack of ${ore} ore was due`,
    after
  );
  const closed =
    after.archived?.checkStatus === 'finished' && after.archived.contributions === contributions;
  expect(failures, closed && !after.active, 'the archived check', after);
  return after;
}

/** The first check: both Players help at once, and Q may not act for P's character. */
async function playersTogether(ctx, forge, failures) {
  const host = await openCheck(ctx, { forge, asked: [forge.bo, forge.ana], failures });
  if (!host) return null;
  const helped = await Promise.all([
    help(ctx, 'P', host, forge.bo),
    help(ctx, 'Q', host, forge.ana),
  ]);
  for (const reply of helped) expect(failures, reply?.success === true, 'a help roll', reply);
  const forSmith = { ...host, actorId: forge.smith.id };
  for (const action of ['contribute', 'finish', 'cancel']) {
    const fields = { ...forSmith, ...(action === 'contribute' && { contributionKey: 'final' }) };
    const refused = await groupCall(ctx, 'Q', `${action} for P's character`, action, fields);
    expect(failures, refused?.success === false, `Q's ${action} was taken`, refused);
  }
  return finishCheck(ctx, { forge, host, contributions: 3, made: 1, failures });
}

/** The second check: opened through A, then helped and finished through C once C is elected. */
async function acrossGms(ctx, forge, failures) {
  const host = await openCheck(ctx, { forge, asked: [forge.ana], failures });
  if (!host) return null;
  await step(ctx, 'C joins', ctx.join('C'));
  const pages = ['A1', 'A2', 'B', 'C', 'P', 'Q'].map((label) => ctx.sessions[label]);
  await step(ctx, 'C elected', waitForActiveGm(pages, SESSION_USERS.C.id));
  const from = ctx.sessions.C.wire.cursor();
  const helped = await help(ctx, 'Q', host, forge.ana);
  expect(failures, helped?.success === true, "Q's help through C", helped);
  const after = await finishCheck(ctx, { forge, host, contributions: 2, made: 2, failures });
  const claims = ctx.sessions.C.wire.select(({ frame }) => isClaimCreate(frame), from).length;
  expect(failures, claims > 0, 'C claimed no command', claims);
  return claims > 0 ? { ...after, claimsByC: claims } : null;
}

/** The third check: opened and cancelled by P, its ore back on the stack it came from. */
async function cancelledCheck(ctx, forge, failures) {
  const host = await openCheck(ctx, { forge, asked: [forge.ana], failures });
  if (!host) return null;
  const left = ORE - 2 * ORE_PER_BLADE;
  const taken = await readSmith(ctx, { forge, runId: host.runId });
  const held = taken.oreStacks.join(',') === String(left - ORE_PER_BLADE) && taken.active;
  expect(failures, held, 'the open did not set the ore aside', taken);
  const cancelled = await groupCall(ctx, 'P', 'cancel', 'cancel', {
    actorId: forge.smith.id,
    runId: host.runId,
  });
  const returned = cancelled?.cancelled === true && cancelled.refunded === true;
  expect(failures, returned, 'the cancel', cancelled);
  const after = await readSmith(ctx, { forge, runId: host.runId });
  expect(
    failures,
    after.oreStacks.join(',') === String(left),
    `one stack of ${left} was due`,
    after
  );
  const closed = after.archived?.checkStatus === 'cancelled' && !after.active;
  expect(failures, closed && after.blades === 2, 'the cancelled check', after);
  return after;
}

export const groupCheckScenario = Object.freeze({
  id: 'ops.group-check-open-finish-cancel',
  async run(ctx) {
    const failures = [];
    await step(ctx, 'P joins', ctx.join('P'));
    await step(ctx, 'Q joins', ctx.join('Q'));
    const owners = { playerP: SESSION_USERS.P.id, playerQ: SESSION_USERS.Q.id };
    const forge = await step(ctx, 'the forge', seedForge(ctx.sessions.A1.page, owners));
    const from = GM_TABS.map((label) => ctx.sessions[label].wire.cursor());
    const together = await playersTogether(ctx, forge, failures);
    const handedOver = await acrossGms(ctx, forge, failures);
    const cancelled = await cancelledCheck(ctx, forge, failures);
    const ledger = await step(ctx, 'the server ledger', ctx.readLedger());
    expect(failures, ledgerIsIdle(ledger), 'the claim or a request was left', ledger.claim);
    return {
      failures,
      witness: together && handedOver && cancelled ? { together, handedOver, cancelled } : null,
      observations: [],
      declaredErrors: GM_TABS.map((label, tab) => ({
        label,
        includes: CLAIM_PAGE_ID,
        max: refusedClaims(ctx, label, from[tab]),
      })),
    };
  },
});
