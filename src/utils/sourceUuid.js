import { getFabricateFlag, isSafeFlagKeySegment } from '../config/flags.js';
import { hasStackQuantity } from '../systems/itemStackQuantity.js';

import { findById, findBySourceRefs, getDefinitionIndex } from './definitionIndex.js';
import { getItemMatchUuids, pushUniqueReference } from './sourceReferenceUnion.js';

// Re-exported for existing importers; it moved out to break the `definitionIndex` import cycle.
export { getItemMatchUuids } from './sourceReferenceUnion.js';

/** `_stats.compendiumSource` (Foundry V12+), else the legacy `flags.core.sourceId`. */
export function getCompendiumSourceUuid(item) {
  if (!item) return null;
  const compendiumSource =
    item._stats?.compendiumSource || item.system?._stats?.compendiumSource || null;
  if (compendiumSource) return compendiumSource;
  if (typeof foundry !== 'undefined' && foundry?.utils?.getProperty) {
    return foundry.utils.getProperty(item, 'flags.core.sourceId') || null;
  }
  return item.flags?.core?.sourceId || null;
}

export function getDuplicateSourceUuid(item) {
  if (!item) return null;
  return item._stats?.duplicateSource || item.system?._stats?.duplicateSource || null;
}

export function getItemSourceReferences(item) {
  const refs = [];
  if (!item || typeof item !== 'object') return refs;
  pushUniqueReference(refs, item.uuid);
  pushUniqueReference(refs, getCompendiumSourceUuid(item));
  pushUniqueReference(refs, getDuplicateSourceUuid(item));
  return refs;
}

/** Excludes the world-duplicate source. */
export function getItemIdentityReferences(item) {
  const refs = [];
  if (!item || typeof item !== 'object') return refs;
  pushUniqueReference(refs, item.uuid);
  pushUniqueReference(refs, getCompendiumSourceUuid(item));
  return refs;
}

/** A name trimmed, whitespace-collapsed and lowercased for exact matching. A definition's name is
 * a registration snapshot and a compendium document's name is read live; neither is a localized
 * key, so the client language cannot move a match. */
export function normalizeMatchName(name) {
  return String(name ?? '')
    .trim()
    .replaceAll(/\s+/g, ' ')
    .toLowerCase();
}

/** A document's stored name, normalized (the prepared one on an index entry or a plain record). */
export function storedMatchName(document) {
  return normalizeMatchName(document?._source?.name ?? document?.name);
}

/** The uuids a registration source owns: the one it is registered from, its document's, and for a
 * pack document the type-less spelling earlier bulk imports stored. */
export function getOwnSourceUuids(registeredItemUuid, source) {
  const refs = [];
  pushUniqueReference(refs, registeredItemUuid);
  pushUniqueReference(refs, source?.uuid);
  if (source?.pack && source.id && !source.parent) {
    pushUniqueReference(refs, `Compendium.${source.pack}.${source.id}`);
  }
  return refs;
}

function claimsAny(definition, uuids) {
  const held = getItemMatchUuids(definition);
  return uuids.some((uuid) => held.includes(uuid));
}

/** A snapshot's registered and origin uuids: the claims a find-existing may match, since an alias
 * it records is a compendium source that does not resolve. */
function primaryClaims(snapshot) {
  return [snapshot?.registeredItemUuid, snapshot?.originItemUuid].filter(Boolean);
}

// Whether a durable id naming `named` is an inherited marker: `named` claims
// none of the uuids in `own`, and the source is a clone, or its compendium source is not one of
// `snapshot`'s primary claims (a derivative, or a source that does not resolve) and `named` does
// not carry its stored name. A clone's name is not read.
function isInheritedMarker(named, source, snapshot, own) {
  if (claimsAny(named, own)) return false;
  if (getDuplicateSourceUuid(source)) return true;
  const compendiumUuid = getCompendiumSourceUuid(source);
  if (!compendiumUuid || primaryClaims(snapshot).includes(compendiumUuid)) return false;
  const name = storedMatchName(source);
  return !name || name !== normalizeMatchName(named.name);
}

/** The definition a registration source already has: a durable id its flags carry,
 * then a claim on its own uuid, then any reference in `claimed`, by default `snapshot`'s registered
 * and origin uuids. A durable id is skipped when `isInheritedMarker` holds for the one it names. */
