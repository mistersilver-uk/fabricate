/**
 * Decides which pack documents a publication holds: one per packaged Item, keyed by the entity that
 * claims it with precedence component > tool > essence > recipeItem > item, and placed in a system's
 * pack or in `shared-items` by the selected systems that use it.
 */
import { compareCodePoints } from '../utils/canonicalJson.js';
import { arrayOrEmpty, isPlainObject } from '../utils/scalars.js';

import { DOCUMENT_KINDS, SHARED_PACK_NAME, stableDocumentId, typedKey } from './stableIds.js';

/** The kinds whose documents are world entities, shared by membership rather than by reference. */
const ENTITY_KINDS = new Set(['component', 'tool', 'essence']);
const SOURCE_FIELDS = ['originItemUuid', 'registeredItemUuid'];

const idOf = (record) => {
  const id = record.id ?? record.entityId;
  return typeof id === 'string' && id.trim() ? id.trim() : null;
};

/** The records of one kind a payload carries, with the source fields to claim through. */
function claimRecords(payload, kind) {
  const system = payload?.system ?? {};
  const scope = (name, sub) => arrayOrEmpty(payload?.[name]?.[sub]);
  switch (kind) {
    case 'component': {
      // ratchet-exempt(world-scope): export payload, whose scope slices are read beside it
      return [...arrayOrEmpty(system.components), ...scope('componentScope', 'entities')];
    }
    case 'tool': {
      // ratchet-exempt(world-scope): export payload, whose scope slices are read beside it
      return [...arrayOrEmpty(system.tools), ...scope('toolScope', 'entities')];
    }
    case 'essence': {
      return [
        // ratchet-exempt(world-scope): export payload, whose scope slices are read beside it
        ...arrayOrEmpty(system.essenceDefinitions),
        ...scope('essenceScope', 'defaults'),
        ...scope('essenceScope', 'membership'),
      ];
    }
    case 'recipeItem': {
      return arrayOrEmpty(system.recipeItemDefinitions);
    }
    default: {
      return [];
    }
  }
}

const SCOPE_OF_KIND = { component: 'componentScope', tool: 'toolScope', essence: 'essenceScope' };

/** The component a tool or essence record resolves to, or null when it claims Items itself. */
function backingComponent(record, kind, componentIds) {
  const id = kind === 'tool' ? record.componentId : record.sourceComponentId;
  return (kind === 'tool' || kind === 'essence') && componentIds.has(id) ? id : null;
}

/** The Item UUIDs a record claims; a component-backed tool or essence claims none of its own. */
function claimedUuids(record, kind, componentIds) {
  if (backingComponent(record, kind, componentIds)) return [];
  if (kind === 'essence') return [record.sourceItemUuid];
  return SOURCE_FIELDS.map((field) => record[field]);
}

function componentIdsOf(systems) {
  const ids = new Set();
  for (const { payload } of systems) {
    for (const record of claimRecords(payload, 'component')) {
      if (isPlainObject(record) && idOf(record)) ids.add(idOf(record));
    }
  }
  return ids;
}

function packagedCanonical(uuid, classify) {
  if (typeof uuid !== 'string' || uuid === '') return null;
  const found = classify(uuid);
  return found.cls === 'packaged' ? found.canonical : null;
}

function claimFor(claims, kind, key) {
  const id = typedKey(kind, key);
  if (!claims.has(id)) claims.set(id, { kind, key, canonicals: [], systems: new Set() });
  return claims.get(id);
}

function addPayloadClaims(claims, { systemId, payload }, componentIds, classify) {
  for (const kind of ['component', 'tool', 'essence', 'recipeItem']) {
    for (const record of claimRecords(payload, kind)) {
      if (!isPlainObject(record) || !idOf(record)) continue;
      const claim = claimFor(claims, kind, idOf(record));
      claim.systems.add(systemId);
      claim.backedBy ??= backingComponent(record, kind, componentIds);
      for (const uuid of claimedUuids(record, kind, componentIds)) {
        const canonical = packagedCanonical(uuid, classify);
        if (canonical && !claim.canonicals.includes(canonical)) claim.canonicals.push(canonical);
      }
    }
  }
}

