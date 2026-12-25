/**
 * The Interactable config panel's scoped-node writes share the pool's queue with the attempt's
 * depletion: a GM edit made while a depletion is in flight reads the pool after it, so both land.
 * The app is the real `_buildServices()` composition; its `.svelte` root, which Node cannot parse,
 * is stubbed, and Foundry's ApplicationV2 base is faked.
 */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test, { afterEach, before } from 'node:test';

import {
  resolveInteractableBehaviorByRef,
  writeInteractableBehaviorNode,
} from '../../src/canvas/interactableSocketBridge.js';
import { GatheringNodeService } from '../../src/systems/GatheringNodeService.js';

let InteractableConfigApp;

before(async () => {
  // Process-wide: every `.svelte` module this process loads from here on is an empty stub.
  registerHooks({
    load(url, context, nextLoad) {
      if (!url.endsWith('.svelte')) return nextLoad(url, context);
      return { format: 'module', source: 'export default null;', shortCircuit: true };
    },
  });
  Object.assign(globalThis, { foundry: { applications: { api: { ApplicationV2: class {} } } } });
  ({ InteractableConfigApp } = await import('../../src/ui/InteractableConfigApp.svelte.js'));
});

afterEach(() => {
  delete globalThis.game;
});

const pool = { enabled: true, max: 3, current: 3, respawn: { policy: 'manual' } };

/**
 * One behaviour in a scene graph, applied locally as the active GM. Every behaviour write waits
 * on `release`, as a document update shows only once the server answers. With `bypass` each read
 * of the panel's scene id is new, so every write lands on its own queue key.
 */
function panelGraph({ system, bypass = false }) {
  let release;
  const gate = new Promise((done) => {
    release = done;
  });
  const updates = [];
  const behavior = {
    id: 'beh1',
    type: 'fabricate.interactable',
    system: structuredClone(system),
    update: async (data) => {
      await gate;
      updates.push(structuredClone(data));
      behavior.system = { ...behavior.system, ...structuredClone(data.system) };
    },
  };
  const region = { id: 'reg1', behaviors: { get: (id) => (id === 'beh1' ? behavior : null) } };
  const scene = { id: 'scn1', regions: { get: (id) => (id === 'reg1' ? region : null) } };
  behavior.parent = region;
  region.parent = scene;
  const user = { id: 'gm', isGM: true };
  Object.assign(globalThis, {
    game: {
      user,
      users: { activeGM: user },
      scenes: { get: (id) => (String(id).startsWith('scn1') ? scene : null) },
      socket: { emit: () => assert.fail('the active GM writes in place') },
    },
  });
  let reads = 0;
  const ref = {
    get sceneId() {
      reads += 1;
      return bypass ? `scn1#${reads}` : 'scn1';
    },
    regionId: 'reg1',
    behaviorId: 'beh1',
  };
  const panel = new InteractableConfigApp({});
  panel._ref = ref;
  let refreshes = 0;
  panel._refresh = () => {
    refreshes += 1;
  };
  const nodes = new GatheringNodeService({
    getConfig: () => ({ systems: {} }),
    resolveRegionBehavior: resolveInteractableBehaviorByRef,
    writeInteractableBehavior: writeInteractableBehaviorNode,
  });
  return {
    behavior,
    updates,
    ref,
    release,
    nodes,
    services: panel._buildServices(),
    refreshes: () => refreshes,
  };
}

const unlinked = { interactableType: 'gatheringTask', taskNodeLink: 'unlinked', node: pool };
const linked = { interactableType: 'gatheringTask', taskNodeLink: 'linked', node: null };

async function editDuringDepletion(bypass) {
  const graph = panelGraph({ system: unlinked, bypass });
  const depletion = graph.nodes._depleteInteractablePool(graph.ref);
  await new Promise((done) => setImmediate(done));
  const edit = graph.services.updateScopedNode({ max: 5 });
  graph.release();
  await Promise.all([depletion, edit]);
  return graph.behavior.system.node;
}

test('a GM edit made while a depletion is in flight keeps the depletion', async () => {
  const node = await editDuringDepletion(false);
  assert.equal(node.current, 2, 'the depletion');
  assert.equal(node.max, 5, 'the edit');
});

test('with the queue bypassed the depletion is lost under the edit', async () => {
  const node = await editDuringDepletion(true);
  assert.equal(node.current, 3, 'the edit wrote the count it read before the depletion landed');
  assert.equal(node.max, 5);
});

/** Drive one action with the writes released, answering what it resolved to. */
async function drive(graph, act) {
  graph.release();
  const pending = act(graph.services);
  assert.ok(pending instanceof Promise, 'the action answers a promise');
  return pending;
}

test('linking an unlinked interactable clears its own pool, and refreshes', async () => {
  const graph = panelGraph({ system: unlinked });
  assert.equal(await drive(graph, (services) => services.setTaskNodeLink('linked')), undefined);
  assert.equal(graph.behavior.system.node, null);
  assert.equal(graph.refreshes(), 1);
});

test('unlinking an interactable seeds its own pool, and refreshes', async () => {
  const graph = panelGraph({ system: linked });
  await drive(graph, (services) => services.setTaskNodeLink('unlinked'));
  assert.equal(graph.behavior.system.taskNodeLink, 'unlinked');
  assert.equal(graph.behavior.system.node.current, 1);
  assert.equal(graph.refreshes(), 1);
});

test('a restock sets the pool count, and refreshes', async () => {
  const graph = panelGraph({ system: unlinked });
  await drive(graph, (services) => services.restockScopedNode({ current: 1 }));
  assert.equal(graph.behavior.system.node.current, 1);
  assert.equal(graph.refreshes(), 1);
});

test('a pool edit on a linked interactable writes nothing, and still refreshes', async () => {
  const graph = panelGraph({ system: linked });
  await drive(graph, (services) => services.updateScopedNode({ max: 5 }));
  assert.deepEqual(graph.updates, []);
  assert.equal(graph.refreshes(), 1);
});

test('a node write from a player is relayed to the GM, and answers that it was', async () => {
  const graph = panelGraph({ system: unlinked });
  const emitted = [];
  Object.assign(globalThis.game, {
    user: { id: 'player', isGM: false },
    socket: {
      emit: (...args) => {
        emitted.push(args);
      },
    },
  });
  const answer = await writeInteractableBehaviorNode(graph.ref, { node: { ...pool, current: 2 } });
  assert.deepEqual(answer, { relayed: true });
  assert.equal(emitted.length, 1);
  assert.deepEqual(graph.updates, [], 'nothing is written on the player client');
});

test('a pool edit stores neither an amount nor a refill on the interactable', async () => {
  for (const respawn of [
    { policy: 'overTime', gainMode: 'guaranteed', gainAmount: 3, intervalSeconds: 60 },
    { policy: 'overTime', gainMode: 'refill', intervalSeconds: 60 },
  ]) {
    const graph = panelGraph({ system: unlinked });
    await drive(graph, (services) => services.updateScopedNode({ respawn }));
    const stored = graph.behavior.system.node.respawn;
    assert.equal(stored.gainMode, 'guaranteed', respawn.gainMode);
    assert.equal(Object.hasOwn(stored, 'gainAmount'), false, respawn.gainMode);
  }
});
