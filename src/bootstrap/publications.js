/**
 * Composition of the publication registry and installer over Foundry. The registry is a
 * page-session singleton, so the `ready` rebind keeps what a module registered; the installer is
 * built on first use and shared by the load run and Repair, so its in-flight guard covers both.
 */

import { getSetting, setSetting } from '../config/settings.js';
import { PublicationInstaller } from '../publishing/PublicationInstaller.js';
import { readPromptOptIns } from '../publishing/publicationPrompt.js';
import { createPublicationRegistry, emptyRunSummary } from '../publishing/publicationRegistry.js';
import { prepareForImport, validateImportData } from '../systems/CraftingSystemExporter.js';

import { buildWorldEntityIndex } from './worldEntityIndex.js';

const PROMPT_WIDTH = 520;

export const publicationRegistry = createPublicationRegistry({
  isModuleActive: (moduleId) => game.modules?.get(moduleId)?.active === true,
});

/** `game.fabricate.api.publications`. */
export const publicationsApi = Object.freeze({
  register: (request) => publicationRegistry.register(request),
  settled: publicationRegistry.settled,
});

function localize(key, data = null) {
  if (data) return game.i18n?.format?.(key, data) ?? key;
  return game.i18n?.localize?.(key) ?? key;
}

const isActiveGM = () => {
  const user = game.user;
  return user?.isGM === true && user.id != null && game.users?.activeGM?.id === user.id;
};

async function promptInstall(content) {
  const DialogV2 = foundry.applications?.api?.DialogV2;
  if (typeof DialogV2?.wait !== 'function') return null;
  const answer = await DialogV2.wait({
    window: { title: localize('FABRICATE.Publications.Prompt.Title') },
    position: { width: PROMPT_WIDTH },
    content,
    rejectClose: false,
    buttons: [
      {
        action: 'fabricatePublicationsInstall',
        default: true,
        label: localize('FABRICATE.Publications.Prompt.Install'),
        callback: (_event, button) => ({ optIns: readPromptOptIns(button?.form) }),
      },
      {
        action: 'fabricatePublicationsDecline',
        label: localize('FABRICATE.Publications.Prompt.Decline'),
        callback: () => null,
      },
    ],
  }).catch(() => null);
  return answer && typeof answer === 'object' ? answer : null;
}

/** The progress reporter publication imports run with: silent, so one summary notice stands. */
function quietProgressReporter() {}
quietProgressReporter.dismiss = () => {};

function composeInstaller(fabricate) {
  return new PublicationInstaller({
    registry: publicationRegistry,
    settings: { getSetting, setSetting },
    manifests: {
      fetch: (url, init) => globalThis.fetch(url, init),
      route: (path) => foundry.utils?.getRoute?.(path) ?? `/${path}`,
    },
    packs: {
      get: (collection) => game.packs?.get(collection) ?? null,
      deleteItems: (ids, options) => Item.implementation.deleteDocuments(ids, options),
      createItems: (documents, options) => Item.implementation.createDocuments(documents, options),
    },
    importer: {
      listSystems: () => fabricate.craftingSystemManager?.getSystems?.() ?? [],
      validate: validateImportData,
      prepare: prepareForImport,
      importPack: (packData, options) =>
        fabricate.compendiumImporter.importFromPackData(packData, options),
      worldEntityIndex: () => buildWorldEntityIndex(fabricate),
    },
    modules: {
      version: (moduleId) => game.modules?.get(moduleId)?.version ?? '',
      title: (moduleId) => game.modules?.get(moduleId)?.title ?? '',
    },
    gm: { isActiveGM, isGM: () => game.user?.isGM === true },
    prompt: promptInstall,
    reportProgress: quietProgressReporter,
    notify: (level, message) => ui.notifications?.[level]?.(message),
    log: (message, details) => console.info(message, details),
    localize,
    now: () => Date.now(),
  });
}

/** A package's state for the reference classifier: the running system and world, or a module. */
function packageState(name) {
  if (name === game.system?.id) return { state: 'active', type: 'system' };
  if (name === 'world' || name === game.world?.id) return { state: 'active', type: 'world' };
  const module = game.modules?.get(name);
  if (!module) return { state: 'uninstalled', type: 'module' };
  return { state: module.active ? 'active' : 'inactive', type: 'module' };
}

function installedPackageIds() {
  const modules = typeof game.modules?.keys === 'function' ? [...game.modules.keys()] : [];
  return [...modules, game.system?.id, game.world?.id].filter(Boolean);
}

/**
 * The Foundry reads a publication build makes, for the manager's publish controller. `resolve`
 * keeps core's default `invalid: false`, so an invalid world Item resolves null and blocks as
 * unresolved.
 */
export function publishFoundrySeams() {
  return {
    parseUuid: (uuid) => foundry.utils.parseUuid(uuid),
    resolve: (uuid) => fromUuidSync(uuid, { strict: false }),
    packageState,
    loadItemSource: async (uuid) => (await fromUuid(uuid))?.toObject?.() ?? null,
    environment: () => ({
      gameSystem: { id: game.system?.id ?? '', title: game.system?.title ?? '' },
      coreVersion: game.version ?? '',
      fabricateVersion: game.modules?.get('fabricate')?.version ?? '',
      installedPackageIds: installedPackageIds(),
      worldTitle: game.world?.title ?? '',
    }),
  };
}

let installer = null;

function publicationInstaller(fabricate) {
  installer ??= composeInstaller(fabricate);
  return installer;
}

/** Start the load run without awaiting it; `settled` resolves with its summary and never rejects. */
export function startPublicationInstaller(fabricate) {
  void Promise.resolve()
    .then(() => publicationInstaller(fabricate).run())
    .then(
      (summary) => publicationRegistry.settle(summary),
      (error) => {
        console.error('Fabricate | The publication installer failed', error);
        publicationRegistry.settle(emptyRunSummary());
      }
    );
}

/** Settle `settled` with an empty summary for a client whose `ready` sequence never ran the installer. */
export function settleSkippedPublications() {
  publicationRegistry.settle(emptyRunSummary());
}

/**
 * The Repair menu's action: reconcile and re-offer every registered publication. Asked during the
 * load run, it runs once that run ends; with no publication registered it says so.
 */
export async function runPublicationRepair() {
  if (!isActiveGM()) {
    ui.notifications?.warn?.(localize('FABRICATE.Publications.Repair.NotActiveGM'));
    return null;
  }
  try {
    const summary = await publicationInstaller(game.fabricate).run({ repair: true });
    if (Object.keys(summary.modules).length === 0) {
      ui.notifications?.info?.(localize('FABRICATE.Publications.Repair.Nothing'));
    }
    return summary;
  } catch (error) {
    console.error('Fabricate | Publication repair failed', error);
    return null;
  }
}
