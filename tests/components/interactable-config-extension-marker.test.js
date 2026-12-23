/**
 * The config panel's Disabled and Hidden toggles never reveal an Extension Interactable's marker
 * that its kind hides: the reconcile writes `hidden: false` only while the kind lists the entry
 * with `markerHidden: false`, and a kind that is off, unreadable or no longer lists it keeps the
 * marker hidden. A library row's marker follows its own concealment as before.
 */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { after, before, describe, it } from 'node:test';

const TILE_UUID = 'Scene.scn1.Tile.tile1';
const REGION_UUID = 'Scene.scn1.Region.reg1';
const IDS = Object.freeze({ providerId: 'fixture', kind: 'board', entryId: 'guild' });

let InteractableConfigApp;
let interactableExtensions;

before(async () => {
  // Every `.svelte` specifier this process resolves returns `export default null;`, so this file
  // holds no mounted case.
  registerHooks({
    load(url, context, nextLoad) {
      if (!url.endsWith('.svelte')) return nextLoad(url, context);
      return { format: 'module', source: 'export default null;', shortCircuit: true };
    },
  });
  Object.assign(globalThis, { foundry: { applications: { api: { ApplicationV2: class {} } } } });
  ({ InteractableConfigApp } = await import('../../src/ui/InteractableConfigApp.svelte.js'));
  ({ interactableExtensions } = await import('../../src/canvas/interactableExtensions.js'));
});

after(() => {
  delete globalThis.game;
  delete globalThis.fromUuidSync;
});

function merge(target, patch) {
  for (const [key, value] of Object.entries(patch ?? {})) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      target[key] ??= {};
      merge(target[key], value);
    } else {
      target[key] = value;
    }
  }
}

/** A configured behaviour with a linked Tile marker, the scene around it and the panel on it. */
function panelOn(system, { tileHidden }) {
  const writes = [];
  const behavior = {
    id: 'beh1',
    type: 'fabricate.interactable',
    system,
    update: async (data) => merge(behavior.system, data.system),
  };
  const region = {
    id: 'reg1',
    uuid: REGION_UUID,
    behaviors: { get: (id) => (id === 'beh1' ? behavior : null) },
  };
  const scene = { id: 'scn1', regions: { get: (id) => (id === 'reg1' ? region : null) } };
  behavior.parent = region;
  region.parent = scene;
  const tile = {
    documentName: 'Tile',
    id: 'tile1',
    uuid: TILE_UUID,
    hidden: tileHidden,
    flags: {
      fabricate: {
        isInteractableVisual: true,
        linkedRegionUuid: REGION_UUID,
        linkedBehaviorId: 'beh1',
      },
    },
    update: async (data) => {
      writes.push(`hidden:${data.hidden}`);
      Object.assign(tile, data);
    },
  };
  const user = { isGM: true };
  const game = {
    user,
    users: { activeGM: user },
    scenes: { get: (id) => (id === 'scn1' ? scene : null) },
    modules: { get: (id) => (id === 'fixture' ? { active: true, title: 'Fixture' } : null) },
    socket: {
      emit: () => {
        throw new Error('must not emit when active GM');
      },
    },
  };
  const fromUuidSync = (uuid) => {
    if (uuid === TILE_UUID) return tile;
    return uuid === REGION_UUID ? region : null;
  };
  Object.assign(globalThis, { game, fromUuidSync });
  const panel = new InteractableConfigApp({
    ref: { sceneId: 'scn1', regionId: 'reg1', behaviorId: 'beh1' },
  });
  return { panel, tile, writes };
}

function extensionSystem() {
  return {
    interactableType: 'extension',
    extension: { ...IDS },
    sourceUuid: 'Fabricate.extension',
    systemId: 'extension',
    state: { enabled: true, locked: false },
    presentation: { hidden: false },
    linkedVisual: { mode: 'marker', documentName: 'Tile', uuid: TILE_UUID },
  };
}

const ENTRY = Object.freeze({
  entryId: 'guild',
  name: 'Guildhall board',
  regionName: 'Downtime board',
  markerTexture: 'modules/fixture/board.svg',
});

