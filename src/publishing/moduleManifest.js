/**
 * The generated module's `module.json`, and the rules its user-entered fields must pass before a
 * publication may be built.
 */
import { compareCodePoints } from '../utils/canonicalJson.js';
import { isExportVersion } from '../utils/exportVersion.js';
import { escapeHtml } from '../utils/html.js';

import { REGISTER_SCRIPT_PATH } from './registerScript.js';
import { isValidPackageId } from './stableIds.js';

const FABRICATE_ID = 'fabricate';

/**
 * The compendium folder every publication's packs are declared in. Foundry merges package pack
 * folders by name, so the name is fixed and unlocalized: one folder holds every publication's packs.
 */
export const PUBLICATION_PACK_FOLDER = 'Fabricate Crafting Components';
// Package ids Foundry gives a meaning of its own: the world scope and core's own documents.
const RESERVED_IDS = new Set([FABRICATE_ID, 'world', 'core']);

/** The author names of one comma-separated field, trimmed; an empty field gives none. */
export function parseAuthors(field) {
  if (Array.isArray(field)) return field.map((name) => String(name ?? '').trim());
  const names = String(field ?? '').trim();
  return names === '' ? [] : names.split(',').map((name) => name.trim());
}

function idClashes(id, { gameSystemId, installedPackageIds = [], publishedModuleIds = [] }) {
  const lower = id.toLowerCase();
  if (RESERVED_IDS.has(lower) || lower === String(gameSystemId ?? '').toLowerCase()) return true;
  if (publishedModuleIds.includes(id)) return false;
  return installedPackageIds.some((taken) => String(taken).toLowerCase() === lower);
}

/**
 * The field errors of the module fields, each `{ field, code }`, in field order. Codes:
 * `id`: `invalidId`, `reservedId` (fabricate, world, core, the game system, or an installed package
 * that is not an earlier publication in `publishedModuleIds`); `title`: `blank`; `version`: `invalidVersion`;
 * `authors`: `blankAuthor`; `url`: `invalidUrl` (non-empty and not an absolute `http://` or `https://` address with a host and no whitespace). Ids compare case-insensitively.
 *
 * @param {{id: string, title: string, version: string, authors: string|string[], url?: string}} module
 * @param {{gameSystemId: string, installedPackageIds?: string[], publishedModuleIds?: string[]}} context
 */
export function validateModuleFields(module, context) {
  const errors = [];
  const id = module?.id;
  if (!isValidPackageId(id)) errors.push({ field: 'id', code: 'invalidId' });
  else if (idClashes(id, context)) errors.push({ field: 'id', code: 'reservedId' });
  if (String(module?.title ?? '').trim() === '') errors.push({ field: 'title', code: 'blank' });
  if (!isExportVersion(module?.version)) errors.push({ field: 'version', code: 'invalidVersion' });
  if (parseAuthors(module?.authors).includes('')) {
    errors.push({ field: 'authors', code: 'blankAuthor' });
  }
  const url = String(module?.url ?? '').trim();
  if (url !== '' && !isWebAddress(url)) errors.push({ field: 'url', code: 'invalidUrl' });
  return errors;
}

const WEB_ADDRESS = /^https?:\/\/\S+$/i;

/** Whether `value` is an absolute `http:` or `https:` URL, written out in full, naming a host. */
function isWebAddress(value) {
  if (!WEB_ADDRESS.test(value)) return false;
  try {
    const { protocol, hostname } = new URL(value);
    return (protocol === 'http:' || protocol === 'https:') && hostname !== '';
  } catch {
    return false;
  }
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
  ].sort((a, b) => compareCodePoints(a.id, b.id));
}

/**
 * The `module.json` object. `packs` is `[{ name, label }]`, emitted in name order; each pack is an
 * Item pack of the running game system with no `ownership`, and `packFolders` places every pack in
 * the {@link PUBLICATION_PACK_FOLDER} folder. `externalPackages` are the owners of
 * external references (`{ id, type }`): only modules are required, the module itself never.
 *
 * @param {object} input
 * @param {{id: string, title: string, description?: string, version: string, authors: string|string[], url?: string}} input.module
 * @param {Array<{name: string, label: string}>} input.packs
 * @param {{id: string}} input.gameSystem
 * @param {string} input.coreVersion the running core version, such as `14.365`
 * @param {string} input.fabricateVersion the running Fabricate version
 * @param {Array<{id: string, type: string}>} [input.externalPackages]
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
  const sortedPacks = packs.toSorted((a, b) => compareCodePoints(a.name, b.name));
  return {
    id: module.id,
    title: String(module.title).trim(),
    description: escapeHtml(module.description),
    version: module.version,
    authors: parseAuthors(module.authors).map((name) => ({ name })),
    ...(!(url === '') && { url }),
    compatibility: { minimum: String(coreVersion).split('.', 1)[0], verified: String(coreVersion) },
    esmodules: [REGISTER_SCRIPT_PATH],
    packs: sortedPacks.map(({ name, label }) => ({
      name,
      label,
      path: `packs/${name}`,
      type: 'Item',
      system: gameSystem.id,
    })),
    packFolders: [
      { name: PUBLICATION_PACK_FOLDER, sorting: 'a', packs: sortedPacks.map(({ name }) => name) },
    ],
    relationships: {
      systems: [{ id: gameSystem.id, type: 'system' }],
      requires: requiresOf(externalPackages, module.id, fabricateVersion),
    },
  };
}
