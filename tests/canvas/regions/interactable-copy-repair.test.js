/**
 * Copied scenes and regions. A duplicated Scene keeps its embedded ids (V7) and a created Region's
 * behaviours skip the creation guard (V6), so a copy arrives linked to the original's marker. The
 * active GM re-points the link to the same-id marker the copy brought, or clears it, and a copy is
 * never left able to reach the original's marker.
 */

import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { planExtensionMarkerUpdates } from '../../../src/canvas/extensionMarkerSync.js';
import { planRowRemoval } from '../../../src/canvas/interactableExtensionRows.js';
import {
  applyCopyRepair,
  planCopyRepair,
  registerCopyRepairHooks,
} from '../../../src/canvas/regions/interactableCopyRepair.js';
import { buildExtensionBehaviorSystem } from '../../../src/canvas/regions/interactableRegionFlags.js';

const COLLECTION = { Tile: 'tiles', Drawing: 'drawings', Token: 'tokens' };

function collection(docs = []) {
  const map = new Map(docs.map((doc) => [doc.id, doc]));
  return { contents: docs, get: (id) => map.get(id) ?? null, values: () => map.values() };
}

/** Writes, in order, as `<target> <type> <json>`. */
let writes = [];

function markerDoc(scene, documentName, id, ref) {
  return {
    id,
    uuid: `${scene.uuid}.${documentName}.${id}`,
    documentName,
    parent: scene,
    hidden: true,
    flags: ref
      ? {
          fabricate: {
            isInteractableVisual: true,
            linkedRegionUuid: ref.regionUuid,
            linkedBehaviorId: ref.behaviorId,
            madeMarker: true,
          },
        }
      : {},
  };
}

/**
 * A scene `sceneId` holding regions `{ id, behaviors: [{ id, link: { documentName, uuid } }] }`
 * and markers `{ documentName, id, ref: { regionUuid, behaviorId } }`.
 */
function sceneOf(sceneId, { regions = [], markers = [] } = {}) {
  const scene = { id: sceneId, uuid: `Scene.${sceneId}` };
  for (const [documentName, key] of Object.entries(COLLECTION)) {
    scene[key] = collection(
      markers
        .filter((marker) => marker.documentName === documentName)
        .map((marker) => markerDoc(scene, documentName, marker.id, marker.ref))
    );
  }
  scene.regions = collection(
    regions.map((spec) => {
      const region = { id: spec.id, uuid: `${scene.uuid}.Region.${spec.id}`, parent: scene };
      region.behaviors = collection(
        spec.behaviors.map((behavior) => ({
          id: behavior.id,
          type: behavior.type ?? 'fabricate.interactable',
          parent: region,
          system: {
            ...buildExtensionBehaviorSystem({
              extension: { providerId: 'fx', kind: 'board', entryId: 'guild' },
              name: 'Board',
              linkedVisual: behavior.link,
            }),
          },
        }))
      );
      region.updateEmbeddedDocuments = async (type, updates) => {
        writes.push(`${region.uuid} ${type} ${JSON.stringify(updates)}`);
      };
      return region;
    })
  );
  scene.updateEmbeddedDocuments = async (type, updates) => {
    writes.push(`${scene.uuid} ${type} ${JSON.stringify(updates)}`);
  };
  return scene;
}

/** The original scene `orig`, duplicated as `copy`: same embedded ids, links naming `orig`. */
function duplicated({ documentName = 'Tile', withMarker = true } = {}) {
  const ref = { regionUuid: 'Scene.orig.Region.r1', behaviorId: 'b1' };
  return sceneOf('copy', {
    regions: [
      {
        id: 'r1',
        behaviors: [{ id: 'b1', link: { documentName, uuid: `Scene.orig.${documentName}.m1` } }],
      },
    ],
    markers: withMarker ? [{ documentName, id: 'm1', ref }] : [],
  });
}

const repaired = async (scene, regions = null) => {
  writes = [];
  await applyCopyRepair(planCopyRepair(scene, regions));
  return writes;
};

