/**
 * Installs and updates the crafting systems registered publications ship, per
 * `system-publication/spec.md`: one run per load on the active GM's client, each module isolated,
 * packs reconciled before systems are classified, one prompt for every module, and every system
 * written `pending` before its import. Foundry is reached only through the constructor's seams.
 */
import { isExportVersion } from '../utils/exportVersion.js';
import { arrayOrEmpty } from '../utils/scalars.js';

import {
  classifyShippedSystem,
  INSTALLATION_STATUS,
  isActionableStatus,
  repairStatus,
} from './installationStatus.js';
import {
  fetchPublicationManifest,
  manifestPackCollections,
  validatePublicationManifest,
} from './publicationManifestReader.js';
import { reconcilePublicationPack } from './publicationPackRepair.js';
import { buildPublicationPromptContent, publicationPromptDetails } from './publicationPrompt.js';
import {
  readInstallationRecords,
  readPublicationRecords,
  writeInstallationRecords,
} from './publicationRecords.js';
import { emptyRunSummary } from './publicationRegistry.js';
import { notifyRunSummary } from './publicationRunNotice.js';

const ENTITY_TYPES = Object.freeze(['components', 'essences', 'tools']);

const NO_INSTALLED_ENTITIES = Object.freeze({ components: [], essences: [], tools: [] });

/**
 * Whether an import `report` of `moduleId` counts as installed: not skipped, no recipe error, and
 * no component or reported reference left unresolved under `Compendium.<moduleId>.`.
 */
export function importSucceeded(report, moduleId) {
  if (!report || report.system?.skipped === true) return false;
  if (arrayOrEmpty(report.recipes?.errors).length > 0) return false;
  const prefix = `Compendium.${moduleId}.`;
  const underModule = (value) => typeof value === 'string' && value.startsWith(prefix);
  const unresolvedReferences = arrayOrEmpty(report.unresolvedReferences);
  if (
    unresolvedReferences.some(
      (ref) => ref?.disposition === 'reported' && underModule(ref.referenceValue)
    )
  ) {
    return false;
  }
  // ratchet-exempt(world-scope): not-a-system, the import summary's component report
  return arrayOrEmpty(report.components?.unresolved).every(
    (entry) => !underModule(entry?.originItemUuid)
  );
}

function emptyInstallationEntry() {
  return { moduleVersion: '', entities: { components: [], essences: [], tools: [] }, systems: {} };
}

function appendInsertedEntities(entities, inserted) {
  for (const type of ENTITY_TYPES) {
    const added = arrayOrEmpty(inserted?.[type]).filter((id) => typeof id === 'string');
    entities[type] = [...new Set([...arrayOrEmpty(entities[type]), ...added])];
  }
}

/** The installer: `run()` answers the run summary, and one module's failure never stops another. */
export class PublicationInstaller {
  /**
   * `settings` holds `getSetting`/`setSetting`; `manifests` `fetch`/`route`; `packs` `get`,
   * `deleteItems`, `createItems`; `importer` `listSystems`, `validate`, `prepare`, `importPack`,
   * `worldEntityIndex`; `modules` `version`/`title`; `gm` `isActiveGM`/`isGM`; `prompt(content)`
   * answers `{ optIns }` or `null`; `notify(level, message)`, `localize(key, data)` and `now()`;
   * the optional `log(message, details)` receives the prompted systems' ids before the prompt.
   */
  constructor(seams) {
    this._seams = seams;
    this._inFlight = null;
    this._queuedRepair = null;
  }

  /**
   * One run, `repair` for the Repair menu. A call during a run answers that run's summary, except
   * that a Repair requested during a load run is queued once to run after it.
   */
  run({ repair = false } = {}) {
    if (this._inFlight) {
      if (!repair || this._inFlight.repair) return this._inFlight.promise;
      // A rejected load run still runs the queued Repair, and the queue clears either way.
      this._queuedRepair ??= this._inFlight.promise
        .catch(() => null)
        .then(() => this.run({ repair: true }))
        .finally(() => {
          this._queuedRepair = null;
        });
      return this._queuedRepair;
    }
    const promise = this._runOnce(repair).finally(() => {
      this._inFlight = null;
    });
    this._inFlight = { promise, repair };
    return promise;
  }

