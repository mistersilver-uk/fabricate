import { craftingDataChange, emitCraftingDataChanged } from '../systems/craftingDataChange.js';
import { GATHERING_MODE_CHANGED_HOOK } from '../systems/gatheringModeChoice.js';
import { isGatheringSystemMode } from '../systems/gatheringTaskModes.js';
import { domainsForSystemFields, INVALIDATION_DOMAINS } from '../systems/invalidationDomains.js';
import { arrayOrEmpty } from '../utils/scalars.js';

import { FABRICATE_SETTINGS_NAMESPACE, SETTING_KEYS } from './settings.js';

export const CRAFTING_SYSTEMS_KEY = `${FABRICATE_SETTINGS_NAMESPACE}.${SETTING_KEYS.CRAFTING_SYSTEMS}`;
const RECIPES_KEY = `${FABRICATE_SETTINGS_NAMESPACE}.${SETTING_KEYS.RECIPES}`;
const GATHERING_ENVIRONMENTS_KEY = `${FABRICATE_SETTINGS_NAMESPACE}.${SETTING_KEYS.GATHERING_ENVIRONMENTS}`;
const GATHERING_CONFIG_KEY = `${FABRICATE_SETTINGS_NAMESPACE}.${SETTING_KEYS.GATHERING_CONFIG}`;
const PLAYER_CHARACTER_TYPES_KEY = `${FABRICATE_SETTINGS_NAMESPACE}.${SETTING_KEYS.ADDITIONAL_PLAYER_CHARACTER_ACTOR_TYPES}`;
const CURRENCY_CONFIG_KEY = `${FABRICATE_SETTINGS_NAMESPACE}.${SETTING_KEYS.CURRENCY_CONFIG}`;
export const GATHERING_PARTIES_KEY = `${FABRICATE_SETTINGS_NAMESPACE}.${SETTING_KEYS.GATHERING_PARTIES}`;
export const TRAVEL_CONFIG_KEY = `${FABRICATE_SETTINGS_NAMESPACE}.${SETTING_KEYS.TRAVEL_CONFIG}`;
const CHARACTER_LIBRARIES_KEY = `${FABRICATE_SETTINGS_NAMESPACE}.${SETTING_KEYS.CHARACTER_LIBRARIES}`;
const COMPONENT_SCOPE_KEY = `${FABRICATE_SETTINGS_NAMESPACE}.${SETTING_KEYS.COMPONENT_SCOPE}`;
const ESSENCE_SCOPE_KEY = `${FABRICATE_SETTINGS_NAMESPACE}.${SETTING_KEYS.ESSENCE_SCOPE}`;
const TOOL_SCOPE_KEY = `${FABRICATE_SETTINGS_NAMESPACE}.${SETTING_KEYS.TOOL_SCOPE}`;
const WORLD_VOCABULARY_KEY = `${FABRICATE_SETTINGS_NAMESPACE}.${SETTING_KEYS.WORLD_VOCABULARY}`;

/**
 * Realm data lives in the world `travelConfig` setting, not the system record, so this leg
 * announces `resolution-config`. Per participating system, since `craftingDataChange` turns an
 * unattributable leg into a broad invalidation; a system with travel off gates nothing on
 * location.
 */
function travelParticipantScopes(craftingSystemManager) {
  const systems = craftingSystemManager?.getSystems?.() ?? [];
  return (Array.isArray(systems) ? systems : [])
    .filter((system) => system?.gatheringRealmSettings?.enabled === true)
    .map((system) => ({
      systemId: system.id,
      domains: [INVALIDATION_DOMAINS.RESOLUTION_CONFIG],
    }));
}

/** An unattributable world edit announces every system, each with the same domain set. */
function everySystemScopes(craftingSystemManager, domains) {
  const systems = craftingSystemManager?.getSystems?.() ?? [];
  return (Array.isArray(systems) ? systems : [])
    .filter((system) => system?.id)
    .map((system) => ({ systemId: system.id, domains }));
}

/** The union of the three domains the two character libraries carried between them. */
const CHARACTER_LIBRARY_DOMAINS = Object.freeze([
  INVALIDATION_DOMAINS.LABELLING,
  INVALIDATION_DOMAINS.RESOLUTION_CONFIG,
  INVALIDATION_DOMAINS.ACCESS_AND_KNOWLEDGE,
]);

/** The domains each world scope key announces. */
const COMPONENT_SCOPE_DOMAINS = domainsForSystemFields(['components']);
const ESSENCE_SCOPE_DOMAINS = domainsForSystemFields(['essenceDefinitions']);
const TOOL_SCOPE_DOMAINS = domainsForSystemFields(['tools']);
/** The domains a world vocabulary edit announces. */
const WORLD_VOCABULARY_DOMAINS = domainsForSystemFields([
  'componentCategories',
  'categories',
  'itemTags',
]);

/** Whether a Crafting Action material option names a ladder unit, which readiness judges. */
const namesCurrencyMaterial = (system) =>
  arrayOrEmpty(system?.iterative?.actions).some((action) =>
    arrayOrEmpty(action?.materials).some((material) =>
      arrayOrEmpty(material?.options).some((option) => option?.match?.type === 'currency')
    )
  );

/** The invalidation scopes a world currency edit produces. */
function currencyParticipantScopes(craftingSystemManager) {
  const systems = craftingSystemManager?.getSystems?.() ?? [];
  return arrayOrEmpty(systems)
    .filter(
      (system) => system?.requirements?.currency?.enabled === true || namesCurrencyMaterial(system)
    )
    .map((system) => ({
      systemId: system.id,
      domains: [INVALIDATION_DOMAINS.RESOLUTION_CONFIG],
    }));
}