/** Register the fixture kind with `listEntries`, answering its unregister. */
function registerKind(listEntries) {
  return interactableExtensions.publicApi.registerInteractableKind({
    apiVersion: 1,
    providerId: 'fixture',
    kind: 'board',
    label: 'Downtime boards',
    listEntries,
    describePrompt: () => null,
    onInteract: () => {},
  });
}

const KINDS = [
  [
    'the kind shows its marker',
    () => [{ ...ENTRY, markerHidden: false }],
    'hidden:true,hidden:false',
  ],
  ['the kind hides its marker', () => [{ ...ENTRY, markerHidden: true }], ''],
  ['the entry is gone', () => [], ''],
  [
    "the kind's entries cannot be read",
    () => {
      throw new Error('boom');
    },
    '',
  ],
  ['the kind is not active', null, ''],
];

const TOGGLES = [
  ['Disabled', (services, on) => services.setEnabled(!on)],
  ['Hidden from players', (services, on) => services.setHidden(on)],
];

const settle = () => new Promise((done) => setTimeout(done, 0));

describe("the config panel's toggles and an Extension Interactable's marker", () => {
  for (const [toggleName, toggle] of TOGGLES) {
    for (const [kindName, listEntries, expected] of KINDS) {
      it(`${toggleName} on then off when ${kindName}`, async () => {
        const { panel, tile, writes } = panelOn(extensionSystem(), { tileHidden: !expected });
        const unregister = listEntries ? registerKind(listEntries) : () => {};
        try {
          const services = panel._buildServices();
          await toggle(services, true);
          await settle();
          await toggle(services, false);
          await settle();
          assert.equal(writes.join(','), expected);
          assert.equal(tile.hidden, expected === '');
        } finally {
          unregister();
        }
      });
    }
  }

  it("leaves a library row's marker to its own concealment", async () => {
    const tool = { ...extensionSystem(), interactableType: 'tool', toolId: 't', systemId: 's' };
    delete tool.extension;
    const { panel, writes } = panelOn(tool, { tileHidden: false });
    const services = panel._buildServices();
    await services.setEnabled(false);
    await settle();
    await services.setEnabled(true);
    await settle();
    assert.equal(writes.join(','), 'hidden:true,hidden:false');
  });
});

describe("the config panel's delete", () => {
  /** Press Delete and confirm it, on a scene that does or does not let the row go. */
  async function deleteOn({ kept }) {
    const { panel } = panelOn(extensionSystem(), { tileHidden: true });
    const region = globalThis.game.scenes.get('scn1').regions.get('reg1');
    region.behaviors = new Map([['beh1', region.behaviors.get('beh1')]]);
    region.deleteEmbeddedDocuments = async (_name, [id]) => {
      if (!kept) region.behaviors.delete(id);
    };
    const said = [];
    const say = (what) => {
      said.push(what);
    };
    Object.assign(globalThis, { ui: { notifications: { warn: say } } });
    // Foundry's own clone keeps a button's callback, which the JSON fallback would drop.
    globalThis.foundry.utils = { deepClone: (options) => ({ ...options }) };
    globalThis.foundry.applications.api.DialogV2 = class {
      constructor({ buttons }) {
        this.buttons = buttons;
      }
      render() {
        this.buttons.find((button) => button.action === 'delete').callback();
        return this;
      }
    };
    panel.close = () => say('closed');
    try {
      await panel._buildServices().deleteInteractable();
    } finally {
      delete globalThis.ui;
      delete globalThis.foundry.applications.api.DialogV2;
      delete globalThis.foundry.utils;
    }
    return said.join(',');
  }

  it('closes the panel once the row is gone', async () => {
    assert.equal(await deleteOn({ kept: false }), 'closed');
  });

  it('warns and stays open when Foundry keeps the row', async () => {
    assert.equal(await deleteOn({ kept: true }), 'FABRICATE.Canvas.Manage.NotDeleted');
  });
});