export function findRegisteredDefinition(
  definitions,
  snapshot,
  source,
  durableIds = [],
  claimed = primaryClaims(snapshot)
) {
  const own = getOwnSourceUuids(snapshot?.registeredItemUuid, source);
  for (const id of durableIds) {
    if (id == null) continue;
    const named = definitions.find((definition) => String(definition?.id) === String(id));
    if (named && !isInheritedMarker(named, source, snapshot, own)) return named;
  }
  return (
    definitions.find((definition) => claimsAny(definition, own)) ||
    definitions.find((definition) => claimsAny(definition, claimed)) ||
    null
  );
}

/** A re-registration neither adds nor releases a compendium-source claim: when
 * `existing` claims the source's own uuid, a claim it lacks is withheld from `snapshot` and one it
 * holds stays as an alias once the origin moves off it. Any other pairing answers `snapshot`. */
export function settleCompendiumClaim(snapshot, existing, source) {
  const compendiumUuid = getDuplicateSourceUuid(source) ? null : getCompendiumSourceUuid(source);
  const own = getOwnSourceUuids(snapshot?.registeredItemUuid, source);
  if (!compendiumUuid || own.includes(compendiumUuid) || !claimsAny(existing, own)) return snapshot;
  const aliasItemUuids = (snapshot.aliasItemUuids || []).filter((ref) => ref !== compendiumUuid);
  if (!getItemMatchUuids(existing).includes(compendiumUuid)) {
    const withheld = { ...snapshot, originItemUuid: snapshot.registeredItemUuid, aliasItemUuids };
    // A withheld claim fell back to nothing, so it reports no broken-source fallback either.
    if (snapshot.sourceFallbacks) {
      withheld.sourceFallbacks = snapshot.sourceFallbacks.filter(
        (fallback) => fallback.brokenUuid !== compendiumUuid
      );
    }
    return withheld;
  }
  if (snapshot.originItemUuid === compendiumUuid) return snapshot;
  return { ...snapshot, aliasItemUuids: [...aliasItemUuids, compendiumUuid] };
}

// One console line per offending system id, not per candidate item.
const _warnedUnsafeSystemIds = new Set();

function warnUnsafeSystemIdOnce(systemId) {
  const key = String(systemId);
  if (_warnedUnsafeSystemIds.has(key)) return;
  _warnedUnsafeSystemIds.add(key);
  console.warn?.(
    `Fabricate | crafting system id "${key}" is not a valid durable-flag map key (it contains a "." or other unsafe character), so its durable identities (components, tools, and recipe items) resolve only by raw source references, not the per-system \`roles\` identity map. Recreate/re-import the system with a valid id (letters, digits, "_" or "-").`
  );
}

/**
 * `flags.fabricate.roles[systemId][roleKey]`. An absent `roles`, an absent or empty
 * `roles[systemId]`, or a nullish leaf is no claim.
 */
function claimedRoleId(item, systemId, roleKey) {
  // A dotted systemId would be nested by expandObject on write, so it can index no roles key; the
  // resolver degrades to raw refs.
  if (!isSafeFlagKeySegment(systemId)) return null;
  const roles = getFabricateFlag(item, 'roles', null);
  if (!roles || typeof roles !== 'object') return null;
  const perSystem = roles[systemId];
  if (!perSystem || typeof perSystem !== 'object') return null;
  const claimed = perSystem[roleKey];
  return claimed ?? null;
}

/** The durable-flag tiers for every kind, so hygiene and fall-through order live here once. */
function durableClaimedFromSet(item, candidates, systemId, { roleKey, legacyScalarKey }) {
  // Tier 1: the per-system identity map.
  const roleId = claimedRoleId(item, systemId, roleKey);
  const index = getDefinitionIndex(candidates);
  if (roleId != null) {
    const byRole = findById(index, roleId);
    if (byRole) return byRole;
  }

  // Tier 2: legacy scalar identity, honored until the restamp backfills the map.
  if (legacyScalarKey != null) {
    const legacyId = getFabricateFlag(item, legacyScalarKey, null);
    if (legacyId != null) {
      const byLegacy = findById(index, legacyId);
      if (byLegacy) return byLegacy;
    }
  }

  return null;
}

function durableClaimedComponent(item, candidates, systemId) {
  return durableClaimedFromSet(item, candidates, systemId, {
    roleKey: 'componentId',
    legacyScalarKey: 'componentId',
  });
}

