/**
 * An in-memory source world for the publication tests: Foundry-shaped `parseUuid`, a resolver over
 * a map of Item `toObject()` data, and package states. A helper, never a `*.test.js`.
 */
import { createReferenceClassifier } from '../../src/publishing/referenceRewriter.js';

const DOCUMENT_TYPES = new Set(['Item', 'Actor', 'Macro', 'Scene', 'JournalEntry']);

function parseUuid(uuid) {
  const parts = uuid.split('.');
  const rest = parts[0] === 'Compendium' ? parts.slice(3) : parts;
  if (parts[0] === 'Compendium' && parts.length < 4) return { uuid };
  if (!DOCUMENT_TYPES.has(rest[0]) || !rest[1]) return { uuid };
  const [documentType, documentId, ...embedded] = rest;
  return embedded.length % 2 === 0 ? { uuid, documentType, documentId, embedded } : null;
}

export const DEFAULT_PACKAGES = Object.freeze({
  dnd5e: { state: 'active', type: 'system' },
  addon: { state: 'active', type: 'module' },
  sleepy: { state: 'inactive', type: 'module' },
});

/** A source Item's `toObject()` data, with the volatile `_stats` a world Item carries. */
export function sourceItem(id, name, extra = {}) {
  return {
    _id: id,
    name,
    type: 'loot',
    img: 'icons/svg/item-bag.svg',
    system: { description: { value: '' } },
    effects: [],
    folder: 'FolderAAAAAAAAAA',
    sort: 100,
    ownership: { default: 0, someUser0000000: 3 },
    flags: {},
    _stats: {
      systemId: 'dnd5e',
      systemVersion: '5.1.0',
      coreVersion: '14.365',
      createdTime: 1,
      modifiedTime: 2,
      lastModifiedBy: 'someUser0000000',
      compendiumSource: null,
      duplicateSource: null,
    },
    ...extra,
  };
}

/**
 * The seams for a world holding `items` (canonical Item UUID to `toObject()` data). A source listed
 * in `unloadable` resolves for classification but loads as null, as an invalid world Item does.
 */
export function createSeams({ items = {}, packages = DEFAULT_PACKAGES, unloadable = [] } = {}) {
  const resolve = (uuid) => (uuid in items ? { uuid } : null);
  const classifierSeams = {
    parseUuid,
    resolve,
    packageState: (name) => packages[name] ?? { state: 'uninstalled', type: 'module' },
  };
  const skip = new Set(unloadable);
  return {
    classifierSeams,
    classify: createReferenceClassifier(classifierSeams),
    loadItemSource: async (uuid) =>
      uuid in items && !skip.has(uuid) ? structuredClone(items[uuid]) : null,
  };
}