/** Selected systems whose membership records name an entity join its claim. */
function addMemberships(claims, { systemId, payload }) {
  for (const [kind, scope] of Object.entries(SCOPE_OF_KIND)) {
    for (const record of arrayOrEmpty(payload?.[scope]?.membership)) {
      const key = isPlainObject(record) ? idOf(record) : null;
      const claim = key ? claims.get(typedKey(kind, key)) : null;
      claim?.systems.add(systemId);
    }
  }
}

const KIND_RANK = Object.fromEntries(DOCUMENT_KINDS.map((kind, rank) => [kind, rank]));
const byPrecedence = (a, b) =>
  KIND_RANK[a.kind] - KIND_RANK[b.kind] || compareCodePoints(a.key, b.key);

/**
 * The document plan of the selected systems. `systems` are `{ systemId, payload }` sorted by id;
 * `scans[systemId]` is the pass-one rewrite result of its payload. Each document is
 * `{ kind, key, canonical, canonicals, systems }`: `canonical` is the Item it is built from and
 * `canonicals` every Item UUID that resolves to it.
 *
 * @returns {{ documents: Map<string, object>, byCanonical: Map<string, string> }}
 */
export function createDocumentPlan(systems, scans, classify) {
  const claims = new Map();
  const componentIds = componentIdsOf(systems);
  for (const system of systems) addPayloadClaims(claims, system, componentIds, classify);
  for (const system of systems) addMemberships(claims, system);
  const plan = { documents: new Map(), byCanonical: new Map() };
  for (const claim of [...claims.values()].sort(byPrecedence)) {
    const free = claim.canonicals.find((canonical) => !plan.byCanonical.has(canonical));
    if (free) addDocument(plan, claim.kind, claim.key, free, claim.systems);
    else if (claim.canonicals.length > 0) {
      const owner = plan.documents.get(plan.byCanonical.get(claim.canonicals[0]));
      for (const systemId of claim.systems) owner.systems.add(systemId);
    }
  }
  for (const claim of claims.values()) {
    const owner = claim.backedBy && plan.documents.get(typedKey('component', claim.backedBy));
    if (owner) for (const systemId of claim.systems) owner.systems.add(systemId);
  }
  for (const { systemId } of systems) {
    for (const canonical of scans[systemId].packagedItemUuids) {
      addReference(plan, canonical, [systemId]);
    }
  }
  return plan;
}

function addDocument(plan, kind, key, canonical, systems) {
  const id = typedKey(kind, key);
  plan.documents.set(id, { kind, key, canonical, canonicals: [canonical], systems: new Set() });
  plan.byCanonical.set(canonical, id);
  for (const systemId of systems) plan.documents.get(id).systems.add(systemId);
  return plan.documents.get(id);
}

/**
 * Record that `systemIds` use the Item `canonical`, adding an `item` document when no claim owns it.
 * Entity documents keep their membership-judged systems. Answers whether the plan grew.
 */
export function addReference(plan, canonical, systemIds) {
  const existing = plan.byCanonical.get(canonical);
  const document = existing
    ? plan.documents.get(existing)
    : addDocument(plan, 'item', canonical, canonical, []);
  if (ENTITY_KINDS.has(document.kind)) return !existing;
  const before = document.systems.size;
  for (const systemId of systemIds) document.systems.add(systemId);
  return !existing || document.systems.size > before;
}

/** The plan's documents in a stable order: by kind precedence, then key. */
export function orderedDocuments(plan) {
  return [...plan.documents.entries()]
    .map(([id, document]) => ({ typedKey: id, ...document }))
    .sort(byPrecedence);
}

/**
 * Give each document its `_id`, pack and module compendium UUID: a document used by two or more
 * systems goes to `shared-items`, any other to its one system's pack.
 *
 * @returns {Array<object>} the ordered documents with `_id`, `pack`, `uuid` and sorted `systemIds`
 */
export function placeDocuments(plan, { moduleId, packNames }) {
  return orderedDocuments(plan).map((document) => {
    const systemIds = [...document.systems].sort(compareCodePoints);
    const pack = systemIds.length === 1 ? packNames[systemIds[0]] : SHARED_PACK_NAME;
    const _id = stableDocumentId(moduleId, document.kind, document.key);
    return {
      ...document,
      systemIds,
      pack,
      _id,
      uuid: `Compendium.${moduleId}.${pack}.Item.${_id}`,
    };
  });
}
