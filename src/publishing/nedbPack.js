/**
 * NeDB pack files: one JSON document per line, ordered by `_id`, with a single trailing newline.
 * Foundry migrates the file into its pack database on the module's first load.
 */
import { isPlainObject } from '../utils/scalars.js';

import { compareStrings } from './codePointOrder.js';
import { ITEM_EMBEDDED_COLLECTIONS } from './packDocuments.js';

const ID_PATTERN = /^[A-Za-z0-9]{16}$/;

/** The documents ordered by `_id`, the order every pack file and manifest list uses. */
export function sortPackDocuments(documents) {
  return documents.toSorted((a, b) => compareStrings(String(a._id), String(b._id)));
}

/** The `.db` text of a pack: an empty pack is the empty string. */
export function serializeNedbPack(documents) {
  return sortPackDocuments(documents)
    .map((document) => `${JSON.stringify(document)}\n`)
    .join('');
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
