/** The lab scene's `fabricate.interactable` Region Behaviours. */

import { buildInteractableSourceUuid } from '../../../src/canvas/interactableResolution.js';
import {
  buildExtensionBehaviorSystem,
  buildInteractableBehaviorSystem,
  INTERACTABLE_BEHAVIOR_SUBTYPE,
  UNCONFIGURED_SOURCE_UUID,
  UNCONFIGURED_SYSTEM_ID,
} from '../../../src/canvas/regions/interactableRegionFlags.js';

// A test companion's Interactable Kind, for the browser frames that show a kind's section. Core
// never names what a companion places, so the label and entries are the fixture's own words.
const LAB_KIND_ENTRIES = Object.freeze([
  { entryId: 'gate-post', name: 'Gate post', group: 'Posts', icon: 'fas fa-signs-post' },
  {
    entryId: 'mill-post',
    name: 'Mill post',
    group: 'Posts',
    icon: 'fas fa-signs-post',
    tint: 'sage',
  },
  { entryId: 'ferryman', name: 'The ferryman', group: 'People', icon: 'fas fa-user' },
]);

// A second kind for the `many` state, whose long entry name shows how the picker trims one.
const LAB_PEOPLE_ENTRIES = Object.freeze([
  {
    entryId: 'warden',
    name: 'The warden of the lower mill race, its sluices, its weirs and the eel traps below the falls',
    group: 'People',
  },
  { entryId: 'miller', name: 'The miller', group: 'People' },
]);

function labKind(registry, { kind, label, listEntries }) {
  return registry.publicApi.registerInteractableKind({
    apiVersion: 1,
    providerId: 'fabricate',
    kind,
    label,
    listEntries,
    describePrompt: () => null,
    onInteract: () => {},
  });
}

const asListed = (entries) => () =>
  entries.map((entry) => ({
    ...entry,
    regionName: 'Lab signpost',
    markerTexture: 'icons/svg/sun.svg',
    markerHidden: false,
  }));

/**
 * Register the lab's test kinds on `registry`, and answer one unregister for them all.
 * - `populated` lists three entries in two groups, and `empty` lists none.
 * - `placed` lists the three, adds a kind whose entries cannot be read, and puts both kinds' rows
 *   on the lab scene in place of the library rows.
 * - `many` adds a second listed kind, so the promote card has four source types.
 * - `bare` is `populated` on a scene with no region.
 */
export function registerLabInteractableKind(registry, state = 'populated') {
  const scene = globalThis.game?.scenes?.get?.(LAB_INTERACTABLE_SCENE_ID);
  if (state === 'placed') seedLabExtensionRows(scene);
  if (state === 'bare' && scene) scene.regions = collectionOf([]);
  const entries = state === 'empty' ? [] : LAB_KIND_ENTRIES;
  const unregisters = [
    labKind(registry, {
      kind: 'lab-posts',
      label: 'Lab signposts',
      listEntries: asListed(entries),
    }),
  ];
  if (state === 'placed') {
    const listEntries = () => {
      throw new Error('the lab notices kind does not answer');
    };
    unregisters.push(labKind(registry, { kind: 'lab-notices', label: 'Lab notices', listEntries }));
  }
  if (state === 'many') {
    const listEntries = asListed(LAB_PEOPLE_ENTRIES);
    unregisters.push(
      labKind(registry, { kind: 'lab-people', label: 'Lab townsfolk', listEntries })
    );
  }
  return () => {
    for (const unregister of unregisters) unregister();
  };
}

/** The scene `labWorld.js` declares, and the only one the canvas windows read. */
export const LAB_INTERACTABLE_SCENE_ID = 'lab-scene';

/** The region `labWorld.js` declares, which every seeded behaviour hangs off. */
const LAB_INTERACTABLE_REGION_ID = 'deep-gate';

