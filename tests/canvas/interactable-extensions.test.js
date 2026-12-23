/**
 * The Interactable Kind registry and placing a kind's entry: registration rules, fault
 * containment, the listing and its removal plan, and the drop-to-spawn path.
 */

import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { buildInteractableDragPayload } from '../../src/canvas/interactableDragPayload.js';
import {
  createInteractableExtensions,
  groupKindEntries,
  interactableExtensions,
  normalizeKindEntry,
  planExtensionRemoval,
} from '../../src/canvas/interactableExtensions.js';
import { InteractableManager } from '../../src/canvas/InteractableManager.js';
import { iconTextureFor } from '../../src/canvas/interactablePredicates.js';
import {
  classifyInteractableDrop,
  parseInteractableSourceUuid,
} from '../../src/canvas/interactableResolution.js';
import {
  buildRegionSpawnRequest,
  spawnInteractableRegion,
} from '../../src/canvas/interactableSpawner.js';
import { createExtensionRegistry, providerHookPayload } from '../../src/ui/extensionRegistry.js';

const ENTRY = Object.freeze({
  entryId: 'guild',
  name: 'Guildhall board',
  group: 'Noticeboards',
  regionName: 'Downtime board',
  markerTexture: 'modules/fixture/board.svg',
  markerHidden: false,
});

function descriptor(overrides = {}) {
  return {
    apiVersion: 1,
    providerId: 'fixture',
    kind: 'board',
    label: 'Downtime boards',
    listEntries: () => [ENTRY],
    describePrompt: () => null,
    onInteract: () => {},
    ...overrides,
  };
}

function registryWith(options = {}) {
  const errors = [];
  const registry = createInteractableExtensions({
    isModuleActive: (id) => id === 'fixture',
    isGM: () => true,
    getScenes: () => [],
    reportError: (message) => {
      errors.push(message);
    },
    ...options,
  });
  return { registry, errors };
}

describe('registerInteractableKind', () => {
  it('registers a kind and returns an idempotent unregister', () => {
    const { registry } = registryWith();
    const unregister = registry.publicApi.registerInteractableKind(descriptor());
    assert.equal(registry.getKind('fixture', 'board')?.label, 'Downtime boards');
    unregister();
    unregister();
    assert.equal(registry.getKind('fixture', 'board'), null);
  });

  it('refuses a duplicate providerId and kind', () => {
    const { registry } = registryWith();
    registry.publicApi.registerInteractableKind(descriptor());
    assert.throws(
      () => registry.publicApi.registerInteractableKind(descriptor()),
      /already registered/
    );
  });

  it('refuses a malformed descriptor', () => {
    const { registry } = registryWith();
    const register = (overrides) => () =>
      registry.publicApi.registerInteractableKind(descriptor(overrides));
    assert.throws(register({ apiVersion: 2 }), TypeError);
    assert.throws(register({ providerId: 'inactive' }), TypeError);
    assert.throws(register({ kind: 'Board!' }), TypeError);
    assert.throws(register({ label: ' ' }), TypeError);
    assert.throws(register({ extra: true }), TypeError);
    assert.throws(register({ listEntries: 'no' }), TypeError);
    assert.throws(register({ describePrompt: async () => null }), TypeError);
  });

  it('keeps the registration hooks silent', () => {
    const emitted = [];
    const registry = createExtensionRegistry({
      validateProvider: () => {},
      registerMethodName: 'register',
      getProviderMethodName: 'get',
      listSurfaceIdsMethodName: 'list',
      emitHook: (name, payload) => {
        emitted.push(JSON.stringify(payload));
      },
      hookPayload: (provider) => ({ key: provider.id }),
    });
    registry.publicApi.register({ id: 'a:b' })();
    assert.deepEqual(emitted, [JSON.stringify({ key: 'a:b' }), JSON.stringify({ key: 'a:b' })]);
    assert.equal(
      JSON.stringify(providerHookPayload({ id: 's', tabs: [{ id: 't' }] })),
      JSON.stringify({ schemaVersion: 1, surfaceId: 's', tabIds: ['t'] })
    );
  });

  it('is not bound to the published API', () => {
    assert.equal(globalThis.game?.fabricate?.api?.interactableExtensions, undefined);
    assert.equal(interactableExtensions.listKinds().length, 0);
  });
});

