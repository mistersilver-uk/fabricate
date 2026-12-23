/**
 * The Interactable Kind registry: a companion module registers a kind, and Core draws its entries
 * in Place interactables and stores what it places as an Extension Interactable. It is built on the
 * shared `createExtensionRegistry` and is not yet bound to `game.fabricate.api`, so nothing can
 * register until it is. Every provider call is fault-contained: a throw is logged once per
 * provider and read as no answer.
 */

import {
  createExtensionRegistry,
  refuseUnknownKeys,
  requireNonEmptyString,
} from '../ui/extensionRegistry.js';

import { resolveLinkedVisual } from './linkedVisuals/linkedInteractableVisual.js';
import { EXTENSION_INTERACTABLE_TYPE } from './regions/extensionInteractableIdentity.js';
import {
  executeInteractableRemoval,
  findMadeMarker,
  isRemovableMadeMarker,
  planInteractableDeletion,
} from './regions/interactableDeletion.js';
import {
  markerNamesBehavior,
  readInteractableBehaviorSystem,
} from './regions/interactableRegionFlags.js';

const KIND = 'Fabricate interactable kind';
const KIND_PATTERN = /^[a-z0-9-]{1,32}$/;
const DESCRIPTOR_KEYS = Object.freeze([
  'apiVersion',
  'providerId',
  'kind',
  'label',
  'listEntries',
  'describePrompt',
  'onInteract',
]);
const CALLBACKS = Object.freeze(['listEntries', 'describePrompt', 'onInteract']);
const REQUIRED_ENTRY_STRINGS = Object.freeze(['entryId', 'name', 'regionName', 'markerTexture']);
const OPTIONAL_ENTRY_STRINGS = Object.freeze(['img', 'icon', 'tint']);
const MARKER_NAMES = Object.freeze({ Tile: 'tile', Drawing: 'drawing', Token: 'token' });

/** The registry key of one kind. */
export function interactableKindKey(providerId, kind) {
  return `${providerId}:${kind}`;
}

function validateDescriptor(descriptor, isModuleActive) {
  if (!descriptor || typeof descriptor !== 'object') {
    throw new TypeError(`${KIND} must be an object`);
  }
  refuseUnknownKeys(descriptor, DESCRIPTOR_KEYS, KIND);
  if (descriptor.apiVersion !== 1) {
    throw new TypeError(`Unsupported ${KIND} API version: ${String(descriptor.apiVersion)}`);
  }
  requireNonEmptyString(descriptor.providerId, `${KIND} requires a non-empty providerId`);
  if (isModuleActive(descriptor.providerId) !== true) {
    throw new TypeError(`${KIND} providerId "${descriptor.providerId}" is not an active module`);
  }
  if (typeof descriptor.kind !== 'string' || !KIND_PATTERN.test(descriptor.kind)) {
    throw new TypeError(`${KIND} kind must be 1-32 lowercase letters, digits and hyphens`);
  }
  requireNonEmptyString(descriptor.label, `${KIND} requires a non-empty label`);
  for (const name of CALLBACKS) {
    if (typeof descriptor[name] !== 'function') {
      throw new TypeError(`${KIND} ${name} must be a function`);
    }
    if (descriptor[name].constructor?.name === 'AsyncFunction') {
      throw new TypeError(`${KIND} ${name} must be synchronous`);
    }
  }
}

/** PURE. One entry as Core reads it, or null when a required field is missing or malformed. */
export function normalizeKindEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  for (const field of REQUIRED_ENTRY_STRINGS) {
    if (typeof entry[field] !== 'string' || entry[field].trim() === '') return null;
  }
  if (typeof entry.markerHidden !== 'boolean') return null;
  const normalized = {
    entryId: entry.entryId.trim(),
    name: entry.name.trim(),
    group: typeof entry.group === 'string' ? entry.group.trim() : '',
    regionName: entry.regionName.trim(),
    markerTexture: entry.markerTexture.trim(),
    markerHidden: entry.markerHidden,
  };
  for (const field of OPTIONAL_ENTRY_STRINGS) {
    normalized[field] = typeof entry[field] === 'string' ? entry[field].trim() : '';
  }
  return Object.freeze(normalized);
}