/** The behaviour refs a case can open the config panel against, by NAME rather than by id. */
export const LAB_INTERACTABLE_REFS = Object.freeze({
  configured: Object.freeze({
    sceneId: LAB_INTERACTABLE_SCENE_ID,
    regionId: LAB_INTERACTABLE_REGION_ID,
    behaviorId: 'deep-gate-forage',
  }),
  unconfigured: Object.freeze({
    sceneId: LAB_INTERACTABLE_SCENE_ID,
    regionId: LAB_INTERACTABLE_REGION_ID,
    behaviorId: 'deep-gate-draft',
  }),
  tool: Object.freeze({
    sceneId: LAB_INTERACTABLE_SCENE_ID,
    regionId: LAB_INTERACTABLE_REGION_ID,
    behaviorId: 'deep-gate-cache',
  }),
  locked: Object.freeze({
    sceneId: LAB_INTERACTABLE_SCENE_ID,
    regionId: LAB_INTERACTABLE_REGION_ID,
    behaviorId: 'deep-gate-cache',
  }),
  disabled: Object.freeze({
    sceneId: LAB_INTERACTABLE_SCENE_ID,
    regionId: LAB_INTERACTABLE_REGION_ID,
    behaviorId: 'deep-gate-lost',
  }),
  // The kind's rows `placed` seeds: one listed, one whose kind is not registered.
  extension: Object.freeze({
    sceneId: LAB_INTERACTABLE_SCENE_ID,
    regionId: LAB_INTERACTABLE_REGION_ID,
    behaviorId: 'deep-gate-post',
  }),
  extensionUnreadable: Object.freeze({
    sceneId: LAB_INTERACTABLE_SCENE_ID,
    regionId: LAB_INTERACTABLE_REGION_ID,
    behaviorId: 'deep-gate-shy',
  }),
  extensionOff: Object.freeze({
    sceneId: LAB_INTERACTABLE_SCENE_ID,
    regionId: LAB_INTERACTABLE_REGION_ID,
    behaviorId: 'deep-gate-notice',
  }),
});

// A listed entry, an entry the kind no longer lists, a kind that does not answer, and a kind no
// module registers.
const LAB_EXTENSION_ROWS = Object.freeze([
  {
    id: 'deep-gate-post',
    name: 'Gate post',
    providerId: 'fabricate',
    kind: 'lab-posts',
    entryId: 'gate-post',
  },
  {
    id: 'deep-gate-retired',
    name: 'Old post',
    providerId: 'fabricate',
    kind: 'lab-posts',
    entryId: 'retired-post',
  },
  {
    id: 'deep-gate-shy',
    name: 'Shy notice',
    providerId: 'fabricate',
    kind: 'lab-notices',
    entryId: 'shy',
  },
  {
    id: 'deep-gate-notice',
    name: 'Notice',
    providerId: 'lab-absent',
    kind: 'boards',
    entryId: 'notice',
  },
]);

/** Seed the lab kind's rows as the only rows of `scene`'s region, in place. No-op without one. */
function seedLabExtensionRows(scene) {
  const region = scene?.regions?.get?.(LAB_INTERACTABLE_REGION_ID);
  if (!region?.behaviors) return;
  const rows = LAB_EXTENSION_ROWS.map(({ id, name, providerId, kind, entryId }) =>
    behaviorDocument({
      region,
      id,
      name,
      system: buildExtensionBehaviorSystem({
        extension: { providerId, kind, entryId },
        name,
        linkedVisual: { mode: 'none' },
      }),
    })
  );
  region.behaviors = collectionOf(rows);
}

/** The Tile document the tool interactable's marker resolves to. */
const MARKER_TILE_UUID = 'Scene.lab-map.Tile.deep-gate-marker';

/** A Tool id no lab crafting system carries, for the one behaviour whose source was deleted. */
const DELETED_TOOL_ID = 'deep-gate-deleted-tool';

/** A Tile uuid that resolves to NOTHING, for the one behaviour whose marker is missing. */
const DELETED_MARKER_TILE_UUID = 'Scene.lab-map.Tile.deep-gate-deleted-marker';

/**
 * A minimal Foundry collection over a fixed list.
 *
 * @param {object[]} entries The documents.
 * @returns {object} The collection.
 */
function collectionOf(entries) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  return {
    contents: entries,
    get: (id) => byId.get(String(id)) ?? null,
    find: (predicate) => entries.find((entry) => predicate(entry)) ?? null,
    filter: (predicate) => entries.filter((entry) => predicate(entry)),
    map: (mapper) => entries.map((entry) => mapper(entry)),
    forEach: (visitor) => {
      for (const entry of entries) visitor(entry);
    },
    values: () => entries.values(),
    get size() {
      return entries.length;
    },
    [Symbol.iterator]: () => entries[Symbol.iterator](),
  };
}

/**
 * The first gathering task of a crafting system that declares one, as `{ systemId, taskId }`.
 *
 * @param {object} content The built lab content.
 * @returns {{systemId: string, taskId: string}|null} The source, or null when the world has none.
 */
