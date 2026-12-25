/**
 * The Pool Write Key: the three-way test, the keyed stamina, environment-node and interactable
 * writers, and every non-keyed writer leaving the fields (and unknown fields) as stored. Writes
 * show only once acknowledged, as in Foundry, so a write sent twice or lost is visible.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { GatheringNodeService } from '../src/systems/GatheringNodeService.js';
import {
  carryNodePoolWriteFields,
  poolWriteKeyFor,
  poolWriteSeq,
  poolWriteState,
} from '../src/systems/gatheringPoolWriteKey.js';

import { isForcedDeletion } from './helpers/forcedDeletion.js';
import { makeRichState } from './helpers/gathering.js';
import {
  bypassStoreQueue,
  createPoolWorld,
  POOL_SYSTEM,
  poolServices,
} from './helpers/gatheringPoolWorld.js';

const HOUR = 3600;
const KEY = poolWriteKeyFor('op-1', 'economy', 'stamina');
const FIELDS = { poolWriteSeq: 4, poolWriteKey: 'op-0:economy:stamina', poolWriteChange: -2 };

test('the three-way test: our key is applied, an unmoved sequence pending, else recovery', () => {
  const entry = { current: 3, ...FIELDS };
  assert.equal(poolWriteState(entry, { key: FIELDS.poolWriteKey, seq: 3 }), 'applied');
  assert.equal(poolWriteState(entry, { key: KEY, seq: 4 }), 'pending');
  assert.equal(poolWriteState(entry, { key: KEY, seq: 3 }), 'recoveryRequired');
  assert.equal(poolWriteState(null, { key: KEY, seq: 0 }), 'recoveryRequired');
  assert.equal(poolWriteState({ current: 1 }, { key: KEY, seq: 0 }), 'pending');
  assert.equal(poolWriteSeq({ poolWriteSeq: 'x' }), 0);
});

function staminaConfig() {
  const stamina = {
    enabled: true,
    max: '10',
    regen: { policy: 'overTime', unit: 'hours', amount: 5 },
  };
  return { systems: { [POOL_SYSTEM]: { economy: { stamina, nodes: { enabled: false } } } } };
}

function staminaWorld({ bypassQueue = false, entry = { current: 6, max: 10, ...FIELDS } } = {}) {
  const world = createPoolWorld();
  const stored = { stamina: { [POOL_SYSTEM]: { lastRegenWorldTime: 0, extra: 'kept', ...entry } } };
  const actor = world.actor({ bypassQueue, flags: { gatheringState: stored } });
  const { service } = makeRichState({ config: staminaConfig() });
  const read = () => actor.getFlag('fabricate', 'gatheringState').stamina[POOL_SYSTEM];
  return { world, actor, stamina: service.staminaService, service, read };
}

function hasDeletionMark(value) {
  if (!value || typeof value !== 'object') return false;
  if (isForcedDeletion(value)) return true;
  return Object.entries(value).some(
    ([key, child]) => key.startsWith('-=') || hasDeletionMark(child)
  );
}

test('a keyed stamina write sends the value and the three fields in one update, no deletion', async () => {
  const { world, stamina, actor, read } = staminaWorld();
  const [answer] = await world.settle(
    stamina.applyKeyedChange(actor, { systemId: POOL_SYSTEM, delta: -3, key: KEY, seq: 4 })
  );
  assert.equal(answer.change, -3);
  assert.equal(world.writes.actor.length, 1);
  const sent = world.writes.actor[0].value.stamina[POOL_SYSTEM];
  assert.deepEqual(
    [sent.current, sent.poolWriteSeq, sent.poolWriteKey, sent.poolWriteChange],
    [3, 5, KEY, -3]
  );
  // An unlinked token's delta cannot delete a field its base actor holds, so none is deleted.
  assert.ok(world.writes.actor.every((write) => !hasDeletionMark(write.value)));
  assert.equal(read().extra, 'kept');
});

test('applying one key twice moves the pool once and answers the first receipt', async () => {
  const { world, stamina, actor, read } = staminaWorld({
    entry: { current: 2, max: 10, ...FIELDS },
  });
  const apply = () =>
    stamina.applyKeyedChange(actor, { systemId: POOL_SYSTEM, delta: -5, key: KEY, seq: 4 });
  const [first, second] = await world.settle(apply(), apply());
  assert.equal(read().current, 0);
  assert.deepEqual([first.change, second.change], [-2, -2], 'the short pool clamps the charge');
  assert.equal(world.writes.actor.length, 1);
});

test('a keyed stamina write whose sequence moved since the plan needs recovery', async () => {
  const { world, stamina, actor, read } = staminaWorld();
  const stale = stamina.applyKeyedChange(actor, {
    systemId: POOL_SYSTEM,
    delta: 2,
    key: KEY,
    seq: 3,
  });
  await assert.rejects(world.settle(stale), { code: 'RECOVERY_REQUIRED' });
  assert.equal(read().current, 6);
});

test('twenty later keyed writes leave an earlier plan needing recovery', async () => {
  const { world, stamina, actor } = staminaWorld();
  for (let index = 0; index < 20; index += 1) {
    const key = poolWriteKeyFor(`op-${index + 2}`, 'refund', 'stamina');
    await world.settle(
      stamina.applyKeyedChange(actor, { systemId: POOL_SYSTEM, delta: 0, key, seq: 4 + index })
    );
  }
  const entry = actor.getFlag('fabricate', 'gatheringState').stamina[POOL_SYSTEM];
  assert.equal(poolWriteState(entry, { key: KEY, seq: 4 }), 'recoveryRequired');
});

test('every non-keyed stamina writer keeps the fields and unknown fields as stored', async () => {
  const { world, stamina, actor, read } = staminaWorld();
  const pool = { actor, systemId: POOL_SYSTEM };
  await world.settle(stamina.seedActorStaminaIfNeeded(pool));
  await world.settle(stamina.seedActorStaminaIfNeeded({ ...pool, force: true }));
  await world.settle(stamina.setActorStamina(actor, { systemId: POOL_SYSTEM, current: 7 }));
  await world.settle(stamina.adjustActorStamina(actor, { systemId: POOL_SYSTEM, delta: -1 }));
  await world.settle(stamina.regenerateActorStamina({ ...pool, worldTime: HOUR }));
  const entry = read();
  assert.deepEqual(
    [entry.poolWriteSeq, entry.poolWriteKey, entry.poolWriteChange, entry.extra],
    [4, FIELDS.poolWriteKey, -2, 'kept']
  );
  assert.equal(entry.current, 10, 'each writer still moved the value');
});

test('a refund overlapping a forced seed: the seed resets the pool and the refund stays applied', async () => {
  // A forced seed never reads the value, so no order loses an update: the row pins what lands.
  for (const bypassQueue of [false, true]) {
    const { world, stamina, actor, read } = staminaWorld({ bypassQueue });
    const refundKey = poolWriteKeyFor('op-1', 'refund', 'stamina');
    await world.settle(
      stamina.applyKeyedChange(actor, { systemId: POOL_SYSTEM, delta: 1, key: refundKey, seq: 4 }),
      stamina.seedActorStaminaIfNeeded({ actor, systemId: POOL_SYSTEM, force: true })
    );
    const entry = read();
    assert.deepEqual(
      [entry.current, entry.poolWriteKey, entry.poolWriteChange],
      [10, refundKey, 1]
    );
  }
});

/** A keyed write overlapping a GM adjust: both land in the queue; bypassed, one is lost. */
async function keyedAgainstAdjust(bypassQueue) {
  const { world, stamina, actor, read } = staminaWorld({ bypassQueue });
  await world.settle(
    stamina.applyKeyedChange(actor, { systemId: POOL_SYSTEM, delta: -3, key: KEY, seq: 4 }),
    stamina.adjustActorStamina(actor, { systemId: POOL_SYSTEM, delta: 2 })
  );
  return read();
}

