/**
 * Opening the Journal on one recipe's finished crafts: its search names the recipe, and a kind
 * filter that would hide crafting runs is cleared.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';

let compiler;
let createJournalStore;

const finished = (id, title, activityKind = 'crafting') => ({
  id,
  key: `key-${id}`,
  runType: activityKind === 'gathering' ? 'gathering' : 'crafting',
  activityKind,
  derivedStatus: 'succeeded',
  names: { title, subtitle: '' },
  actions: { dismiss: true },
  finishedAt: 10,
});

function services(history) {
  return {
    getWorldTime: () => 100,
    getSelectedActorId: () => 'actor-1',
    listJournalForActor: async () => ({
      selectedActorId: 'actor-1',
      selectedActorUuid: 'Actor.actor-1',
      counts: { active: 0, history: history.length },
      activeRuns: [],
      history,
    }),
    localize: (key) => key,
  };
}

describe('journal store opened on a recipe', () => {
  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-journal-history-');
    ({ createJournalStore } = await compiler.loadWithClosure(
      'src/ui/svelte/stores/journalStore.svelte.js'
    ));
  });
  after(() => compiler?.cleanup?.());

  it('lists only that recipe once the kinds are shown and the search is set', async () => {
    const store = createJournalStore({
      services: services([
        finished('a', 'Camp Hatchet'),
        finished('b', 'Camp Shovel'),
        finished('c', 'Camp Hatchet', 'gathering'),
      ]),
    });
    await store.load();
    store.toggleKind('crafting');
    flushSync();
    assert.equal(store.historyCount, 1, 'the hidden kind leaves only the gathering run');

    store.toggleKind('crafting');
    store.setSearch('Camp Hatchet');
    flushSync();
    assert.equal(store.search, 'Camp Hatchet');
    assert.deepEqual(
      store.historyPageItems.map((entry) => entry.id).sort((a, b) => a.localeCompare(b)),
      ['a', 'c']
    );
  });
});
