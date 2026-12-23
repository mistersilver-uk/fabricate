/**
 * Builds a publication from the selected systems' export payloads: the pack documents, the rewritten
 * payloads, `module.json`, `publication.json`, `register.js`, the ZIP and the next Publication
 * Record. Pure apart from the seams it is handed; every Foundry read happens behind them.
 */

import { compareCodePoints } from '../utils/canonicalJson.js';
import {
  bumpExportVersionPatch,
  compareExportVersions,
  isExportVersion,
} from '../utils/exportVersion.js';
import { arrayOrEmpty, isPlainObject } from '../utils/scalars.js';

import { buildModuleManifest, parseAuthors, validateModuleFields } from './moduleManifest.js';
import {
  nedbIllegalKeyPath,
  serializeNedbPack,
  sortPackDocuments,
  validatePackDocuments,
} from './nedbPack.js';
import { assetPathWarnings, buildPackDocument, canonicalJson } from './packDocuments.js';
import {
  addReference,
  createDocumentPlan,
  orderedDocuments,
  placeDocuments,
} from './publicationPlan.js';
import { ITEM_HTML_PATHS, PROVENANCE_PATHS, createReferenceRewriter } from './referenceRewriter.js';
import {
  PUBLICATION_MANIFEST_PATH,
  REGISTER_SCRIPT_PATH,
  buildRegisterScript,
} from './registerScript.js';
import { sha256Hex } from './sha256.js';
import { SHARED_PACK_NAME, isValidPackageId, planPackNames, typedKey } from './stableIds.js';
import { writeStoreZip } from './zipWriter.js';

export const PUBLICATION_FORMAT_VERSION = 1;

/** The payload fields that differ between two builds of the same content. */
const VOLATILE_PAYLOAD_FIELDS = Object.freeze(['exportedAt', 'fabricateVersion']);
/** Stands in for an invalid module id while planning; such a plan is always blocked. */
const PLACEHOLDER_MODULE_ID = 'unnamed-publication';
const LINK_FIELDS = ['originItemUuid', 'registeredItemUuid'];
const CLASSES = ['packaged', 'external', 'sourceWorldOnly', 'unresolved', 'history', 'provenance'];

function selectSystems(entries) {
  const seen = new Set();
  const duplicates = new Set();
  const systems = [];
  for (const entry of arrayOrEmpty(entries)) {
    const systemId = entry?.payload?.system?.id;
    if (typeof systemId !== 'string' || systemId === '') continue;
    if (seen.has(systemId)) duplicates.add(systemId);
    else systems.push({ systemId, payload: entry.payload, exportVersion: entry.exportVersion });
    seen.add(systemId);
  }
  systems.sort((a, b) => compareCodePoints(a.systemId, b.systemId));
  return { systems, duplicates: [...duplicates].sort(compareCodePoints) };
}

function createContext(input) {
  const { systems, duplicates } = selectSystems(input.systems);
  const systemIds = systems.map(({ systemId }) => systemId);
  const { packNames, blockers } = planPackNames(systemIds);
  const moduleId = isValidPackageId(input.module?.id) ? input.module.id : PLACEHOLDER_MODULE_ID;
  const duplicateBlockers = duplicates.map((systemId) => ({
    code: 'duplicateSystem',
    systemIds: [systemId],
  }));
  return {
    input,
    systems,
    systemIds,
    selectedSystemIds: new Set(systemIds),
    moduleId,
    packNames,
    globalBlockers: [...blockers, ...duplicateBlockers],
    classify: input.seams.classify,
    resolveLegacy: input.seams.resolveLegacy ?? null,
  };
}

function documentRewriter(context, selfUuids, packagedTarget = null) {
  return createReferenceRewriter({
    classify: context.classify,
    resolveLegacy: context.resolveLegacy,
    packagedTarget,
    selfUuids,
    provenancePaths: PROVENANCE_PATHS,
    htmlPaths: ITEM_HTML_PATHS,
  });
}

async function loadSource(context, canonical) {
  try {
    const source = await context.input.seams.loadItemSource(canonical);
    return isPlainObject(source) ? source : null;
  } catch {
    return null;
  }
}

