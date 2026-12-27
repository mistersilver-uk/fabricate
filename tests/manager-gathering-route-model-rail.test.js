/**
 * Whether the gathering task editor keeps its inspector rail, read off the route model: Overview
 * in every mode, and the tabs a mode draws its own rail body on.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { GATHERING_SYSTEM_MODE_VERSION } from '../src/systems/gatheringResolutionMode.js';

import { createSvelteModuleCompiler } from './helpers/compile-svelte-module.js';

const MODULE_PATH = 'src/ui/svelte/apps/manager/gatheringRouteModel.svelte.js';

describe('the gathering task editor rail gate', () => {
  let compiler;
  let createGatheringRouteModel;

  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-gathering-route-model-rail-');
    ({ createGatheringRouteModel } = await compiler.loadWithClosure(MODULE_PATH));
  });

  after(() => {
    compiler.cleanup();
  });

  /** A route model over Alchemy, whose gathering slice stores `mode`. */
  function modelIn(mode) {
    const viewState = {
      environments: [],
      gatheringConfig: { systems: { alchemy: { tasks: [], events: [], resolutionMode: mode } } },
    };
    const world = {
      getSetting: (key) => (key === 'migrationVersion' ? GATHERING_SYSTEM_MODE_VERSION : null),
    };
    return createGatheringRouteModel({
      store: () => ({ gatheringWorld: () => world }),
      viewState: () => viewState,
      view: () => 'gathering-task-edit',
      selectedSystem: () => ({ id: 'alchemy', features: { gathering: true } }),
      selectedSystemId: () => 'alchemy',
      canShowEnvironments: () => true,
      isGatheringRoute: () => true,
      navRail: () => ({ setGroupExpanded: () => {} }),
      text: (key) => key,
    });
  }

  it('keeps the rail on Overview always, on Results for Routed and Progressive, and on Drops and Failure for d100', () => {
    const table = ['d100', 'simple', 'routed', 'progressive'].map((mode) => {
      const model = modelIn(mode);
      const kept = ['overview', 'results', 'failure', 'validation'].filter((tab) => {
        model.gatheringTaskTab = tab;
        return model.gatheringTaskKeepsRail;
      });
      return [model.gatheringResolutionMode, kept];
    });
    assert.deepEqual(table, [
      ['d100', ['overview', 'results', 'failure']],
      ['simple', ['overview']],
      ['routed', ['overview', 'results']],
      ['progressive', ['overview', 'results']],
    ]);
  });
});
