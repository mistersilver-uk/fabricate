/**
 * A `PublicationInstaller` over recording seams: manifests served by URL, packs as in-memory
 * collections, settings as a map, and an importer that adds the system it imports.
 */

import { PublicationInstaller } from '../../src/publishing/PublicationInstaller.js';
import { createPublicationRegistry } from '../../src/publishing/publicationRegistry.js';
import { localized } from '../helpers/localizedCopy.js';

export const HASH_A = 'a'.repeat(64);

/** A pack document with id `id` (16 characters) and publication hash `hash`. */
export function packDocument(id, hash = HASH_A) {
  return { _id: id, name: id, type: 'loot', flags: { fabricate: { publication: { hash } } } };
}

/** One shipped system entry. */
export function shippedSystem(systemId, exportVersion = '1.0.0', name = `${systemId} name`) {
  return {
    systemId,
    exportVersion,
    payload: { fabricateVersion: '9.9.9', system: { id: systemId, name }, recipes: [] },
  };
}

/** A format-1 manifest whose `<moduleId>-items` pack holds one document. */
export function manifestOf(moduleId, systems, items = null) {
  return {
    formatVersion: 1,
    moduleId,
    systems,
    items: items ?? { [`${moduleId}-items`]: [packDocument(`${moduleId}Doc`.padEnd(16, 'x'))] },
  };
}

function fakePack(collection, documents, locked = true) {
  const pack = {
    collection,
    config: { locked },
    documents: new Map(documents.map((document) => [document._id, structuredClone(document)])),
    configureCalls: [],
    getIndex: async () => [...pack.documents.values()].map(({ _id, flags }) => ({ _id, flags })),
    configure: async (config) => {
      pack.configureCalls.push(config);
      pack.config.locked = config.locked;
    },
  };
  return pack;
}

export function successReport(inserted = { components: [], essences: [], tools: [] }) {
  return {
    system: { skipped: false },
    recipes: { errors: [] },
    components: { unresolved: [] },
    worldScope: { inserted },
  };
}

/**
 * The installer and its recordings. `modules` maps a module id to `{ manifest, version, title,
 * response, inPacks }`: `response` overrides the fetch answer, and `inPacks: false` leaves the
 * module's packs out of `game.packs`.
 */
export function createInstallerHarness({
  modules = {},
  records = undefined,
  authored = undefined,
  systems = [],
  prompt = async () => ({ optIns: [] }),
  importPack = null,
  isActiveGM = () => true,
  isGM = () => true,
  setSetting = null,
} = {}) {
  const log = [];
  const settings = new Map([
    ['publications', authored],
    ['installedPublications', records],
  ]);
  const writes = [];
  const packs = new Map();
  const registry = createPublicationRegistry({ isModuleActive: () => true });
  for (const [moduleId, spec] of Object.entries(modules)) {
    registry.register({ moduleId, publication: 'publication.json' });
    if (spec.inPacks === false) continue;
    for (const [pack, documents] of Object.entries(spec.packDocuments ?? spec.manifest.items)) {
      const collection = `${moduleId}.${pack}`;
      packs.set(collection, fakePack(collection, documents, spec.locked ?? true));
    }
  }
  const imports = [];
  const prompts = [];
  const notices = [];
  const worldSystems = systems.map((system) => ({ ...system }));

  const seams = {
    registry,
    settings: {
      getSetting: (key) => settings.get(key),
      setSetting:
        setSetting ??
        (async (key, value) => {
          log.push(`write:${key}`);
          writes.push({ key, value: structuredClone(value) });
          settings.set(key, value);
        }),
    },
    manifests: {
      fetch: async (url, init) => {
        log.push(`fetch:${url}`);
        const moduleId = url.split('/', 3)[2];
        const spec = modules[moduleId];
        if (spec?.response) return spec.response(init);
        return { ok: true, json: async () => structuredClone(spec.manifest) };
      },
      route: (path) => `/${path}`,
    },
    packs: {
      get: (collection) => packs.get(collection) ?? null,
      deleteItems: async (ids, { pack }) => {
        log.push(`delete:${pack}:${ids.length}`);
        for (const id of ids) packs.get(pack).documents.delete(id);
      },
      createItems: async (documents, { pack, keepId }) => {
        log.push(`create:${pack}:${documents.length}:${keepId}`);
        for (const document of documents) packs.get(pack).documents.set(document._id, document);
      },
    },
    importer: {
      listSystems: () => {
        log.push('listSystems');
        return worldSystems;
      },
      validate: (payload) => ({ valid: Boolean(payload?.system) }),
      prepare: (payload, mode, options) => ({ system: payload.system, mode, options }),
      importPack: async (packData, options) => {
        log.push(`import:${packData.system.id}`);
        imports.push({ packData, options: { ...options } });
        const report = importPack ? await importPack(packData, options) : successReport();
        if (
          report?.system?.skipped === false &&
          worldSystems.every((s) => !(s.id === packData.system.id))
        ) {
          worldSystems.push({ id: packData.system.id, name: packData.system.name });
        }
        return report;
      },
      worldEntityIndex: () => ({ components: [], essences: [], tools: [] }),
    },
    modules: {
      version: (moduleId) => modules[moduleId]?.version ?? '1.0.0',
      title: (moduleId) => modules[moduleId]?.title ?? '',
    },
    gm: { isActiveGM, isGM },
    prompt: async (content) => {
      log.push('prompt');
      prompts.push(content);
      return prompt(content);
    },
    reportProgress: () => {},
    notify: (level, message) => {
      notices.push({ level, message });
    },
    localize: (key, data) => localized(key, data),
    now: () => 1_700_000_000_000,
  };

  return {
    installer: new PublicationInstaller(seams),
    seams,
    registry,
    log,
    writes,
    imports,
    prompts,
    notices,
    packs,
    worldSystems,
    record: () => settings.get('installedPublications'),
  };
}
