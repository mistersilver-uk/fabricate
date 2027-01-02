import {
  getSetting as defaultGetSetting,
  setSetting as defaultSetSetting,
  SETTING_KEYS,
} from '../config/settings.js';
import { dropFormulaErrors } from '../utils/dropRowAmount.js';
import { cloneJson, isPlainObject, normalizeIdList, stringOrEmpty } from '../utils/scalars.js';

import { createRealmMembership } from './environmentRealmMembership.js';
import {
  awaitsRulesUpgradeIn,
  RETIRED_PLACE_RULE_KEYS,
  retiredPlaceRules,
} from './gatheringAwaitedRules.js';
import {
  environmentComposesRecord,
  resolveGatheringCompositionMode,
} from './gatheringComposition.js';
import { refuseAwaitingChange } from './gatheringConfigWriteQueue.js';
import { validateGatheringDropReferencesSync } from './GatheringDropReferenceValidator.js';
import {
  GATHERING_ENVIRONMENT_ISSUE_CODES,
  validateEventDropRateAdjustmentsEnabled,
  validateDropRateAdjustmentMap,
  validateTaskDropRateAdjustments,
  validateTaskDropRateAdjustmentsEnabled,
} from './gatheringEnvironmentIssues.js';
import {
  DANGER_LEVELS,
  evaluateEnvironmentMatch,
  resolveEnvironmentDangerLevel,
} from './gatheringMatch.js';
import { normalizeNodeRuntime } from './gatheringNodeConfig.js';
import { carryNodePoolWriteFields } from './gatheringPoolWriteKey.js';
import { resolvedComponentsFor } from './scopedEntityReads.js';
import { SettingsBackedStore } from './SettingsBackedStore.js';
import { validationIssue } from './validationIssue.js';

export { GATHERING_ENVIRONMENT_ISSUE_CODES } from './gatheringEnvironmentIssues.js';

const CODES = GATHERING_ENVIRONMENT_ISSUE_CODES;

const VALID_SELECTION_MODES = new Set(['targeted', 'blind']);
const VALID_COMPOSITION_MODES = new Set(['automatic', 'manual']);
const VALID_RISK_LEVELS = new Set(['safe', 'hazardous', 'unsafe', 'extreme']);

export const GATHERING_FAILURE_KEYWORDS = Object.freeze([
  'f',
  'fail',
  'failed',
  'failure',
  'miss',
  'missed',
  'm',
  'none',
  'nothing',
  'whiff',
  'whiffed',
  'hazard',
  'danger',
  'complication',
  'trap',
  'oops',
]);

export class GatheringEnvironmentValidationError extends Error {
  constructor(issues = []) {
    const errors = issues.map((issue) => issue.message);
    super(`Gathering environment validation failed: ${errors.join('; ')}`);
    this.name = 'GatheringEnvironmentValidationError';
    this.issues = issues;
    this.errors = errors;
  }
}

/**
 * Persists and validates GM-authored gathering environments.
 *
 * The store owns canonical normalization for environment-level fields
 * (selection/composition mode, conditions, danger, drop-rate adjustments,
 * reveal/chat config, and the per-environment `nodeRuntime` map). Tasks and
 * events are NOT authored on the environment — they live in the system library
 * and are matched in by region/biome/danger (or via the enabled/forced id
 * lists), so a targeted/blind environment is only valid when it has at least one
 * such library task source. Validation failures throw before persistence,
 * leaving callers' draft state intact; UI layers map error strings to inline
 * field targets and summary links. Realm membership is the one field a save REWRITES rather
 * than rejects: environments persist as a single world list, so a realm id the record already
 * carried and the world library has lost is pruned rather than allowed to make every
 * environment in the world unsaveable.
 */
export class GatheringEnvironmentStore extends SettingsBackedStore {
  constructor({
    getSetting = defaultGetSetting,
    setSetting = defaultSetSetting,
    systemManager = null,
    getSystems = null,
    travelStore = null,
    randomID = null,
    runCleanup = null,
    warn = console.warn,
  } = {}) {
    super({ getSetting, setSetting, settingKey: SETTING_KEYS.GATHERING_ENVIRONMENTS });
    this.systemManager = systemManager;
    this.getSystems = getSystems;
    this.randomID = randomID || (() => foundry.utils.randomID());
    this.runCleanup = runCleanup;
    this.warn = warn;
    this.environments = [];
    this._tail = Promise.resolve();
    this._realmMembership = createRealmMembership({
      travelStore,
      warn: (...args) => this.warn(...args),
      findPersisted: (id) => this.environments.find((env) => env.id === id) ?? null,
    });
  }

