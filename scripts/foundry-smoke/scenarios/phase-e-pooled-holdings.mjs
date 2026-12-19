/**
 * Phase E's owner-callable Pooled Holdings read from a player's own client: a one-component system
 * with one tag is seeded and two tagged copies of its item are given to the crafter. A second
 * client joined as the crafter's owning player reads its own character by component and by tag,
 * the tag counted over what the component cost leaves; a set including another player's actor
 * answers `gmOnly`, and so does the consume, which stays GM-only. Asserted; nothing is captured.
 */

import { withinTime } from '../pageOps/chatCardCrafts.mjs';
import {
  addComponent,
  cleanupRegister,
  createSystem,
  createWorldItem,
  deleteHeldCopies,
  giveHeld,
  heldCopy,
  seedWithRollback,
  writeSystem,
} from '../pageOps/iterativeForge.mjs';
import { awaitPageResponsive } from '../pageOps/joinedClient.mjs';

import { assertCleanConsole, expect, joinAs, runStep } from './phase-e-system-check.mjs';

const SYSTEM = Object.freeze({
  name: 'Smoke Pooled Holdings Forge',
  description: 'A crafting system whose one component carries one tag.',
});
const ORE = Object.freeze({
  name: 'Smoke Pooled Ore',
  img: 'icons/commodities/metal/ingot-iron.webp',
});
const TAG = 'smoke-pooled-metal';
const PLAYER = 'Fabricate Gatherer';
const READ_MS = 60_000;

/** The system, its component and tag, and two tagged copies of the ore held by the crafter. */
async function seedPool(page, register, crafterId) {
  return await seedWithRollback(page, register, async (track) => {
    const ore = await createWorldItem(page, ORE, track);
    const systemId = await createSystem(page, SYSTEM, track);
    const componentId = await addComponent(page, systemId, ore.uuid);
    await writeSystem(page, systemId, { itemTags: [TAG] });
    const copy = heldCopy(ore);
    const tagged = { ...copy, flags: { ...copy.flags, fabricate: { fabricate: { tags: [TAG] } } } };
    const held = await giveHeld(page, crafterId, [tagged, tagged], track);
    return { systemId, componentId, heldIds: held.map(({ id }) => id) };
  });
}

/** The actor UUIDs for `actorIds`, as `clientPage` resolves them. */
function uuidsOn(clientPage, actorIds) {
  return clientPage.evaluate(
    (ids) => ids.map((id) => (id ? (game.actors.get(id)?.uuid ?? `Actor.${id}`) : null)),
    actorIds
  );
}

/** One `member` call on `clientPage`, bounded in time. */
function callOn(clientPage, member, request) {
  return withinTime(
    clientPage.evaluate(async ({ member, request }) => await game.fabricate[member](request), {
      member,
      request,
    }),
    READ_MS,
    `${member} never answered`
  );
}

const readCosts = () => [
  { type: 'component', name: ORE.name, quantity: 1 },
  { type: 'tag', tag: TAG, systemId: SYSTEM.name, quantity: 1 },
];

/** The owner reads their own character: two ore by component, one left for the tag. */
async function proveOwnRead(player, { crafterUuid, systemId }) {
  const answer = await callOn(player.clientPage, 'readPooledHoldings', {
    actorUuids: [crafterUuid],
    costs: readCosts(),
  });
  expect(answer?.outcome === 'read', `the owner's read answered ${answer?.outcome}`);
  const [component, tag] = answer.readings;
  expect(component?.available === 2, `the component reading is ${component?.available}, not 2`);
  expect(tag?.outcome === 'read', `the tag reading answered ${tag?.outcome}`);
  expect(tag.systemId === systemId && tag.tag === TAG, 'the tag reading names another tag');
  expect(tag.available === 1, `the tag reading is ${tag.available}, not the 1 left`);
  return { component: component.available, tag: tag.available };
}

/** A set with another player's actor, and the consume on the owner's own set, answer `gmOnly`. */
async function proveRefusals(player, { crafterUuid, otherUuid, systemId, componentId }) {
  expect(otherUuid, 'the walk seeded no second actor');
  const mixed = await callOn(player.clientPage, 'readPooledHoldings', {
    actorUuids: [crafterUuid, otherUuid],
    costs: readCosts(),
  });
  const consume = await callOn(player.clientPage, 'consumePooledHoldings', {
    actorUuids: [crafterUuid],
    callSite: 'gmAction',
    costs: [{ type: 'component', systemId, componentId, quantity: 1 }],
  });
  expect(mixed?.outcome === 'gmOnly', `a set with another's actor answered ${mixed?.outcome}`);
  expect(consume?.outcome === 'gmOnly', `the owner's consume answered ${consume?.outcome}`);
  return { refusals: [mixed.outcome, consume.outcome] };
}

/** The player's proofs on one joined client. */
async function provePlayer(ctx, seeded) {
  let player = null;
  await runStep(ctx, 'pooled-holdings-player-join', async () => {
    player = await joinAs(ctx.page, PLAYER);
    return {};
  });
  if (!player) return;
  try {
    let proof = null;
    await runStep(ctx, 'pooled-holdings-player-uuids', async () => {
      const [crafterUuid, otherUuid] = await uuidsOn(player.clientPage, seeded.actorIds);
      proof = { ...seeded, crafterUuid, otherUuid };
      return {};
    });
    if (!proof) return;
    await runStep(ctx, 'pooled-holdings-own-read', () => proveOwnRead(player, proof));
    await runStep(ctx, 'pooled-holdings-refusals', () => proveRefusals(player, proof));
    await runStep(ctx, 'pooled-holdings-player-console', async () => {
      assertCleanConsole(player, 'player');
      return {};
    });
  } finally {
    await player.context.close().catch(() => {});
  }
}

export async function runPooledHoldingsOwner(ctx) {
  const { page } = ctx;
  const { cleanup } = ctx.shared;
  process.stdout.write('  Proving the pooled holdings read from an owner client...\n');
  let seeded;
  try {
    seeded = await seedPool(page, cleanupRegister(cleanup), cleanup.crafterId);
  } catch (error) {
    ctx.results.steps.push({ step: 'pooled-holdings-seed', passed: false, error: error.message });
    return;
  }
  try {
    const actorIds = [cleanup.crafterId, cleanup.travelMemberId ?? null];
    await provePlayer(ctx, { ...seeded, actorIds });
  } finally {
    await deleteHeldCopies(page, cleanup.crafterId, seeded.heldIds).catch(() => {});
    await awaitPageResponsive(page).catch((error) => {
      ctx.results.steps.push({
        step: 'pooled-holdings-gm-responsive',
        passed: false,
        error: error.message,
      });
    });
  }
}