test('a keyed stamina write and a GM adjust overlapping both land', async () => {
  const entry = await keyedAgainstAdjust(false);
  assert.deepEqual([entry.current, entry.poolWriteKey], [5, KEY]);
});

test('with the queue bypassed the keyed stamina write or the adjust is lost', async () => {
  const entry = await keyedAgainstAdjust(true);
  assert.notEqual(entry.current, 5);
});

const manual = { enabled: true, max: 3, current: 3, respawn: { policy: 'manual' } };

function nodeWorld({ nodeRuntime = {}, nodes = manual } = {}) {
  const world = createPoolWorld();
  const environment = {
    id: 'env-1',
    craftingSystemId: POOL_SYSTEM,
    name: 'env-1',
    enabled: false,
    nodeRuntime,
  };
  const tasks = [{ id: 'task-a', name: 'task-a', nodes }];
  const config = { systems: { [POOL_SYSTEM]: { economy: { nodes: { enabled: true } }, tasks } } };
  const { store, service, seam } = poolServices(world, { environments: [environment], config });
  const node = () => store.get('env-1')?.nodeRuntime?.['task-a'];
  const keyed = (delta, key, seq, environmentId = 'env-1') =>
    service.nodeService.applyKeyedNodeChange({
      scope: 'environment',
      environmentId,
      taskId: 'task-a',
      delta,
      key,
      seq,
    });
  const settingWrites = () =>
    world.writes.setting.filter((write) => write.key === SETTING_KEYS.GATHERING_ENVIRONMENTS);
  return { world, store, service, seam, node, keyed, settingWrites };
}

