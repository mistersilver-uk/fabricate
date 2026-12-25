/**
 * Focused unit coverage for `GatheringNodeService` — the finite resource-node subsystem
 * extracted from `GatheringRichStateService`.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { buildInteractableBehaviorSystem } from '../src/canvas/regions/interactableRegionFlags.js';
import { GatheringNodeService } from '../src/systems/GatheringNodeService.js';

import { fakeEnvironmentStore } from './helpers/fakeEnvironmentStore.js';

const HOUR = 3600;
const SYS = 'sys-node';

function libraryTask(overrides = {}) {
  return {
    id: 'lib-1',
    name: 'Mine Ore',
    enabled: true,
    dropRows: [],
    nodes: {
      enabled: true,
      max: 3,
      current: 3,
      depletionTiming: 'onStart',
      respawn: { policy: 'manual' },
      ...overrides
    }
  };
}

function makeService({
  store = null,
  config = { systems: { [SYS]: { tasks: [libraryTask()] } } },
  rolls = [1],
  evaluate = null,
  resolveRegionBehavior = null,
  writeInteractableBehavior = null
} = {}) {
  let rollIdx = 0;
  const hooks = [];
  const service = new GatheringNodeService({
    environmentStore: store,
    getConfig: () => config,
    secondsPerUnit: () => HOUR,
    rollD100: () => rolls[rollIdx++] ?? 1,
    evaluateExpression: evaluate ? async (p) => evaluate(p) : null,
    callHook: (name, payload) => hooks.push({ name, payload, writesSoFar: store?.writes.length }),
    nowWorldTime: () => 0,
    resolveRegionBehavior,
    writeInteractableBehavior
  });
  return { service, hooks };
}

/** One unwritten environment-pool respawn step, as `respawnNodes` takes it per pool. */
async function respawnOnce(service, node, now) {
  return service._respawnWithRolls(node, now, await service._prerollRespawn(node, now));
}

// --- _currentNodeState -----------------------------------------------------

test('_currentNodeState returns the runtime pool when present', () => {
  const { service } = makeService();
  const env = { id: 'env-1', craftingSystemId: SYS, nodeRuntime: { 'lib-1': { current: 1, max: 3 } } };
  assert.deepEqual(service._currentNodeState(env, 'lib-1'), { current: 1, max: 3 });
});

test('_currentNodeState seeds a fresh full pool from library config when no runtime', () => {
  const { service } = makeService();
  const env = { id: 'env-1', craftingSystemId: SYS, nodeRuntime: {} };
  const state = service._currentNodeState(env, 'lib-1');
  assert.equal(state.max, 3);
  assert.equal(state.current, 3, 'fresh pool starts full');
});

test('_currentNodeState returns null when the task has no node config', () => {
  const { service } = makeService({ config: { systems: { [SYS]: { tasks: [{ id: 'lib-1' }] } } } });
  assert.equal(service._currentNodeState({ craftingSystemId: SYS, nodeRuntime: {} }, 'lib-1'), null);
});

// --- _libraryNodeConfigs ---------------------------------------------------

test('_libraryNodeConfigs indexes only tasks carrying node configs', () => {
  const { service } = makeService({
    config: { systems: { [SYS]: { tasks: [libraryTask(), { id: 'lib-2' }] } } }
  });
  const map = service._libraryNodeConfigs(SYS);
  assert.equal(map.size, 1);
  assert.ok(map.has('lib-1'));
});

// --- _mergeNodeConfigState -------------------------------------------------

test('_mergeNodeConfigState keeps library capacity authoritative and clamps current', () => {
  const { service } = makeService();
  const libNode = { enabled: true, max: 5, current: 5, respawn: { policy: 'overTime', gainMode: 'guaranteed' } };
  const stored = { max: 99, current: 8, respawn: { lastEvaluatedWorldTime: 42, lastRoll: { rolls: [3] } } };
  const merged = service._mergeNodeConfigState(libNode, stored);
  assert.equal(merged.max, 5, 'capacity is library config');
  assert.equal(merged.current, 5, 'stored current clamped to library max');
  assert.equal(merged.respawn.policy, 'overTime', 'policy from library');
  assert.equal(merged.respawn.lastEvaluatedWorldTime, 42, 'anchor preserved from state');
  assert.deepEqual(merged.respawn.lastRoll, { rolls: [3] });
});

