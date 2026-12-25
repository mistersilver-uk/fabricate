export const FABRICATE_FLAG_NAMESPACE = 'fabricate';

/**
 * `flags.fabricate.fabricate.learnedRecipes`, spelled once for its several writers,
 * since a typo at one writes a second flag that reads back empty forever. Never rename it: it
 * names data persisted in every world.
 */
export const LEARNED_RECIPES_FLAG_KEY = 'learnedRecipes';

/** `flags.fabricate.fabricate.discoveredResults`: `{ [recipeId]: { [componentId]: { discoveredAt } } }`. */
export const DISCOVERED_RESULTS_FLAG_KEY = 'discoveredResults';

/**
 * A durable-flag MAP KEY (a crafting-system id in `roles.<systemId>.componentId`, and later a
 * `toolId` / `recipeItemDefinitionId`) is interpolated into a DOTTED flag path.
 */
export const FABRICATE_FLAG_KEY_SEGMENT_PATTERN = /^[A-Za-z0-9_-]+$/;

export function isSafeFlagKeySegment(segment) {
  return typeof segment === 'string' && FABRICATE_FLAG_KEY_SEGMENT_PATTERN.test(segment);
}

/**
 * Before creation, so the matchers attribute the item to its own definition despite name
 * collisions or Foundry's transitive `_stats.duplicateSource` chain.
 */
export function stampItemDataRoleIdentity(itemData, systemId, roleKey, id) {
  if (!itemData || !id || !roleKey || !isSafeFlagKeySegment(systemId)) return;
  const flags = (itemData.flags ||= {});
  const namespace = (flags[FABRICATE_FLAG_NAMESPACE] ||= {});
  const nested = (namespace[FABRICATE_FLAG_NAMESPACE] ||= {});
  const roles = (nested.roles ||= {});
  const perSystem = (roles[systemId] ||= {});
  perSystem[roleKey] = id;
}

function normalizeFlagKey(key) {
  const rawKey = String(key || '');
  if (!rawKey) return 'fabricate';
  return rawKey.startsWith('fabricate.') ? rawKey : `fabricate.${rawKey}`;
}

export function getFabricateFlag(document, key, defaultValue = null) {
  if (!document || typeof document.getFlag !== 'function') {
    return defaultValue;
  }

  try {
    const value = document.getFlag(FABRICATE_FLAG_NAMESPACE, normalizeFlagKey(key));
    return value ?? defaultValue;
  } catch {
    return defaultValue;
  }
}

/** Write a Fabricate flag through the same nested path {@link getFabricateFlag} reads. */
export async function setFabricateFlag(document, key, value) {
  const canUpdate =
    typeof document?.update === 'function' && typeof document?.updateSource === 'function';
  const canSetFlag = typeof document?.setFlag === 'function';
  if (!canUpdate && !canSetFlag) {
    return null;
  }

  const normalizedKey = normalizeFlagKey(key);
  if (canUpdate) {
    const path = `flags.${FABRICATE_FLAG_NAMESPACE}.${normalizedKey}`;
    return await document.update({ [path]: value });
  }
  return await document.setFlag(FABRICATE_FLAG_NAMESPACE, normalizedKey, value);
}

/** V14 `setProperty` skips these segments, so a dotted V14 deletion at one silently no-ops; both helpers refuse them. */
const PROTOTYPE_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

/** A key a V14 `setProperty` can write: one safe segment that is not a prototype segment. */
export function isWritableFlagKeySegment(segment) {
  return isSafeFlagKeySegment(segment) && !PROTOTYPE_SEGMENTS.has(segment);
}

function forcedDeletionOperator() {
  const operator = globalThis.foundry?.data?.operators?.ForcedDeletion;
  return typeof operator === 'function' ? operator : null;
}

function forcedReplacementOperator() {
  const operator = globalThis.foundry?.data?.operators?.ForcedReplacement;
  return typeof operator === 'function' && typeof operator.create === 'function' ? operator : null;
}