function firstGatheringTaskSource(content) {
  const task = (content?.gatheringConfig?.tasks ?? []).find(
    (candidate) => candidate?.id && candidate.craftingSystemId
  );
  return task ? { systemId: String(task.craftingSystemId), taskId: String(task.id) } : null;
}

/**
 * The first Tool of a crafting system that declares one, as `{ systemId, toolId }`.
 *
 * @param {object} content The built lab content.
 * @returns {{systemId: string, toolId: string}|null} The source, or null when the world has none.
 */
function firstToolSource(content) {
  for (const system of content?.systems ?? []) {
    const tool = (system?.tools ?? []).find((candidate) => candidate?.id);
    if (tool) return { systemId: String(system.id), toolId: String(tool.id) };
  }
  return null;
}

/**
 * The environment a gathering-task interactable is bound to, preferring its own system's.
 *
 * @param {object} content The built lab content.
 * @param {string} systemId The task's crafting system.
 * @returns {string|null} An environment id, or null when the world declares none.
 */
function environmentFor(content, systemId) {
  const environments = content?.environments ?? [];
  const owned = environments.find(
    (environment) => String(environment?.craftingSystemId ?? '') === systemId
  );
  const chosen = owned ?? environments[0] ?? null;
  return String(chosen?.id ?? '') || null;
}

/**
 * One `fabricate.interactable` Region Behaviour document.
 *
 * @param {object} params Behaviour fields.
 * @param {object} params.region The owning region document.
 * @param {string} params.id Behaviour id.
 * @param {string} params.name The behaviour document's own name.
 * @param {object|null} params.system Its system data, or null for a natively-added unconfigured
 * one.
 * @returns {object} The behaviour document.
 */
function behaviorDocument({ region, id, name, system }) {
  return {
    id,
    _id: id,
    uuid: `${region.uuid}.RegionBehavior.${id}`,
    name,
    type: INTERACTABLE_BEHAVIOR_SUBTYPE,
    // Spelling the schema `initial`s rather than leaving `system` empty is what the DataModel
    // does on the native path, and `isUnconfiguredInteractable` reads exactly these fields.
    system: system ?? {
      interactableType: 'tool',
      sourceUuid: UNCONFIGURED_SOURCE_UUID,
      systemId: UNCONFIGURED_SYSTEM_ID,
      toolId: null,
      taskId: null,
      environmentId: null,
      taskNodeLink: 'linked',
      node: null,
      name: '',
    },
    parent: region,
  };
}

/**
 * Seed the lab scene's interactables, in place.
 *
 * @param {object} world The lab world under construction.
 * @param {object} world.content The built lab content.
 * @param {object[]} world.scenes The scene list `labWorld.js` declares.
 * @param {Map<string, object>} [world.documents] The uuid index `fromUuidSync` resolves against.
 * @throws {Error} When the world carries no scene, region, Tool or gathering task to bind to — each
 * of which would otherwise render an empty window that publishes as evidence.
 */