  _setCache(value) {
    this.environments = value;
  }

  load() {
    this._publish(this._normalizeEnvironmentList(this._readSetting()));
    return cloneJson(this.environments);
  }

  list() {
    this._ensureLoaded();
    return cloneJson(this.environments);
  }

  get(environmentId) {
    this._ensureLoaded();
    const environment = this.environments.find((env) => env.id === environmentId);
    return environment ? cloneJson(environment) : null;
  }

  listBySystem(systemId, { includeDisabledFeature = true } = {}) {
    this._ensureLoaded();
    const system = this._getSystem(systemId);
    if (!includeDisabledFeature && system?.features?.gathering !== true) {
      return [];
    }
    return cloneJson(this.environments.filter((env) => env.craftingSystemId === systemId));
  }

  /** Writes `environments` whole; a reader that wants its change to land uses a turn method. */
  async save(environments = null) {
    return this._turn((list) => ({ list: environments ?? list, retired: environments }));
  }

  /**
   * One change in this store's queue: synchronous `compute(list)` reads the list as persisted
   * after every earlier turn, and answers `null` for no write or `{ list, baselineById, answer }`.
   * The turn resolves to `answer(persisted)`, or the persisted list. Only a `keyed` turn may
   * move a pool's Pool Write Key fields.
   */
  _turn(compute, { keyed = false } = {}) {
    const run = this._tail.then(async () => {
      this._ensureLoaded();
      const change = compute(cloneJson(this.environments));
      refuseAwaitingChange(change);
      if (!change) return null;
      const list = keyed ? change.list : carryNodePoolWriteFields(this.environments, change.list);
      const persisted = await this._persistEnvironmentList(list, change);
      // Only a write that landed warns of the keys it carried.
      this._warnRetiredRuleKeys(change.retired);
      return change.answer ? change.answer(persisted) : persisted;
    });
    this._tail = run.catch(() => {});
    return run;
  }

  async _persistEnvironmentList(environments, { baselineById = null } = {}) {
    const original = Array.isArray(environments) ? cloneJson(environments) : [];
    const normalized = this._normalizeEnvironmentList(original);
    this._realmMembership.prune(normalized, { baselineById });
    const issues = this._validateAll(normalized, original);
    if (issues.length > 0) {
      throw new GatheringEnvironmentValidationError(issues);
    }

    const payload = cloneJson(normalized);
    await this._writeThenPublish(normalized, payload);
    return cloneJson(payload);
  }

  validate(environment) {
    const issues = this._validateEnvironment(environment);
    return {
      valid: issues.length === 0,
      errors: issues.map((issue) => issue.message),
      issues,
    };
  }

  async create(data = {}) {
    return this._turn((list) => {
      const environment = this._normalizeEnvironment(data, { freshEnvironmentId: !data?.id });
      const issues = this._validateEnvironment(environment, data);
      if (issues.length > 0) {
        throw new GatheringEnvironmentValidationError(issues);
      }
      return {
        list: [...list, environment],
        retired: [data],
        answer: () => cloneJson(environment),
      };
    });
  }

  /**
   * `nodeCounts` (`taskId` to a pool) sets only those pools' `current` on the stored map, in the
   * same turn, so an authoring save never writes back a count another write has moved.
   */
  async update(environmentId, patch = {}, { nodeCounts = null } = {}) {
    return this._turn((list) => {
      const index = list.findIndex((env) => env.id === environmentId);
      if (index === -1) return null;

      const merged = {
        ...list[index],
        ...cloneJson(patch),
        id: environmentId,
      };
      if (nodeCounts) merged.nodeRuntime = withNodeCounts(list[index].nodeRuntime, nodeCounts);
      const environment = this._normalizeEnvironment(merged);
      // Validate a copy with the persisted record's own stale realm ids already pruned: a patch may
      // re-send ids the record already holds, so the patch mentioning an id cannot be what marks
      // it as newly introduced. The persist below re-prunes and reports across the whole list.
      const issues = this._validateEnvironment(
        this._realmMembership.prunedCopy(environment),
        merged
      );
      if (issues.length > 0) {
        throw new GatheringEnvironmentValidationError(issues);
      }
      // Answer what was PERSISTED, not what was submitted: the persist may have pruned realm ids
      // off this record, and a caller handed the submitted copy would re-send them.
      return {
        list: replaceAt(list, index, environment),
        retired: [patch],
        answer: (persisted) =>
          persisted.find((env) => env.id === environmentId) ?? cloneJson(environment),
      };
    });
  }

