/**
 * Manage's delete and promote against a region that holds an Extension Interactable beside a
 * library row: each removes or adds only its own behaviour, and a delete reads the region again
 * after the GM confirms, so it never takes a row or a region the GM was not asked about.
 */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { after, before, describe, it } from 'node:test';

let InteractablesManagerApp;
let confirm = async () => true;

before(async () => {
  // Every `.svelte` specifier this process resolves returns `export default null;`, so this file
  // holds no mounted case.
  registerHooks({
    load(url, context, nextLoad) {
      if (!url.endsWith('.svelte')) return nextLoad(url, context);
      return { format: 'module', source: 'export default null;', shortCircuit: true };
    },
  });
  const api = { ApplicationV2: class {}, DialogV2: { confirm: (options) => confirm(options) } };
  Object.assign(globalThis, { foundry: { applications: { api } } });
  ({ InteractablesManagerApp } = await import('../../src/ui/InteractablesManagerApp.svelte.js'));
});

after(() => {
  delete globalThis.game;
  delete globalThis.canvas;
  delete globalThis.ui;
});

const EXTENSION = Object.freeze({
  interactableType: 'extension',
  extension: { providerId: 'fixture', kind: 'board', entryId: 'guild' },
  sourceUuid: 'Fabricate.extension',
  systemId: 'extension',
  linkedVisual: { mode: 'none', uuid: null },
  state: { enabled: true, locked: false },
  presentation: { hidden: false },
});
const TOOL = Object.freeze({
  interactableType: 'tool',
  sourceUuid: 'Fabricate.smithing.tool.anvil',
  systemId: 'smithing',
  toolId: 'anvil',
  linkedVisual: { mode: 'none', uuid: null },
  state: { enabled: true, locked: false },
  presentation: { hidden: false },
});

/** A Fabricate-made region holding `systems` by id, on the canvas scene, with a GM signed in. */
function sceneWith(systems) {
  const calls = [];
  const behaviors = new Map();
  const region = {
    id: 'r1',
    uuid: 'Scene.s1.Region.r1',
    flags: { fabricate: { interactableRegion: true } },
    behaviors,
    shapes: [],
    delete: async () => {
      calls.push('delete region');
    },
    deleteEmbeddedDocuments: async (name, ids) => {
      calls.push(`delete ${name} ${ids.join(',')}`);
      for (const id of ids) behaviors.delete(id);
    },
    unsetFlag: async () => {
      calls.push('unset flag');
    },
    setFlag: async () => {
      calls.push('set flag');
    },
    update: async () => {
      calls.push('update region');
    },
    createEmbeddedDocuments: async (name, payloads) => {
      calls.push(`create ${name} ${payloads[0].system.interactableType}`);
      const made = { id: 'b9', type: payloads[0].type, system: payloads[0].system, parent: region };
      behaviors.set('b9', made);
      return [made];
    },
  };
  for (const [id, system] of Object.entries(systems)) {
    behaviors.set(id, {
      id,
      type: 'fabricate.interactable',
      system: structuredClone(system),
      parent: region,
    });
  }
  const scene = {
    id: 's1',
    uuid: 'Scene.s1',
    regions: new Map([['r1', region]]),
    tiles: new Map(),
  };
  region.parent = scene;
  const user = { isGM: true };
  const game = {
    user,
    users: { activeGM: user },
    scenes: { get: (id) => (id === 's1' ? scene : null), active: scene },
    i18n: { localize: (key) => key, format: (key) => key },
    modules: { get: () => null },
  };
  const warn = (key) => {
    calls.push(`warn ${key}`);
  };
  Object.assign(globalThis, { game, canvas: { scene }, ui: { notifications: { warn } } });
  return { region, calls };
}

const ref = (behaviorId) => ({ sceneId: 's1', regionId: 'r1', behaviorId });

function services() {
  const app = new InteractablesManagerApp();
  app._refresh = () => {};
  return { app, services: app._buildServices() };
}