test('_mergeNodeConfigState falls back to stored when the library task was deleted', () => {
  const { service } = makeService();
  const stored = { max: 3, current: 1 };
  assert.equal(service._mergeNodeConfigState(null, stored), stored);
});

// --- restockNode -----------------------------------------------------------

test('restockNode tops up a regenerating pool and fires the hook', async () => {
  const env = { id: 'env-1', craftingSystemId: SYS, nodeRuntime: { 'lib-1': { enabled: true, max: 3, current: 0, respawn: { policy: 'manual' } } } };
  const store = fakeEnvironmentStore(env);
  const { service, hooks } = makeService({ store });
  const updated = await service.restockNode({ environmentId: 'env-1', taskId: 'lib-1', current: 3, max: 3 });
  assert.equal(updated.nodeRuntime['lib-1'].current, 3);
  assert.ok(hooks.some((h) => h.name === 'fabricate.gathering.nodeRestocked'));
});

test('restockNode is a no-op for a nonRegenerating pool (no write, no hook)', async () => {
  const config = { systems: { [SYS]: { tasks: [libraryTask({ respawn: { policy: 'nonRegenerating' } })] } } };
  const env = { id: 'env-1', craftingSystemId: SYS, nodeRuntime: { 'lib-1': { enabled: true, max: 3, current: 0, respawn: { policy: 'nonRegenerating' } } } };
  const store = fakeEnvironmentStore(env);
  const { service, hooks } = makeService({ store, config });
  const result = await service.restockNode({ environmentId: 'env-1', taskId: 'lib-1', current: 3 });
  assert.equal(result.current, 0, 'returned unchanged');
  assert.equal(hooks.length, 0, 'no nodeRestocked hook');
});

// --- respawnNodes ----------------------------------------------------------

test('respawnNodes regrows an overTime pool and writes the environment once', async () => {
  const config = { systems: { [SYS]: { tasks: [libraryTask({ respawn: { policy: 'overTime', gainMode: 'guaranteed', intervalUnit: 'hours', intervalAmount: 1 } })] } } };
  const env = {
    id: 'env-1',
    craftingSystemId: SYS,
    nodeRuntime: {
      'lib-1': { enabled: true, max: 3, current: 0, respawn: { policy: 'overTime', gainMode: 'guaranteed', intervalUnit: 'hours', intervalAmount: 1, lastEvaluatedWorldTime: 0 } }
    }
  };
  const store = fakeEnvironmentStore(env);
  const { service } = makeService({ store, config });
  const updated = await service.respawnNodes({ environment: env, worldTime: 2 * HOUR });
  assert.equal(updated.nodeRuntime['lib-1'].current, 2, '+1 per elapsed hour');
});

test('respawnNodes returns null when nothing changed', async () => {
  const env = { id: 'env-1', craftingSystemId: SYS, nodeRuntime: { 'lib-1': { enabled: true, max: 3, current: 3, respawn: { policy: 'manual' } } } };
  const store = fakeEnvironmentStore(env);
  const { service } = makeService({ store });
  assert.equal(await service.respawnNodes({ environment: env, worldTime: 10 * HOUR }), null);
});

// --- environment respawn step (chance gain + hook) -------------------------------------

test('respawnNodes adds chance-mode gains, persists rolls, and fires the hook after its write', async () => {
  const respawn = { policy: 'overTime', gainMode: 'chance', intervalUnit: 'hours', intervalAmount: 1, chance: 0.5 };
  const config = { systems: { [SYS]: { tasks: [libraryTask({ max: 5, respawn })] } } };
  const env = { id: 'env-1', craftingSystemId: SYS, nodeRuntime: { 'lib-1': { enabled: true, max: 5, current: 0, respawn: { ...respawn, lastEvaluatedWorldTime: 0 } } } };
  const store = fakeEnvironmentStore(env);
  const { service, hooks } = makeService({ store, config, rolls: [30, 80, 10] }); // hit, miss, hit → +2
  const updated = await service.respawnNodes({ environment: env, worldTime: 3 * HOUR });
  assert.equal(updated.nodeRuntime['lib-1'].current, 2);
  const hook = hooks.find((h) => h.name === 'fabricate.gathering.nodeRespawned');
  assert.equal(hook.payload.amount, 2);
  assert.equal(hook.writesSoFar, 1, 'the hook follows the write');
});