/** Any system's `roles[*].componentId`, or the legacy flat `componentId` scalar. */
export function itemHasComponentIdentityFlag(item) {
  if (!item || typeof item !== 'object') return false;
  if (getFabricateFlag(item, 'componentId', null) != null) return true;
  const roles = getFabricateFlag(item, 'roles', null);
  if (roles && typeof roles === 'object') {
    for (const perSystem of Object.values(roles)) {
      if (perSystem && typeof perSystem === 'object' && perSystem.componentId != null) return true;
    }
  }
  return false;
}

/** Which component an owned item is, within one system's candidates. */
export function resolveComponentForItem(item, components, systemId) {
  if (!item || typeof item !== 'object') return null;
  const candidates = Array.isArray(components) ? components : [];
  if (candidates.length === 0) return null;

  // Every stamp site skips a dotted systemId, so no identity claim exists for one.
  if (systemId != null && !isSafeFlagKeySegment(systemId)) {
    warnUnsafeSystemIdOnce(systemId);
  }

  const durable = durableClaimedComponent(item, candidates, systemId);
  if (durable) return durable;

  // Tier 3: raw source references.
  const itemRefs = getItemSourceReferences(item);
  if (itemRefs.length === 0) return null;
  return findBySourceRefs(getDefinitionIndex(candidates), itemRefs);
}

/** The Tool analogue of {@link resolveComponentForItem}. */
export function resolveToolForItem(item, tools, systemId) {
  if (!item || typeof item !== 'object') return null;
  const candidates = Array.isArray(tools) ? tools : [];
  if (candidates.length === 0) return null;

  if (systemId != null && !isSafeFlagKeySegment(systemId)) {
    warnUnsafeSystemIdOnce(systemId);
  }

  const durable = durableClaimedFromSet(item, candidates, systemId, {
    roleKey: 'toolId',
    legacyScalarKey: null,
  });
  if (durable) return durable;

  const itemRefs = getItemSourceReferences(item);
  if (itemRefs.length === 0) return null;
  return findBySourceRefs(getDefinitionIndex(candidates), itemRefs);
}

/**
 * Whether `item` durably belongs to a DIFFERENT live definition than `tool`: it resolves to another
 * Tool of the system, or its stamped `componentId` names a Component other than the one `tool` is
 * linked to, unless the item is also a source of `tool`. A stamp that resolves to nothing, a
 * deleted Tool or Component, is no claim. The name fallback consults this so a display name never
 * overrides what an item is stamped as.
 */
export function itemBelongsToAnotherDefinition(item, tool, tools, systemId, components = []) {
  if (!item || typeof item !== 'object' || !tool) return false;
  const otherTool = resolveToolForItem(item, tools, systemId);
  if (otherTool != null && otherTool.id !== tool.id) {
    // Two Tools registered on one source Item are both that Item: the stamp picks one, the
    // source references still name the other.
    const refs = getItemSourceReferences(item);
    return refs.length === 0 || findBySourceRefs(getDefinitionIndex([tool]), refs) == null;
  }
  const library = Array.isArray(components) ? components : [];
  if (library.length === 0) return false;
  const claimed = durableClaimedComponent(item, library, systemId);
  return claimed != null && claimed.id !== tool.componentId;
}

export function itemResolvesToTool(item, tool, tools, systemId) {
  if (!tool || tool.id == null) return false;
  const resolved = resolveToolForItem(item, tools, systemId);
  return resolved != null && resolved.id === tool.id;
}

/**
 * The narrow durable-identity gate for destructive tool selection: only evidence that survives a
 * copy, a rename and a stack merge. The Tool's own `toolId` stamp and source references decide
 * first; a Tool linked to a library Component (`tool.componentId`) is also the item that IS that
 * Component, by its stamped `componentId` role or its own uuid and compendium source. The
 * transitive `_stats.duplicateSource` and the name never count here, because this gate lets an
 * item be worn out, destroyed or replaced.
 */
export function itemIsToolByDurableIdentity(item, tool, tools, systemId, components = []) {
  if (!item || typeof item !== 'object') return false;
  if (!tool || tool.id == null) return false;
  const candidates = Array.isArray(tools) ? tools : [];
  if (candidates.length === 0) return false;

  if (systemId != null && !isSafeFlagKeySegment(systemId)) {
    warnUnsafeSystemIdOnce(systemId);
  }

  const durable = durableClaimedFromSet(item, candidates, systemId, {
    roleKey: 'toolId',
    legacyScalarKey: null,
  });
  if (durable) return durable.id === tool.id;

  const itemRefs = getItemIdentityReferences(item);
  if (itemRefs.length > 0) {
    const resolved = findBySourceRefs(getDefinitionIndex(candidates), itemRefs);
    if (resolved != null) return resolved.id === tool.id;
  }

  return itemIsLinkedComponentByDurableIdentity(item, tool, components, systemId);
}