export function seedLabInteractables(world) {
  const scene = (world?.scenes ?? []).find(
    (candidate) => candidate?.id === LAB_INTERACTABLE_SCENE_ID
  );
  if (!scene) throw new Error(`lab world has no "${LAB_INTERACTABLE_SCENE_ID}" scene to seed`);

  const declared = (Array.isArray(scene.regions) ? scene.regions : []).find(
    (candidate) => candidate?.id === LAB_INTERACTABLE_REGION_ID
  );
  if (!declared) {
    throw new Error(`the lab scene no longer declares a "${LAB_INTERACTABLE_REGION_ID}" region`);
  }

  const content = world.content;
  const taskSource = firstGatheringTaskSource(content);
  const toolSource = firstToolSource(content);
  if (!taskSource || !toolSource) {
    throw new Error(
      'the lab world carries no gathering task or no Tool, so no interactable could name a source ' +
        'a GM could have chosen — see firstGatheringTaskSource / firstToolSource'
    );
  }

  // The marker Tile, registered in the uuid index so `resolveLinkedVisual` takes its PRIMARY
  // `fromUuidSync` path rather than the scene-embedded fallback.
  const markerTile = {
    id: 'deep-gate-marker',
    _id: 'deep-gate-marker',
    uuid: MARKER_TILE_UUID,
    documentName: 'Tile',
    hidden: false,
    x: 1000,
    y: 1000,
    width: 200,
    height: 200,
    // A made marker of the locked Tool, so its delete confirm says the marker goes too.
    flags: {
      fabricate: {
        isInteractableVisual: true,
        linkedRegionUuid: declared.uuid,
        linkedBehaviorId: LAB_INTERACTABLE_REFS.locked.behaviorId,
        madeMarker: true,
      },
    },
  };
  scene.tiles = collectionOf([markerTile]);
  world.documents?.set?.(MARKER_TILE_UUID, markerTile);

  // The region keeps its declared identity — id, uuid, name and colour — because the manager's
  // Travel Map frames are photographs of exactly those fields.
  const region = Object.assign(declared, {
    parent: scene,
    shapes: [{ type: 'rectangle', x: 1000, y: 1000, width: 400, height: 400 }],
  });

  const forage = behaviorDocument({
    region,
    id: LAB_INTERACTABLE_REFS.configured.behaviorId,
    name: 'Deep Gate mossbed',
    system: buildInteractableBehaviorSystem({
      interactableType: 'gatheringTask',
      sourceUuid: buildInteractableSourceUuid({
        interactableType: 'gatheringTask',
        systemId: taskSource.systemId,
        referenceId: taskSource.taskId,
      }),
      systemId: taskSource.systemId,
      taskId: taskSource.taskId,
      environmentId: environmentFor(content, taskSource.systemId),
      taskNodeLink: 'linked',
      node: null,
      name: 'Deep Gate mossbed',
    }),
  });

  const cache = behaviorDocument({
    region,
    id: LAB_INTERACTABLE_REFS.locked.behaviorId,
    name: 'Sunken cache anvil',
    system: {
      ...buildInteractableBehaviorSystem({
        interactableType: 'tool',
        sourceUuid: buildInteractableSourceUuid({
          interactableType: 'tool',
          systemId: toolSource.systemId,
          referenceId: toolSource.toolId,
        }),
        systemId: toolSource.systemId,
        toolId: toolSource.toolId,
        name: 'Sunken cache anvil',
        linkedVisual: { uuid: MARKER_TILE_UUID, documentName: 'Tile', mode: 'marker' },
      }),
      // The builder always returns a freshly-enabled, unlocked state — it ignores `state`
      // entirely — so a LOCKED interactable, which is a GM action rather than a placement, is
      // applied over the built system rather than smuggled into the builder's argument.
      state: {
        enabled: true,
        consumed: false,
        locked: true,
        uses: { max: null, used: 0 },
        cooldown: { seconds: null, lastUsedWorldTime: null },
      },
    },
  });

  // The row whose marker is MISSING: same shape as `cache`, pointing at a uuid the world does not
  // carry, and disabled.
  const lost = behaviorDocument({
    region,
    id: LAB_INTERACTABLE_REFS.disabled.behaviorId,
    name: 'Collapsed shaft winch',
    system: {
      ...buildInteractableBehaviorSystem({
        interactableType: 'tool',
        sourceUuid: buildInteractableSourceUuid({
          interactableType: 'tool',
          systemId: toolSource.systemId,
          referenceId: toolSource.toolId,
        }),
        systemId: toolSource.systemId,
        toolId: toolSource.toolId,
        name: 'Collapsed shaft winch',
        linkedVisual: { uuid: DELETED_MARKER_TILE_UUID, documentName: 'Tile', mode: 'marker' },
      }),
      // Applied over the built system for the reason `cache`'s note gives: the builder always
      // returns a freshly-enabled, unlocked state and ignores `state` entirely.
      state: {
        enabled: false,
        consumed: false,
        locked: false,
        uses: { max: null, used: 0 },
        cooldown: { seconds: null, lastUsedWorldTime: null },
      },
    },
  });

  // A configured Tool whose definition was deleted: its stored name survives and its source does not.
  const orphan = behaviorDocument({
    region,
    id: 'deep-gate-orphan',
    name: 'Orphaned smelter',
    system: buildInteractableBehaviorSystem({
      interactableType: 'tool',
      sourceUuid: buildInteractableSourceUuid({
        interactableType: 'tool',
        systemId: toolSource.systemId,
        referenceId: DELETED_TOOL_ID,
      }),
      systemId: toolSource.systemId,
      toolId: DELETED_TOOL_ID,
      name: 'Orphaned smelter',
    }),
  });

  const draft = behaviorDocument({
    region,
    id: LAB_INTERACTABLE_REFS.unconfigured.behaviorId,
    name: 'Fabricate Interactable',
    system: null,
  });

  region.behaviors = collectionOf([forage, cache, lost, orphan, draft]);
  scene.regions = collectionOf([region]);
}