/** Load every planned document's source, adding the Items those sources link until none is new. */
async function loadSources(plan, context) {
  const sources = new Map();
  const links = new Map();
  let grew = true;
  while (grew) {
    grew = false;
    for (const document of orderedDocuments(plan)) {
      const { canonical } = document;
      if (!sources.has(canonical)) sources.set(canonical, await loadSource(context, canonical));
      if (!links.has(canonical)) {
        const source = sources.get(canonical);
        const scan = source ? documentRewriter(context, [canonical])(source) : null;
        links.set(canonical, scan?.packagedItemUuids ?? []);
      }
      for (const linked of links.get(canonical)) {
        grew = addReference(plan, linked, document.systems) || grew;
      }
    }
  }
  return sources;
}

function tagged(entries, extra) {
  return entries.map((entry) => ({ ...entry, ...extra }));
}

function buildDocuments(placed, sources, targets, context) {
  const packagedTarget = (canonical) => targets.get(canonical) ?? null;
  return placed.map((entry) => {
    const source = sources.get(entry.canonical);
    const owner = { source: 'document', documentId: entry._id, pack: entry.pack };
    if (!source) {
      const blocker = { cls: 'unresolved', code: 'unresolvedItem', uuid: entry.canonical };
      return { entry, document: null, blockers: [{ ...blocker, ...owner, severity: 'blocker' }] };
    }
    const built = buildPackDocument(source, {
      id: entry._id,
      selectedSystemIds: context.selectedSystemIds,
      rewrite: documentRewriter(context, entry.canonicals, packagedTarget),
      selfUuids: entry.canonicals,
    });
    const named = { ...owner, documentName: String(source.name ?? '') };
    const replaced = built.replacedEmbeddedIds.map((change) => ({
      code: 'embeddedIdReplaced',
      severity: 'warning',
      ...change,
    }));
    const illegalKey = nedbIllegalKeyPath(built.document);
    if (illegalKey) {
      replaced.push({ code: 'nedbDeferredDocument', severity: 'warning', path: illegalKey });
    }
    return {
      entry,
      document: built.document,
      references: tagged(built.rewrite.references, named),
      blockers: tagged(built.rewrite.blockers, named),
      warnings: tagged([...built.rewrite.warnings, ...replaced], named),
      externalPackages: built.rewrite.externalPackages,
    };
  });
}

function contentPayloadOf(payload) {
  const content = structuredClone(payload);
  for (const field of VOLATILE_PAYLOAD_FIELDS) delete content[field];
  if (isPlainObject(content.system)) delete content.system.exportVersion;
  return content;
}

/** The records whose source link names a packaged document, so its earlier UUIDs alias it. */
function linkingRecords(payload) {
  const system = payload?.system ?? {};
  return [
    // ratchet-exempt(world-scope): export payload, whose scope slices are read beside it
    ...arrayOrEmpty(system.components),
    // ratchet-exempt(world-scope): export payload, whose scope slices are read beside it
    ...arrayOrEmpty(system.tools),
    ...arrayOrEmpty(system.recipeItemDefinitions),
    ...arrayOrEmpty(payload?.componentScope?.entities),
    ...arrayOrEmpty(payload?.toolScope?.entities),
  ].filter(isPlainObject);
}

/** The typed keys a document's earlier UUIDs are filed under, including its `item` key. */
function historyKeys(document) {
  const keys = [document.typedKey];
  if (document.kind !== 'item') keys.push(typedKey('item', document.canonical));
  return keys;
}

/**
 * Rebuild each linking record's `aliasItemUuids`: its rewritten aliases, then each linked
 * document's earlier UUIDs from `emitted`, deduplicated and never one of the record's own links.
 */
function rebuildAliases(payload, documentsByUuid, emitted) {
  for (const record of linkingRecords(payload)) {
    const own = new Set(LINK_FIELDS.map((field) => record[field]));
    const candidates = [...arrayOrEmpty(record.aliasItemUuids)];
    for (const field of LINK_FIELDS) {
      const document = documentsByUuid.get(record[field]);
      if (!document) continue;
      for (const key of historyKeys(document)) candidates.push(...arrayOrEmpty(emitted[key]));
    }
    const aliases = [...new Set(candidates)].filter(
      (uuid) => typeof uuid === 'string' && uuid !== '' && !own.has(uuid)
    );
    if (Array.isArray(record.aliasItemUuids) || aliases.length > 0) record.aliasItemUuids = aliases;
  }
  return payload;
}