  /**
   * Replace one environment's `nodeRuntime` with `change(runtimeCopy, environmentCopy)`, which
   * answers the next map or `null` for no write. Resolves to the persisted environment or `null`.
   * `keyed` marks a Pool Write Key write (`GatheringNodeService#applyKeyedNodeChange`).
   */
  async patchNodeRuntime(environmentId, change, { keyed = false } = {}) {
    return this._turn(
      (list) => {
        const index = list.findIndex((env) => env.id === environmentId);
        if (index === -1) return null;
        const nodeRuntime = change(
          cloneJson(list[index].nodeRuntime ?? {}),
          cloneJson(list[index])
        );
        refuseAwaitingChange(nodeRuntime);
        if (!nodeRuntime) return null;
        return {
          list: replaceAt(list, index, { ...list[index], nodeRuntime }),
          answer: (persisted) => persisted.find((env) => env.id === environmentId) ?? null,
        };
      },
      { keyed }
    );
  }

  /** Write `change(listCopy)`, or nothing for `null`; resolves to the persisted list or `null`. */
  async mutate(change) {
    return this._turn((list) => {
      const next = change(list);
      refuseAwaitingChange(next);
      return next ? { list: next, retired: next } : null;
    });
  }

  /** Replace one system's environments with `environments`, keeping every other system's. */
  async replaceForSystem(systemId, environments = []) {
    return this._turn((list) => {
      const others = list.filter((env) => env?.craftingSystemId !== systemId);
      // Neither imported nor pre-existing records: skip the redundant global write.
      if (environments.length === 0 && others.length === list.length) return null;
      return { list: [...others, ...environments], retired: environments };
    });
  }

  async duplicate(environmentId, overrides = {}) {
    return this._turn((list) => {
      const source = list.find((env) => env.id === environmentId);
      if (!source) return null;

      const duplicate = this._normalizeEnvironment({
        ...cloneJson(source),
        ...cloneJson(overrides),
        id: this.randomID(),
        nodeRuntime: {}, // a copy starts with full pools
      });
      // A copy has no persisted counterpart under its own id, so its baseline is the record it
      // was copied FROM: it inherits that record's stale ids, and owns anything `overrides` names.
      const baselineById = new Map([[duplicate.id, source]]);
      const issues = this._validateEnvironment(
        this._realmMembership.prunedCopy(duplicate, { baselineById })
      );
      if (issues.length > 0) {
        throw new GatheringEnvironmentValidationError(issues);
      }
      return {
        list: [...list, duplicate],
        baselineById,
        retired: [overrides],
        answer: (persisted) =>
          persisted.find((env) => env.id === duplicate.id) ?? cloneJson(duplicate),
      };
    });
  }

  async reorder(systemId, orderedEnvironmentIds = []) {
    await this._turn((list) => ({
      list: reorderedForSystem(list, systemId, orderedEnvironmentIds),
    }));
    return this.listBySystem(systemId);
  }

  async delete(environmentId) {
    const removed = await this._turn((list) => {
      if (list.every((env) => env.id !== environmentId)) return null;
      return { list: list.filter((env) => env.id !== environmentId) };
    });
    if (!removed) return false;
    await this._removeRunsForEnvironment(environmentId);
    return true;
  }

  async cleanupByCraftingSystem(systemId) {
    const removed = await this._turn((list) => {
      const candidate = list.filter((env) => env.craftingSystemId !== systemId);
      return candidate.length === list.length ? null : { list: candidate };
    });
    if (!removed) return false;
    await this._removeRunsForSystem(systemId);
    return true;
  }