describe('a duplicated scene', () => {
  for (const documentName of ['Tile', 'Drawing', 'Token']) {
    it(`re-points a behaviour and its ${documentName} marker to the copy's own`, async () => {
      assert.deepEqual(await repaired(duplicated({ documentName })), [
        `Scene.copy.Region.r1 RegionBehavior [{"_id":"b1","system":{"linkedVisual":{"uuid":"Scene.copy.${documentName}.m1","documentName":"${documentName}"}}}]`,
        `Scene.copy ${documentName} [{"_id":"m1","flags":{"fabricate":{"linkedRegionUuid":"Scene.copy.Region.r1"}}}]`,
      ]);
    });
  }

  it('clears the link of a behaviour whose marker did not come with the copy', async () => {
    assert.deepEqual(await repaired(duplicated({ withMarker: false })), [
      'Scene.copy.Region.r1 RegionBehavior [{"_id":"b1","system":{"linkedVisual":{"uuid":null,"documentName":null}}}]',
    ]);
  });

  it("clears a copied marker's reverse flag when no behaviour of the copy claims it", async () => {
    const scene = sceneOf('copy', {
      markers: [
        {
          documentName: 'Tile',
          id: 'm9',
          ref: { regionUuid: 'Scene.orig.Region.r9', behaviorId: 'b9' },
        },
      ],
    });
    assert.deepEqual(await repaired(scene), [
      'Scene.copy Tile [{"_id":"m9","flags":{"fabricate":{"isInteractableVisual":null,"linkedRegionUuid":null,"linkedBehaviorId":null,"madeMarker":null}}}]',
    ]);
  });

  it('writes nothing for a scene whose links are already its own, as an undo restores them', async () => {
    const ref = { regionUuid: 'Scene.s1.Region.r1', behaviorId: 'b1' };
    const scene = sceneOf('s1', {
      regions: [
        {
          id: 'r1',
          behaviors: [{ id: 'b1', link: { documentName: 'Tile', uuid: 'Scene.s1.Tile.m1' } }],
        },
      ],
      markers: [{ documentName: 'Tile', id: 'm1', ref }],
    });
    assert.deepEqual(await repaired(scene), []);
  });

  it('finishes a half-done repair whose marker already names the copy', async () => {
    const scene = sceneOf('copy', {
      regions: [
        {
          id: 'r1',
          behaviors: [{ id: 'b1', link: { documentName: 'Tile', uuid: 'Scene.orig.Tile.m1' } }],
        },
      ],
      markers: [
        {
          documentName: 'Tile',
          id: 'm1',
          ref: { regionUuid: 'Scene.copy.Region.r1', behaviorId: 'b1' },
        },
      ],
    });
    assert.deepEqual(await repaired(scene), [
      'Scene.copy.Region.r1 RegionBehavior [{"_id":"b1","system":{"linkedVisual":{"uuid":"Scene.copy.Tile.m1","documentName":"Tile"}}}]',
    ]);
  });

  it('clears a link to a same-id marker that names another behaviour of the region', async () => {
    const scene = sceneOf('copy', {
      regions: [
        {
          id: 'r1',
          behaviors: [{ id: 'b1', link: { documentName: 'Tile', uuid: 'Scene.orig.Tile.m1' } }],
        },
      ],
      markers: [
        {
          documentName: 'Tile',
          id: 'm1',
          ref: { regionUuid: 'Scene.orig.Region.r1', behaviorId: 'b2' },
        },
      ],
    });
    assert.deepEqual(
      (await repaired(scene)).map((line) => line.split(' [', 1)[0]),
      ['Scene.copy.Region.r1 RegionBehavior', 'Scene.copy Tile']
    );
    assert.equal(writes[0].includes('"uuid":null'), true);
  });

  it('batches each region and each marker type into one write', async () => {
    const scene = sceneOf('copy', {
      regions: [
        {
          id: 'r1',
          behaviors: ['b1', 'b2'].map((id) => ({
            id,
            link: { documentName: 'Tile', uuid: `Scene.orig.Tile.${id}` },
          })),
        },
      ],
      markers: ['b1', 'b2'].map((id) => ({
        documentName: 'Tile',
        id,
        ref: { regionUuid: 'Scene.orig.Region.r1', behaviorId: id },
      })),
    });
    assert.deepEqual(
      (await repaired(scene)).map((line) => line.split(' [', 1)[0]),
      ['Scene.copy.Region.r1 RegionBehavior', 'Scene.copy Tile']
    );
  });

  it('leaves a foreign behaviour and an unlinked interactable alone', async () => {
    const scene = sceneOf('copy', {
      regions: [
        {
          id: 'r1',
          behaviors: [
            {
              id: 'x',
              type: 'adjustDarknessLevel',
              link: { documentName: 'Tile', uuid: 'Scene.orig.Tile.m1' },
            },
            { id: 'b2', link: { documentName: null, uuid: null } },
          ],
        },
      ],
    });
    assert.deepEqual(await repaired(scene), []);
  });
});

