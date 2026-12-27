/**
 * The drop rows' writers over a real gathering route model: a fixed amount that stores no formula,
 * an added row born with its component, and which rules a component switches on.
 */
import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';

import { createSvelteModuleCompiler } from './helpers/compile-svelte-module.js';

const DRAFTS_PATH = 'src/ui/svelte/apps/manager/gatheringDraftHandlers.svelte.js';
const ROUTE_MODEL_PATH = 'src/ui/svelte/apps/manager/gatheringRouteModel.svelte.js';
const ROWS = [
  { id: 'd1', quantity: 1, quantityFormula: '1d4' },
  { id: 'd2', quantity: 1 },
  { id: 'd3', quantity: 1 },
  { id: 'off', componentId: 'c1', quantity: 1, enabled: false },
];
const CONFIG = { tasks: [{ id: 't1', name: 'Herbs', dropRows: ROWS }], events: [], economy: {} };

describe('gathering drop row writers', () => {
  let compiler;
  let createGatheringDraftHandlers;
  let createGatheringRouteModel;

  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-drop-rows-handlers-');
    ({ createGatheringDraftHandlers } = await compiler.loadWithClosure(DRAFTS_PATH));
    ({ createGatheringRouteModel } = await compiler.load(ROUTE_MODEL_PATH));
  });

  after(() => compiler.cleanup());

  function open() {
    const viewState = { environments: [], gatheringConfig: { systems: { alchemy: CONFIG } } };
    const system = { id: 'alchemy', features: { gathering: true } };
    const store = {
      validateGatheringLibraryTask: () => ({ valid: true, errors: [] }),
      gatheringTaskAutopopulateFromComponent: () => ({}),
    };
    const navRail = { expandGroup: () => {}, setGroupExpanded: () => {} };
    const gathering = createGatheringRouteModel({
      store: () => store,
      viewState: () => viewState,
      view: () => 'environments',
      selectedSystem: () => system,
      selectedSystemId: () => system.id,
      canShowEnvironments: () => true,
      isGatheringRoute: () => true,
      navRail: () => navRail,
      text: (_key, fallback) => fallback,
    });
    const drafts = createGatheringDraftHandlers({
      store: () => store,
      services: () => ({ importSingleManagedItemFromDrop: async () => ({ id: 'c9' }) }),
      gathering,
      navRail: () => navRail,
      selectedSystemId: () => system.id,
      canShowEnvironments: () => true,
      isPromise: () => false,
      afterTruthyResult: (result, callback) => (result === false ? result : callback()),
      confirmRouteExit: () => true,
      setActiveView: () => {},
      text: (key) => key,
    });
    drafts.editGatheringTask('t1');
    return { gathering, drafts, rows: () => gathering.gatheringTaskDraft.dropRows };
  }

  it('removes a key written as undefined, so a fixed amount stores no formula', () => {
    const { drafts, rows } = open();
    drafts.updateGatheringTaskDrop('d1', { quantityFormula: undefined, quantity: 2 });
    assert.equal(Object.hasOwn(rows()[0], 'quantityFormula'), false);
    assert.equal(rows()[0].quantity, 2);
  });

  it('adds a row born with its component, enabled and selected', () => {
    const { gathering, drafts, rows } = open();
    const id = drafts.addGatheringTaskDrop({ componentId: 'c4' });
    const added = rows().at(-1);
    assert.deepEqual(
      [added.id, added.componentId, added.enabled, gathering.selectedGatheringDropId],
      [id, 'c4', true, id]
    );
  });

  const enabledOf = (rows, id) => rows().find((row) => row.id === id).enabled;

  it('switches a rule added empty on with its first component, and a copy of it too', () => {
    const { gathering, drafts, rows } = open();
    const id = drafts.addGatheringTaskDrop();
    drafts.duplicateGatheringTaskDrop(id);
    const copy = gathering.selectedGatheringDropId;
    drafts.updateGatheringTaskDrop(id, { quantity: 2 });
    assert.equal(enabledOf(rows, id), false, 'an amount switches nothing on');
    for (const rowId of [id, copy]) {
      drafts.updateGatheringTaskDrop(rowId, { componentId: 'c4' });
      assert.equal(enabledOf(rows, rowId), true);
    }
  });

  it('keeps a switched-off rule and its copy off when a component replaces the cleared one', () => {
    const { gathering, drafts, rows } = open();
    drafts.updateGatheringTaskDrop('off', { componentId: '' });
    drafts.duplicateGatheringTaskDrop('off');
    for (const rowId of ['off', gathering.selectedGatheringDropId]) {
      drafts.updateGatheringTaskDrop(rowId, { componentId: 'c4' });
      assert.equal(enabledOf(rows, rowId), false);
    }
  });
});