  /** One console warning for a write whose `records` carry event rules of their own, which a
   * place no longer holds: its crafting system's gathering rules apply, and the keys are dropped.
   * A world awaiting the `1.41.0` migration keeps them as stored, so nothing is dropped or said. */
  _warnRetiredRuleKeys(records) {
    const list = Array.isArray(records) ? records : [];
    if (list.length === 0 || awaitsRulesUpgradeIn(this.getSetting)) return;
    const keys = RETIRED_PLACE_RULE_KEYS.filter((key) =>
      list.some((record) => isPlainObject(record) && Object.hasOwn(record, key))
    );
    if (keys.length === 0) return;
    this.warn(
      `Fabricate | Dropped gathering environment keys a place no longer holds (${keys.join(', ')}): its crafting system's gathering rules apply.`
    );
  }

  _normalizeEnvironmentList(raw) {
    const records = Array.isArray(raw) ? raw : [];
    return records.map((record) => this._normalizeEnvironment(record));
  }

  _normalizeEnvironment(data = {}, { freshEnvironmentId = false } = {}) {
    const selectionMode = VALID_SELECTION_MODES.has(data?.selectionMode)
      ? data.selectionMode
      : 'targeted';
    const compositionMode = VALID_COMPOSITION_MODES.has(data?.compositionMode)
      ? data.compositionMode
      : 'automatic';
    const blindSelection = normalizeBlindSelection(data?.blindSelection);
    const forcedTaskIds = normalizeIdList(data?.forcedTaskIds);
    // Accept the legacy hazard-schema keys on read (imported or pre-1.0.0-migration
    // payloads) so an old export still loads before the startup migration runs.
    const forcedEventIds = normalizeIdList(data?.forcedEventIds ?? data?.forcedHazardIds);
    return {
      id: freshEnvironmentId || !data?.id ? this.randomID() : String(data.id),
      craftingSystemId: stringOrEmpty(data?.craftingSystemId),
      name: trimmedOrDefault(data?.name, 'New Gathering Environment'),
      description: stringOrEmpty(data?.description),
      img: normalizeOptionalString(data?.img),
      region: stringOrEmpty(data?.region),
      biome: stringOrEmpty(data?.biome),
      biomes: normalizeStringList(data?.biomes ?? data?.biome),
      // Explicit location availability rules (additive, opt-in). Legacy
      // `region`/`biomes` above stay untouched as compatibility/display metadata.
      // Accept the legacy realm-schema keys on read (imported or pre-1.1.0-migration
      // payloads) so an old export still loads before the startup migration runs.
      includedRealmIds: normalizeIdList(data?.includedRealmIds ?? data?.includedRegionIds),
      excludedRealmIds: normalizeIdList(data?.excludedRealmIds ?? data?.excludedRegionIds),
      includedBiomeIds: normalizeStringList(data?.includedBiomeIds),
      excludedBiomeIds: normalizeStringList(data?.excludedBiomeIds),
      dangerTags: normalizeStringList(data?.dangerTags ?? data?.risk),
      dangerLevel: resolveEnvironmentDangerLevel(data),
      risk: VALID_RISK_LEVELS.has(data?.risk) ? data.risk : 'safe',
      conditions: normalizeConditions(data?.conditions),
      chatMessages: normalizeChatMessages(data?.chatMessages),
      enabled: data?.enabled !== false,
      selectionMode,
      compositionMode,
      sceneUuid: normalizeOptionalString(data?.sceneUuid),
      enabledTaskIds: normalizeIdList(data?.enabledTaskIds),
      disabledTaskIds: normalizeIdList(data?.disabledTaskIds),
      enabledEventIds: normalizeIdList(data?.enabledEventIds ?? data?.enabledHazardIds),
      disabledEventIds: normalizeIdList(data?.disabledEventIds ?? data?.disabledHazardIds),
      taskOrder: normalizeIdList(data?.taskOrder),
      eventOrder: normalizeIdList(data?.eventOrder ?? data?.hazardOrder),
      taskDropRateAdjustments: normalizeTaskDropRateAdjustments(data?.taskDropRateAdjustments),
      taskDropRateAdjustmentsEnabled: normalizeTaskDropRateAdjustmentsEnabled(
        data?.taskDropRateAdjustmentsEnabled
      ),
      eventDropRateAdjustments: normalizeDropRateAdjustmentMap(
        data?.eventDropRateAdjustments ?? data?.hazardDropRateAdjustments
      ),
      eventDropRateAdjustmentsEnabled: normalizeEventDropRateAdjustmentsEnabled(
        data?.eventDropRateAdjustmentsEnabled ?? data?.hazardDropRateAdjustmentsEnabled
      ),
      ...(blindSelection && { blindSelection }),
      ...(forcedTaskIds.length > 0 && { forcedTaskIds }),
      ...(forcedEventIds.length > 0 && { forcedEventIds }),
      // Per-environment node runtime state (taskId → node object), so a library
      // task's resource nodes deplete/respawn independently in each environment.
      nodeRuntime: normalizeNodeRuntime(data?.nodeRuntime),
      // Kept as stored while the world awaits the `1.41.0` migration, which votes on them.
      ...(awaitsRulesUpgradeIn(this.getSetting) && retiredPlaceRules(data)),
    };
  }