describe('a kind that fails is contained', () => {
  it('reads a throwing listEntries as no entries, and logs it once', () => {
    const { registry, errors } = registryWith();
    registry.publicApi.registerInteractableKind(
      descriptor({
        listEntries: () => {
          throw new Error('boom');
        },
      })
    );
    const record = registry.getKind('fixture', 'board');
    assert.equal(registry.readEntries(record).length, 0);
    assert.equal(registry.readEntries(record).length, 0);
    assert.equal(errors.length, 1);
  });

  it('drops a malformed or repeated entry and keeps the rest', () => {
    const { registry } = registryWith();
    registry.publicApi.registerInteractableKind(
      descriptor({
        listEntries: () => [
          ENTRY,
          { ...ENTRY, name: 'Again' },
          { ...ENTRY, entryId: 'x', markerHidden: 'no' },
        ],
      })
    );
    const entries = registry.readEntries(registry.getKind('fixture', 'board'));
    assert.deepEqual(
      entries.map((entry) => entry.name),
      ['Guildhall board']
    );
  });

  it('finds an entry only while its kind is registered', () => {
    const { registry } = registryWith();
    const ids = { providerId: 'fixture', kind: 'board', entryId: 'guild' };
    assert.equal(registry.findEntry(ids), null);
    const unregister = registry.publicApi.registerInteractableKind(descriptor());
    assert.equal(registry.findEntry(ids)?.regionName, 'Downtime board');
    assert.equal(registry.findEntry({ ...ids, entryId: 'gone' }), null);
    unregister();
    assert.equal(registry.findEntry(ids), null);
  });
});

describe('entries', () => {
  it('normalizes the fields Core reads', () => {
    assert.equal(normalizeKindEntry({ ...ENTRY, regionName: '' }), null);
    assert.equal(normalizeKindEntry({ ...ENTRY, markerTexture: undefined }), null);
    const entry = normalizeKindEntry({ ...ENTRY, group: undefined, img: 'a.webp' });
    assert.equal(entry.group, '');
    assert.equal(entry.img, 'a.webp');
    assert.equal(entry.icon, '');
  });

  it('groups rows in first-seen order', () => {
    const groups = groupKindEntries([
      { ...ENTRY, entryId: 'a', group: 'People' },
      { ...ENTRY, entryId: 'b', group: 'Noticeboards' },
      { ...ENTRY, entryId: 'c', group: 'People' },
    ]);
    assert.deepEqual(
      groups.map(
        (group) => `${group.name}:${group.entries.map((entry) => entry.entryId).join('')}`
      ),
      ['People:ac', 'Noticeboards:b']
    );
  });
});

function extensionBehavior(id, entryId, linkedVisual = { mode: 'none', uuid: null }) {
  return {
    id,
    type: 'fabricate.interactable',
    system: {
      interactableType: 'extension',
      extension: { providerId: 'fixture', kind: 'board', entryId },
      sourceUuid: 'Fabricate.extension',
      systemId: 'extension',
      linkedVisual,
      state: { enabled: true },
      presentation: { hidden: false },
    },
  };
}

function sceneWith(behaviors, { owned = true, tiles = [] } = {}) {
  const scene = {
    uuid: 'Scene.s1',
    name: 'Millbrook',
    tiles: new Map(tiles.map((tile) => [tile.id, tile])),
    regions: [],
  };
  const region = {
    uuid: 'Scene.s1.Region.r1',
    name: 'Downtime board',
    parent: scene,
    flags: owned ? { fabricate: { interactableRegion: true } } : {},
    behaviors: new Map(behaviors.map((behavior) => [behavior.id, behavior])),
  };
  for (const behavior of behaviors) behavior.parent = region;
  scene.regions.push(region);
  return { scene, region };
}

