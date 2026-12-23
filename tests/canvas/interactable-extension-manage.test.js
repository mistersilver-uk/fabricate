/**
 * An Extension Interactable on Fabricate's GM surfaces: how a row reads against its kind, the
 * marker a new marker for it takes, promoting a drawn region to an entry, and the one removal plan
 * Fabricate's deletes run for a region that holds such a row.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createKindReader,
  describeExtensionRow,
  extensionMarkerOptions,
  planRowRemoval,
} from '../../src/canvas/interactableExtensionRows.js';
import { createInteractableExtensions } from '../../src/canvas/interactableExtensions.js';
import {
  createLinkedDrawing,
  createLinkedTile,
  recreateLinkedTile,
} from '../../src/canvas/linkedVisuals/linkedInteractableVisual.js';
import {
  attachPromotedBehavior,
  decidePromoteExtension,
} from '../../src/canvas/regions/interactablePromote.js';
import { scanSceneInteractables } from '../../src/canvas/regions/interactableSceneScan.js';

const IDS = Object.freeze({ providerId: 'fixture', kind: 'board', entryId: 'guild' });
const ENTRY = Object.freeze({
  entryId: 'guild',
  name: 'Guildhall board',
  group: 'Noticeboards',
  regionName: 'Downtime board',
  markerTexture: 'modules/fixture/board.svg',
  markerHidden: false,
});

function registry({ entries = [ENTRY], register = true } = {}) {
  const extensions = createInteractableExtensions({
    isModuleActive: (id) => id === 'fixture',
    moduleTitle: (id) => (id === 'fixture' ? 'Fixture Boards' : id),
    isGM: () => true,
    reportError: () => {},
  });
  if (register) {
    extensions.publicApi.registerInteractableKind({
      apiVersion: 1,
      providerId: 'fixture',
      kind: 'board',
      label: 'Downtime boards',
      listEntries: typeof entries === 'function' ? entries : () => entries,
      describePrompt: () => null,
      onInteract: () => {},
    });
  }
  return extensions;
}

/** Describe options that read `extensions` through one fresh reader. */
const through = (extensions) => ({ reader: createKindReader(extensions) });

function extensionSystem(ids = IDS, linkedVisual = { mode: 'none', uuid: null }) {
  return {
    interactableType: 'extension',
    extension: { ...ids },
    sourceUuid: 'Fabricate.extension',
    systemId: 'extension',
    linkedVisual,
    state: { enabled: true, locked: false, consumed: false },
    presentation: { hidden: false },
  };
}

const TOOL_SYSTEM = Object.freeze({
  interactableType: 'tool',
  sourceUuid: 'Fabricate.s.tool.t',
  systemId: 's',
  toolId: 't',
  linkedVisual: { mode: 'none', uuid: null },
  state: { enabled: true },
  presentation: { hidden: false },
});

function behavior(id, system) {
  return { id, type: 'fabricate.interactable', system: structuredClone(system) };
}

function regionWith(behaviors, { owned = true } = {}) {
  const calls = [];
  const scene = { id: 's1', uuid: 'Scene.s1', name: 'Millbrook', tiles: new Map(), regions: [] };
  const region = {
    id: 'r1',
    uuid: 'Scene.s1.Region.r1',
    name: 'Market square',
    parent: scene,
    flags: owned ? { fabricate: { interactableRegion: true } } : {},
    behaviors: new Map(behaviors.map((entry) => [entry.id, entry])),
    delete: async () => {
      calls.push('delete region');
    },
    deleteEmbeddedDocuments: async (name, ids) => {
      calls.push(`delete ${name} ${ids.join(',')}`);
      for (const id of ids) region.behaviors.delete(id);
    },
    unsetFlag: async () => {
      calls.push('unset flag');
    },
  };
  for (const entry of behaviors) entry.parent = region;
  scene.regions.push(region);
  return { scene, region, calls };
}

