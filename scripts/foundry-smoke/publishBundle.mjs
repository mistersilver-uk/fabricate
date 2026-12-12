/**
 * The host side of the publish-module smoke: reading a downloaded module ZIP, the pack id sets it
 * bundles, and the projection of an export envelope that the installed world is compared with.
 */

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { parseNedbPack } from '../../src/publishing/nedbPack.js';
import { compareCodePoints } from '../../src/utils/canonicalJson.js';
import { readEntries } from '../lib/zipRead.js';

/** Every member of a ZIP held in memory, `path -> Buffer`. */
export function unzipBytes(bytes) {
  const scratch = mkdtempSync(join(tmpdir(), 'fabricate-smoke-zip-'));
  try {
    const archive = join(scratch, 'module.zip');
    writeFileSync(archive, bytes);
    return readEntries(archive, () => true);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const sortedIds = (documents) =>
  documents.map((document) => document._id).toSorted(compareCodePoints);

/**
 * A module ZIP read: its `moduleId` (the folder), `publication` manifest, each `.db` pack's
 * documents under `packs`, and each pack's sorted `_id`s under `packIds`.
 */
export function readBundle(bytes) {
  const members = unzipBytes(bytes);
  const [moduleId] = [...members.keys()][0].split('/');
  const text = (path) => members.get(`${moduleId}/${path}`).toString('utf8');
  const packs = {};
  for (const path of members.keys()) {
    const match = new RegExp(String.raw`^${moduleId}/packs/(.+)\.db$`).exec(path);
    if (match) packs[match[1]] = parseNedbPack(members.get(path).toString('utf8'));
  }
  return {
    moduleId,
    members,
    publication: JSON.parse(text('publication.json')),
    moduleManifest: JSON.parse(text('module.json')),
    packs,
    packIds: Object.fromEntries(
      Object.entries(packs).map(([name, docs]) => [name, sortedIds(docs)])
    ),
  };
}

/** The published payload of one system, by id. */
export function payloadOf(bundle, systemId) {
  const shipped = bundle.publication.systems.find((entry) => entry.systemId === systemId);
  if (!shipped) throw new Error(`the bundle ships no system ${systemId}`);
  return shipped.payload;
}

const byId = (left, right) => compareCodePoints(left.id, right.id);

/**
 * What an installed world must reproduce of a system's export envelope: the system's name and
 * components with their source links, the recipe names, the world-scope roster and membership
 * the system holds, and every realm with its scene mappings, which are kept verbatim.
 */
export function projectEnvelope(envelope) {
  const scope = envelope.componentScope ?? { entities: [], membership: [] };
  return {
    name: envelope.system.name,
    components: envelope.system.components
      .map(({ id, name, originItemUuid, registeredItemUuid, aliasItemUuids }) => ({
        id,
        name,
        originItemUuid,
        registeredItemUuid,
        aliasItemUuids: [...(aliasItemUuids ?? [])].toSorted(compareCodePoints),
      }))
      .toSorted(byId),
    recipes: envelope.recipes.map((recipe) => recipe.name).toSorted(compareCodePoints),
    entityIds: scope.entities.map((entity) => entity.id).toSorted(compareCodePoints),
    memberships: scope.membership
      .map(({ entityId, systemId }) => `${entityId}@${systemId}`)
      .toSorted(compareCodePoints),
    realms: envelope.travelConfig.realms
      .map(({ id, name, sceneMappings }) => ({ id, name, sceneMappings }))
      .toSorted(byId),
  };
}

/** The ids in `actual` against `expected`, per pack, as `{ missing, stray }` lists; empty when equal. */
export function packIdDifferences(actual, expected) {
  const differences = {};
  for (const name of new Set([...Object.keys(actual), ...Object.keys(expected)])) {
    const have = new Set(actual[name]);
    const want = new Set(expected[name]);
    const missing = [...want].filter((id) => !have.has(id));
    const stray = [...have].filter((id) => !want.has(id));
    if (missing.length > 0 || stray.length > 0) differences[name] = { missing, stray };
  }
  return differences;
}