describe('listInteractables', () => {
  it('lists a kind across scenes with what its removal would take', () => {
    const tile = {
      id: 't1',
      uuid: 'Scene.s1.Tile.t1',
      flags: {
        fabricate: {
          isInteractableVisual: true,
          linkedRegionUuid: 'Scene.s1.Region.r1',
          linkedBehaviorId: 'b1',
          madeMarker: true,
        },
      },
    };
    const placed = extensionBehavior('b1', 'guild', {
      mode: 'marker',
      uuid: 'Scene.s1.Tile.t1',
      documentName: 'Tile',
    });
    const other = extensionBehavior('b2', 'mira');
    const { scene } = sceneWith([placed, other], { owned: false, tiles: [tile] });
    const { registry } = registryWith({ getScenes: () => [scene] });
    const rows = registry.publicApi.listInteractables({ providerId: 'fixture', kind: 'board' });
    assert.deepEqual(
      rows.map((row) => [row.entryId, row.marker, row.markerUuid, row.removal, row.madeMarker]),
      [
        ['guild', 'tile', 'Scene.s1.Tile.t1', 'behavior', true],
        ['mira', 'none', null, 'behavior', false],
      ]
    );
    const one = registry.publicApi.listInteractables({
      providerId: 'fixture',
      kind: 'board',
      entryId: 'mira',
    });
    assert.equal(one.length, 1);
  });

  it("reads a copied row's link to the original's marker as unresolved", () => {
    const original = {
      id: 't1',
      uuid: 'Scene.s1.Tile.t1',
      flags: {
        fabricate: {
          isInteractableVisual: true,
          linkedRegionUuid: 'Scene.s0.Region.r0',
          linkedBehaviorId: 'b1',
          madeMarker: true,
        },
      },
    };
    const copy = extensionBehavior('b1', 'guild', {
      mode: 'marker',
      uuid: 'Scene.s1.Tile.t1',
      documentName: 'Tile',
    });
    const { scene } = sceneWith([copy], { tiles: [original] });
    const { registry } = registryWith({ getScenes: () => [scene] });
    const [row] = registry.publicApi.listInteractables({ providerId: 'fixture', kind: 'board' });
    assert.deepEqual([row.marker, row.markerUuid, row.madeMarker], ['tile', null, false]);
  });

  it('answers nothing to a player', () => {
    const { scene } = sceneWith([extensionBehavior('b1', 'guild')]);
    const { registry } = registryWith({ getScenes: () => [scene], isGM: () => false });
    assert.equal(
      registry.publicApi.listInteractables({ providerId: 'fixture', kind: 'board' }).length,
      0
    );
  });

  it('plans the whole region when Fabricate made it and nothing else is on it', () => {
    const behavior = extensionBehavior('b1', 'guild');
    const { region } = sceneWith([behavior]);
    assert.equal(planExtensionRemoval(region, behavior, null).removal, 'region');
    const { region: promoted } = sceneWith([behavior], { owned: false });
    assert.equal(planExtensionRemoval(promoted, behavior, null).removal, 'behavior');
  });
});

describe('removeInteractable', () => {
  it('removes the row through Fabricate delete', async () => {
    const behavior = extensionBehavior('b1', 'guild');
    const { region } = sceneWith([behavior]);
    let deleted = 0;
    region.delete = async () => {
      deleted += 1;
    };
    const { registry } = registryWith({ resolveUuid: () => region });
    const result = await registry.publicApi.removeInteractable({
      regionUuid: region.uuid,
      behaviorId: 'b1',
    });
    assert.equal(
      JSON.stringify(result),
      JSON.stringify({ outcome: 'removed', removal: 'region', markerRemoved: false })
    );
    assert.equal(deleted, 1);
  });

  it('answers notFound, refused for a library row or a player, and failed', async () => {
    const tool = {
      id: 'b1',
      type: 'fabricate.interactable',
      system: {
        interactableType: 'tool',
        sourceUuid: 'Fabricate.s.tool.t',
        systemId: 's',
        toolId: 't',
      },
    };
    const { region } = sceneWith([tool]);
    const ref = { regionUuid: region.uuid, behaviorId: 'b1' };
    assert.equal(
      (await registryWith({ resolveUuid: () => null }).registry.publicApi.removeInteractable(ref))
        .outcome,
      'notFound'
    );
    assert.equal(
      (await registryWith({ resolveUuid: () => region }).registry.publicApi.removeInteractable(ref))
        .outcome,
      'refused'
    );
    const { region: placed } = sceneWith([extensionBehavior('b1', 'guild')]);
    let deleted = 0;
    placed.delete = async () => {
      deleted += 1;
    };
    const player = registryWith({ resolveUuid: () => placed, isGM: () => false }).registry;
    assert.equal((await player.publicApi.removeInteractable(ref)).outcome, 'refused');
    assert.equal(deleted, 0);

    const behavior = extensionBehavior('b1', 'guild');
    const { region: failing } = sceneWith([behavior]);
    failing.delete = async () => {
      throw new Error('refused');
    };
    const failed = await registryWith({
      resolveUuid: () => failing,
    }).registry.publicApi.removeInteractable(ref);
    assert.equal(failed.outcome, 'failed');
  });
});

