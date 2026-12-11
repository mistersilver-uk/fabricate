/**
 * The generated module's `module.json`, and the rules its user-entered fields must pass before a
 * publication may be built.
 */
import { compareStrings } from './codePointOrder.js';
import { REGISTER_SCRIPT_PATH } from './registerScript.js';
import { isValidPackageId } from './stableIds.js';

const VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const URL_PATTERN = /^https?:\/\/\S+$/i;
const FABRICATE_ID = 'fabricate';
const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Whether `value` is a strict `MAJOR.MINOR.PATCH` version with no leading zeros. */
export function isStrictVersion(value) {
  return typeof value === 'string' && VERSION_PATTERN.test(value);
}

/** Compare two strict versions numerically by MAJOR, then MINOR, then PATCH: -1, 0 or 1. */
export function compareVersions(left, right) {
  const a = left.split('.').map(Number);
  const b = right.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

/** The strict version one patch above `version`. */
export function bumpPatch(version) {
  const [major, minor, patch] = version.split('.').map(Number);
  return `${major}.${minor}.${patch + 1}`;
}

/** The author names of one comma-separated field, trimmed; an empty field gives none. */
export function parseAuthors(field) {
  if (Array.isArray(field)) return field.map((name) => String(name ?? '').trim());
  const text = String(field ?? '').trim();
  return text === '' ? [] : text.split(',').map((name) => name.trim());
}

function escapeManifestHtml(text) {
  return String(text ?? '').replaceAll(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
}

function idClashes(id, { gameSystemId, installedPackageIds = [], publishedModuleIds = [] }) {
  const lower = id.toLowerCase();
  if (lower === FABRICATE_ID || lower === String(gameSystemId ?? '').toLowerCase()) return true;
  if (publishedModuleIds.includes(id)) return false;
  return installedPackageIds.some((taken) => String(taken).toLowerCase() === lower);
}

/**
 * The field errors of the module fields, each `{ field, code }`, in field order. Codes:
 * `id`: `invalidId`, `reservedId` (fabricate, the game system, or an installed package that is not
 * an earlier publication in `publishedModuleIds`); `title`: `blank`; `version`: `invalidVersion`;
 * `authors`: `blankAuthor`; `url`: `invalidUrl`. Ids compare case-insensitively.
 *
 * @param {{id: string, title: string, version: string, authors: string|string[], url?: string}} module
 * @param {{gameSystemId: string, installedPackageIds?: string[], publishedModuleIds?: string[]}} context
 * @returns {Array<{field: string, code: string}>}
 */
export function validateModuleFields(module, context) {
  const errors = [];
  const id = module?.id;
  if (!isValidPackageId(id)) errors.push({ field: 'id', code: 'invalidId' });
  else if (idClashes(id, context)) errors.push({ field: 'id', code: 'reservedId' });
  if (String(module?.title ?? '').trim() === '') errors.push({ field: 'title', code: 'blank' });
  if (!isStrictVersion(module?.version)) errors.push({ field: 'version', code: 'invalidVersion' });
  if (parseAuthors(module?.authors).includes('')) {
    errors.push({ field: 'authors', code: 'blankAuthor' });
  }
  const url = String(module?.url ?? '').trim();
  if (url !== '' && !URL_PATTERN.test(url)) errors.push({ field: 'url', code: 'invalidUrl' });
  return errors;
}

function requiresOf(externalPackages, moduleId, fabricateVersion) {
  const modules = new Set(
    externalPackages
      .filter(({ id, type }) => type === 'module' && id !== moduleId && id !== FABRICATE_ID)
      .map(({ id }) => id)
  );
  return [
    { id: FABRICATE_ID, type: 'module', compatibility: { minimum: fabricateVersion } },
    ...[...modules].map((id) => ({ id, type: 'module' })),
  ].sort((a, b) => compareStrings(a.id, b.id));
}

/**
 * The `module.json` object. `packs` is `[{ name, label }]`, emitted in name order; each pack is an
 * Item pack of the running game system with no `ownership`. `externalPackages` are the owners of
 * external references (`{ id, type }`): only modules are required, the module itself never.
 *
 * @param {object} input
 * @param {{id: string, title: string, description?: string, version: string, authors: string|string[], url?: string}} input.module
 * @param {Array<{name: string, label: string}>} input.packs
 * @param {{id: string}} input.gameSystem
 * @param {string} input.coreVersion the running core version, such as `14.365`
 * @param {string} input.fabricateVersion the running Fabricate version
 * @param {Array<{id: string, type: string}>} [input.externalPackages]
 * @returns {object}
 */
export function buildModuleManifest({
  module,
  packs,
  gameSystem,
  coreVersion,
  fabricateVersion,
  externalPackages = [],
}) {
  const url = String(module.url ?? '').trim();
  return {
    id: module.id,
    title: String(module.title).trim(),
    description: escapeManifestHtml(module.description),
    version: module.version,
    authors: parseAuthors(module.authors).map((name) => ({ name })),
    ...(!(url === '') && { url }),
    compatibility: { minimum: String(coreVersion).split('.', 1)[0], verified: String(coreVersion) },
    esmodules: [REGISTER_SCRIPT_PATH],
    packs: packs
      .toSorted((a, b) => compareStrings(a.name, b.name))
      .map(({ name, label }) => ({
        name,
        label,
        path: `packs/${name}`,
        type: 'Item',
        system: gameSystem.id,
      })),
    relationships: {
      systems: [{ id: gameSystem.id, type: 'system' }],
      requires: requiresOf(externalPackages, module.id, fabricateVersion),
    },
  };
}
