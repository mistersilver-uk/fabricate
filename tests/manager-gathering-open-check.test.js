/** A d100 task's Failure tab opens Checks › Gathering only when the route exit allows it. */
import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';

import { createSvelteModuleCompiler } from './helpers/compile-svelte-module.js';

const DRAFTS_PATH = 'src/ui/svelte/apps/manager/gatheringDraftHandlers.svelte.js';

function afterTruthyResult(result, callback) {
  if (result !== false) callback();
  return result;
}

describe('openGatheringCheck', () => {
  let compiler;
  let createGatheringDraftHandlers;

  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-gathering-open-check-');
    ({ createGatheringDraftHandlers } = await compiler.loadWithClosure(DRAFTS_PATH));
  });

  after(() => {
    compiler.cleanup();
  });

  /** The draft handlers over a stub route model, with each asked exit and committed route logged. */
  function openDrafts(exit) {
    const exits = [];
    const views = [];
    const drafts = createGatheringDraftHandlers({
      store: () => ({}),
      services: () => ({}),
      gathering: {},
      navRail: () => ({ expandGroup: () => {}, setGroupExpanded: () => {} }),
      selectedSystemId: () => 'alchemy',
      canShowEnvironments: () => true,
      isPromise: () => false,
      afterTruthyResult,
      confirmRouteExit: (view) => {
        exits.push(view);
        return exit;
      },
      setActiveView: (view) => {
        views.push(view);
      },
      text: (key) => key,
    });
    return { drafts, exits, views };
  }

  it('asks to leave for the gathering check, then routes there', () => {
    const { drafts, exits, views } = openDrafts(true);
    drafts.openGatheringCheck();
    assert.deepEqual(exits, ['checks-gathering']);
    assert.deepEqual(views, ['checks-gathering']);
  });

  it('commits no route when the exit is refused', () => {
    const { drafts, exits, views } = openDrafts(false);
    drafts.openGatheringCheck();
    assert.deepEqual(exits, ['checks-gathering']);
    assert.deepEqual(views, []);
  });
});
