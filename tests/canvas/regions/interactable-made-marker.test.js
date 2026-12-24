/**
 * The made marker: a Tile or Drawing Fabricate creates starts with the interactable's `hidden`
 * and carries `madeMarker`, and Fabricate's own delete takes it only after the region or
 * behaviour delete succeeded and only while its link round-trips.
 */

import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import {
  buildMadeMarkerFlags,
  createLinkedDrawing,
  createLinkedTile,
  recreateLinkedTile,
  relinkVisual,
} from '../../../src/canvas/linkedVisuals/linkedInteractableVisual.js';
import {
  deletionPromptSuffix,
  executeInteractableRemoval,
  findMadeMarker,
  isRemovableMadeMarker,
  markerBelongsElsewhere,
} from '../../../src/canvas/regions/interactableDeletion.js';
import { syncInteractableMarkers } from '../../../src/canvas/regions/interactableMarkerDepletion.js';
import { mayApplyInteractableVisualUpdate } from '../../../src/canvas/regions/interactableRegionFlags.js';

const REGION_UUID = 'Scene.s1.Region.r1';
const TILE_UUID = 'Scene.s1.Tile.t1';
const DRAWING_UUID = 'Scene.s1.Drawing.d1';

function toolSystem(overrides = {}) {
  return {
    interactableType: 'tool',
    sourceUuid: 'Fabricate.sys1.tool.tool1',
    systemId: 'sys1',
    toolId: 'tool1',
    name: 'Forge',
    linkedVisual: { uuid: TILE_UUID, documentName: 'Tile', mode: 'marker', missingPolicy: 'warn' },
    state: {
      enabled: true,
      consumed: false,
      locked: false,
      uses: { max: null, used: 0 },
      cooldown: {},
    },
    presentation: { hidden: false },
    ...overrides,
  };
}

function behaviorWith(system) {
  return { id: 'b1', type: 'fabricate.interactable', parent: { uuid: REGION_UUID }, system };
}

function recordingScene() {
  const created = [];
  const scene = {
    created,
    tiles: new Map(),
    drawings: new Map(),
    async createEmbeddedDocuments(type, payloads) {
      const doc = { id: 'n1', uuid: `Scene.s1.${type}.n1`, ...payloads[0] };
      created.push({ type, hidden: doc.hidden, madeMarker: doc.flags?.fabricate?.madeMarker });
      return [doc];
    },
  };
  return scene;
}

function markerDoc(uuid, fabricate = {}) {
  return {
    uuid,
    flags: {
      fabricate: {
        isInteractableVisual: true,
        linkedRegionUuid: REGION_UUID,
        linkedBehaviorId: 'b1',
        madeMarker: true,
        ...fabricate,
      },
    },
  };
}