function isDeletableKey(key, form = 'deletion') {
  if (PROTOTYPE_SEGMENTS.has(key)) return false;
  if (!isSafeFlagKeySegment(key)) {
    throw new TypeError(`Fabricate | a forced ${form} needs a single flag-key segment: ${key}`);
  }
  return true;
}

/**
 * The `[path, value]` entry that deletes `key` under a dotted update path: V13 spells it
 * `<parent>.-=<key>: null`, V14 `<parent>.<key>: ForcedDeletion`, detected on every call.
 * Returns `null` for a prototype segment and throws a `TypeError` for any other unsafe key.
 */
export function forcedDeletionEntry(parentPath, key) {
  if (!isDeletableKey(key)) return null;
  const Operator = forcedDeletionOperator();
  return Operator ? [`${parentPath}.${key}`, new Operator()] : [`${parentPath}.-=${key}`, null];
}

/**
 * The `[path, value]` entry that assigns `value` to `key` wholesale, dropping any inner key it
 * omits instead of merging: V13 spells it `<parent>.==<key>: value`, V14
 * `<parent>.<key>: ForcedReplacement.create(value)`, detected on every call. Keys are refused
 * exactly as {@link forcedDeletionEntry} refuses them.
 */
export function forcedReplacementEntry(parentPath, key, value) {
  if (!isDeletableKey(key, 'replacement')) return null;
  const Operator = forcedReplacementOperator();
  if (Operator) return [`${parentPath}.${key}`, Operator.create(value)];
  return [`${parentPath}.==${key}`, value];
}

/**
 * Mark `key` deleted inside a `setFlag`/`update` value tree, in the form
 * {@link forcedDeletionEntry} detects. Mark after any `structuredClone`, which destroys an
 * operator. Returns `node`, or `null` (unmarked) for a prototype segment.
 */
export function markForcedDeletion(node, key) {
  if (!isDeletableKey(key)) return null;
  return markDeletion(node, key);
}

/**
 * {@link markForcedDeletion} for a map key that is not a flag-key segment but holds no dot, which
 * is all a deletion needs, such as a blind reveal key's colons. Throws a `TypeError` otherwise.
 */
export function markDotlessForcedDeletion(node, key) {
  if (PROTOTYPE_SEGMENTS.has(key) || !key || String(key).includes('.')) {
    throw new TypeError(`Fabricate | a forced deletion needs a key with no dot: ${key}`);
  }
  return markDeletion(node, key);
}

function markDeletion(node, key) {
  const Operator = forcedDeletionOperator();
  if (Operator) node[key] = new Operator();
  else node[`-=${key}`] = null;
  return node;
}

/**
 * The single-slot companion effect marker, `flags.fabricate.companionEffect`: the
 * effect identity a companion reward write carries in the same update as its value.
 */
export const COMPANION_EFFECT_MARKER_PARENT = `flags.${FABRICATE_FLAG_NAMESPACE}`;
export const COMPANION_EFFECT_MARKER_KEY = 'companionEffect';

/** The update fields that replace the companion effect marker slot wholesale. */
export function companionEffectMarkerUpdate(marker) {
  const entry = forcedReplacementEntry(
    COMPANION_EFFECT_MARKER_PARENT,
    COMPANION_EFFECT_MARKER_KEY,
    marker
  );
  return Object.fromEntries([entry]);
}

/** Whether a document's `_source` carries exactly `marker` in the companion effect slot. */
export function sourceCarriesCompanionEffectMarker(document, marker) {
  const slot = document?._source?.flags?.[FABRICATE_FLAG_NAMESPACE];
  const stored = slot && typeof slot === 'object' ? slot[COMPANION_EFFECT_MARKER_KEY] : null;
  if (!marker || !stored || typeof stored !== 'object') return false;
  const keys = Object.keys(marker);
  return (
    keys.length === Object.keys(stored).length && keys.every((key) => stored[key] === marker[key])
  );
}