  _validateAll(environments, originals = environments) {
    return environments.flatMap((environment, index) =>
      this._validateEnvironment(
        environment,
        Array.isArray(originals) ? originals[index] : environment
      )
    );
  }

  _validateEnvironment(environment, original = environment) {
    const normalized = this._normalizeEnvironment(environment);
    const label = normalized.name || normalized.id;
    const issues = [];
    const record = (code, params, message) => {
      issues.push(validationIssue(code, { environment: label, ...params }, message));
    };

    const system = normalized.craftingSystemId
      ? this._getSystem(normalized.craftingSystemId)
      : null;
    if (!normalized.craftingSystemId) {
      record(
        CODES.MISSING_CRAFTING_SYSTEM_ID,
        {},
        `Environment "${label}" is missing craftingSystemId`
      );
    } else if (!system) {
      record(
        CODES.UNRESOLVED_CRAFTING_SYSTEM_ID,
        { craftingSystemId: normalized.craftingSystemId },
        `Environment "${label}" references unresolved craftingSystemId "${normalized.craftingSystemId}"`
      );
    }

    // Realm-id availability validation runs only at save boundaries; load paths never reach
    // here with a throw because the load path normalizes without validating. Stale biome ids
    // are not rejected here — they remain compatibility input until a biome vocabulary
    // surface ships.
    //
    // Realms are world scope, so this resolves against the world library rather than the
    // owning system's copy: an environment citing a realm another system happened to author
    // is valid.
    for (const { field, realmId } of this._realmMembership.unknownRealmRefs(normalized)) {
      record(
        field === 'includedRealmIds' ? CODES.UNKNOWN_INCLUDED_REALM : CODES.UNKNOWN_EXCLUDED_REALM,
        { realmId },
        `Environment "${label}" ${field} references unknown realm "${realmId}"`
      );
    }

    if (!VALID_SELECTION_MODES.has(original?.selectionMode)) {
      record(
        CODES.INVALID_SELECTION_MODE,
        {},
        `Environment "${label}" selectionMode must be targeted or blind`
      );
    }

    if (
      original?.compositionMode !== undefined &&
      !VALID_COMPOSITION_MODES.has(original.compositionMode)
    ) {
      record(
        CODES.INVALID_COMPOSITION_MODE,
        {},
        `Environment "${label}" compositionMode must be automatic or manual`
      );
    }

    if (original?.dangerLevel !== undefined && !DANGER_LEVELS.includes(original.dangerLevel)) {
      record(
        CODES.INVALID_DANGER_LEVEL,
        { allowed: [...DANGER_LEVELS] },
        `Environment "${label}" dangerLevel must be one of: ${DANGER_LEVELS.join(', ')}`
      );
    }

    issues.push(
      ...validateTaskDropRateAdjustments(original?.taskDropRateAdjustments, label),
      ...validateTaskDropRateAdjustmentsEnabled(original?.taskDropRateAdjustmentsEnabled, label),
      ...validateDropRateAdjustmentMap(original?.eventDropRateAdjustments, {
        environment: label,
        field: 'eventDropRateAdjustments',
      }),
      ...validateEventDropRateAdjustmentsEnabled(original?.eventDropRateAdjustmentsEnabled, label)
    );

    const hasTaskSource = this._environmentHasTaskSource(normalized);
    if (normalized.enabled !== false && !hasTaskSource) {
      record(
        CODES.NO_TASK_SOURCE,
        {},
        `Environment "${label}" must have at least one task before it can be enabled`
      );
    }
    if (!VALID_RISK_LEVELS.has(original?.risk ?? normalized.risk)) {
      record(
        CODES.INVALID_RISK,
        {},
        `Environment "${label}" risk must be safe, hazardous, unsafe, or extreme`
      );
    }

    return issues;
  }