function rewritePayload(system, context, targets, documentsByUuid) {
  const result = createReferenceRewriter({
    classify: context.classify,
    resolveLegacy: context.resolveLegacy,
    packagedTarget: (canonical) => targets.get(canonical) ?? null,
  })(system.payload);
  const prior = context.input.priorRecord?.emittedItemUuids;
  const emitted = isPlainObject(prior) ? prior : {};
  const content = rebuildAliases(structuredClone(result.value), documentsByUuid, {});
  const published = rebuildAliases(structuredClone(result.value), documentsByUuid, emitted);
  if (isPlainObject(published.system)) published.system.exportVersion = system.exportVersion;
  return { result, content: contentPayloadOf(content), published };
}

function contentHashOf(content, documents) {
  const hashes = documents
    .map(({ document }) => ({ _id: document._id, hash: document.flags.fabricate.publication.hash }))
    .sort((a, b) => compareCodePoints(a._id, b._id));
  return sha256Hex(canonicalJson({ payload: content, documents: hashes }));
}

/** The suggested Export Version and its reason: `new`, `changed` or `unchanged`. */
export function suggestExportVersion(current, recorded, contentHash) {
  const valid = isExportVersion(current) ? current : null;
  if (!isPlainObject(recorded)) return { version: valid ?? '1.0.0', reason: 'new' };
  const prior = isExportVersion(recorded.exportVersion) ? recorded.exportVersion : null;
  if (recorded.contentHash !== contentHash) {
    const candidates = [valid, prior].filter(Boolean).sort(compareExportVersions);
    const greatest = candidates.at(-1);
    return { version: greatest ? bumpExportVersionPatch(greatest) : '1.0.0', reason: 'changed' };
  }
  return { version: valid ?? prior ?? '1.0.0', reason: 'unchanged' };
}

function versionFindings(exportVersion, recorded, contentHash) {
  if ([undefined, null, ''].includes(exportVersion)) {
    return [{ code: 'exportVersionMissing', severity: 'blocker' }];
  }
  if (!isExportVersion(exportVersion)) {
    return [{ code: 'exportVersionInvalid', severity: 'blocker', value: exportVersion }];
  }
  const notRaised =
    isPlainObject(recorded) &&
    recorded.contentHash !== contentHash &&
    isExportVersion(recorded.exportVersion) &&
    compareExportVersions(exportVersion, recorded.exportVersion) <= 0;
  if (!notRaised) return [];
  return [
    {
      code: 'exportVersionNotRaised',
      severity: 'warning',
      value: exportVersion,
      recordedVersion: recorded.exportVersion,
    },
  ];
}

function classCounts(references) {
  const counts = Object.fromEntries(CLASSES.map((cls) => [cls, 0]));
  for (const { cls } of references) if (cls in counts) counts[cls] += 1;
  return counts;
}

function externalPackagesOf(results, moduleId) {
  const packages = new Map();
  for (const result of results) {
    for (const { id, type } of arrayOrEmpty(result?.externalPackages)) {
      if (id !== moduleId) packages.set(id, type);
    }
  }
  return [...packages]
    .map(([id, type]) => ({ id, type }))
    .sort((a, b) => compareCodePoints(a.id, b.id));
}

function requiredModuleIds(externalPackages) {
  return externalPackages.filter(({ type }) => type === 'module').map(({ id }) => id);
}

/** The documents a system uses: its own pack's, and the shared ones it references. */
function documentsOfSystem(built, systemId) {
  return built.filter(({ entry, document }) => document && entry.systemIds.includes(systemId));
}

