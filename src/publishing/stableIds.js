/**
 * Stable pack-document ids and pack names for a publication. A document's `_id` depends only on the
 * module id, the document kind and the entity key, so a re-publish emits the same ids.
 */
import { compareCodePoints } from '../utils/canonicalJson.js';

import { sha256Bytes } from './sha256.js';

export const DOCUMENT_KINDS = Object.freeze(['component', 'tool', 'essence', 'recipeItem', 'item']);

/** The pack that holds a document referenced by two or more selected systems. */
export const SHARED_PACK_NAME = 'shared-items';

const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const ID_LENGTH = 16;
const PACKAGE_ID_PATTERN = /^[A-Za-z0-9\-_]+$/;
const RESERVED_NAME_PATTERN = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;

/**
 * The 16-character base62 `_id` for one packaged document.
 * Hashes the UTF-8 string `${moduleId}\u0000${kind}:${id}`, reads the digest as a big-endian
 * unsigned integer N, then emits `ALPHABET[N % 62]` and sets `N = N / 62` sixteen times, with
 * `ALPHABET` being `0-9A-Za-z` and characters emitted in extraction order.
 * `id` is an entity id for `component`, `tool` and `essence`, a recipe item id for `recipeItem` and
 * the Item's own UUID for `item`.
 *
 * @param {string} moduleId
 * @param {'component'|'tool'|'essence'|'recipeItem'|'item'} kind
 * @param {string} id
 * @returns {string}
 */
export function stableDocumentId(moduleId, kind, id) {
  if (!DOCUMENT_KINDS.includes(kind)) throw new Error(`Unknown document kind: ${String(kind)}`);
  if (!isValidPackageId(moduleId)) throw new Error('A valid module id is required');
  if (typeof id !== 'string' || id === '') throw new Error('A document key is required');
  return base62Id(`${moduleId}\u{0}${typedKey(kind, id)}`);
}

/**
 * The 16-character base62 reduction of the SHA-256 of `input` (UTF-8): the digest read as a
 * big-endian unsigned integer, emitting `ALPHABET[N % 62]` then `N = N / 62` sixteen times.
 */
export function base62Id(input) {
  let remaining = 0n;
  for (const byte of sha256Bytes(input)) remaining = (remaining << 8n) | BigInt(byte);
  let out = '';
  for (let i = 0; i < ID_LENGTH; i++) {
    out += BASE62[Number(remaining % 62n)];
    remaining /= 62n;
  }
  return out;
}

/** The typed key (`kind:id`) a Publication Record files a document's emitted UUIDs under. */
export function typedKey(kind, id) {
  return `${kind}:${id}`;
}

/**
 * Whether `id` is a valid package or pack name: Foundry's `validateId` pattern and not an
 * OS-reserved device name.
 */
export function isValidPackageId(id) {
  return typeof id === 'string' && PACKAGE_ID_PATTERN.test(id) && !RESERVED_NAME_PATTERN.test(id);
}

/** Lowercase the id, map each run of characters outside `[a-z0-9]` to `-` and trim `-`. */
export function slugifySystemId(systemId) {
  return String(systemId ?? '')
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '');
}

/**
 * The pack name for a system id: `slug(id) + "-items"`. Never derives from the system's name.
 * A non-empty slug always yields a name that passes {@link isValidPackageId}, so no invalid-name
 * blocker exists.
 */
export function packNameForSystem(systemId) {
  return `${slugifySystemId(systemId)}-items`;
}

function collectNameBlockers(slugs) {
  const blockers = [];
  const bySlugName = new Map();
  for (const { systemId, slug, packName } of slugs) {
    if (slug === '') blockers.push({ code: 'emptySlug', systemIds: [systemId] });
    else if (slug === 'shared') blockers.push({ code: 'sharedSlug', systemIds: [systemId] });
    if (slug !== '') bySlugName.set(packName, [...(bySlugName.get(packName) ?? []), systemId]);
  }
  for (const [packName, systemIds] of bySlugName) {
    if (systemIds.length > 1) blockers.push({ code: 'packNameCollision', systemIds, packName });
  }
  return blockers;
}

/**
 * Plan the pack name of every selected system and report the blockers.
 * Blocker codes are `emptySlug`, `sharedSlug` and `packNameCollision`; each
 * carries the offending `systemIds`, sorted. The result is independent of input order.
 *
 * @param {ReadonlyArray<string>} systemIds
 * @returns {{packNames: Object<string, string>, blockers: Array<{code: string, systemIds: string[], packName?: string}>}}
 */
export function planPackNames(systemIds) {
  const sorted = [...new Set(systemIds)].sort(compareCodePoints);
  const slugs = sorted.map((systemId) => {
    const slug = slugifySystemId(systemId);
    return { systemId, slug, packName: `${slug}-items` };
  });
  const packNames = Object.fromEntries(slugs.map(({ systemId, packName }) => [systemId, packName]));
  const blockers = collectNameBlockers(slugs).sort(
    (a, b) =>
      compareCodePoints(a.code, b.code) ||
      compareCodePoints(a.systemIds.join('\u{0}'), b.systemIds.join('\u{0}'))
  );
  return { packNames, blockers };
}