describe('placing an entry', () => {
  const ids = { providerId: 'fixture', kind: 'board', entryId: 'guild' };
  const getExtensionEntry = (query) => (query.entryId === 'guild' ? ENTRY : null);

  it('drags the three ids, and the drop accepts only a listed entry', () => {
    const payload = buildInteractableDragPayload({
      interactableType: 'extension',
      ...ids,
      visualMode: 'none',
    });
    assert.equal(
      JSON.stringify(payload.fabricate),
      JSON.stringify({ interactableType: 'extension', ...ids, visualMode: 'none' })
    );
    assert.equal(
      buildInteractableDragPayload({ interactableType: 'extension', ...ids, kind: ' ' }),
      null
    );
    const classification = classifyInteractableDrop(payload, { getExtensionEntry });
    assert.equal(classification.interactableType, 'extension');
    assert.equal(classification.sourceUuid, 'Fabricate.extension');
    assert.equal(parseInteractableSourceUuid(classification.sourceUuid), null);
    const gone = buildInteractableDragPayload({
      interactableType: 'extension',
      ...ids,
      entryId: 'gone',
    });
    assert.equal(classifyInteractableDrop(gone, { getExtensionEntry }), null);
    assert.equal(classifyInteractableDrop(payload, {}), null);
  });

  it('uses the entry marker texture', () => {
    const classification = classifyInteractableDrop(
      buildInteractableDragPayload({ interactableType: 'extension', ...ids }),
      { getExtensionEntry }
    );
    assert.equal(iconTextureFor({ classification }), 'modules/fixture/board.svg');
  });

  function spawnDeps(calls) {
    return {
      scene: () => ({ name: 'Millbrook', createEmbeddedDocuments: () => [] }),
      gridSize: () => 100,
      iconTexture: (classification) => iconTextureFor({ classification }),
      createRegion: (_scene, data) => {
        calls.regions.push(data);
        const behavior = { id: 'b1', type: 'fabricate.interactable', update: () => {} };
        return [
          { id: 'r1', uuid: 'Scene.s1.Region.r1', ...data, behaviors: { contents: [behavior] } },
        ];
      },
      createTile: (_scene, data) => {
        calls.tiles.push(data);
        return { id: 't1', uuid: 'Scene.s1.Tile.t1' };
      },
      updateBehavior: () => {},
      deleteRegion: () => {},
      notifySpawnFailure: () => {},
    };
  }

  it('makes the region its kind names, with the extension row and the marker', async () => {
    const calls = { regions: [], tiles: [] };
    const deps = spawnDeps(calls);
    const hiddenEntry = { ...ENTRY, markerHidden: true };
    for (const entry of [ENTRY, hiddenEntry]) {
      const classification = classifyInteractableDrop(
        buildInteractableDragPayload({ interactableType: 'extension', ...ids }),
        { getExtensionEntry: () => entry }
      );
      await spawnInteractableRegion(
        buildRegionSpawnRequest({ classification, point: { x: 0, y: 0 } }, deps),
        deps
      );
    }
    assert.deepEqual(
      calls.regions.map((data) => [
        data.name,
        data.behaviors[0].system.interactableType,
        data.behaviors[0].system.extension.entryId,
      ]),
      [
        ['Downtime board', 'extension', 'guild'],
        ['Downtime board', 'extension', 'guild'],
      ]
    );
    assert.deepEqual(
      calls.tiles.map((data) => [data.texture.src, data.hidden, data.flags.fabricate.madeMarker]),
      [
        ['modules/fixture/board.svg', false, true],
        ['modules/fixture/board.svg', true, true],
      ]
    );
  });
});

describe('the manager places an entry and tells the GM where', () => {
  afterEach(() => {
    delete globalThis.game;
    delete globalThis.ui;
  });

  function harness(entry) {
    const infos = [];
    Object.assign(globalThis, {
      game: {
        user: { isGM: true },
        i18n: { format: (key, data) => `${key}|${data.name}|${data.scene}` },
      },
      ui: {
        notifications: {
          info: (message) => {
            infos.push(message);
          },
          warn: () => {},
        },
      },
    });
    const manager = new InteractableManager();
    const requests = [];
    manager._resolutionDeps = () => ({ getExtensionEntry: () => entry });
    manager._buildRegionSpawnRequest = (args) => {
      requests.push(args.classification.interactableType);
      return { tile: { hidden: entry.markerHidden } };
    };
    manager._spawnInteractableRegion = async () => ({ parent: { name: 'Millbrook' } });
    manager._spawnGatheringTask = async () => {
      requests.push('task');
    };
    return { manager, infos, requests };
  }

  const drop = (visualMode) => ({
    ...buildInteractableDragPayload({
      interactableType: 'extension',
      providerId: 'fixture',
      kind: 'board',
      entryId: 'guild',
      visualMode,
    }),
    x: 0,
    y: 0,
  });

  it('spawns without an environment step and names the scene', async () => {
    const { manager, infos, requests } = harness(ENTRY);
    assert.equal(manager._onDrop(null, drop('marker')), false);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(requests, ['extension']);
    assert.deepEqual(infos, [
      'FABRICATE.Canvas.Interactable.ExtensionPlaced|Guildhall board|Millbrook',
    ]);
  });

  it('says only GMs can see a hidden marker', async () => {
    const { manager, infos } = harness({ ...ENTRY, markerHidden: true });
    manager._onDrop(null, drop('marker'));
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(infos, [
      'FABRICATE.Canvas.Interactable.ExtensionPlacedHidden|Guildhall board|Millbrook',
    ]);
  });
});
