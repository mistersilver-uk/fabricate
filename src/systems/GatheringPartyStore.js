import {
  getSetting as defaultGetSetting,
  setSetting as defaultSetSetting,
  SETTING_KEYS,
} from '../config/settings.js';
import { cloneJson, normalizeIdList, stringOrEmpty } from '../utils/scalars.js';

import { SettingsBackedStore } from './SettingsBackedStore.js';
import { uniqueIssues, validationIssue } from './validationIssue.js';

const OVERRIDE_MODES = new Set(['none', 'manual']);

/** Stable `code`s on the issues a gathering party validation records. */
export const GATHERING_PARTY_ISSUE_CODES = Object.freeze({
  DUPLICATE_PARTY_ID: 'DUPLICATE_PARTY_ID',
  ACTOR_IN_MULTIPLE_ENABLED_PARTIES: 'ACTOR_IN_MULTIPLE_ENABLED_PARTIES',
  INVALID_OVERRIDE_MODE: 'INVALID_OVERRIDE_MODE',
});

const CODES = GATHERING_PARTY_ISSUE_CODES;

export class GatheringPartyValidationError extends Error {
  constructor(issues = []) {
    const errors = issues.map((issue) => issue.message);
    super(`Gathering party validation failed: ${errors.join('; ')}`);
    this.name = 'GatheringPartyValidationError';
    this.issues = issues;
    this.errors = errors;
  }
}

/**
 * Persists and validates Fabricate-managed gathering parties to the world
 * setting `gatheringParties`. Parties are world/cross-system records that key
 * their current-realm overrides by `systemId` because realms are per crafting
 * system.
 *
 * The store owns the composite cross-record uniqueness invariant: an actor uuid
 * may associate with at most one ENABLED party in total (as a member, as the
 * travel actor, or both — and when both, the same party). Disabled parties never
 * count toward this invariant, and stale actor/system/realm references are
 * preserved verbatim for GM repair. A travel actor is NOT a precondition of enabling
 * (see `_validateList`); the invariant runs across the whole list at every save boundary.
 *
 * Mutators stamp `updatedAt`/`updatedByUserId` on override writes (including the
 * `mode: 'none'` clear, which still stamps and empties `realmIds`). `moveMember`
 * is a single persisted write so a member never momentarily belongs to two
 * enabled parties mid-move.
 */
export class GatheringPartyStore extends SettingsBackedStore {
  constructor({
    getSetting = defaultGetSetting,
    setSetting = defaultSetSetting,
    randomID = null,
    getUserId = null,
    now = null,
  } = {}) {
    super({ getSetting, setSetting, settingKey: SETTING_KEYS.GATHERING_PARTIES });
    this.randomID = randomID || (() => globalThis.foundry?.utils?.randomID?.());
    this.getUserId = getUserId || (() => globalThis.game?.user?.id || null);
    this.now = now || (() => Date.now());
    this.parties = [];
  }

  _setCache(value) {
    this.parties = value;
  }

  load() {
    this._publish(this._normalizeList(this._readSetting()));
    return cloneJson(this.parties);
  }

  list() {
    this._ensureLoaded();
    return cloneJson(this.parties);
  }

  get(partyId) {
    this._ensureLoaded();
    const party = this.parties.find((p) => p.id === partyId);
    return party ? cloneJson(party) : null;
  }

  /**
   * Resolve the unique enabled party that references the actor uuid as a member
   * or as its travel actor. The composite invariant guarantees at most one.
   *
   * @param {string} actorUuid
   * @returns {object|null}
   */
  findEnabledPartyForActor(actorUuid) {
    this._ensureLoaded();
    const uuid = stringOrEmpty(actorUuid);
    if (!uuid) return null;
    const party = this.parties.find(
      (p) => p.enabled === true && (p.travelActorUuid === uuid || p.memberActorUuids.includes(uuid))
    );
    return party ? cloneJson(party) : null;
  }

  async create(data = {}) {
    this._ensureLoaded();
    const party = this._normalizeParty({ ...data, id: data?.id || this.randomID() });
    await this._persist([...this.parties, party]);
    return this.get(party.id);
  }

  async update(partyId, patch = {}) {
    return this._mutateParty(partyId, (party) => ({ ...party, ...cloneJson(patch), id: partyId }));
  }

  async delete(partyId) {
    this._ensureLoaded();
    const exists = this.parties.some((p) => p.id === partyId);
    if (!exists) return false;
    await this._persist(this.parties.filter((p) => p.id !== partyId));
    return true;
  }

  async addMember(partyId, actorUuid) {
    const uuid = stringOrEmpty(actorUuid);
    return this._mutateParty(partyId, (party) => ({
      ...party,
      memberActorUuids: [...new Set([...party.memberActorUuids, uuid].filter(Boolean))],
    }));
  }

