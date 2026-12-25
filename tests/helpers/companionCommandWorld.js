/**
 * A world for GM commands on a companion operation, composed as bootstrap composes them: the
 * executor `createDeferredEffectExecutor` builds over a facade, and the real record, store, Journal
 * run authority, companion authority and recovery over one in-memory ledger, with the module socket
 * between browsers captured so each delivery is explicit.
 */
import assert from 'node:assert/strict';

import { createDeferredEffectExecutor } from '../../src/bootstrap/companionOperations.js';
import { ActorPropertyCoinSpender } from '../../src/systems/CoinSpenders.js';
import { COMPANION_OPERATION_SOCKET_KIND as KIND } from '../../src/systems/companionOperationAuthority.js';

import { OPERATION_ID, makeWorldActor, rewardPlan, rewardWorld } from './companionRewardWorld.js';

export const HERO = 'HeroActor0000001';
export const SIDE = 'SideActor0000001';
export const SYSTEM = Object.freeze({ id: 'sys-1', name: 'Test System' });
const UNITS = [
  { id: 'gp', label: 'Gold', abbreviation: 'gp', actorPath: 'system.currency.gp', contains: [] },
];
export const MACROS = Object.freeze({
  canAfford: 'Macro.afford',
  decrement: 'Macro.dec',
  increment: 'Macro.inc',
});
const SCRIPT = Object.freeze({ type: 'script', command: 'return true;' });

export const award = (effectId, { actorId = HERO, systemId = SYSTEM.id, decisions = [] } = {}) => [
  effectId,
  'componentAward',
  { systemId, recipients: [{ actorId, awards: [{ componentId: effectId, quantity: 2 }] }] },
  decisions,
];
export const credit = (effectId, actorIds = [HERO]) => [
  effectId,
  'currencyCredit',
  { unitId: 'gp', recipients: actorIds.map((actorId) => ({ actorId, amount: 3 })) },
];

/**
 * One world whose effects run through the executor bootstrap builds. Its facade's seams are read
 * per run: `config` is the currency configuration, `macro.answers` the Increment macro's next
 * answers, `fabricate.broken` makes every read throw and `fabricate.resolved` counts actor lookups.
 */
export function commandWorld() {
  const world = rewardWorld();
  world.users.set('player', { id: 'player', isGM: false });
  const actors = new Map(
    [HERO, SIDE].map((id) => [id, makeWorldActor(id, { system: { currency: { gp: 1 } } })])
  );
  const config = { spendStrategy: 'actorProperty', units: UNITS, macros: { ...MACROS } };
  const macro = { runs: 0, answers: [] };
  const systems = new Map([[SYSTEM.id, SYSTEM]]);
  const fabricate = { broken: false, resolved: 0 };
  const read = (seams) => {
    if (fabricate.broken) throw new Error('facade unavailable');
    return seams;
  };
  Object.assign(fabricate, {
    _worldCurrencySeams: () =>
      read({
        getCurrencyConfig: () => config,
        actorPropertyCoinSpender: new ActorPropertyCoinSpender(),
        resolveMacro: async (uuid) => (uuid === MACROS.increment ? SCRIPT : null),
        runMacro: async () => {
          macro.runs += 1;
          const answer = macro.answers.shift() ?? true;
          if (answer instanceof Error) throw answer;
          return answer;
        },
      }),
    _componentAwardSeams: () => ({
      resolveSystem: (id) => systems.get(id) ?? null,
      resolveComponent: (_system, id) => ({ id, name: id, registeredItemUuid: null }),
      findComponentItems: (actor, { name }) => actor.items.filter((item) => item.name === name),
      resolveSourceItem: async () => null,
    }),
    _resolveCraftingActor: (id) => {
      fabricate.resolved += 1;
      fabricate.onResolve?.();
      return actors.get(id) ?? null;
    },
  });
  const executor = createDeferredEffectExecutor(fabricate);
  const sent = [];
  const writes = [];
  world.hooks.afterUpdate = (update) => {
    if (update._id === OPERATION_ID) writes.push(update);
  };
  const emitFrom = (userId) => (message, options) => {
    sent.push({ userId, message, options });
  };
  const tab = (userId, options = {}) =>
    world.realm(userId, { executor, emit: emitFrom(userId), ...options }).companion;
  const [hero, side] = [actors.get(HERO), actors.get(SIDE)];
  return { world, hero, side, config, macro, systems, fabricate, executor, sent, writes, tab };
}

/** Accept `effects` through a browser of the elected GM, and answer that browser. */
export async function submitted(fixture, effects, decisions = []) {
  const gm = fixture.tab('gm');
  const plan = rewardPlan(effects, decisions);
  const answer = await gm.submit({ operationId: OPERATION_ID, plan });
  assert.equal(answer.status, 'accepted');
  return gm;
}

let minted = 0;
const commandId = () => `Command${String(++minted).padStart(9, '0')}`;
const fields = (world, command, extra) => ({
  operationId: OPERATION_ID,
  commandId: commandId(),
  expectedRevision: world.record().revision,
  command,
  ...extra,
});
export const retry = (world, effectId) => fields(world, 'retry', { effectId });
export const waive = (world, effectIds) =>
  fields(world, 'waive', { effectIds, reason: 'Paid by hand' });
export const attest = (world, effectId, subwriteId, attested) =>
  fields(world, 'attest', { effectId, subwriteId, attested, reason: 'Checked the sheet' });

let delivered = 0;
/** One delivery of `input` on the module socket from `senderId`; answers the reply or `null`. */
export function deliver(companion, senderId, input, requestId = `delivery-${++delivered}`) {
  const payload = { kind: KIND.REQUEST, ...input, requestId, sessionId: `${senderId}-session` };
  return companion.handleSocketMessage(payload, senderId);
}

export const slot = (world, effectId) =>
  world.record().effectStates.find((entry) => entry.effectId === effectId);
export const phases = (world) => world.record().effectStates.map(({ phase }) => phase);

/** Throw on the actor's next create, so that award settles uncertain with nothing landed. */
export function throwOnCreate(actor) {
  actor.hooks.create = () => {
    delete actor.hooks.create;
    throw new Error('socket closed');
  };
}

/** A record whose macro credit threw before an award, so a waive of the credit lets the award run. */
export async function replayWorld(options = {}) {
  const fixture = commandWorld();
  fixture.config.spendStrategy = 'macro';
  fixture.macro.answers.push(new Error('macro failed'));
  await submitted(fixture, [credit('credit'), award('later')]);
  return { ...fixture, gm: fixture.tab('gm', options) };
}
