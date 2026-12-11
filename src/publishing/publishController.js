/**
 * Publishes selected crafting systems as one module. A plan answers the Publish modal's summary;
 * a publish builds the ZIP, hands it to the download seam, persists each changed Export Version and
 * then writes the Publication Record, in that order. A blocked or failed build writes nothing.
 */
import { buildPublication, planPublication } from './publicationBuilder.js';
import { readPublicationRecords, writePublicationRecords } from './publicationRecords.js';
import { createReferenceClassifier } from './referenceRewriter.js';

export const PUBLICATION_ZIP_TYPE = 'application/zip';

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
  function buildInput(request, foundry, versions = {}) {
    const known = records();
    const env = foundry.environment();
    const systems = [];
    for (const { systemId, exportVersion } of request.selections ?? []) {
      const payload = seams.exportSystem(systemId);
      if (payload) systems.push({ payload, exportVersion: versions[systemId] ?? exportVersion });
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

  /**
   * Plan without writing. A selection whose `exportVersion` is null takes its suggested version,
   * and the answer's `versions` holds the version each selected system was planned at.
   */
  async function plan(request) {
    const foundry = seams.foundry();
    let result = await planPublication(buildInput(request, foundry));
    const versions = {};
    for (const system of result.summary.systems) {
      versions[system.systemId] = system.exportVersion ?? system.suggestedExportVersion;
    }
    if ((request.selections ?? []).some(({ exportVersion }) => exportVersion == null)) {
      result = await planPublication(buildInput(request, foundry, versions));
    }
    return { summary: result.summary, versions };
  }

  async function persistVersions(systems) {
    for (const { payload, exportVersion } of systems) {
      if (payload.system?.exportVersion !== exportVersion) {
        await seams.updateSystem(payload.system.id, { exportVersion });
      }
    }
  }

  /** Build and download; answers `{ ok, summary, filename }`, with no filename when blocked. */
  async function publish(request) {
    const input = buildInput(request, seams.foundry());
    const result = await buildPublication(input);
    if (!result.ok) return { ok: false, summary: result.summary, filename: null };
    const filename = `${result.manifest.id}-${result.manifest.version}.zip`;
    await seams.downloadBytes(result.zipBytes, filename, PUBLICATION_ZIP_TYPE);
    await persistVersions(input.systems);
    await writePublicationRecords(seams.setSetting, {
      ...records(),
      [result.manifest.id]: result.publicationRecord,
    });
    return { ok: true, summary: result.summary, filename };
  }

  return { records, environment, plan, publish };
}
