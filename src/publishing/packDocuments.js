/**
 * Turns a source Item's `toObject()` data into a pack document that carries no source-world state,
 * and hashes it so pack reconciliation can compare a pack against the bundled documents.
 */
import { compareCodePoints } from '../utils/canonicalJson.js';
import { arrayOrEmpty, isPlainObject } from '../utils/scalars.js';

import { sha256Hex } from './sha256.js';
import { base62Id } from './stableIds.js';

/** The embedded collections of an Item document. */
export const ITEM_EMBEDDED_COLLECTIONS = Object.freeze(['effects']);

/** The document type of each embedded collection, as it appears in an embedded UUID. */
const EMBEDDED_DOCUMENT_TYPES = Object.freeze({ effects: 'ActiveEffect' });

const ID_PATTERN = /^[A-Za-z0-9]{16}$/;
const ASSET_KEYS = new Set(['img', 'src']);
const WEB_URL = /^https?:\/\//i;

/** JSON with every object's keys in code-point order, so equal data always gives equal text. */
export function canonicalJson(value) {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (!isPlainObject(value)) return value;
  const keys = Object.keys(value).sort(compareCodePoints);
  return Object.fromEntries(keys.map((key) => [key, sortKeys(value[key])]));
}

/** `_stats` reduced to the two fields the target game system migrates by. */
function reduceStats(stats) {
  const source = isPlainObject(stats) ? stats : {};
  return { systemId: source.systemId ?? null, systemVersion: source.systemVersion ?? null };
}

/** A deterministic valid id for an embedded document whose own id is not one. */
function replacementId(parentId, collection, index, oldId) {
  return base62Id(`${parentId}\u{0}${collection}:${index}:${String(oldId)}`);
}

/** Give each embedded document with an invalid `_id` a stable valid one, in place. */
function replaceInvalidEmbeddedIds(document, parentId) {
  const replaced = [];
  for (const collection of ITEM_EMBEDDED_COLLECTIONS) {
    for (const [index, child] of arrayOrEmpty(document[collection]).entries()) {
      if (!isPlainObject(child) || ID_PATTERN.test(String(child._id))) continue;
      const to = replacementId(parentId, collection, index, child._id);
      replaced.push({ collection, from: child._id ?? null, to });
      child._id = to;
    }
  }
  return replaced;
}

const escapeRegExp = (text) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

function mapStrings(node, map) {
  if (typeof node === 'string') return map(node);
  if (Array.isArray(node)) return node.map((child) => mapStrings(child, map));
  if (!isPlainObject(node)) return node;
  return Object.fromEntries(
    Object.entries(node).map(([key, child]) => [key, mapStrings(child, map)])
  );
}

/** Point self links at a replaced embedded document (`<self>.ActiveEffect.<old>`) to its new id. */
function remapSelfSuffixes(document, selfUuids, replaced) {
  const rules = [];
  for (const { collection, from, to } of replaced) {
    if (typeof from !== 'string' || from === '') continue;
    for (const self of selfUuids) {
      const link = `${self}.${EMBEDDED_DOCUMENT_TYPES[collection]}.${from}`;
      rules.push([
        new RegExp(`${escapeRegExp(link)}(?![A-Za-z0-9])`, 'g'),
        link.slice(0, -from.length) + to,
      ]);
    }
  }
  if (rules.length === 0) return document;
  return mapStrings(document, (text) =>
    rules.reduce((next, [pattern, replacement]) => next.replaceAll(pattern, replacement), text)
  );
}

function reduceEmbeddedStats(document) {
  for (const collection of ITEM_EMBEDDED_COLLECTIONS) {
    if (!Array.isArray(document[collection])) continue;
    document[collection] = document[collection].map((child) =>
      isPlainObject(child) ? { ...child, _stats: reduceStats(child._stats) } : child
    );
  }
}

function filterRoles(flags, selectedSystemIds) {
  const fabricate = flags?.fabricate;
  if (!isPlainObject(fabricate)) return;
  delete fabricate.publication;
  if (!isPlainObject(fabricate.roles)) return;
  const kept = Object.entries(fabricate.roles).filter(([systemId]) =>
    selectedSystemIds.has(systemId)
  );
  fabricate.roles = Object.fromEntries(kept);
}