describe('a made marker starts with its interactable hidden state', () => {
  afterEach(() => {
    delete globalThis.CONFIG;
  });

  it('stamps madeMarker on the reverse flags', () => {
    const { fabricate } = buildMadeMarkerFlags({ regionUuid: REGION_UUID, behaviorId: 'b1' });
    assert.equal(fabricate.madeMarker, true);
    assert.equal(fabricate.isInteractableVisual, true);
  });

  it('creates a Tile hidden when the interactable is hidden', async () => {
    const scene = recordingScene();
    const behavior = behaviorWith(toolSystem({ presentation: { hidden: true } }));
    await createLinkedTile({
      scene,
      behavior,
      texture: 'x.webp',
      x: 0,
      y: 0,
      width: 100,
      height: 100,
    });
    assert.equal(scene.created[0].type, 'Tile');
    assert.equal(scene.created[0].hidden, true);
    assert.equal(scene.created[0].madeMarker, true);
  });

  it('creates a Drawing hidden when the interactable is disabled', async () => {
    const scene = recordingScene();
    const disabled = toolSystem({ state: { ...toolSystem().state, enabled: false } });
    await createLinkedDrawing({ scene, behavior: behaviorWith(disabled), x: 0, y: 0 });
    assert.equal(scene.created[0].type, 'Drawing');
    assert.equal(scene.created[0].hidden, true);
    assert.equal(scene.created[0].madeMarker, true);
  });

  it('creates a visible marker for a visible interactable', async () => {
    const scene = recordingScene();
    await createLinkedTile({ scene, behavior: behaviorWith(toolSystem()), texture: 'x.webp' });
    assert.equal(scene.created[0].hidden, false);
  });

  it('a revealed upgrade starts visible, and writes the marker mode with the link in one update', async () => {
    const scene = recordingScene();
    const updates = [];
    const behavior = behaviorWith(toolSystem({ presentation: { hidden: true } }));
    await recreateLinkedTile(
      behavior,
      { scene, texture: 'x.webp', reveal: true },
      {
        identify: () => ({ sceneId: 's1', regionId: 'r1', behaviorId: 'b1' }),
        applyBehaviorUpdate: (write) => {
          updates.push(JSON.stringify(write.update));
        },
      }
    );
    assert.equal(scene.created[0].hidden, false);
    assert.deepEqual(updates, [
      JSON.stringify({
        system: {
          linkedVisual: { uuid: 'Scene.s1.Tile.n1', documentName: 'Tile', mode: 'marker' },
          presentation: { hidden: false },
        },
      }),
    ]);
  });

  it('a revealed upgrade of a disabled interactable still starts hidden', async () => {
    const scene = recordingScene();
    const disabled = toolSystem({ state: { ...toolSystem().state, enabled: false } });
    await recreateLinkedTile(behaviorWith(disabled), { scene, texture: 'x.webp', reveal: true });
    assert.equal(scene.created[0].hidden, true);
  });
});

describe('a relinked marker is never a made marker', () => {
  it('the relink stamp clears madeMarker on the selected document', async () => {
    const stamps = [];
    const behavior = behaviorWith(toolSystem({ linkedVisual: null }));
    await relinkVisual(
      behavior,
      { uuid: TILE_UUID, documentName: 'Tile' },
      {
        identify: () => ({ sceneId: 's1', regionId: 'r1', behaviorId: 'b1' }),
        applyBehaviorUpdate: () => {},
        applyVisualUpdate: (write) => {
          stamps.push(write.update.flags?.fabricate?.madeMarker);
        },
      }
    );
    assert.deepEqual(stamps, [null]);
  });

  it('the stamp guard accepts a cleared madeMarker and refuses a minted one', () => {
    const stamp = (madeMarker) => ({
      flags: {
        fabricate: {
          isInteractableVisual: true,
          linkedRegionUuid: REGION_UUID,
          linkedBehaviorId: 'b1',
          madeMarker,
        },
      },
    });
    assert.equal(mayApplyInteractableVisualUpdate({ uuid: TILE_UUID }, stamp(null), null), true);
    assert.equal(mayApplyInteractableVisualUpdate({ uuid: TILE_UUID }, stamp(true), null), false);
  });
});

describe('isRemovableMadeMarker', () => {
  const behavior = behaviorWith(toolSystem());

  it('takes a stamped Tile whose link round-trips', () => {
    assert.equal(isRemovableMadeMarker(markerDoc(TILE_UUID), 'Tile', behavior), true);
  });

  it('takes a stamped Drawing whose link round-trips', () => {
    const drawn = behaviorWith(
      toolSystem({ linkedVisual: { uuid: DRAWING_UUID, documentName: 'Drawing' } })
    );
    assert.equal(isRemovableMadeMarker(markerDoc(DRAWING_UUID), 'Drawing', drawn), true);
  });

  it('never takes a Token', () => {
    const tokenUuid = 'Scene.s1.Token.k1';
    const linked = behaviorWith(
      toolSystem({ linkedVisual: { uuid: tokenUuid, documentName: 'Token' } })
    );
    assert.equal(isRemovableMadeMarker(markerDoc(tokenUuid), 'Token', linked), false);
  });

  it('leaves a marker made before the stamp, or a relinked one', () => {
    assert.equal(
      isRemovableMadeMarker(markerDoc(TILE_UUID, { madeMarker: undefined }), 'Tile', behavior),
      false
    );
    assert.equal(
      isRemovableMadeMarker(markerDoc(TILE_UUID, { madeMarker: null }), 'Tile', behavior),
      false
    );
  });

  it('leaves a stamped marker whose link no longer round-trips', () => {
    const elsewhere = behaviorWith(
      toolSystem({ linkedVisual: { uuid: 'Scene.s1.Tile.other', documentName: 'Tile' } })
    );
    assert.equal(isRemovableMadeMarker(markerDoc(TILE_UUID), 'Tile', elsewhere), false);
  });
});

