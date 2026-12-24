/**
 * Each engine reader of a composed task's mode sees its system's stored mode, not the mode the
 * task authors: the listing's check-off block and d100 drop gate, the versioned check descriptor's
 * slot, and the progressive complications gate. A system with no stored mode is d100 in an
 * upgraded world and, below the upgrade, has no mode, so the listing blocks every task.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import { GATHERING_SYSTEM_MODE_VERSION } from '../src/systems/gatheringResolutionMode.js';
import { GatheringRichStateService } from '../src/systems/GatheringRichStateService.js';

import { COMPONENTS, systemCheck } from './fixtures/gatheringModeWorldCases.js';

const viewer = { id: 'user-1', isGM: false };
const actor = { id: 'actor-1', uuid: 'Actor.actor-1', name: 'Gatherer', items: [] };
// A d100 task that also authors a two-stage group, so every mode has what it reads.
const TASK = {
  id: 'task-1',
  name: 'Forage',
  enabled: true,
  resolutionMode: 'd100',
  dropRows: [{ id: 'row-1', componentId: 'scrap', quantity: 1, dropRate: 60, enabled: true }],
  resultGroups: [
    {
      id: 'stages',
      name: 'Stages',
      results: [
        { id: 'stage-1', componentId: 'scrap', quantity: 1 },
        { id: 'stage-2', componentId: 'ore', quantity: 1 },
      ],
    },
  ],
};

/** An engine over one automatic environment composed from `slice` by the real rich state, in a
 * world at `migrationVersion`. */
function world({
  slice = {},
  check = {},
  selectionMode = 'targeted',
  migrationVersion = GATHERING_SYSTEM_MODE_VERSION,
} = {}) {
  const config = { systems: { sys: { tasks: [structuredClone(TASK)], ...slice } } };
  const settings = { gatheringConfig: config, migrationVersion };
  const rich = new GatheringRichStateService({ getSetting: (key) => settings[key] ?? null });
  const gatheringCraftingCheck = { ...systemCheck(), ...check };
  gatheringCraftingCheck.progressive = {
    ...gatheringCraftingCheck.progressive,
    rollFormula: '2d6',
  };
  const system = {
    id: 'sys',
    enabled: true,
    features: { gathering: true },
    components: COMPONENTS,
    gatheringCraftingCheck,
  };
  const raw = {
    id: 'env',
    craftingSystemId: 'sys',
    enabled: true,
    selectionMode,
    compositionMode: 'automatic',
    tasks: [],
    events: [],
    conditions: {},
  };
  const engine = new GatheringEngine({
    localize: (key) => key,
    getSystems: () => [system],
    environmentStore: { list: () => [raw], get: () => raw },
    richState: {
      composeEnvironment: rich.composeEnvironment.bind(rich),
      previewDropBreakdown: rich.previewDropBreakdown.bind(rich),
    },
    getSelectableActors: () => [actor],
    isActorSelectable: () => true,
    isGamePaused: () => false,
    evaluator: { evaluateVisibility: async () => ({ visible: true }) },
    sceneAccess: { canAttempt: () => ({ allowed: true }) },
    runManager: {
      getActiveRuns: () => [],
      getRunHistory: () => [],
      findActiveRunForTask: () => null,
    },
    toolAvailability: { check: () => ({ available: true, missing: [], failedRequirements: [] }) },
  });
  const environment = rich.composeEnvironment(raw, system);
  return { engine, system, environment, task: environment.tasks[0] };
}

const CHECK_OFF = [
  ['targeted', { taskId: TASK.id }],
  ['blind', null],
];
for (const [selectionMode, data] of CHECK_OFF) {
  test(`a ${selectionMode} listing blocks a check-off task with the start gate's reason`, async () => {
    const slice = { resolutionMode: 'routed' };
    const off = world({ slice, check: { enabled: false }, selectionMode });
    const listing = await off.engine.listForActor({ viewer, actor });
    const [entry] = listing.environments[0].tasks;
    assert.deepEqual(
      entry.blockedReasons.map((reason) => [reason.code, reason.data]),
      [['GATHERING_CHECK_OFF', data]]
    );
    assert.equal(listing.attemptable, false);
    const on = await world({ slice, selectionMode }).engine.listForActor({ viewer, actor });
    assert.deepEqual(on.environments[0].tasks[0].blockedReasons, [], 'negative control');
  });
}

for (const selectionMode of ['targeted', 'blind']) {
  test(`below the upgrade, a ${selectionMode} listing blocks a system with no stored mode`, async () => {
    const pending = world({ selectionMode, migrationVersion: '1.37.0' });
    const listing = await pending.engine.listForActor({ viewer, actor });
    const [entry] = listing.environments[0].tasks;
    assert.deepEqual(
      entry.blockedReasons.map((reason) => reason.code),
      ['GATHERING_NOT_UPGRADED']
    );
    assert.equal(listing.attemptable, false);
    const upgraded = await world({ selectionMode }).engine.listForActor({ viewer, actor });
    assert.deepEqual(upgraded.environments[0].tasks[0].blockedReasons, [], 'negative control');
  });
}

for (const [label, slice, mode, rows] of [
  ['an upgraded system with no stored mode', {}, 'd100', 1],
  ['a d100 task in a routed system', { resolutionMode: 'routed' }, 'routed', 0],
]) {
  test(`the drop breakdown previews d100 rows only in d100: ${label}`, async () => {
    const { engine } = world({ slice });
    const breakdown = await engine.getTaskDropBreakdown({
      environmentId: 'env',
      taskId: TASK.id,
      viewer,
    });
    assert.equal(breakdown.resolutionMode, mode);
    assert.equal(breakdown.drops.length, rows);
  });
}

for (const [label, slice, mode, formula] of [
  ['no stored mode, upgraded', {}, 'd100', ''],
  ['stored routed', { resolutionMode: 'routed' }, 'routedByCheck', '1d20'],
  ['stored progressive', { resolutionMode: 'progressive' }, 'progressive', '2d6'],
]) {
  test(`the versioned check descriptor rolls the resolved mode's slot: ${label}`, () => {
    const { engine, system, environment, task } = world({ slice });
    const { publicPrompt } = engine._versionedCheckDescriptor({
      actor: null,
      run: {},
      system,
      environment,
      task,
    });
    assert.equal(publicPrompt.mode, mode);
    assert.equal(publicPrompt.formula, formula);
  });
}

for (const [label, slice, fires] of [
  ['no stored mode, upgraded', {}, false],
  ['stored routed', { resolutionMode: 'routed' }, false],
  ['stored progressive', { resolutionMode: 'progressive' }, true],
]) {
  test(`complications fire only for a progressive resolution: ${label}`, async () => {
    const { engine, system, task } = world({ slice });
    const outcome = { checkResult: { resolutionMeta: { awardedResultIds: ['stage-1'] } } };
    const fired = await engine._fireComplications({ actor: null, system, task, outcome });
    assert.equal(fired !== null, fires);
  });
}