/** PURE. A kind's entries in rows grouped by `group`, in first-seen order. */
export function groupKindEntries(entries) {
  const groups = new Map();
  for (const entry of entries) {
    if (!groups.has(entry.group)) groups.set(entry.group, []);
    groups.get(entry.group).push(entry);
  }
  return [...groups].map(([name, rows]) => Object.freeze({ name, entries: Object.freeze(rows) }));
}

/**
 * PURE. What Fabricate's delete would remove for one row: the whole region or only the behaviour,
 * and whether the marker goes too. The listing and the delete read this one planner.
 */
export function planExtensionRemoval(region, behavior, marker) {
  const behaviorId = behavior?.id ?? behavior?._id ?? null;
  const plan = planInteractableDeletion(region, { targetBehaviorId: behaviorId });
  return {
    removal: plan.scope === 'region' ? 'region' : 'behavior',
    madeMarker: isRemovableMadeMarker(marker?.doc, marker?.documentName, behavior),
  };
}

function iterate(collection) {
  if (!collection) return [];
  if (Array.isArray(collection)) return collection;
  if (Array.isArray(collection.contents)) return collection.contents;
  if (typeof collection.values === 'function') return [...collection.values()];
  return [];
}

// A marker whose reverse flag names another behaviour, as a copied region's link does, is not this
// row's, so it reads as unresolved.
function markerOf(system, scene, behavior) {
  const linked = system?.linkedVisual ?? {};
  if (linked.mode === 'none' || !linked.uuid) return { name: 'none', resolved: null };
  const resolved = resolveLinkedVisual(system, { scene });
  const own = resolved && markerNamesBehavior(resolved.doc, behavior) ? resolved : null;
  return { name: MARKER_NAMES[linked.documentName] ?? 'none', resolved: own };
}

function interactableRow({ scene, region, behavior, system }) {
  const marker = markerOf(system, scene, behavior);
  const removal = planExtensionRemoval(region, behavior, marker.resolved);
  return Object.freeze({
    entryId: system.extension.entryId,
    sceneUuid: String(scene?.uuid ?? ''),
    sceneName: String(scene?.name ?? ''),
    regionUuid: String(region?.uuid ?? ''),
    regionName: String(region?.name ?? ''),
    behaviorId: String(behavior?.id ?? behavior?._id ?? ''),
    levelIds: Object.freeze(iterate(region?.levels).map(String)),
    marker: marker.name,
    markerUuid: typeof marker.resolved?.doc?.uuid === 'string' ? marker.resolved.doc.uuid : null,
    ...removal,
  });
}

/**
 * EDGE. Every Extension Interactable of one kind across `scenes`, read now. No-throw: a row that
 * cannot be read is left out.
 */
export function listExtensionInteractables(scenes, { providerId, kind, entryId } = {}) {
  const rows = [];
  for (const scene of iterate(scenes)) {
    for (const region of iterate(scene?.regions)) {
      for (const behavior of iterate(region?.behaviors)) {
        try {
          const system = readInteractableBehaviorSystem(behavior);
          if (system?.interactableType !== EXTENSION_INTERACTABLE_TYPE) continue;
          const ids = system.extension;
          if (ids.providerId !== providerId || ids.kind !== kind) continue;
          if (entryId !== undefined && ids.entryId !== entryId) continue;
          rows.push(interactableRow({ scene, region, behavior, system }));
        } catch {
          // One unreadable row must not hide the others.
        }
      }
    }
  }
  return rows;
}

function resolveRow({ regionUuid, behaviorId } = {}, resolveUuid) {
  let region;
  try {
    region = typeof regionUuid === 'string' ? (resolveUuid(regionUuid) ?? null) : null;
  } catch {
    region = null;
  }
  const behavior = region?.behaviors?.get?.(String(behaviorId ?? '')) ?? null;
  return { region, behavior };
}

/**
 * EDGE. One row through Fabricate's own delete: the region or behaviour, then a made marker. It
 * never prompts, so the caller confirms first.
 */
export async function removeExtensionInteractable(ref, { resolveUuid }) {
  const { region, behavior } = resolveRow(ref, resolveUuid);
  if (!behavior) return { outcome: 'notFound', removal: null, markerRemoved: false };
  const system = readInteractableBehaviorSystem(behavior);
  if (system?.interactableType !== EXTENSION_INTERACTABLE_TYPE) {
    return { outcome: 'refused', removal: null, markerRemoved: false };
  }
  const behaviorId = behavior.id ?? behavior._id ?? null;
  const plan = planInteractableDeletion(region, { targetBehaviorId: behaviorId });
  const madeMarker = findMadeMarker(behavior, { scene: region.parent ?? null });
  const result = await executeInteractableRemoval(region, plan, { madeMarker });
  return {
    outcome: result.removed ? 'removed' : 'failed',
    removal: plan.scope === 'region' ? 'region' : 'behavior',
    markerRemoved: result.markerRemoved,
  };
}

