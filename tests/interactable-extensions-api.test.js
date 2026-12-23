/**
 * The published Canvas Interactable Extension seam: `game.fabricate.api.interactableExtensions`
 * is the page-session registry's four companion methods, frozen, bound the same at init and at
 * ready, and documented and specified method for method. Nothing Core's own surfaces read leaks.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, it } from 'node:test';

import { bindFabricateGlobal } from '../src/bootstrap/publicApi.js';
import { interactableExtensions } from '../src/canvas/interactableExtensions.js';

const PUBLISHED = Object.freeze([
  'registerInteractableKind',
  'refreshInteractables',
  'listInteractables',
  'removeInteractable',
]);
const DOCUMENTED = readFileSync(resolve(import.meta.dirname, '../docs/api/index.md'), 'utf8');
const SPECIFIED = readFileSync(
  resolve(import.meta.dirname, '../openspec/specs/ui-extension-points/spec.md'),
  'utf8'
);
const COMPANION_SPEC = readFileSync(
  resolve(import.meta.dirname, '../openspec/specs/companion-api/spec.md'),
  'utf8'
);

/** The docs section a heading opens, up to the next `## ` heading. */
function section(text, heading) {
  const start = text.indexOf(`\n${heading}\n`);
  if (start === -1) return '';
  const end = text.indexOf('\n## ', start + heading.length + 2);
  return text.slice(start, end === -1 ? undefined : end);
}

function installGame({ isGM = true } = {}) {
  Object.assign(globalThis, {
    game: {
      user: { id: 'u-1', isGM },
      users: { activeGM: { id: 'gm' }, get: () => null },
      socket: { emit: () => {} },
      modules: { get: (id) => (id === 'my-module' ? { active: true, title: 'My Module' } : null) },
      settings: { get: () => undefined },
      scenes: [],
    },
    foundry: { utils: { randomID: () => 'request-id' } },
    Hooks: { callAll: () => true, on: () => 0, once: () => 0 },
  });
}

const facade = new Proxy(
  {},
  { get: (target, name) => (name in target ? target[name] : () => name) }
);

const descriptor = (overrides = {}) => ({
  apiVersion: 1,
  providerId: 'my-module',
  kind: 'board',
  label: 'Noticeboards',
  listEntries: () => [],
  describePrompt: () => null,
  onInteract: () => {},
  ...overrides,
});

let unregister = null;
afterEach(() => {
  unregister?.();
  unregister = null;
});

describe('game.fabricate.api.interactableExtensions', () => {
  it('is the same frozen object at init and at ready, holding exactly the four methods', () => {
    installGame();
    bindFabricateGlobal(facade, {});
    const atInit = globalThis.game.fabricate.api.interactableExtensions;
    bindFabricateGlobal(facade, {});
    const atReady = globalThis.game.fabricate.api.interactableExtensions;
    assert.deepEqual(
      [atInit === atReady, atInit === interactableExtensions.publicApi, Object.isFrozen(atInit)],
      [true, true, true]
    );
    assert.deepEqual(Object.keys(atInit), PUBLISHED);
    assert.deepEqual(
      PUBLISHED.map((name) => typeof atInit[name]),
      ['function', 'function', 'function', 'function']
    );
  });

  it('publishes nothing Core reads for its own surfaces', () => {
    installGame();
    bindFabricateGlobal(facade, {});
    const api = globalThis.game.fabricate.api.interactableExtensions;
    const internal = [
      'registerInteractableKindRecord',
      'getKind',
      'listKinds',
      'readEntries',
      'readEntryList',
      'listKindSections',
      'findEntry',
      'describePrompt',
      'interact',
      'subscribeRefresh',
      'subscribeKinds',
      'subscribeChanges',
      'bindPublicApi',
    ];
    assert.deepEqual(
      internal.filter((name) => name in api),
      []
    );
  });

  it('registers a kind through the published method and answers its unregister', () => {
    installGame();
    bindFabricateGlobal(facade, {});
    const api = globalThis.game.fabricate.api.interactableExtensions;
    unregister = api.registerInteractableKind(descriptor());
    const registered = interactableExtensions.getKind('my-module', 'board')?.label;
    unregister();
    unregister = null;
    assert.deepEqual(
      [registered, interactableExtensions.getKind('my-module', 'board')],
      ['Noticeboards', null]
    );
  });

  it('refuses an async callback and a module that is not active, as the registry does', () => {
    installGame();
    const api = interactableExtensions.publicApi;
    assert.throws(
      () => api.registerInteractableKind(descriptor({ describePrompt: async () => null })),
      TypeError
    );
    assert.throws(() => api.registerInteractableKind(descriptor({ providerId: 'not-installed' })));
  });

  it('refreshes without throwing whatever it is given', () => {
    installGame();
    const api = interactableExtensions.publicApi;
    const answers = [undefined, null, {}, { providerId: 7 }, { providerId: 'my-module' }].map(
      (scope) => api.refreshInteractables(scope)
    );
    assert.deepEqual(answers, [undefined, undefined, undefined, undefined, undefined]);
  });

  it('tells an open Place or Manage window when a kind comes, goes or refreshes, until it stops', () => {
    installGame();
    let heard = 0;
    const stop = interactableExtensions.subscribeChanges(() => {
      heard += 1;
    });
    const afterSubscribe = heard;
    unregister = interactableExtensions.publicApi.registerInteractableKind(descriptor());
    const afterRegister = heard;
    interactableExtensions.publicApi.refreshInteractables({ providerId: 'my-module' });
    const afterRefresh = heard;
    stop();
    interactableExtensions.publicApi.refreshInteractables({ providerId: 'my-module' });
    assert.deepEqual(
      [afterRegister > afterSubscribe, afterRefresh > afterRegister, heard === afterRefresh],
      [true, true, true]
    );
  });

  it('lists nothing and removes nothing for a player', async () => {
    installGame({ isGM: false });
    const api = interactableExtensions.publicApi;
    assert.deepEqual(
      [
        api.listInteractables({ providerId: 'my-module', kind: 'board' }),
        await api.removeInteractable({ regionUuid: 'Scene.s.Region.r', behaviorId: 'b' }),
      ],
      [[], { outcome: 'refused', removal: null, markerRemoved: false }]
    );
  });
});

describe('the seam is documented and specified method for method', () => {
  const docs = section(DOCUMENTED, '## Canvas Interactable Extension');

  it('has its own docs section with a worked example that registers from init', () => {
    assert.deepEqual(
      [
        docs.length > 0,
        docs.includes('### Worked Example'),
        docs.includes('game.fabricate?.api?.interactableExtensions?.registerInteractableKind'),
        docs.includes("Hooks.once('ready'"),
      ],
      [true, true, true, true]
    );
  });

  it('names every published method in the docs, the ui-extension-points spec and the companion-api spec', () => {
    assert.deepEqual(
      PUBLISHED.filter(
        (name) =>
          !docs.includes(`\`${name}`) || !SPECIFIED.includes(name) || !COMPANION_SPEC.includes(name)
      ),
      []
    );
  });

  it('states the single-writer rule for markers', () => {
    assert.equal(docs.includes('Only the active GM writes'), true);
  });
});
