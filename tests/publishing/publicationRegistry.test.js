/**
 * The publication registry and its boot wiring: `register` answers and never throws, `close`
 * fixes a run's entries, and a real boot fires `fabricate.registerPublications` before
 * `fabricate.ready`, starts the installer un-awaited and settles `api.publications.settled`.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  createPublicationRegistry,
  emptyRunSummary,
  isRelativePublicationPath,
} from '../../src/publishing/publicationRegistry.js';
import { withFabricateLifecycleReplay } from '../helpers/extension-composition-harness.js';

const activeRegistry = (active = () => true) =>
  createPublicationRegistry({ isModuleActive: active });

test('a valid registration is accepted, and an identical repeat too', () => {
  const registry = activeRegistry();
  const request = { moduleId: 'my-mod', publication: 'publication.json' };
  assert.deepEqual(registry.register(request), { ok: true });
  assert.deepEqual(registry.register({ ...request }), { ok: true });
  assert.deepEqual(registry.close(), [request]);
});

test('the same module id with another publication is a duplicate', () => {
  const registry = activeRegistry();
  registry.register({ moduleId: 'my-mod', publication: 'publication.json' });
  assert.deepEqual(registry.register({ moduleId: 'my-mod', publication: 'other.json' }), {
    ok: false,
    outcome: 'duplicate',
  });
});

test('a malformed request is invalidRequest and never throws', () => {
  const registry = activeRegistry();
  const throwing = new Proxy(
    {},
    {
      get() {
        throw new Error('hostile getter');
      },
    }
  );
  const requests = [
    undefined,
    null,
    throwing,
    { moduleId: 7, publication: 'publication.json' },
    { moduleId: 'bad id', publication: 'publication.json' },
    { moduleId: 'my-mod' },
    { moduleId: 'my-mod', publication: '../escape.json' },
    { moduleId: 'my-mod', publication: 'data/../../escape.json' },
    { moduleId: 'my-mod', publication: 'https://example.com/publication.json' },
    { moduleId: 'my-mod', publication: '/modules/my-mod/publication.json' },
    { moduleId: 'my-mod', publication: ' '.repeat(3) },
  ];
  for (const request of requests) {
    assert.deepEqual(registry.register(request), { ok: false, outcome: 'invalidRequest' });
  }
  assert.deepEqual(registry.close(), []);
});

test('a module that is not active, or whose activity cannot be read, is moduleInactive', () => {
  const inactive = activeRegistry(() => false);
  assert.deepEqual(inactive.register({ moduleId: 'my-mod', publication: 'p.json' }), {
    ok: false,
    outcome: 'moduleInactive',
  });
  const unreadable = activeRegistry(() => {
    throw new Error('no modules');
  });
  assert.equal(
    unreadable.register({ moduleId: 'my-mod', publication: 'p.json' }).outcome,
    'moduleInactive'
  );
});

/** Each path and whether it is a relative publication path. */
const publicationPaths = [
  ['publication.json', true],
  ['data/publication.json', true],
  [String.raw`data\publication.json`, true],
  ['data/..json', true],
  ['', false],
  [' '.repeat(3), false],
  ['../escape.json', false],
  ['data/../../escape.json', false],
  [String.raw`data\..\escape.json`, false],
  ['/modules/moda/publication.json', false],
  [String.raw`\publication.json`, false],
  [String.raw`C:\publication.json`, false],
  ['https://example.com/publication.json', false],
  ['%2e%2e/%2e%2e/escape.json', false],
  ['publication%20file.json', false],
  [7, false],
];

for (const [path, relative] of publicationPaths) {
  test(`${JSON.stringify(path)} ${relative ? 'is' : 'is not'} a relative publication path`, () => {
    assert.equal(isRelativePublicationPath(path), relative);
  });
}