describe("the kind's marker pass on a copy that is not yet repaired", () => {
  // A kind that lists the entry as shown, so only the guards keep a hidden marker hidden.
  const reader = {
    read: () => ({
      kind: { label: 'Boards' },
      readable: true,
      entries: [{ entryId: 'guild', markerHidden: false }],
    }),
    moduleTitle: () => 'Boards',
  };
  afterEach(() => {
    delete globalThis.fromUuidSync;
  });

  it("writes neither the original's marker nor the copy's, before or halfway through the repair", () => {
    const original = sceneOf('orig', {
      markers: [
        {
          documentName: 'Tile',
          id: 'm1',
          ref: { regionUuid: 'Scene.orig.Region.r1', behaviorId: 'b1' },
        },
      ],
    });
    const before = duplicated();
    const halfway = duplicated();
    halfway.regions.get('r1').behaviors.get('b1').system.linkedVisual.uuid = 'Scene.copy.Tile.m1';
    const plans = [];
    for (const resolve of [false, true]) {
      if (resolve) {
        Object.assign(globalThis, {
          fromUuidSync: (uuid) => (uuid === 'Scene.orig.Tile.m1' ? original.tiles.get('m1') : null),
        });
      }
      plans.push(planExtensionMarkerUpdates([before, halfway], { reader }).length);
    }
    assert.deepEqual(plans, [0, 0]);
  });

  it('reconciles the copy once the repair has landed', async () => {
    const copy = duplicated();
    const plan = planCopyRepair(copy);
    copy.regions.get('r1').behaviors.get('b1').system.linkedVisual.uuid =
      plan.behaviors[0].updates[0].system.linkedVisual.uuid;
    copy.tiles.get('m1').flags.fabricate.linkedRegionUuid =
      plan.markers[0].updates[0].flags.fabricate.linkedRegionUuid;
    assert.deepEqual(
      planExtensionMarkerUpdates([copy], { reader }).map(({ updates }) => JSON.stringify(updates)),
      ['[{"_id":"m1","hidden":false}]']
    );
  });
});

describe('a region pasted beside the original', () => {
  const ref = { regionUuid: 'Scene.s1.Region.r1', behaviorId: 'b1' };
  const scene = () =>
    sceneOf('s1', {
      regions: [
        {
          id: 'r1',
          behaviors: [{ id: 'b1', link: { documentName: 'Tile', uuid: 'Scene.s1.Tile.m1' } }],
        },
        {
          id: 'r2',
          behaviors: [{ id: 'b1', link: { documentName: 'Tile', uuid: 'Scene.s1.Tile.m1' } }],
        },
      ],
      markers: [{ documentName: 'Tile', id: 'm1', ref }],
    });

  it("clears the copy's link and never touches the original's marker", async () => {
    const s1 = scene();
    assert.deepEqual(await repaired(s1, [s1.regions.get('r2')]), [
      'Scene.s1.Region.r2 RegionBehavior [{"_id":"b1","system":{"linkedVisual":{"uuid":null,"documentName":null}}}]',
    ]);
  });

  it('cannot delete or reveal the original marker even before the repair lands', () => {
    const s1 = scene();
    // The same region pasted onto another scene, still linking the original's marker.
    const s2 = sceneOf('s2', {
      regions: [
        {
          id: 'r2',
          behaviors: [{ id: 'b1', link: { documentName: 'Tile', uuid: 'Scene.s1.Tile.m1' } }],
        },
      ],
    });
    const marker = s1.tiles.get('m1');
    Object.assign(globalThis, { fromUuidSync: (uuid) => (uuid === marker.uuid ? marker : null) });
    // A kind that lists the entry as shown, so only the guards keep the hidden marker hidden.
    const reader = {
      read: () => ({
        kind: { label: 'Boards' },
        readable: true,
        entries: [{ entryId: 'guild', markerHidden: false }],
      }),
      moduleTitle: () => 'Boards',
    };
    try {
      const removals = [s1.regions.get('r2'), s2.regions.get('r2')].map(
        (region) => planRowRemoval(region, region.behaviors.get('b1')).madeMarker
      );
      assert.deepEqual(
        [removals, planExtensionMarkerUpdates([s2], { reader })],
        [[null, null], []]
      );
    } finally {
      delete globalThis.fromUuidSync;
    }
  });
});