test('environment respawn step short-circuits for a non-overTime policy', async () => {
  const { service } = makeService();
  const node = { current: 1, max: 5, respawn: { policy: 'manual' } };
  const result = await respawnOnce(service, node, 5 * HOUR);
  assert.equal(result.changed, false);
  assert.equal(result.node, node);
});

test('environment respawn step (expression) pre-rolls per interval via the evaluator', async () => {
  const { service } = makeService({ evaluate: () => 2 });
  const node = { current: 0, max: 10, enabled: true, respawn: { policy: 'overTime', gainMode: 'expression', amountExpression: '2', intervalUnit: 'hours', intervalAmount: 1, lastEvaluatedWorldTime: 0 } };
  const { node: next } = await respawnOnce(service, node, 2 * HOUR);
  assert.equal(next.current, 4, '2 intervals × rolled 2');
});

// --- a null anchor must not pre-roll expression amounts ---------

/**
 * A depleted `expression` pool whose accrual anchor is an explicit `null` — the shape
 * `normalizeRespawn` persists for a pool that has never been evaluated.
 */
function nullAnchoredExpressionPool() {
  return {
    current: 0,
    max: 5,
    enabled: true,
    respawn: {
      policy: 'overTime',
      gainMode: 'expression',
      amountExpression: '1d4',
      intervalUnit: 'hours',
      intervalAmount: 1,
      lastEvaluatedWorldTime: null
    }
  };
}

/** A service whose expression evaluator counts every real evaluation. */
function countingEvaluatorService() {
  let evaluations = 0;
  const { service } = makeService({
    evaluate: () => {
      evaluations += 1;
      return 2;
    }
  });
  return { service, evaluations: () => evaluations };
}

// These cases assert the COUNT of expression evaluations, not the resulting pool state: the state
// is correct either way (the math's seed branch consumes none of the pre-rolls), so the
// evaluation count is the only signal.

test('environment respawn step: a null-anchored expression pool pre-rolls nothing on its seeding tick', async () => {
  const { service, evaluations } = countingEvaluatorService();
  const { node: next } = await respawnOnce(service, nullAnchoredExpressionPool(), 500 * HOUR);
  assert.equal(evaluations(), 0, 'environment respawn step must roll no expression amounts on the seeding tick');
  assert.equal(next.respawn.lastEvaluatedWorldTime, 500 * HOUR, 'the tick seeds the anchor at now');
});

test('respawnInteractableNode: a null-anchored expression pool pre-rolls nothing on its seeding tick', async () => {
  const { service, evaluations } = countingEvaluatorService();
  const { node: next } = await service.respawnInteractableNode({
    node: nullAnchoredExpressionPool(),
    worldTime: 500 * HOUR
  });
  assert.equal(evaluations(), 0, 'respawnInteractableNode must roll no expression amounts on the seeding tick');
  assert.equal(next.respawn.lastEvaluatedWorldTime, 500 * HOUR, 'the tick seeds the anchor at now');
});

// The positive counterpart for the scoped site: the pre-roll bound must still produce one
// evaluation per elapsed interval for an ANCHORED pool.
test('respawnInteractableNode (expression): pre-rolls per interval via the evaluator', async () => {
  const { service, evaluations } = countingEvaluatorService();
  const pool = nullAnchoredExpressionPool();
  const node = { ...pool, max: 10, respawn: { ...pool.respawn, lastEvaluatedWorldTime: 0 } };
  const { node: next } = await service.respawnInteractableNode({ node, worldTime: 2 * HOUR });
  assert.equal(evaluations(), 2, '2 elapsed intervals → 2 evaluations');
  assert.equal(next.current, 4, '2 intervals × rolled 2');
});

// The `interval > 0` half of both pre-roll guards, pinned at both sites: a legacy zero-interval
// pool must skip the block entirely.
test('a legacy zero-interval expression pool pre-rolls nothing at either site', async () => {
  const zeroInterval = () => {
    const pool = nullAnchoredExpressionPool();
    return {
      ...pool,
      respawn: { ...pool.respawn, intervalUnit: null, intervalSeconds: 0, lastEvaluatedWorldTime: 0 }
    };
  };
  const env = countingEvaluatorService();
  await respawnOnce(env.service, zeroInterval(), 5 * HOUR);
  assert.equal(env.evaluations(), 0, 'environment respawn step: no resolvable interval → the pre-roll block is skipped');

  const scoped = countingEvaluatorService();
  await scoped.service.respawnInteractableNode({ node: zeroInterval(), worldTime: 5 * HOUR });
  assert.equal(scoped.evaluations(), 0, 'respawnInteractableNode: no resolvable interval → the pre-roll block is skipped');
});

