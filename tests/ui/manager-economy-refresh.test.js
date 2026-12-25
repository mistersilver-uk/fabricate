/**
 * The manager's economy write refreshes the admin store's copy when the block the write returned
 * changes a switch or anything about nodes, node pool defaults included, and not for a stamina
 * formula keystroke.
 */
import assert from 'node:assert/strict';
import { after, before, it } from 'node:test';

import {
  RecordingApplicationV2,
  buildManagerWorld,
  installWorld,
} from '../fixtures/managerServicesCorpus.js';
import { withProductionApplication } from '../helpers/extension-composition-harness.js';

const STORED = { stamina: { enabled: true, max: '10' }, nodes: { enabled: true } };

let constructShell;
let release;

before(async () => {
  let resolveReady;
  const ready = new Promise((done) => {
    resolveReady = done;
  });
  let finish;
  const done = new Promise((resolve) => {
    finish = resolve;
  });
  const booted = withProductionApplication(
    {
      modulePath: '/src/ui/SvelteCraftingSystemManagerApp.svelte.js',
      exportName: 'SvelteCraftingSystemManagerApp',
      ApplicationV2: RecordingApplicationV2,
      hooks: { on: () => 1, off: () => {}, once: () => 1 },
    },
    async (app) => {
      constructShell = () => new app.constructor();
      resolveReady();
      await done;
    }
  );
  release = () => {
    finish();
    return booted;
  };
  await ready;
});

after(() => release());

/** How many refreshes one economy write makes when the service answers `answer`. */
async function refreshesFor(answer) {
  const restore = installWorld(buildManagerWorld());
  try {
    let refreshes = 0;
    const view = { gatheringConfig: { systems: { sys1: { economy: STORED } } } };
    game.fabricate.setGatheringEconomy = async () => answer;
    const app = constructShell();
    app._services = {};
    app._adminStore = {
      viewState: { subscribe: (run) => (run(view), () => {}) },
      refreshGatheringConfig: () => {
        refreshes += 1;
      },
    };
    const { services } = app._prepareSvelteProps({});
    await services.setGatheringEconomy({ systemId: 'sys1', patch: {} });
    return refreshes;
  } finally {
    restore();
  }
}

it('refreshes for a node defaults change or a switch, and not for a stamina formula', async () => {
  const defaults = { ...STORED, nodes: { enabled: true, defaults: { max: 3 } } };
  assert.equal(await refreshesFor(defaults), 1, 'a defaults change');
  assert.equal(await refreshesFor({ ...STORED, nodes: { enabled: false } }), 1, 'the nodes switch');
  const formula = { ...STORED, stamina: { enabled: true, max: '12' } };
  assert.equal(await refreshesFor(formula), 0, 'a stamina formula');
  assert.equal(await refreshesFor(null), 0, 'a write that answered nothing');
});
