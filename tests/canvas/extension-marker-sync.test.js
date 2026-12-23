/**
 * The active GM's reconcile of an Extension Interactable's marker `hidden` against its kind: the
 * kind's answer for a listed entry, nothing for a kind that is off or unreadable, hidden for an
 * entry that is gone, never a Token or another row's marker, and one write per scene and type.
 */

import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import {
  createExtensionMarkerSync,
  planExtensionMarkerUpdates,
} from '../../src/canvas/extensionMarkerSync.js';
import { interactableExtensions } from '../../src/canvas/interactableExtensions.js';
import { InteractableManager } from '../../src/canvas/InteractableManager.js';
import { buildExtensionBehaviorSystem } from '../../src/canvas/regions/interactableRegionFlags.js';

const COLLECTION = { Tile: 'tiles', Drawing: 'drawings', Token: 'tokens' };

let writes;
let unregisters;

const modules = { get: (id) => ({ active: true, title: id }) };

const entry = (entryId, markerHidden) => ({
  entryId,
  name: `Board ${entryId}`,
  regionName: 'Guildhall',
  markerTexture: 'board.webp',
  markerHidden,
});

function registerKind(providerId, entries) {
  const unregister = interactableExtensions.publicApi.registerInteractableKind({
    apiVersion: 1,
    providerId,
    kind: 'board',
    label: 'Downtime boards',
    listEntries: typeof entries === 'function' ? entries : () => entries,
    describePrompt: () => null,
    onInteract: () => {},
  });
  unregisters.push(unregister);
  return unregister;
}

/**
 * A scene holding one region whose rows each link a marker: `{ id, providerId, entryId, kind,
 * hidden, own, system }`, where `own: false` makes the marker name another behaviour.
 */
function sceneWith(sceneId, rows) {
  const scene = { id: sceneId, tiles: new Map(), drawings: new Map(), tokens: new Map() };
  const region = { id: 'region-1', uuid: `Scene.${sceneId}.Region.region-1`, parent: scene };
  const behaviors = rows.map((row) => {
    const documentName = row.kind ?? 'Tile';
    const markerId = `marker-${row.id}`;
    const system = {
      ...buildExtensionBehaviorSystem({
        extension: { providerId: row.providerId ?? 'fx', kind: 'board', entryId: row.entryId },
        name: 'Board',
        linkedVisual: { documentName, uuid: `Scene.${sceneId}.${documentName}.${markerId}` },
      }),
      ...row.system,
    };
    const behavior = { id: row.id, type: 'fabricate.interactable', system, parent: region };
    scene[COLLECTION[documentName]].set(markerId, {
      id: markerId,
      hidden: row.hidden === true,
      parent: scene,
      flags: {
        fabricate: {
          isInteractableVisual: true,
          linkedRegionUuid: region.uuid,
          linkedBehaviorId: row.own === false ? 'someone-else' : row.id,
        },
      },
    });
    return behavior;
  });
  region.behaviors = { contents: behaviors };
  scene.regions = { contents: [region] };
  scene.updateEmbeddedDocuments = (documentName, updates) => {
    writes.push(`${sceneId} ${documentName} ${JSON.stringify(updates)}`);
    for (const { _id, hidden } of updates) scene[COLLECTION[documentName]].get(_id).hidden = hidden;
  };
  return scene;
}

const planned = (scenes, scope = {}) =>
  planExtensionMarkerUpdates(scenes, scope).map(
    ({ scene, documentName, updates }) => `${scene.id} ${documentName} ${JSON.stringify(updates)}`
  );

const update = (scene, documentName, updates) =>
  scene.updateEmbeddedDocuments(documentName, updates);

beforeEach(() => {
  writes = [];
  unregisters = [];
  delete globalThis.fromUuidSync;
  Object.assign(globalThis, { game: { modules } });
});
afterEach(() => {
  for (const unregister of unregisters) unregister();
});

