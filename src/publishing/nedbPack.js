/**
 * NeDB pack files: one JSON document per line, ordered by `_id`, with a single trailing newline.
 * Foundry migrates the file into its pack database on the module's first load.
 */
import { compareCodePoints } from '../utils/canonicalJson.js';
import { isPlainObject } from '../utils/scalars.js';

import { ITEM_EMBEDDED_COLLECTIONS, canonicalJson } from './packDocuments.js';

const ID_PATTERN = /^[A-Za-z0-9]{16}$/;

/** The documents ordered by `_id`, the order every pack file and manifest list uses. */
export function sortPackDocuments(documents) {
  return documents.toSorted((a, b) => compareCodePoints(String(a._id), String(b._id)));
}

/**
 * The line separators NeDB's V14 reader splits on beyond `\n`. `JSON.stringify` leaves them raw, and
 * they can only occur inside JSON strings, so each is written as its `\u` escape.
 */
const LINE_BREAK_ESCAPES = Object.freeze([
  ['\u{85}', String.raw`\u0085`],
  ['\u{2028}', String.raw`\u2028`],
  ['\u{2029}', String.raw`\u2029`],
]);

function nedbLine(document) {
  let line = canonicalJson(document);
  for (const [character, escape] of LINE_BREAK_ESCAPES) line = line.replaceAll(character, escape);
  return `${line}\n`;
}

/** The `.db` text of a pack: canonical JSON lines; an empty pack is the empty string. */
export function serializeNedbPack(documents) {
  return sortPackDocuments(documents).map(nedbLine).join('');
}

function illegalKeyPath(node, segments) {
  if (Array.isArray(node)) {
    for (const [index, child] of node.entries()) {
      const found = illegalKeyPath(child, [...segments, index]);
      if (found) return found;
    }
    return null;
  }
  if (!isPlainObject(node)) return null;
  for (const [key, child] of Object.entries(node)) {
    if (key.includes('.') || key.startsWith('$')) return [...segments, key].join('.');
    const found = illegalKeyPath(child, [...segments, key]);
    if (found) return found;
  }
  return null;
}

/**
 * The path of the first key NeDB refuses to store (one containing `.` or starting with `$`), at
 * any depth, or null. Such a document cannot ship in a `.db` file.
 */
export function nedbIllegalKeyPath(document) {
  return illegalKeyPath(document, []);
}

/** The documents a `.db` text holds, one per non-empty line. */
export function parseNedbPack(text) {
  return text
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line));
}

function embeddedIssues(document, issues) {
  for (const collection of ITEM_EMBEDDED_COLLECTIONS) {
    const seen = new Set();
    for (const [index, child] of (document[collection] ?? []).entries()) {
      const path = `${collection}.${index}._id`;
      const id = isPlainObject(child) ? child._id : undefined;
      if (!ID_PATTERN.test(String(id))) {
        issues.push({ code: 'invalidId', documentId: document._id, path, id: id ?? null });
      } else if (seen.has(id)) {
        issues.push({ code: 'duplicateId', documentId: document._id, path, id });
      }
      seen.add(id);
    }
  }
}

/**
 * The `_id` problems of a set of pack documents, each a blocker: `invalidId` for an id not matching
 * 16 base62 characters and `duplicateId` for a repeat, on documents and on embedded documents
 * within one collection. Top-level ids are checked across every document given.
 *
 * @returns {Array<{code: 'invalidId'|'duplicateId', documentId: unknown, path: string, id: unknown}>}
 */
export function validatePackDocuments(documents) {
  const issues = [];
  const seen = new Set();
  for (const document of sortPackDocuments(documents)) {
    const id = document._id;
    if (!ID_PATTERN.test(String(id))) {
      issues.push({ code: 'invalidId', documentId: id ?? null, path: '_id', id: id ?? null });
    } else if (seen.has(id)) {
      issues.push({ code: 'duplicateId', documentId: id, path: '_id', id });
    }
    seen.add(id);
    embeddedIssues(document, issues);
  }
  return issues;
}