/** `document` without its own and its embedded documents' `_stats`. */
function withoutStats(document) {
  const { _stats: _ignored, ...rest } = document;
  for (const collection of ITEM_EMBEDDED_COLLECTIONS) {
    if (!Array.isArray(rest[collection])) continue;
    rest[collection] = rest[collection].map((child) => {
      if (!isPlainObject(child)) return child;
      const { _stats: _childStats, ...childRest } = child;
      return childRest;
    });
  }
  return rest;
}

/**
 * The SHA-256 hex of the document's canonical JSON, excluding `_stats` on it and its embedded
 * documents, so a `_stats`-only change keeps the hash.
 */
export function packDocumentHash(document) {
  return sha256Hex(canonicalJson(withoutStats(document)));
}

/**
 * Build one pack document. Invalid embedded ids are replaced first, with self links to them
 * remapped, so the rewrite and the hash see the shipped ids. `rewrite` is a rewriter from
 * `createReferenceRewriter` configured with the provenance and HTML paths; it walks the whole
 * source before `_stats` is reduced. The `flags.fabricate.publication.hash` flag is computed last.
 *
 * @param {object} source the Item's `toObject()` data
 * @param {{ id: string, selectedSystemIds: Iterable<string>, rewrite: Function, selfUuids?: Iterable<string> }} options
 * @returns {{ document: object, rewrite: object, replacedEmbeddedIds: object[] }}
 */
export function buildPackDocument(source, { id, selectedSystemIds, rewrite, selfUuids = [] }) {
  const clone = structuredClone(source);
  const replacedEmbeddedIds = replaceInvalidEmbeddedIds(clone, id);
  const result = rewrite(remapSelfSuffixes(clone, [...selfUuids], replacedEmbeddedIds));
  const document = result.value;
  document._id = id;
  document._stats = reduceStats(document._stats);
  document.ownership = { default: 0 };
  document.folder = null;
  filterRoles(document.flags, new Set(selectedSystemIds));
  reduceEmbeddedStats(document);
  const hash = packDocumentHash(document);
  document.flags = isPlainObject(document.flags) ? document.flags : {};
  const fabricate = isPlainObject(document.flags.fabricate) ? document.flags.fabricate : {};
  document.flags.fabricate = { ...fabricate, publication: { hash } };
  return { document, rewrite: result, replacedEmbeddedIds };
}

function collectAssets(node, segments, found) {
  if (Array.isArray(node)) {
    for (const [index, child] of node.entries()) collectAssets(child, [...segments, index], found);
    return;
  }
  if (!isPlainObject(node)) return;
  for (const [key, child] of Object.entries(node)) {
    if (typeof child === 'string' && ASSET_KEYS.has(key)) {
      found.push({ path: [...segments, key].join('.'), value: child });
    } else {
      collectAssets(child, [...segments, key], found);
    }
  }
}

/**
 * An `assetPath` warning for every `img` or `src` value outside `icons/`, `systems/<game system>/`
 * and the `modules/<id>/` folder of a declared requirement. Empty values, `data:` URIs and absolute
 * `http://` and `https://` addresses pass; any other scheme, including a protocol-relative `//`, warns.
 *
 * @returns {Array<{code: 'assetPath', path: string, value: string}>}
 */
export function assetPathWarnings(document, { gameSystemId, requiredModuleIds = [] }) {
  const allowed = [
    'icons/',
    `systems/${gameSystemId}/`,
    ...[...requiredModuleIds].map((moduleId) => `modules/${moduleId}/`),
  ];
  const found = [];
  collectAssets(document, [], found);
  return found
    .filter(({ value }) => value !== '' && !value.startsWith('data:') && !WEB_URL.test(value))
    .filter(({ value }) => allowed.every((prefix) => !value.startsWith(prefix)))
    .map(({ path, value }) => ({ code: 'assetPath', path, value }));
}
