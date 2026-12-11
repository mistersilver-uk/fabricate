/**
 * Reads and checks a generated module's `publication.json`, the Publication Manifest specified in
 * `system-publication/spec.md`. Every failure answers `{ outcome }` and never throws, so a run
 * reports the module and skips it.
 */
import { isExportVersion } from '../utils/exportVersion.js';
import { isPlainObject } from '../utils/scalars.js';

/** The only `formatVersion` of `publication.json` this client reads. */
export const PUBLICATION_FORMAT_VERSION = 1;

const PACK_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const DOCUMENT_ID_PATTERN = /^[A-Za-z0-9]{16}$/;

/** How long a manifest read may take before it is reported `unreadable`, so no run is pinned. */
export const MANIFEST_TIMEOUT_MS = 15_000;

async function readManifest(fetch, url, signal) {
  const response = await fetch(url, { cache: 'no-cache', signal });
  if (!response?.ok) return { outcome: 'unreadable' };
  return { manifest: await response.json() };
}

/**
 * `{ manifest }` parsed from the module's file through `fetch` and `route`, or `{ outcome }`; a
 * read still pending after `timeoutMs` is aborted and answers `unreadable`.
 */
export async function fetchPublicationManifest(
  { fetch, route, timeoutMs = MANIFEST_TIMEOUT_MS },
  { moduleId, publication }
) {
  const controller = new AbortController();
  let timer = null;
  const timedOut = new Promise((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve({ outcome: 'unreadable' });
    }, timeoutMs);
  });
  try {
    const url = route(`modules/${moduleId}/${publication}`);
    return await Promise.race([readManifest(fetch, url, controller.signal), timedOut]);
  } catch {
    return { outcome: 'unreadable' };
  } finally {
    clearTimeout(timer);
  }
}

function isShippedSystem(entry) {
  return (
    isPlainObject(entry) &&
    typeof entry.systemId === 'string' &&
    entry.systemId !== '' &&
    isExportVersion(entry.exportVersion) &&
    isPlainObject(entry.payload) &&
    isPlainObject(entry.payload.system) &&
    entry.payload.system.id === entry.systemId
  );
}

function hasValidSystems(systems) {
  if (!Array.isArray(systems) || !systems.every(isShippedSystem)) return false;
  return new Set(systems.map((entry) => entry.systemId)).size === systems.length;
}

function isPackDocumentList(documents) {
  if (!Array.isArray(documents)) return false;
  const ids = documents.map((document) => document?._id);
  if (ids.some((id) => typeof id !== 'string' || !DOCUMENT_ID_PATTERN.test(id))) return false;
  return documents.every(isPlainObject) && new Set(ids).size === ids.length;
}

function hasValidItems(items) {
  if (!isPlainObject(items)) return false;
  return Object.entries(items).every(
    ([pack, documents]) => PACK_NAME_PATTERN.test(pack) && isPackDocumentList(documents)
  );
}

/**
 * `{ manifest }` when `value` is a format-1 manifest of `moduleId`, else `{ outcome }`:
 * `unsupportedFormat` for any other `formatVersion`, `invalidManifest` for a foreign module id or
 * a malformed system or pack entry.
 */
export function validatePublicationManifest(value, moduleId) {
  if (!isPlainObject(value)) return { outcome: 'invalidManifest' };
  if (value.formatVersion !== PUBLICATION_FORMAT_VERSION) return { outcome: 'unsupportedFormat' };
  if (value.moduleId !== moduleId) return { outcome: 'invalidManifest' };
  if (!hasValidSystems(value.systems) || !hasValidItems(value.items)) {
    return { outcome: 'invalidManifest' };
  }
  return { manifest: value };
}

/** The pack collection ids the manifest declares, `<moduleId>.<pack>`. */
export function manifestPackCollections(manifest) {
  return Object.keys(manifest.items).map((pack) => `${manifest.moduleId}.${pack}`);
}
