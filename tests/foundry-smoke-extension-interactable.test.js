/**
 * The Canvas Interactable Extension smoke's fixture kind and its runner's seed. The fixture is
 * sent to a page as source alone, so it is run here in a bare context holding only `game`, against
 * the real registry: under the providerId `fabricate`, with one hidden and one visible entry. A
 * seed that fails reports its own step and joins no client, and a GM with no canvas skips it.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

import { runExtensionInteractable } from '../scripts/foundry-smoke/scenarios/phase-e-extension-interactable.mjs';
import { createInteractableExtensions } from '../src/canvas/interactableExtensions.js';

import {
  FIXTURE_ENTRIES,
  FIXTURE_KIND,
  fixturePromptLabel,
  registerFixtureInteractableKind,
  unregisterFixtureInteractableKind,
} from './helpers/fixtureInteractableKind.js';

/** A bare context whose `game` publishes `registry`, and the fixture's two calls run inside it. */
function fixtureContext(registry) {
  const context = { game: { fabricate: { api: { interactableExtensions: registry.publicApi } } } };
  context.globalThis = context;
  const run = (fn) => runInNewContext(`(${fn.toString()})()`, context);
  return {
    context,
    register: () => run(registerFixtureInteractableKind),
    unregister: () => run(unregisterFixtureInteractableKind),
  };
}

const freshRegistry = () =>
  createInteractableExtensions({
    isModuleActive: (id) => id === 'fabricate',
    reportError: (...args) => assert.fail(`the fixture reported ${args.join(' ')}`),
  });

test('the fixture registers once, from its source alone, as the kind its module names', () => {
  const registry = freshRegistry();
  const { register } = fixtureContext(registry);
  assert.deepEqual([register(), register()], [true, true]);
  const [section] = registry.listKindSections();
  assert.deepEqual(
    [section.providerId, section.kind, section.label, registry.listKindSections().length],
    [FIXTURE_KIND.providerId, FIXTURE_KIND.kind, FIXTURE_KIND.label, 1]
  );
});

test('it lists one visible and one hidden entry, with the names its module states', () => {
  const registry = freshRegistry();
  fixtureContext(registry).register();
  const listed = (entryId) => registry.findEntry({ ...FIXTURE_KIND, entryId });
  assert.deepEqual(
    [FIXTURE_ENTRIES.visible, FIXTURE_ENTRIES.hidden].map(({ entryId }) => [
      listed(entryId)?.name,
      listed(entryId)?.markerHidden,
    ]),
    [
      [FIXTURE_ENTRIES.visible.name, false],
      [FIXTURE_ENTRIES.hidden.name, true],
    ]
  );
});

test('it names each prompt and records the context of a press', () => {
  const registry = freshRegistry();
  const { context, register } = fixtureContext(registry);
  register();
  const ids = { providerId: FIXTURE_KIND.providerId, kind: FIXTURE_KIND.kind };
  const label = registry.describePrompt(
    { ...ids, entryId: FIXTURE_ENTRIES.visible.entryId },
    { actorId: 'crafter', isGM: false }
  );
  registry.interact(
    { ...ids, entryId: FIXTURE_ENTRIES.visible.entryId },
    { actorId: 'crafter', isGM: false, onClose: () => {} }
  );
  assert.equal(label, fixturePromptLabel(FIXTURE_ENTRIES.visible.name));
  assert.equal(
    JSON.stringify(context.__fabricateFixtureKind.interactions),
    JSON.stringify([
      {
        kind: FIXTURE_KIND.kind,
        entryId: FIXTURE_ENTRIES.visible.entryId,
        actorId: 'crafter',
        isGM: false,
        onClose: 'function',
      },
    ])
  );
});

test('its unregister takes the kind away and forgets the record', () => {
  const registry = freshRegistry();
  const { context, register, unregister } = fixtureContext(registry);
  register();
  unregister();
  assert.deepEqual(
    [registry.listKindSections().length, '__fabricateFixtureKind' in context],
    [0, false]
  );
});

test('a client without the seam registers nothing and says so', () => {
  const context = { game: { fabricate: { api: {} } } };
  context.globalThis = context;
  assert.equal(
    runInNewContext(`(${registerFixtureInteractableKind.toString()})()`, context),
    false
  );
});

test('a seed that fails reports its own step, and joins no client', async () => {
  const calls = [];
  const page = {
    evaluate: async () => {
      calls.push('evaluate');
      throw new Error('no browser in the stub');
    },
    context: () => assert.fail('a failed seed must not join a client'),
  };
  const ctx = {
    page,
    profile: { GM_CANVAS_DISABLED: false },
    shared: { cleanup: { crafterId: 'crafter' } },
    results: { steps: [] },
  };
  await runExtensionInteractable(ctx);
  assert.deepEqual(ctx.results.steps, [
    { step: 'extension-interactable-seed', passed: false, error: 'no browser in the stub' },
  ]);
});

test('a profile whose GM has no canvas skips the walk, and reports no step', async () => {
  const ctx = {
    page: { evaluate: () => assert.fail('a skipped walk must not touch the page') },
    profile: { GM_CANVAS_DISABLED: true },
    shared: { cleanup: { crafterId: 'crafter' } },
    results: { steps: [] },
  };
  await runExtensionInteractable(ctx);
  assert.deepEqual(ctx.results.steps, []);
});
