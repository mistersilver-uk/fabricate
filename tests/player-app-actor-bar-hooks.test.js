import assert from 'node:assert/strict';
import test from 'node:test';

import { withProductionApplication } from './helpers/extension-composition-harness.js';

// The player app's actor-bar refresh hooks: the player-character-types setting's
// live propagation wiring. The GM ticks the box; every consuming surface must re-project WITHOUT a
// reload. The shared `createSetting`/`updateSetting` listener is driven after a real boot by
// `tests/setting-change-bridge.test.js`, and the manager's roster republish by
// `tests/ui/manager-services-equivalence.test.js`; the player app is driven here.

test(
  'the player app refreshes its actor bar on the hook, and releases it on close',
  { timeout: 300_000 },
  async () => {
    const registered = [];
    const released = [];
    const hooks = {
      on: (hook, handler) => {
        registered.push([hook, handler]);
        return registered.length;
      },
      off: (hook, id) => {
        released.push([hook, id]);
      },
      once: () => 0,
    };
    await withProductionApplication(
      {
        modulePath: '/src/ui/SvelteFabricateApp.svelte.js',
        exportName: 'SvelteFabricateApp',
        ApplicationV2: class {},
        hooks,
      },
      (app) => {
        const refreshed = [];
        app._services = {
          actorBar: {
            refreshSelectableActors: () => {
              refreshed.push('refresh');
            },
          },
        };
        app._refreshExtensionSurfaces = () => {};
        app._registerHooks();
        const id = registered.findIndex(
          ([hook]) => hook === 'fabricate.playerCharacterTypesChanged'
        );
        assert.notEqual(id, -1, 'the app subscribes to the player-character-types hook');
        registered[id][1]();
        assert.deepEqual(refreshed, ['refresh'], 'and re-seeds the actor bar when it fires');
        const ownership = registered.findIndex(([hook]) => hook === 'updateActor');
        assert.notEqual(ownership, -1, 'the app subscribes to ownership changes');
        registered[ownership][1]({ pack: null, isToken: false }, { ownership: {} });
        assert.deepEqual(refreshed, ['refresh', 'refresh'], 'and re-seeds the actor bar on one');
        app._removeHooks();
        assert.ok(
          released.some(
            ([hook, handle]) =>
              hook === 'fabricate.playerCharacterTypesChanged' && handle === id + 1
          ),
          'closing releases the SAME subscription'
        );
        assert.ok(
          released.some(([hook, handle]) => hook === 'updateActor' && handle === ownership + 1),
          'closing releases the ownership subscription too'
        );
      }
    );
  }
);