/** A kind's entries, contained: a throw reads as none, and a malformed or repeated entry is dropped. */
function readKindEntries(record, reportOnce) {
  if (!record) return [];
  let answer;
  try {
    answer = record.listEntries();
  } catch (error) {
    reportOnce(record.providerId, 'failed to list its entries:', error);
    return [];
  }
  if (!Array.isArray(answer)) return [];
  const seen = new Set();
  const entries = [];
  for (const raw of answer) {
    const entry = normalizeKindEntry(raw);
    if (!entry || seen.has(entry.entryId)) continue;
    seen.add(entry.entryId);
    entries.push(entry);
  }
  return entries;
}

function defaultIsModuleActive(id) {
  return globalThis.game?.modules?.get?.(id)?.active === true;
}

/**
 * The registry and the readers Core's canvas surfaces use. `publicApi` is what a later release
 * binds as `game.fabricate.api.interactableExtensions`.
 */
export function createInteractableExtensions({
  isModuleActive = defaultIsModuleActive,
  isGM = () => globalThis.game?.user?.isGM === true,
  getScenes = () => globalThis.game?.scenes ?? [],
  resolveUuid = (uuid) => globalThis.fromUuidSync?.(uuid) ?? null,
  reportError = console.error,
} = {}) {
  const reported = new Set();

  function reportOnce(providerId, message, error) {
    if (reported.has(providerId)) return;
    reported.add(providerId);
    reportError(`Fabricate | Interactable kind "${providerId}" ${message}`, error);
  }

  const registry = createExtensionRegistry({
    validateProvider: () => {},
    registeredHook: '',
    unregisteredHook: '',
    apiPropertyName: 'interactableExtensions',
    registerMethodName: 'registerInteractableKindRecord',
    getProviderMethodName: 'getInteractableKind',
    listSurfaceIdsMethodName: 'listInteractableKindKeys',
    conflictNoun: 'Fabricate interactable kind',
    errorNoun: 'interactable kind',
    subscriberFailureMessage: 'Fabricate | Interactable kind subscriber failed:',
    reportError,
    emitHook: () => {},
    hookPayload: () => null,
  });
  const registerRecord = registry.publicApi.registerInteractableKindRecord;

  function registerInteractableKind(descriptor) {
    validateDescriptor(descriptor, isModuleActive);
    const { providerId, kind } = descriptor;
    const record = Object.freeze({
      id: interactableKindKey(providerId, kind),
      providerId,
      kind,
      label: descriptor.label.trim(),
      listEntries: descriptor.listEntries,
      describePrompt: descriptor.describePrompt,
      onInteract: descriptor.onInteract,
    });
    return registerRecord(record);
  }

  function getKind(providerId, kind) {
    return registry.getInteractableKind(interactableKindKey(providerId, kind));
  }

  function listKinds() {
    return registry.listInteractableKindKeys().map((key) => registry.getInteractableKind(key));
  }

  const readEntries = (record) => readKindEntries(record, reportOnce);

  function findEntry({ providerId, kind, entryId } = {}) {
    const record = getKind(providerId, kind);
    return readEntries(record).find((entry) => entry.entryId === entryId) ?? null;
  }

  function listInteractables(scope = {}) {
    if (isGM() !== true) return [];
    return listExtensionInteractables(getScenes(), scope);
  }

  async function removeInteractable(ref) {
    if (isGM() !== true) return { outcome: 'refused', removal: null, markerRemoved: false };
    return removeExtensionInteractable(ref, { resolveUuid });
  }

  const publicApi = Object.freeze({
    registerInteractableKind,
    listInteractables,
    removeInteractable,
  });

  return Object.freeze({
    publicApi,
    getKind,
    listKinds,
    readEntries,
    findEntry,
    subscribeKinds: registry.subscribeSurfaceIds,
  });
}

// One page-session registry. It is not bound to `game.fabricate.api` yet, so no kind can register.
export const interactableExtensions = createInteractableExtensions();