const NODE_KEY = poolWriteKeyFor('op-1', 'economy', 'node');
const STORED_NODE = { ...manual, current: 2, extra: 'kept', ...FIELDS };

test('a keyed node write lands with its fields in one setting write, once per key', async () => {
  const { world, node, keyed, settingWrites } = nodeWorld({
    nodeRuntime: { 'task-a': STORED_NODE },
  });
  const [first, second] = await world.settle(keyed(-1, NODE_KEY, 4), keyed(-1, NODE_KEY, 4));
  assert.deepEqual([first.change, second.change], [-1, -1]);
  assert.equal(settingWrites().length, 1);
  assert.deepEqual(
    [node().current, node().poolWriteSeq, node().poolWriteKey, node().extra],
    [1, 5, NODE_KEY, 'kept']
  );
});

test('an unwritten node pool is sequence 0 and starts from the library config', async () => {
  const { world, node, keyed } = nodeWorld();
  await world.settle(keyed(-1, NODE_KEY, 0));
  assert.deepEqual([node().current, node().poolWriteSeq], [2, 1]);
});

test('a returned unit is capped at the pool max, and a deleted environment needs recovery', async () => {
  const { world, node, keyed } = nodeWorld({ nodeRuntime: { 'task-a': STORED_NODE } });
  const [restored] = await world.settle(keyed(2, NODE_KEY, 4));
  assert.deepEqual([restored.change, node().current], [1, 3]);
  await assert.rejects(world.settle(keyed(1, 'other', 5, 'env-gone')), {
    code: 'RECOVERY_REQUIRED',
  });
  await assert.rejects(world.settle(keyed(1, 'other', 4)), { code: 'RECOVERY_REQUIRED' });
});

