/**
 * Checks › Gathering's two d100 slots in the route model: the failure rule stages under the page's
 * Save and saves with the gathering check only in d100, and Modifier mode stages too, saves through
 * the gathering rules, keeps a refused value staged, reseeds on a system switch, and while clean
 * follows a change Gathering settings › Rules made; Outcomes' odds read the route's tasks,
 * components and rules. The system, mode and rules sit in a `SvelteMap`; `reseed()` is called where the shell's `$effect`
 * would run it.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { SvelteMap } from 'svelte/reactivity';

import { flushSync } from '../node_modules/svelte/src/index-client.js';

import { createSvelteModuleCompiler } from './helpers/compile-svelte-module.js';

const MODULE_PATH = 'src/ui/svelte/apps/manager/checks/checksRouteModel.svelte.js';
const CLONE_PATH = 'src/ui/svelte/apps/manager/checks/checkDraftClone.js';
// A trigger as the list emits it: effect keys in the order a GM clicked them, not the clone's.
const CLICKED = Object.freeze({
  forceEventId: 'storm',
  stamina: { mode: 'change', amount: 2 },
  id: 'face',
  dropChanceShift: 10,
  condition: { type: 'd100Face', operator: '==', value: 40 },
});

const SYSTEM = Object.freeze({
  id: 'herbalism',
  resolutionMode: 'simple',
  features: { gathering: true },
  gatheringCraftingCheck: { enabled: true, d100: { failureRule: 'natural1', failureBelow: 5 } },
});

describe('the d100 slots of Checks › Gathering', () => {
  let compiler;
  let createChecksRouteModel;
  let withCheckBreakage;

  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-checks-d100-slots-');
    ({ createChecksRouteModel } = await compiler.loadWithClosure(MODULE_PATH));
    ({ withCheckBreakage } = await compiler.loadWithClosure(CLONE_PATH));
  });
  after(() => compiler.cleanup());

  /** A model over a live system, mode and rules, logging every store write. */
  function openModel({
    mode = 'd100',
    rules = { dropModifierMode: 'additive' },
    refuseRules = 0,
  } = {}) {
    const live = new SvelteMap([
      ['system', SYSTEM],
      ['mode', mode],
      ['rules', rules],
    ]);
    const calls = [];
    let refused = 0;
    // Each write lands in the live system or rules, as storage does: a save reads it back.
    const storeCheck = (slot, value) => {
      const system = live.get('system');
      const check = { ...system.gatheringCraftingCheck, [slot]: value };
      live.set('system', { ...system, gatheringCraftingCheck: check });
    };
    const store = {
      saveGatheringCheckD100: (d100) => {
        calls.push(['d100', d100]);
        storeCheck('d100', d100);
      },
      saveGatheringCheckSimple: (simple) => {
        calls.push(['simple', simple]);
        storeCheck('simple', simple);
      },
      updateGatheringRules: (systemId, patch) => {
        calls.push(['rules', systemId, patch]);
        refused += 1;
        if (refused <= refuseRules) throw new Error('refused');
        live.set('rules', { ...live.get('rules'), ...patch });
      },
    };
    const model = createChecksRouteModel({
      store: () => store,
      selectedSystem: () => live.get('system'),
      selectedSystemId: () => live.get('system').id,
      gatheringResolutionMode: () => live.get('mode'),
      gatheringConfig: () => ({ rules: live.get('rules') }),
      gatheringTasks: () => live.get('tasks') ?? [],
      components: () => live.get('components') ?? [],
      currentView: () => 'checks-gathering',
    });
    const bag = () => model.gatheringCheckProps.gatheringCheck;
    return { live, calls, model, bag };
  }

  it('reads the stored rule and Modifier mode into the page drafts', () => {
    const { bag } = openModel({ rules: { dropModifierMode: 'multiplicative' } });
    assert.deepEqual(bag().drafts.d100, { failureRule: 'natural1', failureBelow: 5 });
    assert.equal(bag().drafts.dropModifierMode, 'multiplicative');
  });

  it("hands Outcomes' odds the route's tasks, components and gathering rules", () => {
    const { bag, live } = openModel({ rules: { rewardSelectionMode: 'allDrops' } });
    const tasks = [{ id: 'forage', dropRows: [] }];
    const components = [{ id: 'herb', name: 'Herb' }];
    live.set('tasks', tasks);
    live.set('components', components);
    flushSync();
    assert.deepEqual(bag().odds, { tasks, components, rules: { rewardSelectionMode: 'allDrops' } });
  });

  it('stages the failure rule and saves it with the gathering check on Save', async () => {
    const { model, bag, calls } = openModel();
    bag().update.d100({ failureRule: 'threshold', failureBelow: 12 });
    flushSync();
    assert.equal(model.checksDirty, true, 'staged, not written');
    assert.deepEqual(calls, []);
    assert.equal(await model.saveChecks(), true);
    assert.deepEqual(calls, [['d100', { failureRule: 'threshold', failureBelow: 12 }]]);
    flushSync();
    assert.equal(model.checksDirty, false);
  });

  it('reads clean once a trigger is saved, whatever order its effects were set in', async () => {
    const { model, bag } = openModel();
    const staged = (triggers) => withCheckBreakage('d100', bag().drafts.d100, { triggers });
    bag().update.d100(staged([CLICKED]));
    flushSync();
    assert.equal(await model.saveChecks(), true);
    flushSync();
    assert.equal(model.checksDirty, false, 'the saved draft is its own baseline');
    bag().update.d100(staged([]));
    bag().update.d100(staged([CLICKED]));
    bag().update.d100(staged(bag().drafts.d100.checkBreakage.triggers));
    flushSync();
    assert.equal(model.checksDirty, false, 'the same list again is no change');
  });

  it('reads clean once a Simple trigger is saved, in any click order', async () => {
    const { model, bag, calls } = openModel({ mode: 'simple' });
    const { condition, id, stamina } = CLICKED;
    const trigger = { stamina, id, condition: { ...condition, type: 'rollTotal' } };
    bag().update.simple(withCheckBreakage('simple', bag().drafts.simple, { triggers: [trigger] }));
    flushSync();
    assert.equal(await model.saveChecks(), true);
    assert.equal(calls[0][0], 'simple');
    flushSync();
    assert.equal(model.checksDirty, false);
  });

  it('reads clean after a trigger is added and then removed', () => {
    const { model, bag } = openModel();
    bag().update.d100(withCheckBreakage('d100', bag().drafts.d100, { triggers: [CLICKED] }));
    flushSync();
    assert.equal(model.checksDirty, true);
    bag().update.d100(withCheckBreakage('d100', bag().drafts.d100, { triggers: [] }));
    flushSync();
    assert.equal(model.checksDirty, false, 'an emptied list is no list');
  });

  it('leaves a staged failure rule unsaved and clean outside d100, where it is not drawn', async () => {
    const { model, bag, calls, live } = openModel();
    bag().update.d100({ failureRule: 'none', failureBelow: 5 });
    live.set('mode', 'routed');
    flushSync();
    assert.equal(model.checksDirty, false);
    await model.saveChecks();
    assert.deepEqual(calls, []);
  });

  it('stages Modifier mode and saves it through the gathering rules of the system', async () => {
    const { model, bag, calls } = openModel();
    bag().update.dropModifierMode('multiplicative');
    flushSync();
    assert.equal(model.checksDirty, true);
    assert.deepEqual(calls, []);
    assert.equal(await model.saveChecks(), true);
    assert.deepEqual(calls, [['rules', 'herbalism', { dropModifierMode: 'multiplicative' }]]);
  });

  it('keeps a refused Modifier mode staged, and a second Save retries it alone', async () => {
    const { model, bag, calls } = openModel({ refuseRules: 1 });
    bag().update.d100({ failureRule: 'threshold', failureBelow: 30 });
    bag().update.dropModifierMode('multiplicative');
    flushSync();
    const quiet = console.error;
    console.error = () => {};
    try {
      assert.equal(await model.saveChecks(), false, 'the Save reports the refusal');
    } finally {
      console.error = quiet;
    }
    flushSync();
    assert.equal(model.checksDirty, true, 'Modifier mode is still unsaved');
    assert.equal(bag().drafts.dropModifierMode, 'multiplicative', 'and keeps its staged value');

    calls.length = 0;
    assert.equal(await model.saveChecks(), true);
    assert.deepEqual(calls, [['rules', 'herbalism', { dropModifierMode: 'multiplicative' }]]);
    flushSync();
    assert.equal(model.checksDirty, false);
  });

  it('drops both staged d100 drafts for the next system when the system switches', () => {
    const { model, bag, live } = openModel();
    bag().update.d100({ failureRule: 'threshold', failureBelow: 30 });
    bag().update.dropModifierMode('multiplicative');
    flushSync();
    live.set('system', {
      ...SYSTEM,
      id: 'forestry',
      gatheringCraftingCheck: { enabled: true, d100: { failureRule: 'none', failureBelow: 5 } },
    });
    live.set('rules', { dropModifierMode: 'additive' });
    flushSync();
    model.reseed();
    flushSync();
    assert.deepEqual(bag().drafts.d100, { failureRule: 'none', failureBelow: 5 });
    assert.equal(bag().drafts.dropModifierMode, 'additive');
    assert.equal(model.checksDirty, false, 'nothing of the last system reads unsaved');
  });

  it('follows a Modifier mode changed elsewhere while clean, and keeps a staged one', () => {
    const clean = openModel();
    clean.live.set('rules', { dropModifierMode: 'multiplicative' });
    flushSync();
    clean.model.reseed();
    flushSync();
    assert.equal(clean.bag().drafts.dropModifierMode, 'multiplicative', 'the clean slot follows');
    assert.equal(clean.model.checksDirty, false, 'and stays clean');

    // Staged, the slot keeps its edit; once the rules hold the same value it has nothing to save.
    const staged = openModel();
    staged.bag().update.dropModifierMode('multiplicative');
    flushSync();
    assert.equal(staged.model.checksDirty, true);
    staged.live.set('rules', { dropModifierMode: 'multiplicative' });
    flushSync();
    staged.model.reseed();
    flushSync();
    assert.equal(staged.bag().drafts.dropModifierMode, 'multiplicative');
    assert.equal(staged.model.checksDirty, false, 'the same value on both sides is no change');
  });
});