function systemFindings(system, context, built, rewritten, requiredModules) {
  const { systemId } = system;
  const recorded = context.input.priorRecord?.systems?.[systemId] ?? null;
  const used = built.filter(({ entry }) => entry.systemIds.includes(systemId));
  const own = used.filter(({ entry }) => entry.pack === context.packNames[systemId]);
  const contentHash = contentHashOf(rewritten.content, documentsOfSystem(built, systemId));
  const assets = used.flatMap(({ document, entry }) =>
    document
      ? assetPathWarnings(document, {
          gameSystemId: context.input.gameSystem.id,
          requiredModuleIds: requiredModules,
        }).map((warning) => ({ ...warning, severity: 'warning', documentId: entry._id }))
      : []
  );
  const version = versionFindings(system.exportVersion, recorded, contentHash);
  const payloadSource = { source: 'payload' };
  return {
    contentHash,
    recorded,
    own,
    used,
    references: [
      ...tagged(rewritten.result.references, payloadSource),
      ...used.flatMap((item) => item.references ?? []),
    ],
    blockers: [
      ...version.filter(({ severity }) => severity === 'blocker'),
      ...tagged(rewritten.result.blockers, payloadSource),
      ...used.flatMap((item) => item.blockers ?? []),
    ],
    warnings: [
      ...version.filter(({ severity }) => severity === 'warning'),
      ...tagged(rewritten.result.warnings, payloadSource),
      ...used.flatMap((item) => item.warnings ?? []),
      ...assets,
    ],
  };
}

function systemSummary(system, context, findings) {
  const payload = system.payload;
  const suggestion = suggestExportVersion(
    payload.system.exportVersion,
    findings.recorded,
    findings.contentHash
  );
  return {
    systemId: system.systemId,
    name: systemLabel(payload, system.systemId),
    packName: context.packNames[system.systemId],
    exportVersion: system.exportVersion ?? null,
    contentHash: findings.contentHash,
    recorded: findings.recorded,
    suggestedExportVersion: suggestion.version,
    suggestionReason: suggestion.reason,
    counts: {
      recipes: arrayOrEmpty(payload.recipes).length,
      // ratchet-exempt(world-scope): export payload, counting the system's own components
      components: arrayOrEmpty(payload.system.components).length,
      packItems: findings.own.length,
      sharedItems: findings.used.filter(({ entry }) => entry.pack === SHARED_PACK_NAME).length,
    },
    classes: classCounts(findings.references),
    blockers: findings.blockers,
    warnings: findings.warnings,
  };
}

/** The system's trimmed name, or its id when the name is blank. */
function systemLabel(payload, systemId) {
  return String(payload.system.name ?? '').trim() || systemId;
}

function packList(context, built) {
  const packs = context.systems.map(({ systemId, payload }) => ({
    name: context.packNames[systemId],
    label: systemLabel(payload, systemId),
    systemIds: [systemId],
  }));
  const shared = built.filter(({ entry }) => entry.pack === SHARED_PACK_NAME);
  if (shared.length > 0) {
    const systemIds = [...new Set(shared.flatMap(({ entry }) => entry.systemIds))];
    packs.push({
      name: SHARED_PACK_NAME,
      label: context.input.sharedPackLabel ?? 'Shared items',
      systemIds: systemIds.sort(compareCodePoints),
    });
  }
  return packs
    .map((pack) => ({
      ...pack,
      documents: sortPackDocuments(
        built
          .filter(({ entry, document }) => document && entry.pack === pack.name)
          .map(({ document }) => document)
      ),
    }))
    .sort((a, b) => compareCodePoints(a.name, b.name));
}

function emittedItemUuids(priorRecord, built) {
  const emitted = {};
  for (const [key, uuids] of Object.entries(priorRecord?.emittedItemUuids ?? {})) {
    emitted[key] = [...new Set(arrayOrEmpty(uuids).filter((uuid) => typeof uuid === 'string'))];
  }
  for (const { entry } of built) {
    const list = (emitted[entry.typedKey] ??= []);
    if (!list.includes(entry.uuid)) list.push(entry.uuid);
  }
  const keys = Object.keys(emitted).sort(compareCodePoints);
  return Object.fromEntries(keys.map((key) => [key, emitted[key]]));
}