// --- _resolveNodeSource (interactable scope) -------------------------------

test('_resolveNodeSource resolves the environment pool by default', () => {
  const { service } = makeService();
  const source = service._resolveNodeSource({ environment: { id: 'env-1' }, task: { id: 'lib-1', nodes: { current: 2, max: 3 } } });
  assert.equal(source.kind, 'environment');
  assert.deepEqual(source.read(), { current: 2, max: 3 });
});

test('_resolveNodeSource resolves an unlinked interactable scoped pool and routes writes to it', async () => {
  const ref = { sceneId: 's', regionId: 'r', behaviorId: 'b' };
  const writes = [];
  const behavior = {
    type: 'fabricate.interactable',
    system: buildInteractableBehaviorSystem({
      interactableType: 'gatheringTask',
      sourceUuid: 'Item.task-1',
      taskNodeLink: 'unlinked',
      node: { enabled: true, max: 4, current: 4, respawn: { policy: 'manual' } }
    })
  };
  const { service } = makeService({
    resolveRegionBehavior: (r) => (r?.behaviorId === 'b' ? behavior : null),
    writeInteractableBehavior: (r, patch) => writes.push({ r, patch })
  });
  const source = service._resolveNodeSource({
    environment: { id: 'env-1' },
    task: { id: 'lib-1', nodes: { current: 1, max: 1 } },
    interactableRef: ref
  });
  assert.equal(source.kind, 'interactable');
  assert.equal(source.read().max, 4, 'self-authoritative scoped pool, no library merge');
  const receipt = await source.deplete();
  assert.equal(writes.length, 1);
  // The whole depleted pool is written, so no field of it can come from a stale read elsewhere.
  assert.deepEqual(writes[0].patch, {
    node: {
      enabled: true, max: 4, current: 3, depletionTiming: 'onStart',
      respawn: {
        policy: 'manual', gainMode: 'guaranteed', chance: 0, amountExpression: '', intervalSeconds: 0,
        lastEvaluatedWorldTime: null, nextEvaluationWorldTime: null, lastRoll: null
      }
    }
  });
  assert.deepEqual([receipt.node.current, receipt.consumed], [3, 1]);
});

test('_resolveNodeSource falls back to the environment pool when the behaviour is gone', () => {
  const { service } = makeService({ resolveRegionBehavior: () => null });
  const source = service._resolveNodeSource({
    environment: { id: 'env-1' },
    task: { id: 'lib-1', nodes: { current: 2, max: 3 } },
    interactableRef: { behaviorId: 'missing' }
  });
  assert.equal(source.kind, 'environment');
});

// --- respawnInteractableNode -----------------------------------------------

test('respawnInteractableNode regrows an overTime scoped pool with no library merge', async () => {
  const { service } = makeService({ rolls: [] });
  const node = { current: 0, max: 5, enabled: true, respawn: { policy: 'overTime', gainMode: 'guaranteed', intervalUnit: 'hours', intervalAmount: 1, lastEvaluatedWorldTime: 0 } };
  const { changed, node: next } = await service.respawnInteractableNode({ node, worldTime: 2 * HOUR });
  assert.equal(changed, true);
  assert.equal(next.current, 2);
});

test('respawnInteractableNode is a no-op for manual / nonRegenerating policies', async () => {
  const { service } = makeService();
  for (const policy of ['manual', 'nonRegenerating']) {
    const node = { current: 0, max: 5, respawn: { policy } };
    const result = await service.respawnInteractableNode({ node, worldTime: 5 * HOUR });
    assert.equal(result.changed, false);
  }
});

// --- commit evidence (who wrote the count) -----------------------------------

