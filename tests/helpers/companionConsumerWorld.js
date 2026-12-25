/**
 * The consumer effect kind's test world: one browser over a reward world with a registry of
 * handlers whose every call is logged, and the stagers the suites drive it with.
 */
import assert from 'node:assert/strict';

import { createConsumerEffectRegistry } from '../../src/systems/companionConsumerEffects.js';
import { createCompanionOperationEffectExecutor } from '../../src/systems/companionOperationEffects.js';

import { HERO, SYSTEM } from './companionCommandWorld.js';
import { OPERATION_ID, makeWorldActor, rewardPlan, rewardWorld } from './companionRewardWorld.js';

export const APPLIED = Object.freeze({ status: 'applied', receipt: { projected: 2 } });
export const DATA = Object.freeze({ rows: [1, 2] });
export const consumer = (effectId = 'project', version = 1) => [
  effectId,
  'consumerEffect',
  { module: 'premium', handler: 'projection', version, data: structuredClone(DATA) },
];

/**
 * A handler for `version` whose `apply` and `probe` answer from `answers` (an Error is thrown, a
 * function is called), defaulting to applied and uncertain; every call is logged.
 */
export function handlerOf({ version = 1, replay, validate = () => true } = {}) {
  const calls = { validate: [], apply: [], probe: [] };
  const answers = { apply: [], probe: [] };
  const answer = async (name, args) => {
    calls[name].push(structuredClone({ data: args.data, marker: args.marker }));
    const next = answers[name].shift() ?? (name === 'apply' ? APPLIED : { status: 'uncertain' });
    if (next instanceof Error) throw next;
    return typeof next === 'function' ? next(args) : next;
  };
  const entry = {
    module: 'premium',
    handler: 'projection',
    version,
    replay,
    validate: (data) => {
      calls.validate.push(structuredClone(data));
      return validate(data);
    },
    apply: (args) => answer('apply', args),
    probe: (args) => answer('probe', args),
  };
  return { entry, calls, answers };
}

/** One browser over `fixture`'s world: a fresh authority and executor over `registry`. */
export function boot(fixture, registry = createConsumerEffectRegistry(), realm = {}, seams = {}) {
  const { world, hero } = fixture;
  const executor = createCompanionOperationEffectExecutor({
    resolveActor: (id) => (id === HERO ? hero : null),
    resolveSystem: (id) => (id === SYSTEM.id ? SYSTEM : null),
    resolveComponent: (_system, id) => ({ id, name: id, registeredItemUuid: null }),
    findComponentItems: async (actor, { name }) => actor.items.filter((item) => item.name === name),
    resolveSourceItem: async () => null,
    consumerHandlers: registry,
    clock: world.clock,
    ...seams,
  });
  const { companion, authority } = world.realm('gm', { executor, ...realm });
  const counts = { runs: 0 };
  const run = authority.run;
  authority.run = (...args) => {
    counts.runs += 1;
    return run(...args);
  };
  return { registry, executor, companion, counts };
}

export function consumerWorld() {
  return { world: rewardWorld(), hero: makeWorldActor(HERO) };
}

export const submit = (browser, effects, operationId = OPERATION_ID) =>
  browser.companion.submit({ operationId, plan: rewardPlan(effects) });
export const phasesOf = (world) => world.record().effectStates.map(({ phase }) => phase);
export const applyOf = (world, index = 0) =>
  world.record().effectStates[index].evidence?.subwrites[0];

/** Fail the write that would record the consumer subwrite as `phase`, once. */
export function failOnce(world, index, phase) {
  world.hooks.beforeUpdate = (update) => {
    const key = Object.keys(update).find((path) => path.endsWith('companionOperationRecord'));
    const evidence = key ? update[key].effectStates[index].evidence : null;
    if (evidence?.subwrites[0].phase !== phase) return undefined;
    world.hooks.beforeUpdate = null;
    throw new Error('socket closed');
  };
}

/** Run the executor once outside any authority, `held(call)` deciding each claim check. */
export async function stage(fixture, browser, held = () => true) {
  const { record } = await fixture.world.store().read(OPERATION_ID);
  return browser.executor({ record, heldClaim: fixture.world.heldClaim(held) });
}

export async function accepted(fixture, effects) {
  const plan = rewardPlan(effects);
  const answer = await fixture.world.store().accept({ operationId: OPERATION_ID, plan });
  assert.equal(answer.status, 'accepted');
}