/** This build's systems, plus the prior record's entries for systems not selected this time. */
function recordSystems(context, systems) {
  const entries = new Map();
  for (const [systemId, entry] of Object.entries(context.input.priorRecord?.systems ?? {})) {
    if (isPlainObject(entry) && !context.selectedSystemIds.has(systemId)) {
      entries.set(systemId, { exportVersion: entry.exportVersion, contentHash: entry.contentHash });
    }
  }
  for (const { systemId, exportVersion, contentHash } of systems) {
    entries.set(systemId, { exportVersion, contentHash });
  }
  const ids = [...entries.keys()].sort(compareCodePoints);
  return Object.fromEntries(ids.map((systemId) => [systemId, entries.get(systemId)]));
}

function publicationRecordOf(context, packs, systems, built) {
  const module = context.input.module ?? {};
  return {
    module: {
      id: module.id,
      title: String(module.title ?? '').trim(),
      description: String(module.description ?? ''),
      authors: parseAuthors(module.authors),
      version: module.version,
      url: String(module.url ?? '').trim(),
    },
    systemIds: [...context.systemIds],
    packs: Object.fromEntries(
      packs.map(({ name, label, systemIds }) => [name, { label, systemIds }])
    ),
    emittedItemUuids: emittedItemUuids(context.input.priorRecord, built),
    systems: recordSystems(context, systems),
    publishedAt: context.input.publishedAt ?? null,
  };
}

function globalFindings(context, built) {
  const documents = built.map(({ document }) => document).filter(Boolean);
  const idIssues = validatePackDocuments(documents).map((issue) => ({
    ...issue,
    severity: 'blocker',
  }));
  return [
    ...context.globalBlockers.map((blocker) => ({ ...blocker, severity: 'blocker' })),
    ...idIssues,
  ];
}

function fieldErrorsOf(context) {
  return validateModuleFields(context.input.module ?? {}, {
    gameSystemId: context.input.gameSystem.id,
    installedPackageIds: arrayOrEmpty(context.input.installedPackageIds),
    publishedModuleIds: arrayOrEmpty(context.input.publishedModuleIds),
  });
}

/**
 * The number of distinct blockers: each global blocker once, a document's blocker once however
 * many systems list it, and any other blocker once per system.
 */
function countProblems(globalBlockers, systems) {
  const keys = new Set();
  for (const { systemId, blockers } of systems) {
    for (const blocker of blockers) {
      const scope = blocker.documentId === undefined ? systemId : `document:${blocker.documentId}`;
      keys.add([scope, blocker.code, blocker.path ?? '', blocker.uuid ?? ''].join('\u{0}'));
    }
  }
  return globalBlockers.length + keys.size;
}

function emptySelectionBlockers(context) {
  return context.systems.length === 0 ? [{ code: 'noSystems', severity: 'blocker' }] : [];
}

/**
 * Plan a publication without writing any file. See {@link buildPublication} for the input; the
 * answer is the build result without `files` and `zipBytes`.
 */
export async function planPublication(input) {
  const context = createContext(input);
  const scans = Object.fromEntries(
    context.systems.map((system) => [
      system.systemId,
      createReferenceRewriter({ classify: context.classify, resolveLegacy: context.resolveLegacy })(
        system.payload
      ),
    ])
  );
  const plan = createDocumentPlan(context.systems, scans, context.classify);
  const sources = await loadSources(plan, context);
  const placed = placeDocuments(plan, context);
  const targets = new Map(placed.map((entry) => [entry.canonical, entry.uuid]));
  const documentsByUuid = new Map(placed.map((entry) => [entry.uuid, entry]));
  const built = buildDocuments(placed, sources, targets, context);
  const rewritten = context.systems.map((system) =>
    rewritePayload(system, context, targets, documentsByUuid)
  );
  const externalPackages = externalPackagesOf(
    [...rewritten.map(({ result }) => result), ...built],
    context.moduleId
  );
  return assemble(context, { built, rewritten, externalPackages });
}