describe('a new marker for an Extension Interactable', () => {
  const scene = () => {
    const created = [];
    return {
      created,
      async createEmbeddedDocuments(type, payloads) {
        created.push(`${type}:${payloads[0].hidden}`);
        return [{ id: 'm1', uuid: `Scene.s1.${type}.m1`, ...payloads[0] }];
      },
    };
  };
  const placed = (system) => ({
    ...behavior('b1', system),
    parent: { uuid: 'Scene.s1.Region.r1' },
  });

  it('is hidden unless its listed entry says markerHidden false', async () => {
    const answers = [];
    for (const markerHidden of [undefined, true, false]) {
      const host = scene();
      await createLinkedTile({ scene: host, behavior: placed(extensionSystem()), markerHidden });
      await createLinkedDrawing({ scene: host, behavior: placed(extensionSystem()), markerHidden });
      answers.push(host.created.join(','));
    }
    assert.deepEqual(answers, [
      'Tile:true,Drawing:true',
      'Tile:true,Drawing:true',
      'Tile:false,Drawing:false',
    ]);
  });

  it("leaves a tool row's marker to its own concealment", async () => {
    const host = scene();
    await createLinkedTile({ scene: host, behavior: placed(TOOL_SYSTEM) });
    assert.deepEqual(host.created, ['Tile:false']);
  });

  it('is hidden through a recreate and a reveal too', async () => {
    const host = scene();
    const deps = { identify: () => null };
    await recreateLinkedTile(placed(extensionSystem()), { scene: host, reveal: true }, deps);
    const hidden = { ...extensionSystem(), presentation: { hidden: true } };
    await recreateLinkedTile(placed(hidden), { scene: host, markerHidden: false }, deps);
    assert.deepEqual(host.created, ['Tile:true', 'Tile:true']);
  });
});

describe('an Extension Interactable row against its kind', () => {
  it('reads ready, missing, unreadable or not active, with the kind label or the module title', () => {
    const ready = describeExtensionRow(extensionSystem(), through(registry()));
    const missing = describeExtensionRow(
      extensionSystem({ ...IDS, entryId: 'gone' }),
      through(registry())
    );
    const throwing = registry({
      entries: () => {
        throw new Error('boom');
      },
    });
    const unreadable = describeExtensionRow(extensionSystem(), through(throwing));
    const notAList = describeExtensionRow(
      extensionSystem(),
      through(registry({ entries: () => 7 }))
    );
    const off = describeExtensionRow(extensionSystem(), through(registry({ register: false })));
    const absent = describeExtensionRow(
      extensionSystem({ ...IDS, providerId: 'absent' }),
      through(registry())
    );
    assert.deepEqual(
      [ready, missing, unreadable, notAList, off, absent].map(
        (row) => `${row.status}|${row.label}|${row.moduleName}|${row.entry?.name ?? ''}`
      ),
      [
        'ready|Downtime boards|Fixture Boards|Guildhall board',
        'missing|Downtime boards|Fixture Boards|',
        'unreadable|Downtime boards|Fixture Boards|',
        'unreadable|Downtime boards|Fixture Boards|',
        'kindOff|Fixture Boards|Fixture Boards|',
        'kindOff|absent|absent|',
      ]
    );
    assert.equal(describeExtensionRow(TOOL_SYSTEM, through(registry())), null);
  });

  it('asks each kind for its entries once per listing, however many rows it holds', () => {
    let reads = 0;
    const extensions = registry({
      entries: () => {
        reads += 1;
        return [ENTRY];
      },
    });
    const reader = createKindReader(extensions);
    for (const entryId of ['guild', 'gone', 'guild']) {
      describeExtensionRow(extensionSystem({ ...IDS, entryId }), { reader });
    }
    assert.equal(reads, 1);
  });

  it("gives a new marker the entry's texture and markerHidden, else hides it", () => {
    const hiddenEntry = registry({ entries: [{ ...ENTRY, markerHidden: true }] });
    const throwing = registry({
      entries: () => {
        throw new Error('boom');
      },
    });
    const options = [
      registry(),
      hiddenEntry,
      registry({ entries: [] }),
      registry({ register: false }),
      throwing,
    ].map((extensions) =>
      JSON.stringify(extensionMarkerOptions(extensionSystem(), through(extensions)))
    );
    assert.deepEqual(options, [
      JSON.stringify({ markerHidden: false, texture: 'modules/fixture/board.svg' }),
      JSON.stringify({ markerHidden: true, texture: 'modules/fixture/board.svg' }),
      JSON.stringify({ markerHidden: true }),
      JSON.stringify({ markerHidden: true }),
      JSON.stringify({ markerHidden: true }),
    ]);
    assert.equal(JSON.stringify(extensionMarkerOptions(TOOL_SYSTEM)), '{}');
  });

  it('lists in Manage with its kind, its entry name and its state', () => {
    const extensions = registry();
    const { scene } = regionWith([
      behavior('b1', extensionSystem()),
      behavior('b2', extensionSystem({ ...IDS, entryId: 'gone' })),
      behavior('b3', extensionSystem({ ...IDS, kind: 'person' })),
    ]);
    const rows = scanSceneInteractables(scene, {
      describeExtension: ({ system }) => describeExtensionRow(system, through(extensions)),
    });
    assert.deepEqual(
      rows.map((row) =>
        [row.interactableType, row.name, row.kind.label, row.kind.status, row.sourceId].join('|')
      ),
      [
        'extension|Guildhall board|Downtime boards|ready|guild',
        'extension|gone|Downtime boards|missing|gone',
        'extension|guild|Fixture Boards|kindOff|guild',
      ]
    );
  });
});

