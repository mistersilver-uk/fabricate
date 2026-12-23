/**
 * The world-scope entity writes of an import (`import-export/spec.md` § World-scope entity merge
 * on import): rosters and defaults before the system is saved, memberships after it. Each writes
 * only into a scope the destination already seeded, or one a publication install into a migrated
 * world may seed, from the store's own `get()` base, through `store.save()`. The destination wins every collision unless a `publication` option names the
 * record as one its module installed; without that option the merge is the plain additive one.
 */
import { compareSemver } from '../migration/MigrationRunner.js';
import { canonicalJson, compareCodePoints } from '../utils/canonicalJson.js';

import {
  normalizeComponentMemberships,
  normalizeComponentWorldDefaults,
} from './componentScope.js';
import { normalizeEssenceMemberships, normalizeEssenceWorldDefaults } from './essenceScope.js';
import {
  REFERENCE_KINDS,
  WORLD_SCOPE_ENTITY_TYPES,
  WORLD_SCOPE_SLICE_KEYS,
} from './importReferenceResolver.js';
import { WORLD_SCOPE_MIGRATION_VERSION } from './remapWorldScopeIdentityFlags.js';
import { membershipKey } from './scopedDefinitions.js';
import { normalizeToolMemberships, normalizeToolWorldDefaults } from './toolScope.js';
import { sourceReferencesOf, WORLD_IDENTITY_FIELDS } from './worldScopeEntityGrouping.js';
import {
  membershipKeySet,
  mergedEntityIds,
  mergedMembershipUnion,
  recheckWorldDefault,
  sliceRecords,
} from './worldScopeImportMerge.js';

/** The report owner type each world-scope entity type reuses. */
const SCOPE_OWNER_TYPES = Object.freeze({
  components: 'component',
  essences: 'essence',
  tools: 'tool',
});

/** Each type's store normalizers, so a replacement is judged on the form the store persists. */
const STORE_NORMALIZERS = Object.freeze({
  components: {
    defaults: normalizeComponentWorldDefaults,
    memberships: normalizeComponentMemberships,
  },
  essences: { defaults: normalizeEssenceWorldDefaults, memberships: normalizeEssenceMemberships },
  tools: { defaults: normalizeToolWorldDefaults, memberships: normalizeToolMemberships },
});

/** The persisted form of `records` under `normalize`, independent of record and key order. */
function storedForm(normalize, records) {
  return normalize(records).map(canonicalJson).sort(compareCodePoints).join('\n');
}