describe('what a row is reconciled to', () => {
  it("follows a listed entry's markerHidden both ways", () => {
    registerKind('fx', [entry('shown', false), entry('kept', true)]);
    const scene = sceneWith('s1', [
      { id: 'b1', entryId: 'shown', hidden: true },
      { id: 'b2', entryId: 'kept', hidden: false },
    ]);
    assert.deepEqual(planned([scene]), [
      's1 Tile [{"_id":"marker-b1","hidden":false},{"_id":"marker-b2","hidden":true}]',
    ]);
  });

  it('hides a disabled or hidden row whatever its entry says', () => {
    registerKind('fx', [entry('shown', false)]);
    const scene = sceneWith('s1', [
      { id: 'b1', entryId: 'shown', system: { state: { enabled: false, locked: false } } },
      { id: 'b2', entryId: 'shown', system: { presentation: { hidden: true } } },
    ]);
    assert.deepEqual(planned([scene]), [
      's1 Tile [{"_id":"marker-b1","hidden":true},{"_id":"marker-b2","hidden":true}]',
    ]);
  });

  it('writes nothing while the kind is not registered or cannot be read', () => {
    const rows = [
      { id: 'b1', entryId: 'shown', hidden: true },
      { id: 'b2', entryId: 'shown', hidden: false },
    ];
    const off = planned([sceneWith('s1', rows)]);
    registerKind('fx', () => {
      throw new Error('no list');
    });
    const realError = console.error;
    console.error = () => {};
    try {
      assert.deepEqual([off, planned([sceneWith('s1', rows)])], [[], []]);
    } finally {
      console.error = realError;
    }
  });

  it('hides the marker of an entry that is gone, and never shows it', () => {
    registerKind('fx', [entry('other', false)]);
    const scene = sceneWith('s1', [
      { id: 'b1', entryId: 'gone', hidden: false },
      { id: 'b2', entryId: 'gone', hidden: true },
    ]);
    assert.deepEqual(planned([scene]), ['s1 Tile [{"_id":"marker-b1","hidden":true}]']);
  });

  it("never writes a Token, another row's marker, or one that already matches", () => {
    registerKind('fx', [entry('shown', false)]);
    const scene = sceneWith('s1', [
      { id: 'b1', entryId: 'shown', kind: 'Token', hidden: true },
      { id: 'b2', entryId: 'shown', own: false, hidden: true },
      { id: 'b3', entryId: 'shown', hidden: false },
    ]);
    assert.deepEqual(planned([scene]), []);
  });

  it("reads only the named provider's rows", () => {
    registerKind('fx', [entry('shown', false)]);
    registerKind('fy', [entry('shown', false)]);
    const scene = sceneWith('s1', [
      { id: 'b1', entryId: 'shown', hidden: true },
      { id: 'b2', entryId: 'shown', providerId: 'fy', hidden: true },
    ]);
    assert.deepEqual(planned([scene], { providerId: 'fy' }), [
      's1 Tile [{"_id":"marker-b2","hidden":false}]',
    ]);
  });
});

describe('the reconcile pass', () => {
  it('makes one write per scene and document type, on every placed scene', async () => {
    registerKind('fx', [entry('shown', false)]);
    const rows = Array.from({ length: 10 }, (_, index) => ({
      id: `b${index}`,
      entryId: 'shown',
      kind: index < 6 ? 'Tile' : 'Drawing',
      hidden: true,
    }));
    const scenes = [sceneWith('viewed', rows), sceneWith('elsewhere', rows.slice(0, 2))];
    const sync = createExtensionMarkerSync({
      scenes: () => scenes,
      isActiveGM: () => true,
      update,
    });
    await sync.schedule({ providerId: 'fx' });
    assert.deepEqual(
      writes.map((line) => line.split(' [', 1)[0]),
      ['viewed Tile', 'viewed Drawing', 'elsewhere Tile']
    );
  });

  it('writes nothing on a client that is not the active GM', async () => {
    registerKind('fx', [entry('shown', false)]);
    const scenes = [sceneWith('s1', [{ id: 'b1', entryId: 'shown', hidden: true }])];
    const sync = createExtensionMarkerSync({
      scenes: () => scenes,
      isActiveGM: () => false,
      update,
    });
    await sync.schedule({});
    assert.deepEqual(writes, []);
  });

  it('merges refreshes queued behind a pass, and starts them only once it has landed', async () => {
    const list = [entry('shown', false)];
    registerKind('fx', () => list);
    registerKind('fy', [entry('shown', false)]);
    const scenes = [
      sceneWith('s1', [
        { id: 'b1', entryId: 'shown', hidden: true },
        { id: 'b2', entryId: 'shown', providerId: 'fy', hidden: true },
      ]),
    ];
    let release;
    const held = new Promise((resolve) => {
      release = resolve;
    });
    let passes = 0;
    const sync = createExtensionMarkerSync({
      scenes: () => {
        passes += 1;
        return scenes;
      },
      isActiveGM: () => true,
      // The marker changes only once the write lands, as a server round trip does.
      update: async (scene, documentName, updates) => {
        writes.push(`${scene.id} ${documentName} ${JSON.stringify(updates)}`);
        await held;
        for (const { _id, hidden } of updates) scene.tiles.get(_id).hidden = hidden;
      },
    });
    const first = sync.schedule({ providerId: 'fx' });
    await new Promise((resolve) => setImmediate(resolve));
    list[0] = entry('shown', true);
    const second = sync.schedule({ providerId: 'fx' });
    const third = sync.schedule({ providerId: 'fy' });
    await new Promise((resolve) => setImmediate(resolve));
    release();
    await Promise.all([first, second, third]);
    assert.deepEqual(
      [passes, second === third, writes],
      [
        2,
        true,
        [
          's1 Tile [{"_id":"marker-b1","hidden":false}]',
          's1 Tile [{"_id":"marker-b1","hidden":true},{"_id":"marker-b2","hidden":false}]',
        ],
      ]
    );
  });

  it('keeps going past a scene whose write is refused', async () => {
    registerKind('fx', [entry('shown', false)]);
    const scenes = ['s1', 's2'].map((id) =>
      sceneWith(id, [{ id: 'b1', entryId: 'shown', hidden: true }])
    );
    scenes[0].updateEmbeddedDocuments = () => Promise.reject(new Error('refused'));
    const sync = createExtensionMarkerSync({
      scenes: () => scenes,
      isActiveGM: () => true,
      update,
    });
    await sync.schedule({});
    assert.deepEqual(writes, ['s2 Tile [{"_id":"marker-b1","hidden":false}]']);
  });

  it('leaves out a marker deleted while an earlier write was in flight', async () => {
    registerKind('fx', [entry('kept', true)]);
    const scenes = [
      sceneWith('s1', [
        { id: 'b1', entryId: 'kept' },
        { id: 'b2', entryId: 'kept', kind: 'Drawing' },
        { id: 'b3', entryId: 'kept', kind: 'Drawing' },
      ]),
      sceneWith('s2', [
        { id: 'b1', entryId: 'kept' },
        { id: 'b2', entryId: 'kept' },
      ]),
    ];
    const sync = createExtensionMarkerSync({
      scenes: () => scenes,
      isActiveGM: () => true,
      // As Foundry does: a batch naming a document that is gone is refused whole.
      update: async (scene, documentName, updates) => {
        for (const { _id } of updates) assert.ok(scene[COLLECTION[documentName]].has(_id));
        update(scene, documentName, updates);
        scenes[0].drawings.delete('marker-b2');
        scenes[1].tiles.delete('marker-b1');
      },
    });
    await sync.schedule({});
    assert.deepEqual(writes, [
      's1 Tile [{"_id":"marker-b1","hidden":true}]',
      's1 Drawing [{"_id":"marker-b3","hidden":true}]',
      's2 Tile [{"_id":"marker-b2","hidden":true}]',
    ]);
  });

  it('stops once another GM becomes the active one', async () => {
    registerKind('fx', [entry('kept', true)]);
    const scenes = ['s1', 's2'].map((id) => sceneWith(id, [{ id: 'b1', entryId: 'kept' }]));
    const sync = createExtensionMarkerSync({
      scenes: () => scenes,
      isActiveGM: () => writes.length === 0,
      update,
    });
    await sync.schedule({});
    assert.deepEqual(writes, ['s1 Tile [{"_id":"marker-b1","hidden":true}]']);
  });
});