describe('the hooks', () => {
  let handlers;
  afterEach(() => {
    handlers = null;
  });
  function register(activeGM) {
    handlers = new Map();
    registerCopyRepairHooks({
      hooks: { on: (name, handler) => handlers.set(name, handler) },
      isActiveGM: () => activeGM,
    });
  }

  it('bind createScene and createRegion only, and never a delete hook', () => {
    register(true);
    assert.deepEqual([...handlers.keys()], ['createScene', 'createRegion']);
  });

  it('repair a duplicated scene and a created region on the active GM', async () => {
    register(true);
    writes = [];
    await handlers.get('createScene')(duplicated());
    const pasted = duplicated({ withMarker: false });
    await handlers.get('createRegion')(pasted.regions.get('r1'));
    assert.equal(writes.length, 3);
  });

  it('leave a created region linked in its own scene to no other row', async () => {
    const linked = (markers) =>
      sceneOf('orig', {
        regions: [
          {
            id: 'r9',
            behaviors: [{ id: 'b9', link: { documentName: 'Tile', uuid: 'Scene.orig.Tile.m1' } }],
          },
        ],
        markers,
      });
    for (const markers of [[], [{ documentName: 'Tile', id: 'm1' }]]) {
      const scene = linked(markers);
      assert.deepEqual(await repaired(scene, [scene.regions.get('r9')]), []);
    }
  });

  it('repair only the created region, never the rest of its scene', async () => {
    register(true);
    const scene = sceneOf('s1', {
      regions: [
        {
          id: 'r2',
          behaviors: [{ id: 'b1', link: { documentName: 'Tile', uuid: 'Scene.s0.Tile.m1' } }],
        },
      ],
      markers: [
        {
          documentName: 'Tile',
          id: 'm9',
          ref: { regionUuid: 'Scene.s0.Region.r9', behaviorId: 'b9' },
        },
      ],
    });
    writes = [];
    await handlers.get('createRegion')(scene.regions.get('r2'));
    assert.deepEqual(
      writes.map((line) => line.split(' [', 1)[0]),
      ['Scene.s1.Region.r2 RegionBehavior']
    );
  });

  it('leave the link of a region an undo brings back, whatever its marker names', async () => {
    const link = { documentName: 'Tile', uuid: 'Scene.orig.Tile.m1' };
    const ref = { regionUuid: 'Scene.orig.Region.r2', behaviorId: 'b2' };
    const scene = sceneOf('orig', {
      regions: [{ id: 'r1', behaviors: [{ id: 'b1', link }] }],
      markers: [{ documentName: 'Tile', id: 'm1', ref }],
    });
    register(true);
    const createRegion = handlers.get('createRegion');
    const region = scene.regions.get('r1');
    writes = [];
    await createRegion(region, { isUndo: true, keepId: true });
    assert.deepEqual(writes, []);
    await createRegion(region, {});
    assert.equal(writes.length, 1, 'the same region pasted is repaired');
  });

  it('write nothing on any other client', async () => {
    register(false);
    writes = [];
    await handlers.get('createScene')(duplicated());
    await handlers.get('createRegion')(duplicated().regions.get('r1'));
    assert.deepEqual(writes, []);
  });

  it('never throw into Foundry', async () => {
    register(true);
    const broken = {
      get regions() {
        throw new Error('boom');
      },
    };
    await handlers.get('createScene')(broken);
    await handlers.get('createRegion')({ parent: broken });
    assert.ok(true);
  });
});