// A copy keeps the original's forward link: a pasted region has new ids, and a duplicated scene
// keeps them under a new scene uuid.
describe('a copied interactable never takes the original’s marker', () => {
  const original = behaviorWith(toolSystem());
  afterEach(() => {
    delete globalThis.fromUuidSync;
  });

  for (const [copied, id, regionUuid] of [
    ['a pasted region', 'b2', 'Scene.s1.Region.r2'],
    ['a duplicated scene', 'b1', 'Scene.s2.Region.r1'],
    ['a second behaviour on the region', 'b2', REGION_UUID],
  ]) {
    it(copied, () => {
      const copy = { ...original, id, parent: { uuid: regionUuid } };
      const tile = markerDoc(TILE_UUID);
      Object.assign(globalThis, { fromUuidSync: () => tile });
      assert.equal(isRemovableMadeMarker(tile, 'Tile', copy), false);
      assert.equal(findMadeMarker(copy), null);
      assert.equal(markerBelongsElsewhere(copy), true);
      assert.equal(markerBelongsElsewhere(original), false);
    });
  }

  it('relinking a copy leaves the original’s marker flags, and relinking the original clears them', async () => {
    const tile = markerDoc(TILE_UUID);
    Object.assign(globalThis, { fromUuidSync: () => tile });
    const writesFor = async (behavior) => {
      const written = [];
      await relinkVisual(
        behavior,
        { uuid: DRAWING_UUID, documentName: 'Drawing' },
        {
          identify: () => ({ sceneId: 's1', regionId: 'r1', behaviorId: behavior.id }),
          applyVisualUpdate: ({ visualUuid }) => {
            written.push(visualUuid);
          },
        }
      );
      return written;
    };
    const copy = { ...original, id: 'b2', parent: { uuid: 'Scene.s1.Region.r2' } };
    assert.deepEqual(await writesFor(copy), [DRAWING_UUID]);
    assert.deepEqual(await writesFor(original), [TILE_UUID, DRAWING_UUID]);
  });

  it('a marker with no Fabricate flags belongs to nobody else', () => {
    Object.assign(globalThis, { fromUuidSync: () => ({ uuid: TILE_UUID }) });
    assert.equal(markerBelongsElsewhere(original), false);
  });
});

describe('findMadeMarker reads the marker before anything is deleted', () => {
  afterEach(() => {
    delete globalThis.fromUuidSync;
  });

  it('answers the linked made marker', () => {
    const tile = markerDoc(TILE_UUID);
    Object.assign(globalThis, { fromUuidSync: (uuid) => (uuid === TILE_UUID ? tile : null) });
    assert.equal(findMadeMarker(behaviorWith(toolSystem()))?.uuid, TILE_UUID);
  });

  it('answers null for a GM tile relinked as the marker', () => {
    const tile = markerDoc(TILE_UUID, { madeMarker: null });
    Object.assign(globalThis, { fromUuidSync: () => tile });
    assert.equal(findMadeMarker(behaviorWith(toolSystem())), null);
  });
});