  _getSystem(systemId) {
    if (!systemId) return null;
    if (this.systemManager?.getSystem) return this.systemManager.getSystem(systemId);
    const systems = this._getSystems();
    return systems.find((system) => system?.id === systemId) || null;
  }

  /**
   * Whether this environment composes at least one task, which is what gates enabling it.
   *
   * Each mode is asked its own question, because the two modes compose by different rules.
   * Automatic ignores `enabledTaskIds` entirely, so a non-empty list says nothing there. Manual
   * composes exactly `enabledTaskIds`, so a manual environment whose only entry is a force list
   * composes nothing and must not be enableable.
   *
   * Manual keeps the coarser id-presence test deliberately. "Is there an explicit pick parked
   * here" is a different question from "does this record compose", and a manual pick naming an
   * id the library no longer holds is a dangling reference to report, not a reason to refuse
   * enabling. Automatic has no such list to consult, so it must ask the predicate.
   */
  _environmentHasTaskSource(environment) {
    if (resolveGatheringCompositionMode(environment) === 'manual') {
      return normalizeIdList(environment.enabledTaskIds).length > 0;
    }
    return this._composesAnyLibraryTask(environment);
  }

  _composesAnyLibraryTask(environment) {
    const compositionMode = resolveGatheringCompositionMode(environment);
    return this._getGatheringLibraryTasks(environment.craftingSystemId).some((task) =>
      environmentComposesRecord(
        environment,
        task,
        'task',
        compositionMode,
        evaluateEnvironmentMatch(task, environment, {}, { includeDanger: false }).matches
      )
    );
  }

  _getGatheringLibraryTasks(systemId) {
    if (!systemId) return [];
    const config = this.getSetting?.(SETTING_KEYS.GATHERING_CONFIG);
    const tasks = config?.systems?.[systemId]?.tasks;
    return Array.isArray(tasks) ? tasks : [];
  }

  _getSystems() {
    const raw =
      typeof this.getSystems === 'function'
        ? this.getSystems()
        : this.systemManager?.getSystems
          ? this.systemManager.getSystems()
          : [];
    if (raw instanceof Map) return [...raw.values()];
    return Array.isArray(raw) ? raw : [];
  }

  _getSystemItem(systemId, componentId) {
    if (!systemId || !componentId) return null;
    // Read through the accessor, with `getItems` kept as the fallback for a manager double
    // that stubs only the older name.
    if (this.systemManager?.getComponentsForSystem) {
      return (
        this.systemManager
          .getComponentsForSystem(systemId)
          .find((item) => item?.id === componentId) || null
      );
    }
    if (this.systemManager?.getItems) {
      return this.systemManager.getItems(systemId).find((item) => item?.id === componentId) || null;
    }
    const system = this._getSystem(systemId);
    return resolvedComponentsFor(system).find((item) => item?.id === componentId) || null;
  }

  async _removeRunsForSystem(systemId) {
    if (typeof this.runCleanup?.removeRunsForSystem === 'function') {
      await this.runCleanup.removeRunsForSystem(systemId);
    }
  }

  async _removeRunsForEnvironment(environmentId) {
    if (typeof this.runCleanup?.removeRunsForEnvironment === 'function') {
      await this.runCleanup.removeRunsForEnvironment(environmentId);
    }
  }
}

// Validates a library task's d100 drop rows (the admin task editor imports this).
export function validateDropRows(
  rows,
  label,
  {
    system = null,
    systemId = '',
    validateDisabledRows = false,
    requireAtLeastOneEnabled = true,
    resolveUuid,
  } = {}
) {
  const entries = Array.isArray(rows) ? rows.filter((row) => row?.enabled !== false) : [];
  const errors = [];
  if (requireAtLeastOneEnabled && entries.length === 0) {
    errors.push(`${label} requires at least one drop row`);
  }
  for (const row of entries) {
    const dropRate = Number(row?.dropRate);
    if (!Number.isInteger(dropRate) || dropRate < 0 || dropRate > 100) {
      errors.push(
        `${label} drop row "${row?.id || 'row'}" dropRate must be an integer from 0 to 100`
      );
    }
    if (!row?.componentId && !row?.itemUuid) {
      errors.push(`${label} drop row "${row?.id || 'row'}" requires componentId or itemUuid`);
    }
    const quantity = Number(row?.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      errors.push(`${label} drop row "${row?.id || 'row'}" quantity must be positive`);
    }
    for (const error of dropFormulaErrors(row)) {
      errors.push(`${label} drop row "${row?.id || 'row'}" ${error}`);
    }
  }
  errors.push(
    ...validateGatheringDropReferencesSync({
      tasks: [
        { name: label.replaceAll(/^Task\s+"|"$/g, ''), dropRows: Array.isArray(rows) ? rows : [] },
      ],
      system,
      systemId,
      validateDisabledRows,
      requireAtLeastOneEnabled: false,
      validateBasics: false,
      resolveUuid,
    })
  );
  return errors;
}

