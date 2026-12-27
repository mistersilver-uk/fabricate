import { SETTING_KEYS } from './settings.js';

/**
 * Whether `user` may act as `actor` for gathering. The subject is the passed user and only the
 * passed user: this runs on the elected GM's client for a player's start, so
 * `Actor#isOwner` is absent — it tests the ambient user and short-circuits any GM to OWNER, which
 * would make the authorization inert exactly where it runs. A nullish user, a user ID STRING, and
 * an actor that cannot be asked (a compendium index entry) all fail CLOSED, the last one reported.
 */
export function isGatheringActorSelectableByUser(actor, user) {
  if (!actor) {
    return false;
  }

  if (!user || typeof user !== 'object') {
    if (typeof user === 'string') {
      console.warn(
        'Fabricate | Refused a gathering actor selection: the ownership predicate takes a User document, not a user id',
        { userId: user }
      );
    }
    return false;
  }

  if (user.isGM) {
    return true;
  }

  if (typeof actor.testUserPermission !== 'function') {
    console.warn(
      'Fabricate | Refused a gathering actor selection: the addressed actor could not be resolved to a permission-testable document',
      { actorUuid: actor.uuid ?? actor.id ?? null, userId: user.id ?? null }
    );
    return false;
  }

  return actor.testUserPermission(user, 'OWNER') === true;
}

/**
 * Whether a `salvage:` key's id still names a held component. The id is `<systemId>:<componentId>`,
 * live while that system holds that component, whichever `:` splits the two, so an id containing
 * one is never pruned; the legacy bare `<componentId>` form is live while any system holds it.
 */
function _isLiveSalvageOrderId(id, validSalvageComponentsBySystem) {
  for (
    let separator = id.indexOf(':');
    separator !== -1;
    separator = id.indexOf(':', separator + 1)
  ) {
    if (validSalvageComponentsBySystem.get(id.slice(0, separator))?.has(id.slice(separator + 1))) {
      return true;
    }
  }
  for (const components of validSalvageComponentsBySystem.values()) {
    if (components.has(id)) return true;
  }
  return false;
}

/**
 * Whether a `gathering:` key's id, `<systemId>:<taskId>`, still names a stored task, whichever `:`
 * splits the two. A null map is a library this client could not read, so every such key is kept.
 */
function _isLiveGatheringOrderId(id, validGatheringTasksBySystem) {
  if (validGatheringTasksBySystem === null) return true;
  for (
    let separator = id.indexOf(':');
    separator !== -1;
    separator = id.indexOf(':', separator + 1)
  ) {
    if (validGatheringTasksBySystem.get(id.slice(0, separator))?.has(id.slice(separator + 1))) {
      return true;
    }
  }
  return false;
}

/** Decide whether one `progressiveResultOrder` key still names something that exists. */
function _isLiveProgressiveOrderKey(key, validRecipeIds, bases) {
  const { validSalvageComponentsBySystem, validGatheringTasksBySystem } = bases;
  if (typeof key !== 'string') return false;
  const separator = key.indexOf(':');
  if (separator === -1) return false;
  const scope = key.slice(0, separator);
  const id = key.slice(separator + 1);
  if (id === '') return false;
  if (scope === 'recipe') return validRecipeIds.has(id);
  if (scope === 'salvage') return _isLiveSalvageOrderId(id, validSalvageComponentsBySystem);
  if (scope === 'gathering') return _isLiveGatheringOrderId(id, validGatheringTasksBySystem);
  return false;
}

/** Prune the GM's crafting preferences against the live corpus. */
export async function cleanupStalePreferences(
  validSystemIds,
  validRecipeIds,
  getSetting,
  setSetting,
  {
    resolveGatheringActor = null,
    isSelectableGatheringActor = null,
    validSalvageComponentsBySystem,
    validGatheringTasksBySystem,
  } = {}
) {
  if (!(validSalvageComponentsBySystem instanceof Map)) {
    throw new TypeError(
      'cleanupStalePreferences requires validSalvageComponentsBySystem: a corpus-derived prune with no component ids drops every salvage: preference key.'
    );
  }
  // Null is the unread library, which keeps every gathering key; a missing map is a caller's slip.
  if (!(validGatheringTasksBySystem instanceof Map) && validGatheringTasksBySystem !== null) {
    throw new TypeError(
      'cleanupStalePreferences requires validGatheringTasksBySystem: a prune with no task ids drops every gathering: preference key.'
    );
  }
  const bases = { validSalvageComponentsBySystem, validGatheringTasksBySystem };
  // 1.
  const lastSystem = getSetting(SETTING_KEYS.LAST_MANAGED_CRAFTING_SYSTEM);
  if (lastSystem && !validSystemIds.has(lastSystem)) {
    await setSetting(SETTING_KEYS.LAST_MANAGED_CRAFTING_SYSTEM, '');
    console.log('Fabricate | Cleared stale lastManagedCraftingSystem:', lastSystem);
  }

  // 1b.
  const lastAlchemy = getSetting(SETTING_KEYS.LAST_ALCHEMY_SYSTEM);
  if (lastAlchemy && !validSystemIds.has(lastAlchemy)) {
    await setSetting(SETTING_KEYS.LAST_ALCHEMY_SYSTEM, '');
    console.log('Fabricate | Cleared stale lastAlchemySystem:', lastAlchemy);
  }

  // 2.
  const lastGatheringActor = getSetting(SETTING_KEYS.LAST_GATHERING_ACTOR);
  if (
    lastGatheringActor &&
    typeof resolveGatheringActor === 'function' &&
    typeof isSelectableGatheringActor === 'function'
  ) {
    const actor = resolveGatheringActor(lastGatheringActor);
    if (!actor || !isSelectableGatheringActor(actor)) {
      await setSetting(SETTING_KEYS.LAST_GATHERING_ACTOR, '');
      console.log('Fabricate | Cleared stale lastGatheringActor:', lastGatheringActor);
    }
  }

  // 3.
  const progressiveOrder = getSetting(SETTING_KEYS.PROGRESSIVE_RESULT_ORDER);
  if (progressiveOrder && typeof progressiveOrder === 'object') {
    const cleaned = {};
    let changed = false;
    for (const [key, order] of Object.entries(progressiveOrder)) {
      if (_isLiveProgressiveOrderKey(key, validRecipeIds, bases)) {
        cleaned[key] = order;
      } else {
        changed = true;
        console.log('Fabricate | Removed stale progressive-order preference:', key);
      }
    }
    if (changed) {
      await setSetting(SETTING_KEYS.PROGRESSIVE_RESULT_ORDER, cleaned);
    }
  }
}
