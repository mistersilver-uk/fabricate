/**
 * The Interactable Kind registry: a companion module registers a kind, and Core draws its entries
 * in Place interactables and stores what it places as an Extension Interactable. It is built on the
 * shared `createExtensionRegistry`, and its `publicApi` is bound as
 * `game.fabricate.api.interactableExtensions`. Every provider call is fault-contained: a throw is
 * logged once per provider and failure, and read as no answer.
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
  isFabricateOwnedRegion,
  isRemovableMadeMarker,
  readRegionBehaviors,
} from './regions/interactableDeletion.js';
import {
  INTERACTABLE_BEHAVIOR_SUBTYPE,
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
const NO_MARKER = Object.freeze({ name: 'none', doc: null, documentName: null });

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

/**
 * PURE. One entry as Core reads it, or null when a required field is missing or malformed. An
 * `entryId` with surrounding spaces is refused, since it is stored as the companion gave it.
 */
export function normalizeKindEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  for (const field of REQUIRED_ENTRY_STRINGS) {
    if (typeof entry[field] !== 'string' || entry[field].trim() === '') return null;
  }
  if (entry.entryId !== entry.entryId.trim()) return null;
  if (typeof entry.markerHidden !== 'boolean') return null;
  const normalized = {
    entryId: entry.entryId,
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

function iterate(collection) {
  if (!collection) return [];
  if (Array.isArray(collection)) return collection;
  if (Array.isArray(collection.contents)) return collection.contents;
  if (typeof collection.values === 'function') return [...collection.values()];
  return [];
}

// The row's own marker. One whose reverse flag names another behaviour, as a copied region's link
// does, is not this row's, so the row reads as having none.
function ownMarker(system, scene, behavior) {
  const linked = system?.linkedVisual ?? {};
  if (linked.mode === 'none' || !linked.uuid) return NO_MARKER;
  const resolved = resolveLinkedVisual(system, { scene });
  if (resolved && !markerNamesBehavior(resolved.doc, behavior)) return NO_MARKER;
  return {
    name: MARKER_NAMES[linked.documentName] ?? 'none',
    doc: resolved?.doc ?? null,
    documentName: resolved?.documentName ?? null,
  };
}

// The whole region goes only when Fabricate made it and this row is all it holds. Otherwise only
// this behaviour goes. The region then keeps its ownership flag while only Fabricate's rows share
// it, and loses it once a GM's own behaviour does, so no later delete takes a region they use.
function removalPlanFor(region, behaviorId) {
  const behaviors = readRegionBehaviors(region);
  const alone = behaviors.length === 1 && String(behaviors[0].id) === String(behaviorId);
  const made = isFabricateOwnedRegion(region);
  if (alone && made) return { scope: 'region' };
  const shared = behaviors.some((behavior) => behavior.type !== INTERACTABLE_BEHAVIOR_SUBTYPE);
  return { scope: 'behavior', behaviorIds: [behaviorId], clearRegionOwnershipFlag: made && shared };
}

/**
 * EDGE read. What Fabricate's delete does to one row: the `plan` for the region or behaviour, the
 * row's own `marker`, and the `madeMarker` document that goes after it, else null. The listing
 * reports this plan and the removal executes it.
 */
export function planExtensionRemoval(region, behavior, { scene = region?.parent ?? null } = {}) {
  const behaviorId = behavior?.id ?? behavior?._id ?? null;
  const marker = ownMarker(readInteractableBehaviorSystem(behavior), scene, behavior);
  const removable = isRemovableMadeMarker(marker.doc, marker.documentName, behavior);
  return {
    plan: removalPlanFor(region, behaviorId),
    marker,
    madeMarker: removable ? marker.doc : null,
  };
}

function interactableRow({ scene, region, behavior, system }) {
  const { plan, marker, madeMarker } = planExtensionRemoval(region, behavior, { scene });
  return Object.freeze({
    entryId: system.extension.entryId,
    sceneUuid: String(scene?.uuid ?? ''),
    sceneName: String(scene?.name ?? ''),
    regionUuid: String(region?.uuid ?? ''),
    regionName: String(region?.name ?? ''),
    behaviorId: String(behavior?.id ?? behavior?._id ?? ''),
    levelIds: Object.freeze(iterate(region?.levels).map(String)),
    marker: marker.name,
    markerUuid: typeof marker.doc?.uuid === 'string' ? marker.doc.uuid : null,
    removal: plan.scope,
    madeMarker: madeMarker !== null,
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
  const { plan, madeMarker } = planExtensionRemoval(region, behavior);
  const result = await executeInteractableRemoval(region, plan, { madeMarker });
  return {
    outcome: result.removed ? 'removed' : 'failed',
    removal: plan.scope,
    markerRemoved: result.markerRemoved,
  };
}

/**
 * A kind's entries, contained: `{ readable, entries }`. A throw anywhere in the read, the iteration
 * or an entry's fields, or an answer that is not an array, is unreadable with no entries. A
 * malformed or repeated entry is dropped.
 */
function readKindEntryList(record, reportOnce) {
  if (!record) return { readable: false, entries: [] };
  try {
    const answer = record.listEntries();
    if (!Array.isArray(answer)) throw new TypeError('listEntries did not answer an array');
    const seen = new Set();
    const entries = [];
    for (const raw of answer) {
      const entry = normalizeKindEntry(raw);
      if (!entry || seen.has(entry.entryId)) continue;
      seen.add(entry.entryId);
      entries.push(entry);
    }
    return { readable: true, entries };
  } catch (error) {
    reportOnce(record.providerId, 'listEntries', error);
    return { readable: false, entries: [] };
  }
}

// Reports once per provider and failing callback, so one failure never silences another.
function createReportOnce(reportError) {
  const reported = new Set();
  return (providerId, callback, error) => {
    const key = `${providerId}\u{0}${callback}`;
    if (reported.has(key)) return;
    reported.add(key);
    reportError(`Fabricate | Interactable kind "${providerId}" failed in ${callback}:`, error);
  };
}

// A thenable answer from a synchronous callback. Reading `then` may itself throw.
function isThenable(value) {
  return (
    value !== null &&
    (typeof value === 'object' || typeof value === 'function') &&
    typeof value.then === 'function'
  );
}

// A callback that answered a promise is reported as failed, and the promise's own rejection is
// handled here, so it never surfaces as an unhandled rejection.
function settleThenable(answer, report) {
  report(new TypeError('answered a promise; this callback must be synchronous'));
  Promise.resolve(answer).catch(() => {});
}

function defaultIsModuleActive(id) {
  return globalThis.game?.modules?.get?.(id)?.active === true;
}

// A provider's module title, or its id when no such module is installed.
function defaultModuleTitle(id) {
  const title = globalThis.game?.modules?.get?.(id)?.title;
  return typeof title === 'string' && title.trim() ? title.trim() : String(id ?? '');
}

/**
 * The calls a prompt makes on a kind, and the refresh signal: `describePrompt`, `interact`,
 * `refreshInteractables` and `subscribeRefresh`. Each is no-throw.
 */
function createPromptCalls({ getKind, reportOnce, reportError }) {
  /**
   * The prompt's action label for an entry, trimmed, or null: the kind is not registered, the
   * callback throws, answers a promise or answers no label. Each failure is reported once.
   */
  function describePrompt(
    { providerId, kind, entryId } = {},
    { actorId = null, isGM = false } = {}
  ) {
    const record = getKind(providerId, kind);
    if (!record) return null;
    const report = (error) => reportOnce(record.providerId, 'describePrompt', error);
    try {
      const answer = record.describePrompt(Object.freeze({ kind, entryId, actorId, isGM }));
      if (isThenable(answer)) {
        settleThenable(answer, report);
        return null;
      }
      const label = typeof answer?.label === 'string' ? answer.label.trim() : '';
      return label || null;
    } catch (error) {
      report(error);
      return null;
    }
  }

  /** Open the entry on this client: `true` once the kind took it. No-throw. */
  function interact(
    { providerId, kind, entryId } = {},
    { actorId = null, isGM = false, onClose } = {}
  ) {
    const record = getKind(providerId, kind);
    if (!record) return false;
    const report = (error) => reportOnce(record.providerId, 'onInteract', error);
    try {
      const answer = record.onInteract(Object.freeze({ kind, entryId, actorId, isGM, onClose }));
      if (isThenable(answer)) settleThenable(answer, report);
      return true;
    } catch (error) {
      report(error);
      return false;
    }
  }

  // On every client: each listener re-reads what it shows for this provider. No-throw.
  const refreshListeners = new Set();
  function refreshInteractables(scope = {}) {
    const providerId = typeof scope?.providerId === 'string' ? scope.providerId : '';
    if (!providerId) return;
    // A Set skips a listener removed mid-walk, so one that unsubscribes is never called after.
    for (const listener of refreshListeners) {
      try {
        listener(Object.freeze({ providerId }));
      } catch (error) {
        reportError('Fabricate | Interactable refresh listener failed:', error);
      }
    }
  }
  function subscribeRefresh(listener) {
    refreshListeners.add(listener);
    return () => refreshListeners.delete(listener);
  }

  return { describePrompt, interact, refreshInteractables, subscribeRefresh };
}

const KIND_REGISTRY_OPTIONS = Object.freeze({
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
  emitHook: () => {},
  hookPayload: () => null,
});

/**
 * The registry and the readers Core's canvas surfaces use. `publicApi` is the four methods
 * `bindPublicApi` publishes as `game.fabricate.api.interactableExtensions`, and nothing else.
 */
/** One subscription over each of `subscribers`, calling `listener` with no arguments. */
function subscribeAll(subscribers) {
  return (listener) => {
    const stops = subscribers.map((subscribe) => subscribe(() => listener()));
    return () => {
      for (const stop of stops) stop();
    };
  };
}

export function createInteractableExtensions({
  isModuleActive = defaultIsModuleActive,
  isGM = () => globalThis.game?.user?.isGM === true,
  getScenes = () => globalThis.game?.scenes ?? [],
  resolveUuid = (uuid) => globalThis.fromUuidSync?.(uuid) ?? null,
  // Read at report time, so a console that is wrapped later still hears it.
  reportError = (...args) => console.error(...args),
  moduleTitle = defaultModuleTitle,
} = {}) {
  const reportOnce = createReportOnce(reportError);
  const registry = createExtensionRegistry({ ...KIND_REGISTRY_OPTIONS, reportError });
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

  const readEntryList = (record) => readKindEntryList(record, reportOnce);
  const readEntries = (record) => readEntryList(record).entries;

  // The browser's sections, one per registered kind, with its entries grouped.
  function listKindSections() {
    return listKinds().map((record) =>
      Object.freeze({
        key: record.id,
        providerId: record.providerId,
        kind: record.kind,
        label: record.label,
        groups: groupKindEntries(readEntries(record)),
      })
    );
  }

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

  const promptCalls = createPromptCalls({ getKind, reportOnce, reportError });

  const publicApi = Object.freeze({
    registerInteractableKind,
    refreshInteractables: promptCalls.refreshInteractables,
    listInteractables,
    removeInteractable,
  });

  return Object.freeze({
    publicApi,
    bindPublicApi: (api) => Object.assign(api, { interactableExtensions: publicApi }),
    getKind,
    listKinds,
    readEntries,
    readEntryList,
    moduleTitle,
    listKindSections,
    findEntry,
    ...promptCalls,
    subscribeKinds: registry.subscribeSurfaceIds,
    // A kind coming or going, and a kind's refresh: what an open Place or Manage window redraws on.
    subscribeChanges: subscribeAll([registry.subscribeSurfaceIds, promptCalls.subscribeRefresh]),
  });
}

// One page-session registry: `bindFabricateGlobal` binds this same `publicApi` at init and at ready.
export const interactableExtensions = createInteractableExtensions();