describe('executeInteractableRemoval', () => {
  // Foundry resolves a delete another module's `preDelete` hook refused as it does any other.
  const refusing = (id) => {
    const doc = { id, delete: async () => {} };
    return Object.assign(doc, { collection: new Map([[id, doc]]) });
  };

  it('answers that a region or behaviour another module kept was not removed', async () => {
    const marker = refusing('m-1');
    const kept = { removed: false, markerRemoved: false };
    assert.deepEqual(
      await executeInteractableRemoval(
        refusing('r-1'),
        { scope: 'region' },
        { madeMarker: marker }
      ),
      kept
    );
    const region = {
      id: 'r-2',
      behaviors: new Map([['b-1', { id: 'b-1' }]]),
      deleteEmbeddedDocuments: async () => [],
      unsetFlag: async () =>
        assert.fail('the stamp was cleared from a region still holding the row'),
    };
    const plan = { scope: 'behavior', behaviorIds: ['b-1'], clearRegionOwnershipFlag: true };
    assert.deepEqual(await executeInteractableRemoval(region, plan), kept);
  });

  it('answers that a marker another module kept is still there', async () => {
    assert.deepEqual(
      await executeInteractableRemoval(
        { delete: async () => {} },
        { scope: 'region' },
        { madeMarker: refusing('m-1') }
      ),
      { removed: true, markerRemoved: false }
    );
  });

  function ownedRegion(steps, { fails = false } = {}) {
    const behavior = { id: 'b1', type: 'fabricate.interactable' };
    return {
      flags: { fabricate: { interactableRegion: true } },
      behaviors: { contents: [behavior] },
      async delete() {
        steps.push('region');
        if (fails) throw new Error('refused');
      },
    };
  }

  function marker(steps, { fails = false } = {}) {
    return {
      async delete() {
        steps.push('marker');
        if (fails) throw new Error('refused');
      },
    };
  }

  it('deletes the region first, then the made marker', async () => {
    const steps = [];
    const result = await executeInteractableRemoval(
      ownedRegion(steps),
      { scope: 'region' },
      {
        madeMarker: marker(steps),
      }
    );
    assert.deepEqual(steps, ['region', 'marker']);
    assert.equal(JSON.stringify(result), JSON.stringify({ removed: true, markerRemoved: true }));
  });

  it('leaves the marker when the region delete fails', async () => {
    const steps = [];
    const result = await executeInteractableRemoval(
      ownedRegion(steps, { fails: true }),
      { scope: 'region' },
      {
        madeMarker: marker(steps),
      }
    );
    assert.deepEqual(steps, ['region']);
    assert.equal(JSON.stringify(result), JSON.stringify({ removed: false, markerRemoved: false }));
  });

  it('reports a failed marker delete as markerRemoved false', async () => {
    const steps = [];
    const result = await executeInteractableRemoval(
      ownedRegion(steps),
      { scope: 'region' },
      {
        madeMarker: marker(steps, { fails: true }),
      }
    );
    assert.equal(JSON.stringify(result), JSON.stringify({ removed: true, markerRemoved: false }));
  });

  it('deletes only the region when there is no made marker', async () => {
    const steps = [];
    const result = await executeInteractableRemoval(ownedRegion(steps), { scope: 'region' });
    assert.deepEqual(steps, ['region']);
    assert.equal(result.markerRemoved, false);
  });
});

describe('deletionPromptSuffix', () => {
  it('names the scope and whether the made marker goes too', () => {
    assert.equal(deletionPromptSuffix({ scope: 'region' }, null), 'DeletePromptRegion');
    assert.equal(deletionPromptSuffix({ scope: 'region' }, {}), 'DeletePromptRegionMarker');
    assert.equal(deletionPromptSuffix({ scope: 'behavior' }, null), 'DeletePromptBehaviour');
    assert.equal(deletionPromptSuffix({ scope: 'behavior' }, {}), 'DeletePromptBehaviourMarker');
  });
});