describe('through the manager', () => {
  let stop;
  function connect({ activeGM = true } = {}) {
    const scene = sceneWith('s1', [{ id: 'b1', entryId: 'shown', providerId: 'fz', hidden: true }]);
    const user = { id: 'gm-1', isGM: true };
    Object.assign(globalThis, {
      game: {
        user,
        users: { activeGM: activeGM ? user : { id: 'gm-2', isGM: true } },
        scenes: { contents: [scene] },
        modules,
      },
    });
    const manager = new InteractableManager({ getPromptAppClass: () => ({}) });
    stop = manager._subscribeExtensionPrompt();
    return manager;
  }
  const settle = async () => {
    for (let turn = 0; turn < 5; turn += 1) await new Promise((resolve) => setImmediate(resolve));
  };
  afterEach(() => stop?.());

  it('reconciles when a kind registers and when it refreshes, and not when it goes', async () => {
    connect();
    const list = [entry('shown', false)];
    const unregister = registerKind('fz', () => list);
    await settle();
    list[0] = entry('shown', true);
    interactableExtensions.refreshInteractables({ providerId: 'fz' });
    await settle();
    unregister();
    await settle();
    assert.deepEqual(writes, [
      's1 Tile [{"_id":"marker-b1","hidden":false}]',
      's1 Tile [{"_id":"marker-b1","hidden":true}]',
    ]);
  });

  it('hides the marker of a row disabled outside Config when the canvas is next ready', async () => {
    const hooks = {};
    const savedHooks = globalThis.Hooks;
    Object.assign(globalThis, {
      Hooks: { on: (name, handler) => (hooks[name] = handler), off: () => {} },
    });
    try {
      connect();
      const [scene] = globalThis.game.scenes.contents;
      scene.tiles.get('marker-b1').hidden = false;
      registerKind('fz', [entry('shown', false)]);
      await settle();
      const [behavior] = scene.regions.contents[0].behaviors.contents;
      behavior.system.state = { ...behavior.system.state, enabled: false };
      hooks.canvasReady();
      await settle();
      assert.deepEqual(writes, ['s1 Tile [{"_id":"marker-b1","hidden":true}]']);
    } finally {
      stop?.();
      stop = null;
      Object.assign(globalThis, { Hooks: savedHooks });
    }
  });

  it('a second GM who is not the active one writes nothing', async () => {
    connect({ activeGM: false });
    registerKind('fz', [entry('shown', false)]);
    interactableExtensions.refreshInteractables({ providerId: 'fz' });
    await settle();
    assert.deepEqual(writes, []);
  });

  it('a hidden marker that stays hidden is never written, across register and refresh', async () => {
    connect();
    globalThis.game.scenes.contents[0].tiles.get('marker-b1').hidden = true;
    registerKind('fz', [entry('shown', true)]);
    interactableExtensions.refreshInteractables({ providerId: 'fz' });
    await settle();
    assert.deepEqual(writes, []);
  });
});
