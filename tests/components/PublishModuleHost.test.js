/** The Publish host: what `show()` reads from the store each time, and where Download goes. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { writable } from 'svelte/store';

import { installKeyedI18n } from '../helpers/localizedCopy.js';
import {
  PUBLISH_MODULE_COMPILED_MODULES,
  PUBLISH_MODULE_RAW_MODULES,
} from '../helpers/publishModuleHarness.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-publish-host-',
  rawModules: [...PUBLISH_MODULE_RAW_MODULES],
  compiledModules: [
    ...PUBLISH_MODULE_COMPILED_MODULES,
    'src/ui/svelte/apps/manager/PublishModuleHost.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/PublishModuleHost.svelte',
});

const ENVIRONMENT = Object.freeze({
  gameSystem: { id: 'dnd5e', title: 'Fifth Edition' },
  worldTitle: 'Harbour Town',
  installedPackageIds: [],
});

/** A clean one-system plan, so Download is available as soon as it settles. */
const PLAN = Object.freeze({
  summary: {
    ok: true,
    problemCount: 0,
    systems: [],
    blockers: [],
    fieldErrors: [],
    packs: [],
    requires: [],
  },
  versions: { 'sys-a': '1.0.0' },
});

function fakeStore() {
  const calls = { environment: 0, records: 0, plan: 0, publish: [] };
  const store = {
    viewState: writable({ systems: [{ id: 'sys-a', name: 'Alpha' }] }),
    publishEnvironment: () => {
      calls.environment += 1;
      return ENVIRONMENT;
    },
    readPublications: () => {
      calls.records += 1;
      return {};
    },
    planPublication: async () => {
      calls.plan += 1;
      return structuredClone(PLAN);
    },
    publishModule: async (request) => {
      calls.publish.push(request);
      return { ok: true, summary: PLAN.summary, filename: 'harbour-town-1.0.0.zip' };
    },
  };
  return { store, calls };
}

async function settle() {
  for (let round = 0; round < 6; round += 1) {
    await new Promise((done) => setTimeout(done, 5));
  }
}

/** The host keeps the modal's own 250ms plan pause, so wait for the plan to settle. */
async function untilAvailable(button) {
  for (let round = 0; round < 100 && button.getAttribute('aria-disabled') === 'true'; round += 1) {
    await new Promise((done) => setTimeout(done, 10));
  }
  assert.equal(button.getAttribute('aria-disabled'), null, 'Download became available');
}

let restoreI18n = null;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n();
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

describe('PublishModuleHost (mounted)', () => {
  it('reads the environment and the records afresh on every show', async () => {
    const { store, calls } = fakeStore();
    await harness.mount({ store, services: null });
    assert.ok(document.querySelector('[data-publish-module]') === null, 'closed until shown');
    harness.component.show();
    await settle();
    assert.ok(document.querySelector('[data-publish-module]'));
    assert.deepEqual([calls.environment, calls.records], [1, 1]);
    document.querySelector('[data-publish-cancel]').click();
    await settle();
    assert.ok(document.querySelector('[data-publish-module]') === null, 'Cancel closes it');
    harness.component.show();
    await settle();
    assert.deepEqual([calls.environment, calls.records], [2, 2]);
  });

  it('Download reaches the store publish, never its plan', async () => {
    const { store, calls } = fakeStore();
    await harness.mount({ store, services: null });
    harness.component.show();
    await settle();
    await untilAvailable(document.querySelector('[data-publish-download]'));
    const plans = calls.plan;
    document.querySelector('[data-publish-download]').click();
    await settle();
    assert.equal(calls.publish.length, 1);
    assert.deepEqual(calls.publish[0].selections, [{ systemId: 'sys-a', exportVersion: '1.0.0' }]);
    assert.equal(calls.plan, plans, 'Download plans nothing');
    assert.ok(document.querySelector('[data-publish-module]') === null, 'success closes it');
  });
});
