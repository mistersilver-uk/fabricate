/**
 * The gathering draft handlers' switch-on of a task a mode conversion switched off: the row toggle
 * and the editor's Active switch both go through the store's one action, and only then does the
 * draft lose its marker.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { SvelteMap } from 'svelte/reactivity';

import { createSvelteModuleCompiler } from './helpers/compile-svelte-module.js';

const DRAFTS_PATH = 'src/ui/svelte/apps/manager/gatheringDraftHandlers.svelte.js';
const ROUTE_MODEL_PATH = 'src/ui/svelte/apps/manager/gatheringRouteModel.svelte.js';
const marker = { mode: 'routed', reason: 'otherMode' };
const TASKS = Object.freeze([
  { id: 'plain', name: 'Forage', dropRows: [] },
  { id: 'marked', name: 'Cut Icecap', enabled: false, modeSwitchOff: marker, dropRows: [] },
]);

describe('switching a switched-off task back on', () => {
  let compiler;
  let createGatheringDraftHandlers;
  let createGatheringRouteModel;

  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-gathering-switch-on-');
    ({ createGatheringDraftHandlers } = await compiler.loadWithClosure(DRAFTS_PATH));
    ({ createGatheringRouteModel } = await compiler.load(ROUTE_MODEL_PATH));
  });
  after(() => compiler.cleanup());

  /** The draft handlers over one system's tasks; `answer` is the store's switch-on reply. */
  function openHandlers(answer, gate = {}) {
    const live = new SvelteMap([
      ['viewState', { environments: [], gatheringConfig: { systems: { s1: { tasks: TASKS } } } }],
      ['system', { id: 's1', features: { gathering: true } }],
    ]);
    const calls = [];
    const confirmed = [];
    const store = {
      validateGatheringLibraryTask: () => ({ valid: true, errors: [] }),
      confirmGatheringLibraryTaskCompositionLoss: (...args) => {
        confirmed.push(args[1]);
        return true;
      },
      updateGatheringLibraryTask: async (...args) => {
        calls.push(['update', ...JSON.parse(JSON.stringify(args))]);
        await gate.update;
        return true;
      },
      switchOnGatheringTask: async (request) => {
        calls.push(['switchOn', request]);
        await gate.switchOn;
        return answer;
      },
    };
    const navRail = { expandGroup: () => {}, setGroupExpanded: () => {} };
    const gathering = createGatheringRouteModel({
      store: () => store,
      viewState: () => live.get('viewState'),
      view: () => 'environments',
      selectedSystem: () => live.get('system'),
      selectedSystemId: () => 's1',
      canShowEnvironments: () => true,
      isGatheringRoute: () => true,
      navRail: () => navRail,
      text: (_key, fallback) => fallback,
    });
    const drafts = createGatheringDraftHandlers({
      store: () => store,
      services: () => ({}),
      gathering,
      navRail: () => navRail,
      selectedSystemId: () => 's1',
      canShowEnvironments: () => true,
      isPromise: (value) => typeof value?.then === 'function',
      afterTruthyResult: (result) => result,
      confirmRouteExit: () => true,
      setActiveView: () => {},
      text: (key) => key,
    });
    return { gathering, drafts, calls, confirmed };
  }

  it('sends the row toggle of a marked task to the switch-on, and others to the update', async () => {
    const { drafts, calls } = openHandlers(true);
    await drafts.toggleGatheringTaskEnabled('s1', 'marked', true);
    drafts.toggleGatheringTaskEnabled('s1', 'plain', false);
    assert.deepEqual(calls, [
      ['switchOn', { systemId: 's1', taskId: 'marked' }],
      ['update', 's1', 'plain', { enabled: false }],
    ]);
  });

  it('drops the marker from the draft and its baseline once the store switched it on', async () => {
    const { gathering, drafts, calls } = openHandlers(true);
    drafts.editGatheringTask('marked');
    assert.equal(await drafts.updateSelectedGatheringTask({ enabled: true }), true);
    assert.deepEqual(calls, [['switchOn', { systemId: 's1', taskId: 'marked' }]]);
    assert.equal(gathering.gatheringTaskDraft.modeSwitchOff, undefined);
    assert.equal(gathering.gatheringTaskDraft.enabled, true);
    assert.equal(gathering.gatheringTaskDraftDirty, false, 'nothing is left for Save to restore');
  });

  it('leaves the draft marked and off when the store refuses', async () => {
    const { gathering, drafts } = openHandlers({ refused: 'doesNotValidate' });
    drafts.editGatheringTask('marked');
    assert.equal(await drafts.updateSelectedGatheringTask({ enabled: true }), false);
    assert.deepEqual(gathering.gatheringTaskDraft.modeSwitchOff, marker);
    assert.equal(gathering.gatheringTaskDraft.enabled, false);
  });

  it('writes a Save pressed during a switch-on only once the marker has left the draft', async () => {
    let release;
    const gate = { switchOn: new Promise((resolve) => (release = resolve)) };
    const { drafts, calls } = openHandlers(true, gate);
    drafts.editGatheringTask('marked');
    const switching = drafts.updateSelectedGatheringTask({ enabled: true });
    const saving = drafts.saveGatheringTaskDraft();
    await Promise.resolve();
    assert.deepEqual(
      calls.map(([name]) => name),
      ['switchOn'],
      'the Save waits its turn'
    );
    release();
    await switching;
    assert.equal(await saving, true);
    const draft = calls[1].at(-1);
    assert.equal(draft.modeSwitchOff, undefined);
    assert.equal(draft.enabled, true);
  });

  it('starts a switch-on pressed during a Save only once that Save resolved', async () => {
    let release;
    const gate = { update: new Promise((resolve) => (release = resolve)) };
    const { drafts, calls } = openHandlers(true, gate);
    drafts.editGatheringTask('marked');
    const saving = drafts.saveGatheringTaskDraft();
    const switching = drafts.updateSelectedGatheringTask({ enabled: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.deepEqual(
      calls.map(([name]) => name),
      ['update']
    );
    release();
    await saving;
    assert.equal(await switching, true);
    assert.deepEqual(
      calls.map(([name]) => name),
      ['update', 'switchOn']
    );
  });

  it("starts an idle Save in the caller's own tick", async () => {
    const { drafts, calls, confirmed } = openHandlers(true);
    drafts.editGatheringTask('plain');
    const saving = drafts.saveGatheringTaskDraft();
    assert.deepEqual(confirmed, ['plain'], 'the store is asked before any microtask runs');
    assert.equal(await saving, true);
    assert.deepEqual(
      calls.map(([name]) => name),
      ['update']
    );
  });
});