function assemble(context, { built, rewritten, externalPackages }) {
  const { input } = context;
  const required = requiredModuleIds(externalPackages);
  const systems = context.systems.map((system, index) =>
    systemSummary(
      system,
      context,
      systemFindings(system, context, built, rewritten[index], required)
    )
  );
  const packs = packList(context, built);
  const blockers = [...emptySelectionBlockers(context), ...globalFindings(context, built)];
  const fieldErrors = fieldErrorsOf(context);
  const problemCount = countProblems(blockers, systems);
  const ok = problemCount === 0 && fieldErrors.length === 0;
  const manifest = buildModuleManifest({
    module: { ...input.module, id: context.moduleId },
    packs,
    gameSystem: input.gameSystem,
    coreVersion: input.coreVersion,
    fabricateVersion: input.fabricateVersion,
    externalPackages,
  });
  const publication = {
    formatVersion: PUBLICATION_FORMAT_VERSION,
    moduleId: context.moduleId,
    systems: context.systems.map((system, index) => ({
      systemId: system.systemId,
      exportVersion: system.exportVersion ?? null,
      payload: rewritten[index].published,
    })),
    items: Object.fromEntries(packs.map(({ name, documents }) => [name, documents])),
  };
  return {
    ok,
    summary: {
      ok,
      problemCount,
      systems,
      blockers,
      fieldErrors,
      packs: packs.map(({ name, label, systemIds, documents }) => ({
        name,
        label,
        systemIds,
        count: documents.length,
        deferred: documents.filter((document) => nedbIllegalKeyPath(document)).length,
      })),
      externalPackages,
      requires: manifest.relationships.requires.map(({ id }) => id),
    },
    manifest,
    publication,
    publicationRecord: publicationRecordOf(context, packs, systems, built),
  };
}

function publicationFiles(moduleId, { manifest, publication }) {
  const at = (path) => `${moduleId}/${path}`;
  const files = [
    { path: at('module.json'), text: `${JSON.stringify(manifest, null, 2)}\n` },
    { path: at(PUBLICATION_MANIFEST_PATH), text: `${JSON.stringify(publication)}\n` },
    { path: at(REGISTER_SCRIPT_PATH), text: buildRegisterScript(moduleId) },
    ...Object.entries(publication.items).map(([pack, documents]) => ({
      path: at(`packs/${pack}.db`),
      text: serializeNedbPack(documents.filter((document) => !nedbIllegalKeyPath(document))),
    })),
  ];
  return files.sort((a, b) => compareCodePoints(a.path, b.path));
}

/**
 * Build a publication. Input:
 * - `module`: `{ id, title, description, authors, version, url }` as the GM entered them;
 * - `systems`: `[{ payload, exportVersion }]`, each `payload` an export envelope and
 *   `exportVersion` the version to publish it at;
 * - `seams.classify` from `createReferenceClassifier`, optional `seams.resolveLegacy`, and
 *   `seams.loadItemSource(canonicalItemUuid)`, answering the Item's `toObject()` data (or a promise
 *   of it), and null for a missing or invalid Item, which blocks as `unresolvedItem`;
 * - `priorRecord`: this module's Publication Record entry, or null;
 * - `publishedModuleIds` (Publication Record keys) and `installedPackageIds` (installed module,
 *   system and world ids), for the module id rule;
 * - `gameSystem: { id }`, `coreVersion`, `fabricateVersion`, `publishedAt`, optional `sharedPackLabel`.
 *
 * A document with a key NeDB refuses is left out of its `.db` file but kept in `publication.json`,
 * with an `nedbDeferredDocument` warning; pack reconciliation writes it in on first load.
 *
 * Answers `{ ok, summary, manifest, publication, publicationRecord, files, zipBytes }`. `files`
 * (`[{ path, text }]`, sorted by path, each under `<moduleId>/`) and `zipBytes` are present only
 * when `ok`; otherwise they are `[]` and null. `summary` holds per-system counts, class counts,
 * blockers, warnings and the suggested Export Version, plus the global blockers and field errors.
 */
export async function buildPublication(input) {
  const result = await planPublication(input);
  if (!result.ok) return { ...result, files: [], zipBytes: null };
  const files = publicationFiles(result.manifest.id, result);
  return { ...result, files, zipBytes: writeStoreZip(files) };
}