test('every non-keyed node writer keeps the fields and unknown fields as stored', async () => {
  const respawn = { policy: 'overTime', gainMode: 'guaranteed', intervalSeconds: HOUR };
  const nodes = { ...manual, respawn };
  const stored = {
    ...STORED_NODE,
    current: 1,
    respawn: { ...respawn, lastEvaluatedWorldTime: 0 },
  };
  const { world, store, service, node } = nodeWorld({ nodeRuntime: { 'task-a': stored }, nodes });
  const attempt = {
    actor: { id: 'a1', uuid: 'Actor.a1' },
    system: { id: POOL_SYSTEM },
    environment: { id: 'env-1', craftingSystemId: POOL_SYSTEM },
    task: { id: 'task-a', nodes },
    outcome: { status: 'succeeded' },
  };
  await world.settle(service.respawnNodes({ environment: store.get('env-1'), worldTime: HOUR }));
  await world.settle(service.commitAcceptedAttempt(attempt));
  await world.settle(
    service.nodeService.restockNode({ environmentId: 'env-1', taskId: 'task-a', current: 3 })
  );
  await world.settle(
    store.update('env-1', { name: 'renamed' }, { nodeCounts: { 'task-a': { current: 2 } } })
  );
  assert.equal(node().extra, 'kept');
  const whole = { 'task-a': { ...nodes, current: 1 } };
  await world.settle(store.update('env-1', { nodeRuntime: whole }));
  assert.deepEqual(
    [node().poolWriteSeq, node().poolWriteKey, node().poolWriteChange, node().current],
    [4, FIELDS.poolWriteKey, -2, 1]
  );
});

// A respawn is a non-keyed writer, so the sequence the replayed write planned (3) stays behind it.
for (const [rule, gain] of [
  ['fixed(2)', { gainMode: 'guaranteed', gainAmount: '2' }],
  ['refill', { gainMode: 'refill' }],
]) {
  test(`a ${rule} respawn keeps the fields, and the keyed write it follows stays applied`, async () => {
    const respawn = { policy: 'overTime', intervalSeconds: HOUR, ...gain };
    const nodes = { ...manual, respawn };
    const landed = { poolWriteSeq: 4, poolWriteKey: NODE_KEY, poolWriteChange: -2 };
    const stored = {
      ...STORED_NODE,
      ...landed,
      current: 1,
      respawn: { ...respawn, lastEvaluatedWorldTime: 0 },
    };
    const { world, store, service, node, keyed, settingWrites } = nodeWorld({
      nodeRuntime: { 'task-a': stored },
      nodes,
    });
    await world.settle(service.respawnNodes({ environment: store.get('env-1'), worldTime: HOUR }));
    assert.deepEqual(
      [
        node().current,
        node().extra,
        node().poolWriteSeq,
        node().poolWriteKey,
        node().poolWriteChange,
      ],
      [3, 'kept', 4, NODE_KEY, -2]
    );
    const writes = settingWrites().length;
    const [replayed] = await world.settle(keyed(-2, NODE_KEY, 3));
    assert.deepEqual([replayed.change, node().current, settingWrites().length], [-2, 3, writes]);
  });
}

test('a stale whole-list save keeps the stored fields', async () => {
  const { world, store, node, keyed } = nodeWorld({ nodeRuntime: { 'task-a': STORED_NODE } });
  const stale = store.list();
  await world.settle(keyed(-1, NODE_KEY, 4));
  await world.settle(store.save(stale));
  assert.equal(poolWriteState(node(), { key: NODE_KEY, seq: 4 }), 'applied');
  assert.deepEqual(carryNodePoolWriteFields(null, [{ id: 'x' }]), [{ id: 'x' }]);
});

const RESTORE_KEY = poolWriteKeyFor('op-1', 'nodeRestore', 'node');

/** A restore overlapping a start that takes the last unit: both land; bypassed, one is lost. */
async function restoreAgainstLastUnit(bypass) {
  const { world, store, service, node, keyed } = nodeWorld({
    nodeRuntime: { 'task-a': { ...STORED_NODE, current: 1 } },
  });
  if (bypass) bypassStoreQueue(store);
  const attempt = {
    actor: { id: 'a2', uuid: 'Actor.a2' },
    system: { id: POOL_SYSTEM },
    environment: { id: 'env-1', craftingSystemId: POOL_SYSTEM },
    task: { id: 'task-a', nodes: manual },
    outcome: { status: 'succeeded' },
  };
  await world.settle(keyed(1, RESTORE_KEY, 4), service.commitAcceptedAttempt(attempt));
  return node();
}