function scopedSource({ writeAnswer } = {}) {
  let behavior = {
    type: 'fabricate.interactable',
    system: buildInteractableBehaviorSystem({
      interactableType: 'gatheringTask',
      sourceUuid: 'Item.task-1',
      taskNodeLink: 'unlinked',
      node: { enabled: true, max: 4, current: 4, respawn: { policy: 'manual' } }
    })
  };
  const { service } = makeService({
    resolveRegionBehavior: () => behavior,
    writeInteractableBehavior: async () => writeAnswer
  });
  const source = service._resolveNodeSource({
    environment: { id: 'env-1' },
    task: { id: 'lib-1', nodes: { current: 1, max: 1 } },
    interactableRef: { sceneId: 's', regionId: 'r', behaviorId: 'b' }
  });
  return { service, source, remove: () => { behavior = null; } };
}

test('an interactable depletion written on the GM is authoritative evidence', async () => {
  const { service, source } = scopedSource();
  const evidence = await service.depleteForCommit(source, 'lib-1');
  assert.deepEqual(evidence, { taskId: 'lib-1', scope: 'interactable', consumed: 1, remaining: 3, authoritative: true });
});

test('an interactable depletion a player relays to the GM is not authoritative', async () => {
  const { service, source } = scopedSource({ writeAnswer: { relayed: true } });
  const evidence = await service.depleteForCommit(source, 'lib-1');
  assert.equal(evidence.authoritative, false, 'the GM writes the relayed node outside its queue');
  assert.equal(evidence.remaining, 3);
});

test('a local depletion with no receipt reports nothing consumed, not authoritatively', async () => {
  const { service, source, remove } = scopedSource();
  remove(); // the behaviour is deleted between the attempt's read and its write
  const evidence = await service.depleteForCommit(source, 'lib-1');
  assert.deepEqual(evidence, { taskId: 'lib-1', scope: 'interactable', consumed: 0, remaining: 4, authoritative: false });
});

// --- expression respawn rolls are bounded by the pool's room ------------------

const expressionRespawn = { policy: 'overTime', gainMode: 'expression', intervalSeconds: HOUR, amountExpression: '2' };

function countingRespawnPool(storedCurrent) {
  const config = { systems: { [SYS]: { tasks: [libraryTask({ respawn: expressionRespawn })] } } };
  const stored = { enabled: true, max: 3, current: storedCurrent, respawn: { ...expressionRespawn, lastEvaluatedWorldTime: 0 } };
  const store = fakeEnvironmentStore({ id: 'env-1', craftingSystemId: SYS, nodeRuntime: { 'lib-1': stored } });
  let evaluations = 0;
  const { service } = makeService({ store, config, evaluate: () => { evaluations += 1; return 2; } });
  const snapshot = (current) => ({ ...store.get('env-1'), nodeRuntime: { 'lib-1': { ...stored, current } } });
  return { service, store, snapshot, evaluations: () => evaluations };
}

test('a full pool rolls no expression amount', async () => {
  const pool = countingRespawnPool(3);
  await pool.service.respawnNodes({ environment: pool.snapshot(3), worldTime: 2 * HOUR });
  assert.equal(pool.evaluations(), 0);
});

test('a pool emptied since the snapshot rolls its shortfall and still regains', async () => {
  const pool = countingRespawnPool(1);
  await pool.service.respawnNodes({ environment: pool.snapshot(3), worldTime: 2 * HOUR });
  assert.equal(pool.evaluations(), 2, 'one roll per elapsed interval, up to the stored room of 2');
  assert.equal(pool.store.get('env-1').nodeRuntime['lib-1'].current, 3);
});

test('an interactable pool emptied since the snapshot rolls its shortfall and still regains', async () => {
  const visible = { interactableType: 'gatheringTask', taskNodeLink: 'unlinked', node: { enabled: true, max: 3, current: 1, respawn: { ...expressionRespawn, lastEvaluatedWorldTime: 0 } } };
  let evaluations = 0;
  const { service } = makeService({
    evaluate: () => { evaluations += 1; return 2; },
    resolveRegionBehavior: () => ({ type: 'fabricate.interactable', system: structuredClone(visible) })
  });
  const written = [];
  const result = await service.respawnInteractableNode({
    node: { ...visible.node, current: 3 },
    worldTime: 2 * HOUR,
    ref: { sceneId: 's', regionId: 'r', behaviorId: 'b' },
    write: async (node) => { written.push(node); }
  });
  assert.equal(evaluations, 2);
  assert.equal(result.node.current, 3);
  assert.equal(written.length, 1);
});