function normalizeConditions(data = null) {
  if (!data || typeof data !== 'object') return {};
  return {
    timeOfDay: stringOrEmpty(data.timeOfDay),
    weather: stringOrEmpty(data.weather),
    visibility: stringOrEmpty(data.visibility),
    notes: stringOrEmpty(data.notes),
  };
}

function normalizeChatMessages(data = null) {
  if (!data || typeof data !== 'object') return null;
  const events = {};
  for (const [event, enabled] of Object.entries(data.events || {})) {
    events[String(event)] = enabled === true;
  }
  return {
    enabled: data.enabled === true,
    gmDiagnostics: data.gmDiagnostics === true,
    events,
  };
}

function normalizeBlindSelection(data = null) {
  if (!data || typeof data !== 'object') return null;
  const weights = data.weights && typeof data.weights === 'object' ? cloneJson(data.weights) : {};
  if (Object.keys(weights).length === 0) return null;
  return { weights };
}

/** `systemId`'s environments in `orderedIds` order, unnamed ones after; others keep their slots. */
function reorderedForSystem(list, systemId, orderedIds) {
  const ordered = Array.isArray(orderedIds) ? orderedIds : [];
  const own = list.filter((env) => env.craftingSystemId === systemId);
  const byId = new Map(own.map((env) => [env.id, env]));
  const emitted = new Set(ordered.filter((id) => byId.has(id)));
  const queue = [
    ...[...emitted].map((id) => byId.get(id)),
    ...own.filter((env) => !emitted.has(env.id)),
  ];
  return list.map((env) => (env.craftingSystemId === systemId ? queue.shift() : env));
}

/** `stored` with each named pool's `current` taken from `counts`; an unstored pool is seeded whole. */
function withNodeCounts(stored, counts) {
  const next = { ...stored };
  for (const [taskId, node] of Object.entries(counts)) {
    next[taskId] = next[taskId] ? { ...next[taskId], current: node?.current } : node;
  }
  return next;
}

function replaceAt(array, index, value) {
  const next = [...array];
  next[index] = value;
  return next;
}

function normalizeOptionalString(value) {
  if (value === null || value === undefined) return null;
  const normalized = String(value).trim();
  return normalized || null;
}

function normalizeStringList(value) {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  return [...new Set(values.map((entry) => stringOrEmpty(entry).toLowerCase()).filter(Boolean))];
}

function normalizeDropRateAdjustmentValue(value) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < -100 || number > 100 || number === 0) return null;
  return number;
}

function normalizeDropRateAdjustmentMap(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .map(([id, adjustment]) => [stringOrEmpty(id), normalizeDropRateAdjustmentValue(adjustment)])
      .filter(([id, adjustment]) => id && adjustment !== null)
  );
}

function normalizeTaskDropRateAdjustments(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .map(([taskId, rowAdjustments]) => [
        stringOrEmpty(taskId),
        normalizeDropRateAdjustmentMap(rowAdjustments),
      ])
      .filter(([taskId, rowAdjustments]) => taskId && Object.keys(rowAdjustments).length > 0)
  );
}

function normalizeTaskDropRateAdjustmentsEnabled(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .map(([taskId, enabled]) => [stringOrEmpty(taskId), enabled])
      .filter(([taskId, enabled]) => taskId && enabled === false)
  );
}

function normalizeEventDropRateAdjustmentsEnabled(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .map(([eventId, enabled]) => [stringOrEmpty(eventId), enabled])
      .filter(([eventId, enabled]) => eventId && enabled === false)
  );
}

function trimmedOrDefault(value, fallback) {
  return stringOrEmpty(value) || fallback;
}