  async removeMember(partyId, actorUuid) {
    const uuid = stringOrEmpty(actorUuid);
    return this._mutateParty(partyId, (party) => ({
      ...party,
      memberActorUuids: party.memberActorUuids.filter((member) => member !== uuid),
    }));
  }

  /**
   * Move a member uuid from one party to another in a single persisted write so
   * the member never momentarily belongs to two enabled parties.
   *
   * @param {string} fromPartyId
   * @param {string} toPartyId
   * @param {string} actorUuid
   * @returns {Promise<object[]>} The full normalized party list.
   */
  async moveMember(fromPartyId, toPartyId, actorUuid) {
    this._ensureLoaded();
    const uuid = stringOrEmpty(actorUuid);
    const next = this.parties.map((party) => {
      if (party.id === fromPartyId) {
        return {
          ...party,
          memberActorUuids: party.memberActorUuids.filter((member) => member !== uuid),
        };
      }
      if (party.id === toPartyId) {
        return {
          ...party,
          memberActorUuids: [...new Set([...party.memberActorUuids, uuid].filter(Boolean))],
        };
      }
      return party;
    });
    await this._persist(next);
    return this.list();
  }

  async setTravelActor(partyId, actorUuid) {
    const uuid = optionalString(actorUuid);
    return this._mutateParty(partyId, (party) => ({ ...party, travelActorUuid: uuid }));
  }

  async setEnabled(partyId, enabled) {
    return this._mutateParty(partyId, (party) => ({ ...party, enabled: enabled === true }));
  }

  /** Place the party in one or more world realms. No `systemId`: a party is in ONE place. */
  async setCurrentRealmOverride(partyId, realmIds = []) {
    const ids = normalizeIdList(realmIds);
    return this._mutateParty(partyId, (party) => ({
      ...party,
      currentRealmOverride: {
        mode: 'manual',
        realmIds: ids,
        updatedAt: this.now(),
        updatedByUserId: stringOrEmpty(this.getUserId()),
      },
    }));
  }

  async clearCurrentRealmOverride(partyId) {
    return this._mutateParty(partyId, (party) => ({
      ...party,
      currentRealmOverride: {
        mode: 'none',
        realmIds: [],
        updatedAt: this.now(),
        updatedByUserId: stringOrEmpty(this.getUserId()),
      },
    }));
  }

  async _mutateParty(partyId, transform) {
    this._ensureLoaded();
    const index = this.parties.findIndex((p) => p.id === partyId);
    if (index === -1) return null;
    const nextParty = this._normalizeParty(transform(cloneJson(this.parties[index])));
    await this._persist(replaceAt(this.parties, index, nextParty));
    return this.get(partyId);
  }

  async save(parties = null) {
    if (parties === null) {
      this._ensureLoaded();
      return this._persist(this.parties);
    }
    return this._persist(parties);
  }

  async _persist(parties) {
    const normalized = this._normalizeList(parties);
    const issues = this._validateList(normalized, parties);
    if (issues.length > 0) throw new GatheringPartyValidationError(issues);
    const payload = cloneJson(normalized);
    await this._writeThenPublish(normalized, payload);
    return cloneJson(payload);
  }

  _normalizeList(raw) {
    const records = Array.isArray(raw) ? raw : [];
    const seen = new Set();
    const normalized = [];
    for (const record of records) {
      const party = this._normalizeParty(record);
      // Duplicate party ids on READ keep the first occurrence.
      if (seen.has(party.id)) continue;
      seen.add(party.id);
      normalized.push(party);
    }
    return normalized;
  }

  _normalizeParty(data = {}) {
    return {
      id: data?.id ? String(data.id) : this.randomID(),
      name: trimmedOrDefault(data?.name, 'New Party'),
      enabled: data?.enabled === true,
      memberActorUuids: normalizeIdList(data?.memberActorUuids),
      travelActorUuid: optionalString(data?.travelActorUuid),
      currentRealmOverride: normalizeOverride(
        data?.currentRealmOverride ?? data?.currentRealmOverrides ?? data?.currentRegionOverrides
      ),
    };
  }

