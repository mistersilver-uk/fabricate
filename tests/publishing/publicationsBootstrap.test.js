/**
 * The Foundry composition of the publication installer over a stub `game`: the active-GM check,
 * the prompt's `DialogV2` options, the silent progress reporter, `keepId` pack writes, the Repair
 * action's notices, and the settings menu reaching it. Each case loads a fresh module instance,
 * since the registry and installer are page-session singletons.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FABRICATE_EXPORT_SCHEMA_VERSION } from '../../src/systems/authoringExport.js';
import { escapeHtml } from '../../src/utils/html.js';
import { localized } from '../helpers/localizedCopy.js';

import { manifestOf, successReport } from './publicationInstallerHarness.js';

const GLOBALS = ['game', 'ui', 'foundry', 'Item', 'fetch'];
let loads = 0;

function payload() {
  const scope = { entities: [], defaults: [], membership: [] };
  return {
    schemaVersion: FABRICATE_EXPORT_SCHEMA_VERSION,
    fabricateVersion: '9.9.9',
    runtimeStateIncluded: false,
    system: { id: 'sys-a', name: 'System A', components: [], essenceDefinitions: [], tools: [] },
    recipes: [],
    gatheringEnvironments: [],
    gatheringConfig: { system: {}, shared: {} },
    componentScope: scope,
    essenceScope: scope,
    toolScope: scope,
  };
}

/**
 * Install a stub Foundry with two GMs, `activeGM` the designated one, and one enabled `moda`
 * publication whose pack starts empty; `answer(options)` plays the dialog. Returns the recordings.
 */
function installStubFoundry({ activeGM = 'gm1', answer = () => null } = {}) {
  const recorded = { dialogs: [], creates: [], imports: [], notices: [], fetches: [], menus: [] };
  const settings = new Map();
  const manifest = manifestOf('moda', [
    { systemId: 'sys-a', exportVersion: '1.0.0', payload: payload() },
  ]);
  const pack = {
    collection: 'moda.moda-items',
    config: {},
    getIndex: async () => [],
    configure: async () => {},
  };
  const notify = (level) => (message) => {
    recorded.notices.push({ level, message });
  };
  Object.assign(globalThis, {
    game: {
      user: { id: 'gm1', isGM: true },
      users: { activeGM: { id: activeGM } },
      modules: new Map([['moda', { active: true, version: '1.0.0', title: 'Module A' }]]),
      packs: new Map([[pack.collection, pack]]),
      settings: {
        get: (_namespace, key) => settings.get(key),
        set: async (_namespace, key, value) => settings.set(key, value),
        registerMenu: (...args) => {
          recorded.menus.push(args);
        },
        register: () => {},
      },
      i18n: { localize: (key) => localized(key), format: (key, data) => localized(key, data) },
      fabricate: {
        craftingSystemManager: { getSystems: () => [] },
        compendiumImporter: {
          importFromPackData: async (_packData, options) => {
            recorded.imports.push(options);
            return successReport();
          },
        },
      },
    },
    ui: { notifications: { info: notify('info'), warn: notify('warn') } },
    foundry: {
      utils: { getRoute: (path) => `/${path}`, randomID: () => 'r'.repeat(16) },
      applications: {
        api: {
          ApplicationV2: class {},
          DialogV2: {
            wait: async (options) => {
              recorded.dialogs.push(options);
              return answer(options);
            },
          },
        },
      },
    },
    Item: {
      implementation: {
        createDocuments: async (documents, options) => {
          recorded.creates.push(options);
          return documents;
        },
        deleteDocuments: async () => [],
      },
    },
    fetch: async (url) => {
      recorded.fetches.push(url);
      return { ok: true, json: async () => structuredClone(manifest) };
    },
  });
  return recorded;
}

/** Run `scenario` over a fresh `publications.js` against the stub, restoring every global. */
async function withPublications(stub, scenario) {
  const original = Object.fromEntries(GLOBALS.map((name) => [name, globalThis[name]]));
  const recorded = installStubFoundry(stub);
  try {
    loads += 1;
    const publications = await import(`../../src/bootstrap/publications.js?case=${loads}`);
    publications.publicationsApi.register({ moduleId: 'moda', publication: 'publication.json' });
    await scenario(publications, recorded);
  } finally {
    Object.assign(globalThis, original);
  }
}

const install = (options) => options.buttons[0].callback(null, { form: null });

test('a GM who is not the designated active GM reads nothing and settles empty', async () => {
  await withPublications({ activeGM: 'gm2' }, async (publications, recorded) => {
    publications.startPublicationInstaller(globalThis.game.fabricate);
    const summary = await publications.publicationsApi.settled;
    assert.deepEqual(summary, { modules: {}, packWrites: 0, recordWrites: 0 });
    assert.deepEqual(recorded.fetches, []);
    assert.deepEqual(recorded.dialogs, []);
  });
});

test('the active GM reconciles with keepId and prompts a closable dialog', async () => {
  await withPublications({ answer: install }, async (publications, recorded) => {
    publications.startPublicationInstaller(globalThis.game.fabricate);
    const summary = await publications.publicationsApi.settled;
    assert.deepEqual(recorded.fetches, ['/modules/moda/publication.json']);
    assert.deepEqual(recorded.creates, [{ pack: 'moda.moda-items', keepId: true }]);
    const [dialog] = recorded.dialogs;
    assert.equal(dialog.rejectClose, false);
    assert.ok(dialog.content.includes('data-fabricate-publication-prompt'));
    const [options] = recorded.imports;
    assert.equal(typeof options.reportProgress, 'function');
    assert.equal(typeof options.reportProgress.dismiss, 'function');
    assert.equal(summary.modules.moda.systems['sys-a'].result, 'installed');
  });
});

test('Repair warns a client that is not the active GM, and runs nothing', async () => {
  await withPublications({ activeGM: 'gm2' }, async (publications, recorded) => {
    assert.equal(await publications.runPublicationRepair(), null);
    assert.deepEqual(recorded.notices, [
      { level: 'warn', message: localized('FABRICATE.Publications.Repair.NotActiveGM') },
    ]);
    assert.deepEqual(recorded.fetches, []);
  });
});

test('Repair with no registered publication says there is nothing to repair', async () => {
  await withPublications({}, async (_publications, recorded) => {
    // A fresh instance, whose registry nothing registered with.
    loads += 1;
    const fresh = await import(`../../src/bootstrap/publications.js?case=${loads}`);
    await fresh.runPublicationRepair();
    assert.deepEqual(recorded.notices, [
      { level: 'info', message: localized('FABRICATE.Publications.Repair.Nothing') },
    ]);
  });
});

test('the settings menu registered at init runs the publication repair', async () => {
  await withPublications({}, async (publications, recorded) => {
    const { registerFabricateSettings } = await import('../../src/config/settings.js');
    registerFabricateSettings({ runPublicationRepair: publications.runPublicationRepair });
    const menu = recorded.menus.find(([, key]) => key === 'repairPublications');
    assert.ok(menu, 'the Repair menu is registered');
    await new menu[2].type().render();
    assert.deepEqual(recorded.fetches, ['/modules/moda/publication.json']);
    assert.equal(recorded.dialogs.length, 1);
    const repairIntro = escapeHtml(localized('FABRICATE.Publications.Prompt.RepairIntro'));
    assert.ok(recorded.dialogs[0].content.includes(repairIntro), 'the menu runs a Repair');
  });
});