test('close sorts the entries and fixes them for the rest of the load', () => {
  const registry = activeRegistry();
  registry.register({ moduleId: 'zeta', publication: 'p.json' });
  registry.register({ moduleId: 'alpha', publication: 'p.json' });
  const entries = registry.close();
  assert.deepEqual(
    entries.map((entry) => entry.moduleId),
    ['alpha', 'zeta']
  );
  registry.register({ moduleId: 'late', publication: 'p.json' });
  assert.equal(registry.close(), entries);
});

test('settled resolves with the first summary only', async () => {
  const registry = activeRegistry();
  const first = { ...emptyRunSummary(), packWrites: 1 };
  registry.settle(first);
  registry.settle(emptyRunSummary());
  assert.equal(await registry.settled, first);
});

/**
 * Boot the real entry, registering through the hook and serving `fetch` through `serve`;
 * `beforeReady(game)` runs between `init` and `ready`, and a rejected `ready` is recorded.
 */
async function bootWithPublication(serve, beforeReady = () => {}) {
  const observed = { order: [], registration: null, apiMatches: false };
  await withFabricateLifecycleReplay(async ({ init, ready }) => {
    const hooks = globalThis.Hooks;
    const originalFetch = globalThis.fetch;
    const originalCallAll = hooks.callAll;
    // The lab shim dispatches nothing, so the two lifecycle hooks are observed at `callAll`.
    hooks.callAll = (name, ...args) => {
      if (name === 'fabricate.registerPublications') {
        const [api] = args;
        observed.order.push('registerPublications');
        observed.apiMatches = api === globalThis.game.fabricate.api;
        observed.registration = api.publications.register({
          moduleId: 'pub-mod',
          publication: 'publication.json',
        });
      }
      if (name === 'fabricate.ready') observed.order.push('ready');
      return originalCallAll.call(hooks, name, ...args);
    };
    globalThis.foundry.utils.getRoute ??= (path) => `/${path}`;
    Object.assign(globalThis, {
      fetch: (url, init) => serve(String(url), init) ?? originalFetch(url, init),
    });
    try {
      await init();
      beforeReady(globalThis.game);
      observed.readyError = await ready().then(
        () => null,
        (error) => error
      );
      observed.settled = await Promise.race([
        globalThis.game.fabricate.api.publications.settled,
        new Promise((resolve) => setTimeout(() => resolve('pending'), 200)),
      ]);
    } finally {
      Object.assign(globalThis, { fetch: originalFetch });
      hooks.callAll = originalCallAll;
    }
  });
  return observed;
}

test('the ready hook registers publications before fabricate.ready and settles the run', async () => {
  const observed = await bootWithPublication((url) =>
    url.endsWith('/modules/pub-mod/publication.json')
      ? Promise.resolve(new Response('not json', { status: 200 }))
      : null
  );
  assert.deepEqual(observed.order, ['registerPublications', 'ready']);
  assert.equal(observed.apiMatches, true, 'the hook passes game.fabricate.api');
  assert.deepEqual(observed.registration, { ok: true });
  assert.equal(observed.settled.modules['pub-mod'].outcome, 'unreadable');
});

test('a manifest fetch that never answers does not hold back fabricate.ready', async () => {
  let answer = null;
  const hung = new Promise((resolve) => {
    answer = resolve;
  });
  const observed = await bootWithPublication((url) =>
    url.endsWith('/modules/pub-mod/publication.json') ? hung : null
  );
  // Answered only now, so the read's own timeout never holds the test process open.
  answer(new Response('', { status: 404 }));
  assert.deepEqual(observed.order, ['registerPublications', 'ready']);
  assert.equal(observed.settled, 'pending');
});

test('a ready step that throws still settles the publications with an empty summary', async () => {
  const observed = await bootWithPublication(
    () => null,
    (game) => {
      game.fabricate.initialize = async () => {
        throw new Error('initialize failed');
      };
    }
  );
  assert.match(observed.readyError?.message ?? '', /initialize failed/);
  assert.deepEqual(observed.order, [], 'neither hook fires after the failed step');
  assert.deepEqual(observed.settled, emptyRunSummary());
});
