import {
  getSetting as defaultGetSetting,
  setSetting as defaultSetSetting,
  SETTING_KEYS,
} from '../config/settings.js';
import { cloneJson } from '../utils/scalars.js';

import {
  normalizeGatheringRealm,
  normalizeGatheringRealmList,
  normalizeTravelConfig,
  validateGatheringRealm,
  validateGatheringRealmList,
  validateTravelConfig,
} from './gatheringRealms.js';
import { SettingsBackedStore } from './SettingsBackedStore.js';

export class GatheringRealmValidationError extends Error {
  constructor(errors = []) {
    super(`Gathering realm validation failed: ${errors.join('; ')}`);
    this.name = 'GatheringRealmValidationError';
    this.errors = errors;
  }
}

/**
 * The world travel configuration store: the realm library, the reveal mode and
 * the modifier visibility, persisted to the `travelConfig` world setting.
 *
 * Realms are geography. The same valley is the same valley whichever crafting system a
 * character is there to serve, so they belong to the world and every system that opts in
 * shares them. What stays per crafting system is `gatheringRealmSettings.enabled` alone —
 * whether that system PARTICIPATES — which this store knows nothing about.
 *
 * It kept its class name deliberately. `GatheringRealmStore` is published on `game.fabricate`
 * in five places (`getGatheringRealmStore`, `gathering.getRealmStore`, the deprecated
 * `getGatheringRegionStore` alias, the class export and its `GatheringRegionStore` alias), so
 * renaming it would break those handles or demand a forwarding shim whose two halves have
 * incompatible signatures. What changed is the persistence seam and the loss of the leading
 * `systemId` from every method.
 *
 * It also kept its validation boundary (duplicate ids, modifier and scene-mapping vocabularies)
 * and its referenced-by evidence collection, because neither duplicates anything elsewhere —
 * pushing them into `adminStore` would be a genuine downgrade.
 *
 * `delete` never blocks. It strips the realm from every environment's realm membership first,
 * then removes the realm, and returns referenced-by repair evidence (environments and party
 * overrides that cited it) plus the count of environments it repaired. A membership write that
 * fails is logged and the realm goes anyway; the environment store prunes what is left on its
 * next save. Party overrides are deliberately untouched — the party card can clear a stale one.
 */
export class GatheringRealmStore extends SettingsBackedStore {
  constructor({
    getSetting = defaultGetSetting,
    setSetting = defaultSetSetting,
    randomID = null,
    warn = console.warn,
  } = {}) {
    super({ getSetting, setSetting, settingKey: SETTING_KEYS.TRAVEL_CONFIG });
    this.warn = warn;
    this.randomID = randomID || (() => globalThis.foundry?.utils?.randomID?.());
    this.config = null;
  }

  _setCache(value) {
    this.config = value;
  }

  load() {
    this._publish(this._normalize(this._readSetting()));
    return cloneJson(this.config);
  }

  _normalize(raw) {
    return normalizeTravelConfig(raw && typeof raw === 'object' ? raw : {}, {
      randomID: this.randomID,
    });
  }

  /** @returns {{ revealMode: string, modifierVisibility: string, realms: object[] }} */
  get() {
    this._ensureLoaded();
    return cloneJson(this.config);
  }

  _realms() {
    this._ensureLoaded();
    return Array.isArray(this.config?.realms) ? this.config.realms : [];
  }

  /** The world's realm library. */
  list() {
    return cloneJson(this._realms());
  }

  getRealm(realmId) {
    const realm = this._realms().find((r) => r.id === realmId);
    return realm ? cloneJson(realm) : null;
  }

  /**
   * The world's realm BEHAVIOUR — reveal mode and modifier visibility.
   *
   * Deliberately no `enabled`: participation is a crafting system's answer, not the world's,
   * and a store that returned one here is how `adminStore.canUsePartyRealmOverrides` came to
   * read the per-system gate through the wrong object.
   */
  getRealmSettings() {
    const { revealMode, modifierVisibility } = this.get();
    return { revealMode, modifierVisibility };
  }

  async updateRealmSettings(patch = {}) {
    const merged = { ...this.get(), ...patch };
    const errors = validateTravelConfig(merged);
    if (errors.length > 0) throw new GatheringRealmValidationError(errors);
    await this._persist(merged);
    return this.getRealmSettings();
  }

  async create(data = {}) {
    const realm = normalizeGatheringRealm(
      { ...data, id: data?.id || this.randomID() },
      { randomID: this.randomID }
    );
    const current = this._realms();
    await this._persistRealms([...current, realm], [...current, { ...data, id: realm.id }]);
    return this.getRealm(realm.id);
  }