  async _runOnce(repair) {
    const summary = emptyRunSummary();
    if (this._seams.gm.isActiveGM() !== true) return summary;
    const entries = this._seams.registry.close();
    if (entries.length === 0) return summary;
    const state = {
      repair,
      summary,
      authored: readPublicationRecords(this._seams.settings.getSetting),
      records: readInstallationRecords(this._seams.settings.getSetting),
      claimed: new Set(),
      writeFailed: false,
    };
    const candidates = [];
    for (const entry of entries) {
      const candidate = await this._prepareModuleSafely(entry, state);
      if (candidate) candidates.push(candidate);
    }
    await this._offer(candidates, state);
    notifyRunSummary(this._seams, summary, { writeFailed: state.writeFailed, repair });
    return summary;
  }

  _report(state, moduleId, outcome) {
    state.summary.modules[moduleId] ??= { outcome, systems: {} };
    state.summary.modules[moduleId].outcome = outcome;
    return null;
  }

  async _prepareModuleSafely(entry, state) {
    try {
      return await this._prepareModule(entry, state);
    } catch (error) {
      console.error(`Fabricate | Publication ${entry.moduleId} could not be prepared`, error);
      return this._report(state, entry.moduleId, 'failed');
    }
  }

  async _prepareModule(entry, state) {
    const { moduleId } = entry;
    if (Object.hasOwn(state.authored, moduleId)) {
      return this._report(state, moduleId, 'authoringWorld');
    }
    const loaded = await fetchPublicationManifest(this._seams.manifests, entry);
    const checked = loaded.manifest
      ? validatePublicationManifest(loaded.manifest, moduleId)
      : loaded;
    if (checked.outcome) return this._report(state, moduleId, checked.outcome);
    const { manifest } = checked;
    if (manifestPackCollections(manifest).some((id) => !this._seams.packs.get(id))) {
      return this._report(state, moduleId, 'wrongGameSystem');
    }
    // An unrecordable version could never be declined, so the module would prompt on every load.
    const version = this._seams.modules.version(moduleId);
    if (!isExportVersion(version)) return this._report(state, moduleId, 'invalidModuleVersion');
    const writes = await this._reconcile(manifest);
    if (writes === null) return this._report(state, moduleId, 'aborted');
    state.summary.packWrites += writes;
    const systems = this._classify(manifest, state);
    this._report(state, moduleId, 'nothingToOffer');
    for (const system of systems) {
      state.summary.modules[moduleId].systems[system.systemId] = {
        status: system.status,
        result: null,
      };
    }
    return { moduleId, version, title: this._seams.modules.title(moduleId), manifest, systems };
  }

  /** The documents written, or `null` once this client is no longer the active GM. */
  async _reconcile(manifest) {
    const { packs, gm } = this._seams;
    let writes = 0;
    for (const [pack, bundled] of Object.entries(manifest.items)) {
      if (gm.isActiveGM() !== true) return null;
      writes += await reconcilePublicationPack({
        pack: packs.get(`${manifest.moduleId}.${pack}`),
        bundled,
        isGM: gm.isGM,
        deleteItems: packs.deleteItems,
        createItems: packs.createItems,
      });
    }
    return writes;
  }

  _classify(manifest, state) {
    const systems = arrayOrEmpty(this._seams.importer.listSystems());
    const recorded = state.records[manifest.moduleId]?.systems ?? {};
    return manifest.systems.map((shipped) => {
      let status = classifyShippedSystem({
        shipped,
        recorded: recorded[shipped.systemId],
        systems,
      });
      // A system an earlier module of this run already imports is that module's, never an opt-in.
      const claimed = state.claimed.has(shipped.systemId);
      if (claimed && isActionableStatus(status)) status = INSTALLATION_STATUS.ALREADY_PRESENT;
      if (state.repair) status = repairStatus(status);
      if (isActionableStatus(status)) state.claimed.add(shipped.systemId);
      return { ...shipped, name: shipped.payload.system.name ?? '', status, claimed };
    });
  }

  _isOffered(candidate, state) {
    if (state.repair) return candidate.systems.length > 0;
    if (candidate.systems.every((system) => !isActionableStatus(system.status))) return false;
    const declined = state.records[candidate.moduleId]?.declined;
    if (declined !== candidate.version) return true;
    this._report(state, candidate.moduleId, 'suppressed');
    return false;
  }

