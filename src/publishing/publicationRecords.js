/**
 * The Publication Record (`fabricate.publications`, the authoring world's) and the Installation
 * Record (`fabricate.installedPublications`, an installing world's), each keyed by module id.
 * Both normalizers are total and never throw; the shapes and every fallback are specified in
 * `data-models/spec.md` § Publication Records. Settings are reached only through injected seams.
 */
import { isExportVersion } from '../utils/exportVersion.js';
import { isPlainObject, stringOnlyIdList, trimString } from '../utils/scalars.js';

/** The world setting key of the Publication Record. */
export const PUBLICATIONS_SETTING_KEY = 'publications';
/** The world setting key of the Installation Record. */
export const INSTALLED_PUBLICATIONS_SETTING_KEY = 'installedPublications';

/** The recorded state a system's Installation Record entry can hold. */
export const INSTALLATION_STATUSES = Object.freeze(['pending', 'installed', 'failed']);

const INSTALLED_ENTITY_TYPES = Object.freeze(['components', 'essences', 'tools']);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor']);
const PACKAGE_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const TYPED_KEY_PATTERN = /^(component|tool|essence|recipeItem|item):\S+$/;
const CONTENT_HASH_PATTERN = /^[0-9a-f]{64}$/;

/** Whether `key` may name a module, system or pack in a record. */
function isRecordKey(key) {
  return PACKAGE_ID_PATTERN.test(key) && !FORBIDDEN_KEYS.has(key);
}

/** Each own `[key, value]` whose key passes `keyTest` and whose value maps to non-`null`. */
function mapEntries(value, keyTest, mapValue) {
  const result = {};
  if (!isPlainObject(value)) return result;
  for (const [key, entry] of Object.entries(value)) {
    if (!keyTest(key)) continue;
    const mapped = mapValue(entry, key);
    if (mapped !== null) result[key] = mapped;
  }
  return result;
}

/** A string kept verbatim, else `''`. */
function stringOrBlank(value) {
  return typeof value === 'string' ? value : '';
}

/** A non-blank string or a finite number, else `null`. */
function timestampOrNull(value) {
  if (typeof value === 'string' && value.trim()) return value;
  return Number.isFinite(value) ? value : null;
}

function normalizeModuleFields(value, moduleId) {
  const module = isPlainObject(value) ? value : {};
  return {
    id: moduleId,
    title: trimString(module.title),
    description: stringOrBlank(module.description),
    authors: stringOnlyIdList(module.authors),
    version: isExportVersion(module.version) ? module.version : '',
    url: trimString(module.url),
  };
}

function normalizePublishedSystem(value) {
  if (!isPlainObject(value)) return null;
  if (!isExportVersion(value.exportVersion)) return null;
  if (typeof value.contentHash !== 'string' || !CONTENT_HASH_PATTERN.test(value.contentHash)) {
    return null;
  }
  return { exportVersion: value.exportVersion, contentHash: value.contentHash };
}

function normalizePublicationEntry(value, moduleId) {
  if (!isPlainObject(value)) return null;
  return {
    module: normalizeModuleFields(value.module, moduleId),
    systemIds: stringOnlyIdList(value.systemIds),
    packs: mapEntries(value.packs, isRecordKey, (pack) =>
      isPlainObject(pack)
        ? { label: trimString(pack.label), systemIds: stringOnlyIdList(pack.systemIds) }
        : null
    ),
    emittedItemUuids: mapEntries(
      value.emittedItemUuids,
      (key) => TYPED_KEY_PATTERN.test(key),
      (uuids) => {
        const list = stringOnlyIdList(uuids);
        return list.length > 0 ? list : null;
      }
    ),
    systems: mapEntries(value.systems, isRecordKey, normalizePublishedSystem),
    publishedAt: timestampOrNull(value.publishedAt),
  };
}

function normalizeInstalledSystem(value) {
  if (!isPlainObject(value)) return null;
  const versionValid = isExportVersion(value.exportVersion);
  const statusValid = INSTALLATION_STATUSES.includes(value.status);
  return {
    // A status or version that cannot be trusted reads as `failed`, which is offered again.
    status: versionValid && statusValid ? value.status : 'failed',
    exportVersion: versionValid ? value.exportVersion : '',
    installedAt: timestampOrNull(value.installedAt),
  };
}

function normalizeInstallationEntry(value) {
  if (!isPlainObject(value)) return null;
  const entities = isPlainObject(value.entities) ? value.entities : {};
  return {
    moduleVersion: isExportVersion(value.moduleVersion) ? value.moduleVersion : '',
    ...(isExportVersion(value.declined) && { declined: value.declined }),
    entities: Object.fromEntries(
      INSTALLED_ENTITY_TYPES.map((type) => [type, stringOnlyIdList(entities[type])])
    ),
    systems: mapEntries(value.systems, isRecordKey, normalizeInstalledSystem),
  };
}

/** The Publication Records, normalized; any non-object reads as none. */
export function normalizePublicationRecords(value) {
  return mapEntries(value, isRecordKey, normalizePublicationEntry);
}

/** The Installation Records, normalized; any non-object reads as none. */
export function normalizeInstallationRecords(value) {
  return mapEntries(value, isRecordKey, normalizeInstallationEntry);
}

/** Read one record setting through `getSetting`, normalized; a failing read answers none. */
function readRecords(getSetting, key, normalize) {
  try {
    return normalize(getSetting(key));
  } catch {
    return normalize(null);
  }
}

/** The Publication Records through `getSetting`, normalized; a failing read answers none. */
export function readPublicationRecords(getSetting) {
  return readRecords(getSetting, PUBLICATIONS_SETTING_KEY, normalizePublicationRecords);
}

/** The Installation Records through `getSetting`, normalized; a failing read answers none. */
export function readInstallationRecords(getSetting) {
  return readRecords(getSetting, INSTALLED_PUBLICATIONS_SETTING_KEY, normalizeInstallationRecords);
}

/** Normalize, then persist through `setSetting`, answering what was written. */
export async function writePublicationRecords(setSetting, value) {
  const records = normalizePublicationRecords(value);
  await setSetting(PUBLICATIONS_SETTING_KEY, records);
  return records;
}

/** Normalize, then persist through `setSetting`, answering what was written. */
export async function writeInstallationRecords(setSetting, value) {
  const records = normalizeInstallationRecords(value);
  await setSetting(INSTALLED_PUBLICATIONS_SETTING_KEY, records);
  return records;
}