  async update(realmId, patch = {}) {
    const realms = this._realms();
    const index = realms.findIndex((r) => r.id === realmId);
    if (index === -1) return null;

    const mergedRaw = { ...realms[index], ...cloneJson(patch), id: realmId };
    const realm = normalizeGatheringRealm(mergedRaw, { randomID: this.randomID });
    await this._persistRealms(replaceAt(realms, index, realm), replaceAt(realms, index, mergedRaw));
    return this.getRealm(realmId);
  }

  async reorder(orderedRealmIds = []) {
    const realms = this._realms();
    const byId = new Map(realms.map((r) => [r.id, r]));
    const emitted = new Set();
    const reordered = [];
    for (const id of Array.isArray(orderedRealmIds) ? orderedRealmIds : []) {
      if (!byId.has(id) || emitted.has(id)) continue;
      reordered.push(byId.get(id));
      emitted.add(id);
    }
    for (const realm of realms) {
      if (emitted.has(realm.id)) continue;
      reordered.push(realm);
      emitted.add(realm.id);
    }
    await this._persistRealms(reordered, reordered);
    return this.list();
  }

  /**
   * Point one Foundry Scene Region at one realm, in a SINGLE write.
   *
   * The caller used to do this by awaiting one `update()` per realm in a loop — strip the
   * region from every realm, then attach it to the chosen one. Against a setting-backed store
   * that is a guaranteed lost update: iteration N+1 reads the cache as it stood before N. One
   * method, one normalize, one write.
   *
   * Passing a falsy `realmId` unlinks the region without attaching it anywhere.
   *
   * @param {string} sceneRegionUuid
   * @param {string} realmId
   * @param {{ sceneUuid?: string }} [options]
   */
  async setSceneRegionLink(sceneRegionUuid, realmId, { sceneUuid = '' } = {}) {
    const regionUuid = String(sceneRegionUuid || '').trim();
    if (!regionUuid) return this.list();

    const next = this._realms().map((realm) => {
      const mappings = Array.isArray(realm.sceneMappings) ? realm.sceneMappings : [];
      const without = mappings.filter((mapping) => mapping?.sceneRegionUuid !== regionUuid);
      if (realm.id !== realmId) {
        return without.length === mappings.length ? realm : { ...realm, sceneMappings: without };
      }
      return {
        ...realm,
        sceneMappings: [
          ...without,
          { sceneUuid: String(sceneUuid || ''), sceneRegionUuid: regionUuid },
        ],
      };
    });

    await this._persistRealms(next, next);
    return this.list();
  }

  /**
   * Delete a realm. Never blocks; strips the realm from every environment that cites it, then
   * removes it, and returns the deleted realm plus referenced-by repair evidence so the GM
   * confirm copy can warn about what the removal changes.
   *
   * `repaired.environments` is DIAGNOSTIC-ONLY: the count of environments this delete rewrote,
   * for logs and tests. No UI consumes it — the GM is told what the delete will do by the
   * pre-delete confirm, and the travel section reports only errors.
   *
   * @param {string} realmId
   * @param {{ environmentStore?: object, partyStore?: object }} [collaborators]
   * @returns {Promise<{ deleted: object|null, referencedBy: { environments: object[], partyOverrides: object[] }, repaired: { environments: number } }>}
   */
  async delete(realmId, { environmentStore = null, partyStore = null } = {}) {
    const realms = this._realms();
    const existing = realms.find((r) => r.id === realmId);
    if (!existing) {
      return {
        deleted: null,
        referencedBy: { environments: [], partyOverrides: [] },
        repaired: { environments: 0 },
      };
    }

    const referencedBy = this._collectReferences(realmId, { environmentStore, partyStore });
    // BEFORE the realm leaves the library, not after: the environment store validates realm ids
    // against that library on every write, so a rewrite issued afterwards would be rejected by
    // the very deletion it exists to repair.
    const environments = await this._stripRealmFromEnvironments(realmId, environmentStore);
    const next = realms.filter((r) => r.id !== realmId);
    await this._persistRealms(next, next);
    return { deleted: cloneJson(existing), referencedBy, repaired: { environments } };
  }

  /**
   * Remove `realmId` from every environment's realm membership, in ONE queued list write where
   * the seam offers one. Returns the number of environments actually written; a failure never
   * aborts the deletion, only logs it — reported as zero when the list write itself fails, or
   * as however many landed before a per-environment fallback failed partway through.
   *
   * @returns {Promise<number>}
   */
  async _stripRealmFromEnvironments(realmId, environmentStore) {
    if (typeof environmentStore?.mutate === 'function') {
      return this._stripRealmInTurn(realmId, environmentStore);
    }
    let list;
    try {
      list = typeof environmentStore?.list === 'function' ? environmentStore.list() : null;
    } catch (error) {
      this.warn(
        `Fabricate | Could not read the environment list to strip deleted realm "${realmId}"; deleting it anyway`,
        error
      );
      return 0;
    }
    if (!Array.isArray(list) || typeof environmentStore.update !== 'function') return 0;

    const { scrubbed, repairedIds } = scrubRealm(list, realmId);
    let written = 0;
    try {
      for (const env of scrubbed) {
        if (!repairedIds.has(env.id)) continue;
        await environmentStore.update(env.id, {
          includedRealmIds: env.includedRealmIds ?? [],
          excludedRealmIds: env.excludedRealmIds ?? [],
        });
        written += 1;
      }
      return written;
    } catch (error) {
      this.warnStripFailed(realmId, error);
      // The per-environment fallback may have landed some writes before the failure; report those.
      return written;
    }
  }

