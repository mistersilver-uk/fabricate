/**
 * Publishes selected crafting systems as one module. A plan answers the Publish modal's summary;
 * a publish builds the ZIP, hands it to the download seam, then writes the Publication Record and
 * each changed Export Version, in that order. A blocked or failed build writes nothing.
 */
import { moduleZipFilename } from './moduleZipFilename.js';
import { buildPublication, planPublication } from './publicationBuilder.js';
import { readPublicationRecords, writePublicationRecords } from './publicationRecords.js';
import { createReferenceClassifier } from './referenceRewriter.js';

export const PUBLICATION_ZIP_TYPE = 'application/zip';

/**
 * A plan's summary with each selection whose `exportVersion` is null at its suggested version, and
 * `versions`, the version each selected system was planned at. The suggestion never raises a
 * version finding (it is new, unchanged or raised past the recorded version, and the content hash
 * ignores the version), so filling it drops exactly that system's `exportVersionMissing` blocker.
 */
function withSuggestions(request, summary) {
  const untouched = new Set(
    (request.selections ?? [])
      .filter(({ exportVersion }) => exportVersion == null)
      .map(({ systemId }) => systemId)
  );
  const versions = {};
  let dropped = 0;
  const systems = summary.systems.map((system) => {
    versions[system.systemId] = system.exportVersion ?? system.suggestedExportVersion;
    if (!untouched.has(system.systemId)) return system;
    const blockers = system.blockers.filter(({ code }) => code !== 'exportVersionMissing');
    dropped += system.blockers.length - blockers.length;
    return { ...system, exportVersion: system.suggestedExportVersion, blockers };
  });
  const problemCount = summary.problemCount - dropped;
  const ok = problemCount === 0 && summary.fieldErrors.length === 0;
  return { summary: { ...summary, systems, problemCount, ok }, versions };
}

/** Attempt every changed Export Version; answers whether each write landed. */
async function persistVersions(systems, updateSystem) {
  let saved = true;
  for (const { payload, exportVersion } of systems) {
    if (payload.system?.exportVersion === exportVersion) continue;
    try {
      await updateSystem(payload.system.id, { exportVersion });
    } catch (error) {
      console.error(`Fabricate | Export Version of ${payload.system.id} was not saved`, error);
      saved = false;
    }
  }
  return saved;
}

/**
 * @param {object} seams
 * @param {(systemId: string) => object|null} seams.exportSystem the system's export envelope
 * @param {() => object} seams.foundry `{ parseUuid, resolve, packageState, loadItemSource,
 *   environment }`, read once per plan or publish; `environment()` answers `{ gameSystem: { id,
 *   title }, coreVersion, fabricateVersion, installedPackageIds, worldTitle }`
 * @param {(key: string) => unknown} seams.getSetting
 * @param {(key: string, value: unknown) => Promise<unknown>} seams.setSetting
 * @param {(systemId: string, patch: object) => Promise<unknown>} seams.updateSystem
 * @param {(bytes: Uint8Array, filename: string, type: string) => Promise<unknown>} seams.downloadBytes
 * @param {() => string} seams.now the publication time, as an ISO string
 */
export function createPublishController(seams) {
  const records = () => readPublicationRecords(seams.getSetting);

  function environment() {
    return seams.foundry().environment();
  }

  /** The builder input for a request `{ module, selections: [{ systemId, exportVersion }] }`. */
  function buildInput(request, foundry) {
    const known = records();
    const env = foundry.environment();
    const systems = [];
    for (const { systemId, exportVersion } of request.selections ?? []) {
      const payload = seams.exportSystem(systemId);
      if (payload) systems.push({ payload, exportVersion });
    }
    return {
      module: request.module,
      systems,
      seams: {
        classify: createReferenceClassifier(foundry),
        loadItemSource: (uuid) => foundry.loadItemSource(uuid),
      },
      priorRecord: known[request.module?.id] ?? null,
      publishedModuleIds: Object.keys(known),
      installedPackageIds: env.installedPackageIds ?? [],
      gameSystem: { id: env.gameSystem?.id ?? '' },
      coreVersion: env.coreVersion ?? '',
      fabricateVersion: env.fabricateVersion ?? '',
      publishedAt: seams.now(),
      sharedPackLabel: request.sharedPackLabel,
    };
  }

  /** Plan without writing, in one pass; see `withSuggestions`. */
  async function plan(request) {
    const { summary } = await planPublication(buildInput(request, seams.foundry()));
    return withSuggestions(request, summary);
  }

  async function writeRecord(result) {
    try {
      await writePublicationRecords(seams.setSetting, {
        ...records(),
        [result.manifest.id]: result.publicationRecord,
      });
      return true;
    } catch (error) {
      console.error('Fabricate | The publication was not recorded', error);
      return false;
    }
  }

  /**
   * Build and download. Answers `{ ok, summary, filename }`, with no filename when blocked. After
   * the download, the Publication Record is written first, then each changed Export Version, and
   * every write is attempted even when an earlier one fails; a failed one answers `ok: false` with
   * `downloaded: true` and `stage` `record` (the record failed, whatever the versions did) or
   * `versions`. A build or download that throws writes nothing.
   */
  async function publish(request) {
    const input = buildInput(request, seams.foundry());
    const result = await buildPublication(input);
    if (!result.ok) return { ok: false, summary: result.summary, filename: null };
    const filename = moduleZipFilename(result.manifest);
    await seams.downloadBytes(result.zipBytes, filename, PUBLICATION_ZIP_TYPE);
    const recorded = await writeRecord(result);
    const saved = await persistVersions(input.systems, seams.updateSystem);
    if (recorded && saved) return { ok: true, summary: result.summary, filename };
    const stage = recorded ? 'versions' : 'record';
    return { ok: false, downloaded: true, stage, summary: result.summary, filename };
  }

  return { records, environment, plan, publish };
}