describe('a native region delete leaves the marker', () => {
  it('no Fabricate hook acts on a deleted region or behaviour', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const root = join(import.meta.dirname, '../../../src');
    const hooked = readdirSync(root, { recursive: true })
      .map((file) => String(file).replaceAll('\\', '/'))
      .filter((file) => file.endsWith('.js'))
      .filter((file) =>
        /['"]delete(Region|RegionBehavior)['"]/.test(readFileSync(join(root, file), 'utf8'))
      );
    // THE PARTY SIGNALS LISTEN AND WRITE NOTHING: a region gone from under a party's marker can
    // change the realm it stands in, so they compare what they read.
    assert.deepEqual(hooked, ['bootstrap/gatheringPartySignals.js']);
  });
});

describe('the marker sync reconciles a Drawing marker too', () => {
  afterEach(() => {
    delete globalThis.fromUuidSync;
  });

  function drawingScene(system, drawing) {
    return [
      {
        drawings: new Map([['d1', drawing]]),
        regions: [{ behaviors: [{ type: 'fabricate.interactable', system }] }],
      },
    ];
  }

  it('hides a disabled interactable Drawing and never swaps its image', async () => {
    const writes = [];
    const drawing = { ...markerDoc(DRAWING_UUID), hidden: false };
    const system = {
      ...toolSystem({ interactableType: 'gatheringTask', taskId: 'task1', environmentId: 'env1' }),
      state: { ...toolSystem().state, enabled: false },
      linkedVisual: { uuid: DRAWING_UUID, documentName: 'Drawing', mode: 'marker' },
    };
    await syncInteractableMarkers({
      scenes: drawingScene(system, drawing),
      isActiveGM: () => true,
      resolveEnvironment: () => ({ id: 'env1', nodeRuntime: { task1: { current: 0 } } }),
      resolveTask: () => ({
        id: 'task1',
        img: 'a.webp',
        nodes: { enabled: true, max: 1, current: 0, depletedBehavior: { swapImage: 'b.webp' } },
      }),
      applyTileImage: (_doc, update) => {
        writes.push(JSON.stringify(update));
      },
    });
    assert.deepEqual(writes, [JSON.stringify({ hidden: true })]);
  });

  it('leaves the original’s marker alone when a copied region links it', async () => {
    const drawing = { ...markerDoc(DRAWING_UUID), hidden: false };
    const system = toolSystem({
      state: { ...toolSystem().state, enabled: false },
      linkedVisual: { uuid: DRAWING_UUID, documentName: 'Drawing', mode: 'marker' },
    });
    const writesFor = async (id, regionUuid) => {
      let writes = 0;
      const behavior = { ...behaviorWith(system), id, parent: { uuid: regionUuid } };
      await syncInteractableMarkers({
        scenes: [{ drawings: new Map([['d1', drawing]]), regions: [{ behaviors: [behavior] }] }],
        isActiveGM: () => true,
        applyTileImage: () => {
          writes += 1;
        },
      });
      return writes;
    };
    assert.equal(await writesFor('b1', REGION_UUID), 1);
    assert.equal(await writesFor('b2', 'Scene.s1.Region.r2'), 0);
    assert.equal(await writesFor('b1', 'Scene.s2.Region.r1'), 0);
  });

  it('writes nothing for an extension row', async () => {
    const writes = [];
    const drawing = { ...markerDoc(DRAWING_UUID), hidden: false };
    const system = {
      interactableType: 'extension',
      extension: { providerId: 'p', kind: 'k', entryId: 'e' },
      state: { enabled: false },
      linkedVisual: { uuid: DRAWING_UUID, documentName: 'Drawing', mode: 'marker' },
    };
    await syncInteractableMarkers({
      scenes: drawingScene(system, drawing),
      isActiveGM: () => true,
      applyTileImage: (_doc, update) => {
        writes.push(JSON.stringify(update));
      },
    });
    assert.equal(writes.length, 0);
  });
});