function trimmedId(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** One world-scope report entry, reusing the entity owner types. */
function scopeReference(kind, entityType, owner, referenceValue) {
  return {
    kind,
    ownerType: SCOPE_OWNER_TYPES[entityType],
    ownerId: owner?.id ?? owner?.entityId ?? null,
    ownerName: owner?.name ?? '',
    referenceValue,
    disposition: 'reported',
  };
}

/**
 * The `publication` import option as `{ moduleId, installed }`, `installed` holding a Set of ids
 * per entity type, or `null` when absent or without a module id. `installedEntityIds` is either
 * `{ components, essences, tools }` or one list applied to every type.
 */
export function normalizePublicationImport(value) {
  const moduleId = trimmedId(value?.moduleId);
  if (!moduleId) return null;
  const ids = value.installedEntityIds;
  const installed = {};
  for (const entityType of WORLD_SCOPE_ENTITY_TYPES) {
    const list = Array.isArray(ids) ? ids : ids?.[entityType];
    installed[entityType] = new Set(
      (Array.isArray(list) ? list : []).map((id) => trimmedId(id)).filter(Boolean)
    );
  }
  return { moduleId, installed };
}

/**
 * The additive source-link merge of `incoming` into a destination entity it does not replace, or
 * `null` when the destination already holds every incoming link. The incoming `originItemUuid`
 * displaces a destination origin under `Compendium.<moduleId>.` into `aliasItemUuids`; every other
 * missing link is appended to `aliasItemUuids`.
 */
export function mergeSourceLinks(destination, incoming, moduleId) {
  const known = new Set(sourceReferencesOf(destination));
  const lacking = sourceReferencesOf(incoming).filter((ref) => !known.has(ref));
  if (lacking.length === 0) return null;
  const next = structuredClone(destination);
  const existingAliases = next.aliasItemUuids ?? next.fallbackItemIds;
  const aliases = Array.isArray(existingAliases) ? [...existingAliases] : [];
  const incomingOrigin = trimmedId(incoming.originItemUuid);
  const modulePrefix = `Compendium.${moduleId}.`;
  for (const ref of lacking) {
    const origin = trimmedId(next.originItemUuid);
    if (ref === incomingOrigin && origin.startsWith(modulePrefix) && origin !== ref) {
      if (!aliases.includes(origin)) aliases.push(origin);
      next.originItemUuid = ref;
    } else if (!aliases.includes(ref)) {
      aliases.push(ref);
    }
  }
  next.aliasItemUuids = aliases;
  return next;
}

/**
 * Whether an import may seed an unseeded world-scope store: only one carrying the `publication`
 * option into a world whose `migrationVersion` has reached the world-scope migration, where an
 * unseeded store is an empty roster rather than an unknown one. `compareSemver`, never a bare
 * `>=`, because the setting is a string.
 */
export function publicationMaySeedScopes(publicationOption, migrationVersion) {
  if (!normalizePublicationImport(publicationOption)) return false;
  return compareSemver(migrationVersion ?? '0.0.0', WORLD_SCOPE_MIGRATION_VERSION) >= 0;
}

/** Whether an incoming slice carries at least one record in any of its three sub-keys. */
function sliceHasRecords(incoming) {
  return ['entities', 'defaults', 'membership'].some(
    (subKey) => sliceRecords(incoming, subKey).length > 0
  );
}

/**
 * Each entity type's store, incoming slice, seeding verdict and FRESH persisted base, re-read
 * for each of the two writes so the second never drops what the first added. A seeded scope is
 * writable; with `seedable`, an unseeded scope is writable too when the incoming slice carries a
 * record, its write based on the store's normalized default and seeding the scope.
 */
export function readScopeMergeLegs(scopeStore, packData, { seedable = false } = {}) {
  const legs = {};
  for (const entityType of WORLD_SCOPE_ENTITY_TYPES) {
    const store = scopeStore(entityType);
    const raw = packData?.[WORLD_SCOPE_SLICE_KEYS[entityType]];
    const incoming = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
    const seeded = Boolean(store && store.isSeeded?.('entities') === true);
    const eligible = Boolean(
      store && incoming && (seeded || (seedable && sliceHasRecords(incoming)))
    );
    const base = eligible ? store.get() : null;
    const writable = eligible && Boolean(base) && typeof base === 'object';
    legs[entityType] = { store, incoming, writable, base: writable ? base : null };
  }
  return legs;
}

/** LAYER 1: the roster by `id`; answers how many records changed. */
function mergeEntityLayer(entityType, leg, publication, inserted) {
  const merged = leg.base;
  const indexById = new Map(merged.entities.map((entity, index) => [trimmedId(entity?.id), index]));
  const linksMerge =
    Boolean(publication) && WORLD_IDENTITY_FIELDS[entityType].includes('originItemUuid');
  let changed = 0;
  for (const entity of sliceRecords(leg.incoming, 'entities')) {
    const id = trimmedId(entity.id);
    if (!id) continue;
    const index = indexById.get(id);
    if (index === undefined) {
      indexById.set(id, merged.entities.length);
      merged.entities.push(structuredClone(entity));
      inserted?.add(id);
      changed += 1;
    } else if (publication?.installed[entityType].has(id)) {
      const replacement = { ...structuredClone(entity), id };
      if (canonicalJson(replacement) === canonicalJson(merged.entities[index])) continue;
      merged.entities[index] = replacement;
      changed += 1;
    } else if (linksMerge) {
      const next = mergeSourceLinks(merged.entities[index], entity, publication.moduleId);
      if (!next) continue;
      merged.entities[index] = next;
      changed += 1;
    }
  }
  return changed;
}

/** LAYER 2: defaults by `id`, each written record re-checked against the merged corpus. */
function mergeDefaultsLayer(entityType, leg, context) {
  const { summary, publication, inserted, worldComponentIds, componentMembers } = context;
  const merged = leg.base;
  const entityIds = new Set(sliceRecords(merged, 'entities').map((entity) => entity.id));
  const membershipUnion = mergedMembershipUnion(leg.base, leg.incoming);
  let changed = 0;
  for (const incoming of sliceRecords(leg.incoming, 'defaults')) {
    const id = trimmedId(incoming.id);
    if (!id) continue;
    const present = Boolean(merged.defaults[id]);
    if (present && !publication?.installed[entityType].has(id)) continue;
    if (!entityIds.has(id)) {
      summary.unresolvedReferences.push(
        scopeReference(REFERENCE_KINDS.WORLD_ENTITY_MISSING, entityType, incoming, id)
      );
    }
    const { record, declined } = recheckWorldDefault({
      entityType,
      record: incoming,
      worldComponentIds,
      membershipUnion,
      componentMembers,
    });
    for (const decline of declined) {
      summary.unresolvedReferences.push(
        scopeReference(
          REFERENCE_KINDS.WORLD_DEFAULT_DECLINED,
          entityType,
          incoming,
          decline.referenceValue
        )
      );
    }
    // A record left carrying only its `id` is not written; a replaced one is removed.
    if (!record) {
      if (present) delete merged.defaults[id];
      changed += present ? 1 : 0;
      continue;
    }
    const normalizeDefaults = STORE_NORMALIZERS[entityType].defaults;
    if (
      present &&
      storedForm(normalizeDefaults, [record]) ===
        storedForm(normalizeDefaults, [merged.defaults[id]])
    ) {
      continue;
    }
    merged.defaults[id] = record;
    // A default for an entity the destination already held does not make that entity installed.
    if (!present && (inserted?.has(id) || !entityIds.has(id))) inserted?.add(id);
    changed += 1;
  }
  return changed;
}

/** `summary.worldScope.inserted`, created per type when a publication import runs. */
function insertedSets(summary, publication) {
  if (!publication) return null;
  summary.worldScope = { inserted: {} };
  return Object.fromEntries(WORLD_SCOPE_ENTITY_TYPES.map((type) => [type, new Set()]));
}

/**
 * Merge the incoming rosters and defaults before the system is created; a first write would flip
 * that type's Valid Id Basis to known world-wide, so only a leg `readScopeMergeLegs` marked
 * writable is written.
 */
export async function persistScopedEntityRosters(legs, summary, publicationOption) {
  const publication = normalizePublicationImport(publicationOption);
  const inserted = insertedSets(summary, publication);
  const componentLeg = legs.components; // ratchet-exempt(world-scope): import
  const context = {
    summary,
    publication,
    worldComponentIds: componentLeg.writable
      ? mergedEntityIds(componentLeg.base, componentLeg.incoming)
      : null,
    componentMembers: membershipKeySet(
      mergedMembershipUnion(componentLeg.base, componentLeg.incoming)
    ),
  };
  for (const entityType of WORLD_SCOPE_ENTITY_TYPES) {
    const leg = legs[entityType];
    if (!leg.writable) continue;
    const typeInserted = inserted?.[entityType] ?? null;
    const changed =
      mergeEntityLayer(entityType, leg, publication, typeInserted) +
      mergeDefaultsLayer(entityType, leg, { ...context, inserted: typeInserted });
    // No record, no write, for each of the two writes independently.
    if (changed > 0) await leg.store.save(leg.base);
  }
  if (inserted) {
    for (const [entityType, ids] of Object.entries(inserted)) {
      summary.worldScope.inserted[entityType] = [...ids];
    }
  }
}

/** This system's membership entries, `[key, record]`. */
function systemMemberships(membership, systemId) {
  return Object.entries(membership).filter(
    ([, record]) => trimmedId(record?.systemId) === systemId
  );
}

/** This system's membership set in the form the store persists. */
function storedMembershipForm(entityType, membership, systemId) {
  const records = systemMemberships(membership, systemId).map(([, record]) => record);
  return storedForm(STORE_NORMALIZERS[entityType].memberships, records);
}

/**
 * Merge the incoming memberships once the destination system id exists. A publication import
 * replaces this system's membership set with the incoming one. The two writes are not atomic; the
 * torn state is inert (an absent membership refuses, never prunes) and a keep-mode re-run repairs it.
 */
export async function persistScopedEntityMemberships(legs, systemId, summary, publicationOption) {
  if (!systemId) return;
  const replace = normalizePublicationImport(publicationOption) !== null;
  for (const entityType of WORLD_SCOPE_ENTITY_TYPES) {
    const leg = legs[entityType];
    if (!leg.writable) continue;
    const merged = leg.base;
    const before = replace ? storedMembershipForm(entityType, merged.membership, systemId) : '';
    if (replace) {
      for (const [key] of systemMemberships(merged.membership, systemId)) {
        delete merged.membership[key];
      }
    }
    const entityIds = new Set(sliceRecords(merged, 'entities').map((entity) => entity.id));
    let added = 0;
    for (const incoming of sliceRecords(leg.incoming, 'membership')) {
      const entityId = trimmedId(incoming.entityId);
      if (!entityId) continue;
      // Without the `systemId` rewrite every record names a phantom system.
      const key = membershipKey(entityId, systemId);
      if (merged.membership[key]) continue;
      if (!entityIds.has(entityId)) {
        summary.unresolvedReferences.push(
          scopeReference(REFERENCE_KINDS.WORLD_ENTITY_MISSING, entityType, incoming, entityId)
        );
      }
      merged.membership[key] = { ...structuredClone(incoming), entityId, systemId };
      added += 1;
    }
    const changed = replace
      ? before !== storedMembershipForm(entityType, merged.membership, systemId)
      : added > 0;
    if (changed) await leg.store.save(merged);
  }
}