  /** Scrubbed inside the store's turn, which alone decides what to write from the list it holds. */
  async _stripRealmInTurn(realmId, environmentStore) {
    let repaired = 0;
    try {
      await environmentStore.mutate((fresh) => {
        const result = scrubRealm(fresh, realmId);
        repaired = result.repairedIds.size;
        return repaired > 0 ? result.scrubbed : null;
      });
      return repaired;
    } catch (error) {
      this.warnStripFailed(realmId, error);
      return 0;
    }
  }

  warnStripFailed(realmId, error) {
    this.warn(
      `Fabricate | Could not strip deleted realm "${realmId}" from environment realm membership; deleting it anyway`,
      error
    );
  }

  _collectReferences(realmId, { environmentStore, partyStore }) {
    const environments = [];
    const partyOverrides = [];

    // Every environment in the world, not one system's: a world realm can be cited by
    // environments belonging to any crafting system that opted in, and the GM needs to see all
    // of them before deleting the place they name.
    // Evidence collection must not block the delete either: an unreadable list reports nothing.
    let envList = [];
    try {
      envList = typeof environmentStore?.list === 'function' ? environmentStore.list() : [];
    } catch (error) {
      this.warn(
        `Fabricate | Could not read the environment list for realm "${realmId}" delete evidence`,
        error
      );
    }
    for (const env of Array.isArray(envList) ? envList : []) {
      const included =
        Array.isArray(env?.includedRealmIds) && env.includedRealmIds.includes(realmId);
      const excluded =
        Array.isArray(env?.excludedRealmIds) && env.excludedRealmIds.includes(realmId);
      if (included || excluded) {
        environments.push({
          id: env.id,
          name: env.name,
          craftingSystemId: env.craftingSystemId,
          included,
          excluded,
        });
      }
    }

    const parties = typeof partyStore?.list === 'function' ? partyStore.list() : [];
    for (const party of Array.isArray(parties) ? parties : []) {
      const override = party?.currentRealmOverride;
      if (override && Array.isArray(override.realmIds) && override.realmIds.includes(realmId)) {
        partyOverrides.push({ id: party.id, name: party.name });
      }
    }

    return { environments, partyOverrides };
  }

  async _persistRealms(normalizedRealms, rawForValidation) {
    const errors = validateGatheringRealmList(rawForValidation);
    // Per-realm validation on the normalized records as a belt-and-braces check for callers
    // that pass already-normalized lists (reorder, setSceneRegionLink).
    for (const realm of normalizedRealms) {
      errors.push(...validateGatheringRealm(realm));
    }
    if (errors.length > 0) throw new GatheringRealmValidationError([...new Set(errors)]);
    await this._persist({
      ...this.get(),
      realms: normalizeGatheringRealmList(normalizedRealms, { randomID: this.randomID }),
    });
  }

  async _persist(next) {
    const normalized = this._normalize(next);
    const payload = cloneJson(normalized);
    await this._publishThenWrite(normalized, payload);
    return cloneJson(payload);
  }

  /** Replace the whole configuration — used by import and by the migration's writeback. */
  async save(config) {
    return this._persist(config);
  }
}

/** The list without `realmId`, or null when it never carried it (so the record is untouched). */
function withoutRealm(realmIds, realmId) {
  if (!Array.isArray(realmIds) || !realmIds.includes(realmId)) return null;
  return realmIds.filter((id) => id !== realmId);
}

function replaceAt(array, index, value) {
  const next = [...array];
  next[index] = value;
  return next;
}

/** `list` with `realmId` dropped from every realm membership, and the ids of the records changed. */
function scrubRealm(list, realmId) {
  const repairedIds = new Set();
  const scrubbed = list.map((env) => {
    const includedRealmIds = withoutRealm(env?.includedRealmIds, realmId);
    const excludedRealmIds = withoutRealm(env?.excludedRealmIds, realmId);
    if (!includedRealmIds && !excludedRealmIds) return env;
    repairedIds.add(env.id);
    return {
      ...env,
      ...(includedRealmIds && { includedRealmIds }),
      ...(excludedRealmIds && { excludedRealmIds }),
    };
  });
  return { scrubbed, repairedIds };
}
