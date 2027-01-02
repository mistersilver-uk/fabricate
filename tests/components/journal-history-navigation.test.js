import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { withFabricateLifecycleReplay } from '../helpers/extension-composition-harness.js';

async function buildServices(loadModule) {
  const { SvelteFabricateApp } = await loadModule('/src/ui/SvelteFabricateApp.svelte.js');
  const app = Object.create(SvelteFabricateApp.prototype);
  const services = app._buildServices();
  const calls = [];
  const record = (...entry) => {
    calls.push(entry);
  };
  services.journal = {
    kindFilter: ['gathering'],
    activeStatusFilter: 'paused',
    setActiveStatusFilter: (value) => record('status', value),
    toggleKind: (kind) => record('kind', kind),
    setSearch: (value) => record('search', value),
    load: async () => record('load'),
  };
  app._selectTab = (tab) => record('tab', tab);
  return { services, calls };
}

describe('opening a recipe history in the Journal', () => {
  it('shows every kind, searches for the recipe and then switches to the Journal tab', async () => {
    await withFabricateLifecycleReplay(async ({ loadModule }) => {
      const { services, calls } = await buildServices(loadModule);
      services.navigateToJournalHistory('Camp Hatchet');
      assert.deepEqual(calls, [
        ['kind', 'crafting'],
        ['kind', 'salvage'],
        ['kind', 'alchemy'],
        ['status', 'all'],
        ['search', 'Camp Hatchet'],
        ['tab', 'journal'],
      ]);
    });
  });

  it('asks the Journal to focus its search, and copes with a missing journal service', async () => {
    await withFabricateLifecycleReplay(async ({ loadModule }) => {
      const { services, calls } = await buildServices(loadModule);
      services.navigateToJournalHistory('Camp Hatchet');
      assert.equal(services.journalSearchFocusPending, true);
      services.journal = undefined;
      services.journalSearchFocusPending = false;
      services.navigateToJournalHistory('Camp Hatchet');
      assert.equal(services.journalSearchFocusPending, true);
      assert.deepEqual(calls.at(-1), ['tab', 'journal']);
    });
  });

  it('switches the Journal to the crafting character first when it lists another', async () => {
    await withFabricateLifecycleReplay(async ({ loadModule }) => {
      const { services, calls } = await buildServices(loadModule);
      let journalActor = 'actor-gatherer';
      services.getSelectedActorId = () => journalActor;
      services.actorBar = {
        selectScopedActor: (id) => {
          calls.push(['actor', id]);
          journalActor = id;
        },
      };
      await services.navigateToJournalHistory('Camp Hatchet', 'actor-crafter');
      assert.deepEqual(
        calls.map(([name]) => name),
        ['actor', 'load', 'kind', 'kind', 'kind', 'status', 'search', 'tab']
      );
    });
  });
});