/** The invalidation scopes a manager's most recent replicated change produced. */
function replicatedScopes(manager) {
  return typeof manager?.consumeReplicatedChangeScopes === 'function'
    ? manager.consumeReplicatedChangeScopes()
    : [];
}

function announceScopedChange(source, manager, callAll) {
  emitCraftingDataChanged(
    craftingDataChange({ source, scopes: replicatedScopes(manager) }),
    callAll
  );
}

/** Each reloads its store, republishes the manager, then announces its scopes. */
const WORLD_STORE_LEGS = Object.freeze([
  { key: CURRENCY_CONFIG_KEY, store: 'currencyConfigStore', scopes: currencyParticipantScopes },
  { key: TRAVEL_CONFIG_KEY, store: 'travelStore', scopes: travelParticipantScopes },
  {
    key: CHARACTER_LIBRARIES_KEY,
    store: 'characterLibrariesStore',
    scopes: (manager) => everySystemScopes(manager, CHARACTER_LIBRARY_DOMAINS),
  },
  {
    key: COMPONENT_SCOPE_KEY,
    store: 'componentScopeStore',
    scopes: (manager) => everySystemScopes(manager, COMPONENT_SCOPE_DOMAINS),
  },
  {
    key: ESSENCE_SCOPE_KEY,
    store: 'essenceScopeStore',
    scopes: (manager) => everySystemScopes(manager, ESSENCE_SCOPE_DOMAINS),
  },
  {
    key: TOOL_SCOPE_KEY,
    store: 'toolScopeStore',
    scopes: (manager) => everySystemScopes(manager, TOOL_SCOPE_DOMAINS),
  },
  {
    key: WORLD_VOCABULARY_KEY,
    store: 'worldVocabularyStore',
    scopes: (manager) => everySystemScopes(manager, WORLD_VOCABULARY_DOMAINS),
  },
]);

function runWorldStoreLeg(leg, targets) {
  const { craftingSystemManager, callAll } = targets;
  targets[leg.store]?.load?.();
  callAll?.('fabricate.craftingSystemsChanged', craftingSystemManager?.getSystems?.() ?? []);
  const scopes = leg.scopes(craftingSystemManager);
  if (scopes.length > 0) {
    emitCraftingDataChanged(craftingDataChange({ source: 'systems', scopes }), callAll);
  }
}

/** Each system's valid stored gathering mode in a raw `gatheringConfig`. */
function storedGatheringModes(config) {
  const systems = config?.systems && typeof config.systems === 'object' ? config.systems : {};
  const modes = Object.entries(systems).map(([id, slice]) => [id, slice?.resolutionMode]);
  return new Map(modes.filter(([, mode]) => isGatheringSystemMode(mode)));
}

/** What `read()` stores as each system's mode, seeded now: `changed()` names the systems whose
 * stored mode differs from the last read, so a world with no stored mode never names one. */
export function createGatheringModeTracker(read) {
  let seen = storedGatheringModes(read());
  return {
    changed() {
      const next = storedGatheringModes(read());
      const ids = [...new Set([...seen.keys(), ...next.keys()])];
      const changed = ids.filter((id) => seen.get(id) !== next.get(id));
      seen = next;
      return changed;
    },
  };
}

/** A replicated world-setting change, into the local hooks the player app listens on. */
export function handleFabricateSettingChange(settingKey, targets = {}) {
  const { craftingSystemManager, recipeManager, gatheringEnvironmentStore, callAll } = targets;
  if (settingKey === CRAFTING_SYSTEMS_KEY) {
    if (craftingSystemManager?.reload?.()) {
      callAll?.('fabricate.craftingSystemsChanged', craftingSystemManager.getSystems());
      announceScopedChange('systems', craftingSystemManager, callAll);
    }
    return true;
  }
  if (settingKey === RECIPES_KEY) {
    if (recipeManager?.reload?.()) {
      callAll?.('fabricate.recipesChanged', {
        action: 'external',
        recipes: recipeManager.getRecipes(),
      });
      announceScopedChange('recipes', recipeManager, callAll);
    }
    return true;
  }
  if (settingKey === GATHERING_ENVIRONMENTS_KEY) {
    // `load()` only reads, so there is no `updateSetting` write loop.
    gatheringEnvironmentStore?.load?.();
    callAll?.('fabricate.gatheringEnvironmentsChanged');
    return true;
  }
  if (settingKey === GATHERING_CONFIG_KEY) {
    // Readers read the setting live; only a stored mode change re-reads listings, Journal, cards.
    const systemIds = targets.gatheringModes?.changed() ?? [];
    if (systemIds.length > 0) {
      const domains = [INVALIDATION_DOMAINS.RESOLUTION_CONFIG];
      const scopes = systemIds.map((systemId) => ({ systemId, domains }));
      emitCraftingDataChanged(craftingDataChange({ source: 'systems', scopes }), callAll);
      callAll?.(GATHERING_MODE_CHANGED_HOOK, { systemIds });
    }
    return true;
  }
  if (settingKey === GATHERING_PARTIES_KEY) {
    // Read-only, so every client's realm resolution and party reads see the replicated parties.
    targets.gatheringPartyStore?.load?.();
    return true;
  }
  const worldStoreLeg = WORLD_STORE_LEGS.find((leg) => leg.key === settingKey);
  if (worldStoreLeg) {
    runWorldStoreLeg(worldStoreLeg, targets);
    return true;
  }
  if (settingKey === PLAYER_CHARACTER_TYPES_KEY) {
    callAll?.('fabricate.playerCharacterTypesChanged');
    return true;
  }
  return false;
}