describe('Manage on a region that holds an Extension Interactable and a library row', () => {
  it('deletes the library row alone, and leaves the extension row and the region', async () => {
    const { region, calls } = sceneWith({ b1: EXTENSION, b2: TOOL });
    confirm = async () => true;
    assert.equal(await services().services.deleteInteractable(ref('b2')), true);
    assert.deepEqual(
      [calls.join(','), [...region.behaviors.keys()].join(',')],
      ['delete RegionBehavior b2', 'b1']
    );
  });

  /** Deletes `b2` while `during` changes the region with the confirm open. */
  async function deleteWhile(systems, during) {
    const scene = sceneWith(systems);
    confirm = async () => {
      during(scene.region.behaviors);
      return true;
    };
    const done = await services().services.deleteInteractable(ref('b2'));
    return [done, scene.calls.join(',')];
  }

  it('never deletes more than the GM confirmed when the other row goes meanwhile', async () => {
    const outcome = await deleteWhile({ b1: EXTENSION, b2: TOOL }, (rows) => rows.delete('b1'));
    assert.deepEqual(outcome, [true, 'delete RegionBehavior b2']);
  });

  it('keeps a region that another row joined meanwhile', async () => {
    const outcome = await deleteWhile({ b2: TOOL }, (rows) => {
      rows.set('b1', { id: 'b1', type: 'fabricate.interactable', system: EXTENSION });
    });
    assert.deepEqual(outcome, [true, 'delete RegionBehavior b2']);
  });

  for (const [what, other] of [
    ['a library row', TOOL],
    ['an extension row', EXTENSION],
  ]) {
    it(`deletes nothing when the row itself goes meanwhile beside ${what}`, async () => {
      const outcome = await deleteWhile({ b1: other, b2: TOOL }, (rows) => rows.delete('b2'));
      assert.deepEqual(outcome, [false, '']);
    });
  }

  for (const [scope, systems, key, wrote] of [
    ['the region', { b2: TOOL }, 'DeletePromptRegion', 'delete region'],
    [
      'this row alone',
      { b1: EXTENSION, b2: TOOL },
      'DeletePromptBehaviour',
      'delete RegionBehavior b2',
    ],
  ]) {
    it(`asks about ${scope}, then deletes that`, async () => {
      const { calls } = sceneWith(systems);
      let asked = '';
      confirm = async ({ content }) => {
        asked = content;
        return true;
      };
      await services().services.deleteInteractable(ref('b2'));
      assert.deepEqual([asked, calls.join(',')], [`<p>FABRICATE.Canvas.Manage.${key}</p>`, wrote]);
    });
  }

  it('warns, and answers false, when Foundry keeps the row', async () => {
    const { region, calls } = sceneWith({ b1: EXTENSION, b2: TOOL });
    region.deleteEmbeddedDocuments = async () => [];
    confirm = async () => true;
    assert.equal(await services().services.deleteInteractable(ref('b2')), false);
    assert.equal(calls.join(','), 'warn FABRICATE.Canvas.Manage.NotDeleted');
  });

  it('deletes nothing when the GM cancels', async () => {
    const { calls } = sceneWith({ b1: EXTENSION, b2: TOOL });
    confirm = async () => false;
    assert.equal(await services().services.deleteInteractable(ref('b2')), false);
    assert.equal(calls.join(','), '');
  });

  it('promotes a library source beside the extension row, adding only its behaviour', async () => {
    const { region, calls } = sceneWith({ b1: EXTENSION });
    const { app } = services();
    const done = await app._promote({
      regionId: 'r1',
      source: { interactableType: 'tool', systemId: 'smithing', referenceId: 'anvil' },
      name: 'Forge',
      visualMode: 'none',
    });
    assert.deepEqual(
      [done, calls.join(','), region.behaviors.get('b1').system.interactableType],
      [true, 'create RegionBehavior tool', 'extension']
    );
  });

  it('refuses an extension source its kind does not list, writing nothing', async () => {
    const { calls } = sceneWith({ b2: TOOL });
    const { app } = services();
    const done = await app._promote({
      regionId: 'r1',
      source: {
        interactableType: 'extension',
        extension: { providerId: 'fixture', kind: 'board', entryId: 'guild' },
      },
      visualMode: 'none',
    });
    assert.deepEqual(
      [done, calls.join(',')],
      [false, 'warn FABRICATE.Canvas.Manage.PromoteInvalid']
    );
  });
});