test('a node restore and a start taking the last unit overlapping both land', async () => {
  const entry = await restoreAgainstLastUnit(false);
  assert.deepEqual([entry.current, entry.poolWriteKey], [1, RESTORE_KEY]);
});

test('with the queue bypassed the restore or the last unit taken is lost', async () => {
  const entry = await restoreAgainstLastUnit(true);
  assert.ok(entry.current !== 1 || entry.poolWriteKey !== RESTORE_KEY);
});

/** A keyed node write overlapping a restock: both land in the queue; bypassed, one is lost. */
async function keyedAgainstRestock(bypass) {
  const { world, store, service, node, keyed } = nodeWorld({
    nodeRuntime: { 'task-a': STORED_NODE },
  });
  if (bypass) bypassStoreQueue(store);
  await world.settle(
    service.nodeService.restockNode({
      environmentId: 'env-1',
      taskId: 'task-a',
      current: 3,
    }),
    keyed(-1, NODE_KEY, 4)
  );
  return node();
}

test('a keyed node write and a restock overlapping both land', async () => {
  const entry = await keyedAgainstRestock(false);
  assert.deepEqual([entry.current, entry.poolWriteKey], [2, NODE_KEY]);
});

test('with the queue bypassed the keyed node write or the restock is lost', async () => {
  const entry = await keyedAgainstRestock(true);
  assert.ok(entry.current !== 2 || entry.poolWriteKey !== NODE_KEY);
});

function interactableWorld({ fail = null } = {}) {
  const world = createPoolWorld();
  const visible = {
    interactableType: 'gatheringTask',
    taskNodeLink: 'unlinked',
    node: { ...STORED_NODE },
  };
  const updates = [];
  const behavior = {
    type: 'fabricate.interactable',
    get system() {
      return structuredClone(visible);
    },
    async update(update) {
      updates.push(structuredClone(update));
      // ObjectField merge: a sent node's keys merge into the stored node.
      const land = () => Object.assign(visible.node, structuredClone(update.system.node));
      if (fail === 'before') throw new Error('rejected');
      if (fail === 'after') {
        land();
        throw new Error('lost answer');
      }
      land();
    },
  };
  const service = new GatheringNodeService({
    getConfig: () => ({ systems: {} }),
    resolveRegionBehavior: () => behavior,
  });
  const ref = { sceneId: 'scene', regionId: 'region', behaviorId: 'behavior' };
  const keyed = (delta, seq = 4) =>
    service.applyKeyedNodeChange({
      scope: 'interactable',
      interactableRef: ref,
      delta,
      key: NODE_KEY,
      seq,
    });
  return { world, visible, updates, keyed };
}

test('a keyed interactable write is one behaviour update, once per key', async () => {
  const { world, visible, updates, keyed } = interactableWorld();
  await world.settle(keyed(-1), keyed(-1));
  assert.equal(updates.length, 1);
  assert.deepEqual(
    [visible.node.current, visible.node.poolWriteSeq, visible.node.extra],
    [1, 5, 'kept']
  );
});

test('a rejected interactable write is applied only when its key landed', async () => {
  const lost = interactableWorld({ fail: 'before' });
  await assert.rejects(lost.world.settle(lost.keyed(-1)), /rejected/);
  assert.equal(lost.visible.node.current, 2);
  const landed = interactableWorld({ fail: 'after' });
  const [answer] = await landed.world.settle(landed.keyed(-1));
  assert.deepEqual([answer.change, landed.visible.node.current], [-1, 1]);
});

test('a keyed interactable write with no behaviour to write needs recovery', async () => {
  const service = new GatheringNodeService({ getConfig: () => ({ systems: {} }) });
  await assert.rejects(
    service.applyKeyedNodeChange({
      scope: 'interactable',
      interactableRef: {},
      delta: -1,
      key: NODE_KEY,
      seq: 0,
    }),
    { code: 'RECOVERY_REQUIRED' }
  );
});