  _validateList(parties, rawParties) {
    const issues = [];

    // Duplicate ids are rejected at the SAVE boundary (unlike read, which keeps
    // the first occurrence).
    const rawList = Array.isArray(rawParties) ? rawParties : [];
    const idCounts = new Map();
    for (const raw of rawList) {
      const id = stringOrEmpty(raw?.id);
      if (!id) continue;
      idCounts.set(id, (idCounts.get(id) || 0) + 1);
    }
    for (const [id, count] of idCounts) {
      if (count > 1) {
        issues.push(
          validationIssue(CODES.DUPLICATE_PARTY_ID, { id }, `Duplicate party id "${id}"`)
        );
      }
    }

    // A travel actor is NOT a precondition of enabling. It was, and the gate cost more
    // than it bought: a party with no travel actor senses no scene regions, so
    // `resolveCurrentRealms` already resolves it to `unresolved` (Current Realm
    // Resolution req 3) and its members gather exactly as an actor in NO party at all
    // does — `GatheringLocationService.resolveForActor` returns the same unresolved
    // shape for both.
    //
    // NOT "as they would with realms disabled", which is a different and stronger claim
    // that is false: with realms enabled, `evaluateLocationAvailability` answers an
    // unresolved realm against an environment declaring `includedRealmIds` with
    // `available: false, reasons: ['NO_CURRENT_REALM']` (in `gatheringLocation.js`),
    // whereas realms disabled makes every environment ungated. So enabling such a party
    // does have a consequence — inclusion-gated environments stay out of reach for its
    // members — and that consequence is exactly the one they already had with no party.
    //
    // The gate turned a legitimate configuration into an unreachable one: downtime
    // parties exist to group characters without ever standing on a map. Realm gating is
    // opted into by assigning a travel actor, not a tax on grouping characters at all.
    //
    // The composite-uniqueness invariant below is unaffected: it reasons over the actors
    // an enabled party ASSOCIATES, and a party with no travel actor simply associates one
    // fewer.

    // Composite uniqueness invariant across ENABLED parties: an actor uuid may
    // associate with at most one enabled party (member, travel actor, or both).
    const actorToParty = new Map();
    for (const party of parties) {
      if (!party.enabled) continue;
      const associated = new Set(party.memberActorUuids);
      if (party.travelActorUuid) associated.add(party.travelActorUuid);
      for (const uuid of associated) {
        const owner = actorToParty.get(uuid);
        if (owner && owner !== party.id) {
          issues.push(
            validationIssue(
              CODES.ACTOR_IN_MULTIPLE_ENABLED_PARTIES,
              { actorUuid: uuid },
              `Actor "${uuid}" is associated with more than one enabled party`
            )
          );
        } else {
          actorToParty.set(uuid, party.id);
        }
      }
    }

    // Override mode vocab.
    for (const party of parties) {
      const override = party.currentRealmOverride;
      if (override && !OVERRIDE_MODES.has(override.mode)) {
        issues.push(
          validationIssue(
            CODES.INVALID_OVERRIDE_MODE,
            { partyName: party.name, mode: override.mode },
            `Party "${party.name}" override has invalid mode "${override.mode}"`
          )
        );
      }
    }

    return uniqueIssues(issues);
  }
}

/**
 * Normalize a party's one current-realm override.
 *
 * It used to be a map keyed by crafting system, because realms were per-system. A party is one
 * set of tokens standing in one place, so with world realms that key had no referent — "where
 * is the party, according to system A" is not a question with an answer.
 *
 * Legacy read: a stored map is collapsed to its most recently updated entry, preferring one
 * that actually places the party over one that merely records the GM clearing it. The 1.27.0
 * migration performs the same collapse on disk; this handles a party read before it runs.
 */
function normalizeOverride(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;

  const single = (override) => ({
    mode: OVERRIDE_MODES.has(override.mode) ? override.mode : 'none',
    realmIds: normalizeIdList(override.realmIds ?? override.regionIds),
    updatedAt: Number.isFinite(Number(override.updatedAt)) ? Number(override.updatedAt) : 0,
    updatedByUserId: stringOrEmpty(override.updatedByUserId),
  });

  // Already the singular shape.
  if (value.mode !== undefined || value.realmIds !== undefined || value.regionIds !== undefined) {
    return single(value);
  }

  const entries = Object.values(value).filter(
    (entry) => entry && typeof entry === 'object' && !Array.isArray(entry)
  );
  if (entries.length === 0) return null;
  const placed = entries.filter(
    (entry) =>
      entry.mode === 'manual' &&
      Array.isArray(entry.realmIds ?? entry.regionIds) &&
      (entry.realmIds ?? entry.regionIds).length > 0
  );
  const candidates = placed.length > 0 ? placed : entries;
  const winner = candidates.reduce(
    (best, entry) =>
      !best || Number(entry.updatedAt || 0) > Number(best.updatedAt || 0) ? entry : best,
    null
  );
  return winner ? single(winner) : null;
}

function replaceAt(array, index, value) {
  const next = [...array];
  next[index] = value;
  return next;
}

function optionalString(value) {
  if (value === null || value === undefined) return null;
  const normalized = String(value).trim();
  return normalized || null;
}

function trimmedOrDefault(value, fallback) {
  return stringOrEmpty(value) || fallback;
}