  async _offer(candidates, state) {
    const offered = candidates.filter((candidate) => this._isOffered(candidate, state));
    if (offered.length === 0) return;
    if (this._seams.gm.isActiveGM() !== true) {
      for (const candidate of offered) this._report(state, candidate.moduleId, 'aborted');
      return;
    }
    this._seams.log?.('Fabricate | Publication install prompt', publicationPromptDetails(offered));
    const content = buildPublicationPromptContent({
      modules: offered,
      localize: (key) => this._seams.localize(key),
      repair: state.repair,
    });
    const answer = await this._seams.prompt(content);
    if (!answer) {
      await this._decline(offered, state);
      return;
    }
    for (const candidate of offered) {
      await this._installModule(candidate, arrayOrEmpty(answer.optIns), state);
    }
  }

  async _decline(offered, state) {
    for (const candidate of offered) this._report(state, candidate.moduleId, 'declined');
    if (state.repair) return;
    for (const candidate of offered) {
      state.records[candidate.moduleId] ??= emptyInstallationEntry();
      state.records[candidate.moduleId].declined = candidate.version;
    }
    await this._writeRecords(state);
  }

  async _installModule(candidate, optIns, state) {
    const { moduleId } = candidate;
    state.records[moduleId] ??= emptyInstallationEntry();
    for (const system of candidate.systems) {
      const optedIn =
        system.status === INSTALLATION_STATUS.ALREADY_PRESENT &&
        !system.claimed &&
        optIns.some((row) => row.moduleId === moduleId && row.systemId === system.systemId);
      if (!isActionableStatus(system.status) && !optedIn) continue;
      if (this._seams.gm.isActiveGM() !== true) {
        this._report(state, moduleId, 'aborted');
        return;
      }
      const result = await this._installSystem(candidate, system, optedIn, state);
      state.summary.modules[moduleId].systems[system.systemId].result = result;
    }
    const record = state.records[moduleId];
    record.moduleVersion = candidate.version;
    delete record.declined;
    await this._writeRecords(state);
    this._report(state, moduleId, 'completed');
  }

  async _installSystem(candidate, system, optedIn, state) {
    const record = state.records[candidate.moduleId];
    const prior = record.systems[system.systemId];
    const entry = (status, installedAt) => ({
      status,
      exportVersion: system.exportVersion,
      installedAt,
    });
    record.systems[system.systemId] = entry('pending', prior?.installedAt ?? null);
    if (!(await this._writeRecords(state))) {
      record.systems[system.systemId] = entry('failed', prior?.installedAt ?? null);
      return 'failed';
    }
    const imported = await this._importSystem(candidate, system, optedIn, record);
    // A failed import may still have inserted entities, which a retried update must replace.
    appendInsertedEntities(record.entities, imported.inserted);
    record.systems[system.systemId] = imported.installed
      ? entry('installed', this._seams.now())
      : entry('failed', prior?.installedAt ?? null);
    const written = await this._writeRecords(state);
    return imported.installed && written ? 'installed' : 'failed';
  }

  async _importSystem(candidate, system, optedIn, record) {
    const { importer, reportProgress } = this._seams;
    const { moduleId, manifest } = candidate;
    try {
      if (importer.validate(system.payload)?.valid !== true) return { installed: false };
      const packData = importer.prepare(system.payload, 'keep', {
        worldEntityIndex: importer.worldEntityIndex(),
      });
      const report = await importer.importPack(packData, {
        targetPackIds: manifestPackCollections(manifest),
        overwriteExisting: system.status === INSTALLATION_STATUS.UPDATE || optedIn,
        publication: {
          moduleId,
          installedEntityIds: optedIn ? NO_INSTALLED_ENTITIES : record.entities,
        },
        reportProgress,
      });
      return {
        installed: importSucceeded(report, moduleId),
        inserted: report?.worldScope?.inserted,
      };
    } catch (error) {
      console.error(
        `Fabricate | Publication ${moduleId} failed to import ${system.systemId}`,
        error
      );
      return { installed: false };
    }
  }

  /** Persist the Installation Records; a refused write is reported, never thrown. */
  async _writeRecords(state) {
    try {
      await writeInstallationRecords(this._seams.settings.setSetting, state.records);
      state.summary.recordWrites += 1;
      return true;
    } catch (error) {
      console.error('Fabricate | The Installation Record could not be written', error);
      state.writeFailed = true;
      return false;
    }
  }
}
