/**
 * The stored identity of a companion's Extension Interactable (`data-models/spec.md`
 * § fabricate.interactable Region Behaviour, requirement 8). Pure, and free of Foundry globals.
 */

import { trimStringOrNull } from '../../utils/scalars.js';

export const EXTENSION_INTERACTABLE_TYPE = 'extension';
// Fixed sentinels: they keep the required identity fields valid and carry no id, and
// `parseInteractableSourceUuid` returns null for the uuid.
export const EXTENSION_SOURCE_UUID = 'Fabricate.extension';
export const EXTENSION_SYSTEM_ID = 'extension';
export const EXTENSION_ID_KEYS = Object.freeze(['providerId', 'kind', 'entryId']);

// The library fields an Extension Interactable always holds empty.
export const EXTENSION_EMPTY_LIBRARY_FIELDS = Object.freeze({
  toolId: null,
  taskId: null,
  environmentId: null,
  taskNodeLink: 'linked',
  node: null,
});

/** The `extension` SchemaField, built off an injected `foundry.data.fields` namespace. */
export function buildExtensionSchemaField({ StringField, SchemaField }) {
  const idField = () =>
    new StringField({ required: false, blank: true, nullable: true, initial: null });
  return new SchemaField(Object.fromEntries(EXTENSION_ID_KEYS.map((key) => [key, idField()])));
}

/** `{ providerId, kind, entryId }`, each trimmed or null. */
export function readExtensionIds(extension) {
  const source = extension && typeof extension === 'object' ? extension : {};
  return Object.fromEntries(EXTENSION_ID_KEYS.map((key) => [key, trimStringOrNull(source[key])]));
}

export function hasEveryExtensionId(ids) {
  return EXTENSION_ID_KEYS.every((key) => ids?.[key] !== null && ids?.[key] !== undefined);
}