/** Whether `item` durably IS the library Component `tool` is linked to. */
function itemIsLinkedComponentByDurableIdentity(item, tool, components, systemId) {
  if (tool.componentId == null) return false;
  const library = Array.isArray(components) ? components : [];
  if (library.length === 0) return false;
  const claimed = durableClaimedComponent(item, library, systemId);
  if (claimed) return claimed.id === tool.componentId;
  const itemRefs = getItemIdentityReferences(item);
  if (itemRefs.length === 0) return false;
  const resolved = findBySourceRefs(getDefinitionIndex(library), itemRefs);
  return resolved != null && resolved.id === tool.componentId;
}

export function itemResolvesToComponent(
  item,
  component,
  components,
  systemId,
  resolveComponent = resolveComponentForItem
) {
  if (!component || component.id == null) return false;
  const resolved = resolveComponent(item, components, systemId);
  return resolved != null && resolved.id === component.id;
}

/** The tier order for {@link matchRecipeItemDefinition}, most to least durable. */
export const RECIPE_ITEM_MATCH_TIERS = ['identity', 'uuid', 'compendium', 'duplicate'];

/** Which recipe-item definition, and by how durable a link. */
export function matchRecipeItemDefinition(item, definitions, systemId) {
  const empty = { definition: null, tier: null };
  if (!item || typeof item !== 'object') return empty;
  const defs = Array.isArray(definitions) ? definitions : [];
  if (defs.length === 0) return empty;

  // A dotted systemId has no `roles` claim: degrade to the later tiers, warning once.
  if (systemId != null && !isSafeFlagKeySegment(systemId)) {
    warnUnsafeSystemIdOnce(systemId);
  }

  // Tier 1: the `roles` map, then the legacy scalar, both list-aware.
  const durable = durableClaimedFromSet(item, defs, systemId, {
    roleKey: 'recipeItemDefinitionId',
    legacyScalarKey: 'recipeItemDefinitionId',
  });
  if (durable) return { definition: durable, tier: 'identity' };

  // Tiers 2-4 test the definition's union of source refs, so a compendium-imported book resolves
  // whichever copy the owned item was dragged from.
  const index = getDefinitionIndex(defs);
  const refByTier = {
    uuid: typeof item.uuid === 'string' ? item.uuid : null,
    compendium: getCompendiumSourceUuid(item),
    duplicate: getDuplicateSourceUuid(item),
  };

  for (const tier of RECIPE_ITEM_MATCH_TIERS) {
    if (tier === 'identity') continue;
    const ref = refByTier[tier];
    if (ref == null) continue;
    const definition = findBySourceRefs(index, [ref]);
    if (definition) return { definition, tier };
  }
  return empty;
}

export function itemMatchesRecipeItemSource(item, definitions, systemId) {
  return matchRecipeItemDefinition(item, definitions, systemId).definition != null;
}

function resolveSourceComponentIdentity(source, components, systemId) {
  if (!source || typeof source !== 'object') return null;
  if (typeof source.getFlag === 'function') {
    return resolveComponentForItem(source, components, systemId);
  }
  return source;
}

/** An owned item sharing a source reference and holding a stack quantity to increment. */
export function findStackableMatch(items, source, components = [], systemId) {
  const sourceRefs = new Set(
    [...getItemSourceReferences(source), ...getItemMatchUuids(source)].filter(Boolean)
  );
  if (sourceRefs.size === 0) return null;
  const sourceComponent = resolveSourceComponentIdentity(source, components, systemId);
  for (const item of Array.isArray(items) ? items : []) {
    // Presence, not a count: a stored 0 still stacks; gear with no such field never does.
    if (!hasStackQuantity(item)) continue;
    const candidateComponent = resolveComponentForItem(item, components, systemId);
    // Skip ONLY when both identities resolve and name different components.
    if (sourceComponent && candidateComponent && sourceComponent.id !== candidateComponent.id) {
      continue;
    }
    if (getItemSourceReferences(item).some((ref) => sourceRefs.has(ref))) return item;
  }
  return null;
}