describe('promoting a drawn region to an entry', () => {
  it('builds the extension row, with its marker or region only', () => {
    const marked = decidePromoteExtension({
      extension: IDS,
      name: 'Guildhall board',
      markerKind: 'Drawing',
      center: { x: 50, y: 60 },
    });
    const regionOnly = decidePromoteExtension({ extension: IDS, visualMode: 'none' });
    assert.deepEqual(
      [
        marked.behaviorSystem.interactableType,
        marked.behaviorSystem.extension.entryId,
        marked.behaviorSystem.name,
        marked.marker.kind,
        marked.marker.center.x,
      ],
      ['extension', 'guild', 'Guildhall board', 'Drawing', 50]
    );
    assert.deepEqual(
      [regionOnly.marker, regionOnly.behaviorSystem.linkedVisual.mode],
      [null, 'none']
    );
    assert.equal(decidePromoteExtension({ extension: { ...IDS, kind: '' } }).ok, false);
  });

  it('attaches only the behaviour, and never stamps the region as Fabricate made', async () => {
    const writes = [];
    const region = {
      update: async () => {
        writes.push('update');
      },
      setFlag: async () => {
        writes.push('setFlag');
      },
      createEmbeddedDocuments: async (name, payloads) => {
        const keys = Object.keys(payloads[0]).sort((a, b) => a.localeCompare(b));
        writes.push(`${name}:${keys.join(',')}`);
        return [{ id: 'b1' }];
      },
    };
    const { behaviorSystem } = decidePromoteExtension({ extension: IDS });
    const created = await attachPromotedBehavior(region, behaviorSystem);
    assert.deepEqual([created?.id, writes], ['b1', ['RegionBehavior:system,type']]);
    region.createEmbeddedDocuments = async () => {
      throw new Error('refused');
    };
    assert.equal(await attachPromotedBehavior(region, behaviorSystem), null);
  });
});

describe('the removal plan for a region that holds an Extension Interactable', () => {
  const run = async (behaviors, targetId, options = {}) => {
    const { region, calls } = regionWith(behaviors, options);
    const { plan, madeMarker } = planRowRemoval(region, region.behaviors.get(targetId));
    const { executeInteractableRemoval } =
      await import('../../src/canvas/regions/interactableDeletion.js');
    await executeInteractableRemoval(region, plan, { madeMarker });
    return calls.join(',');
  };

  it('removes only the row asked for when an extension row shares the made region', async () => {
    const shared = () => [behavior('b1', extensionSystem()), behavior('b2', TOOL_SYSTEM)];
    assert.deepEqual(
      [await run(shared(), 'b1', {}), await run(shared(), 'b2', {})],
      ['delete RegionBehavior b1', 'delete RegionBehavior b2']
    );
  });

  it('hands the made region over to the GM when its own behaviour shares it', async () => {
    const foreign = { id: 'g1', type: 'adjustDarknessLevel', system: {} };
    assert.equal(
      await run([behavior('b1', extensionSystem()), foreign], 'b1', {}),
      'delete RegionBehavior b1,unset flag'
    );
  });

  it('takes the made region of a lone row, and never a region the GM drew', async () => {
    assert.deepEqual(
      [
        await run([behavior('b1', extensionSystem())], 'b1', {}),
        await run([behavior('b1', extensionSystem())], 'b1', { owned: false }),
      ],
      ['delete region', 'delete RegionBehavior b1']
    );
  });

  it('removes only the row, and no marker, when the planner cannot read the region', async () => {
    const { region } = regionWith([behavior('b1', extensionSystem()), behavior('b2', TOOL_SYSTEM)]);
    Object.defineProperty(region, 'parent', {
      get() {
        throw new Error('torn down');
      },
    });
    const { plan, madeMarker } = planRowRemoval(region, region.behaviors.get('b1'));
    assert.deepEqual(
      [plan.scope, plan.behaviorIds.join(','), plan.clearRegionOwnershipFlag, madeMarker],
      ['behavior', 'b1', false, null]
    );
  });

  it('keeps the provenance plan for library rows alone', async () => {
    const tools = [behavior('b1', TOOL_SYSTEM), behavior('b2', TOOL_SYSTEM)];
    assert.equal(await run(tools, 'b1', {}), 'delete region');
  });
});
