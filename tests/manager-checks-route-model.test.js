/**
 * The Checks Studio's route model. The selected system, the gathering mode and the
 * route sit in a `SvelteMap` behind their thunks, as the shell's `$derived` values do, so a switch
 * after construction is visible to the model's own deriveds. `reseed()` is called by hand where the
 * shell's `$effect` would run it.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SvelteMap } from 'svelte/reactivity';
import { writable } from 'svelte/store';

import { flushSync } from '../node_modules/svelte/src/index-client.js';
import { createSvelteModuleCompiler } from './helpers/compile-svelte-module.js';
import { convertCountingFormula } from '../src/ui/svelte/apps/manager/checks/countFormulaConversion.js';

const MODULE_PATH = 'src/ui/svelte/apps/manager/checks/checksRouteModel.svelte.js';

const SAVES = Object.freeze([
  'setAlchemyCheckMode',
  'saveCraftingCheckActive',
  'saveCraftingCheckRouted',
  'saveCraftingCheckSimple',
  'saveCraftingCheckProgressive',
  'saveSalvageCheckActive',
  'saveSalvageCheckRouted',
  'saveSalvageCheckProgressive',
  'saveSalvageCheckSimple',
  'saveGatheringCheckActive',
  'saveGatheringCheckRouted',
  'saveGatheringCheckProgressive',
  'saveGatheringCheckSimple',
]);

const SYSTEM = Object.freeze({
  id: 'alchemy',
  resolutionMode: 'simple',
  salvageResolutionMode: 'simple',
  features: { salvage: true, gathering: true },
  craftingCheck: { enabled: true, simple: { rollFormula: '1d20', dc: 12 } },
  salvageCraftingCheck: { enabled: true, simple: { rollFormula: '1d12', dc: 10 } },
  gatheringCraftingCheck: {
    enabled: true,
    routed: { rollFormula: '2d6', relativeOutcomes: [{ id: 'g', name: 'Vein', success: true }] },
  },
});

describe('checksRouteModel', () => {
  let compiler;
  let createChecksRouteModel;

  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-checks-route-model-');
    ({ createChecksRouteModel } = await compiler.loadWithClosure(MODULE_PATH));
  });

  after(() => {
    compiler.cleanup();
  });

  /** One model over a live system, gathering mode and route, with every store save logged. */
  function openModel({
    system = SYSTEM,
    gatheringMode = 'routed',
    results = {},
    components = () => [],
    gatheringTasks = () => [],
    fromSystem = false,
    modifiers = [],
    viewState,
    gatheringConfig,
  } = {}) {
    const live = new SvelteMap([
      ['system', system],
      ['gatheringMode', gatheringMode],
      ['view', 'checks-crafting'],
    ]);
    const calls = [];
    const store = Object.fromEntries(
      SAVES.map((name) => [
        name,
        (value) => {
          calls.push([name, JSON.parse(JSON.stringify(value))]);
          return results[name];
        },
      ])
    );
    store.saveAlchemyConfig = (config) => calls.push(['saveAlchemyConfig', config]);
    store.viewState = viewState;
    const model = createChecksRouteModel({
      store: () => store,
      selectedSystem: () => live.get('system'),
      selectedSystemId: () => live.get('system')?.id || '',
      salvageResolutionMode: () => live.get('system')?.salvageResolutionMode || 'simple',
      gatheringResolutionMode: () => live.get('gatheringMode'),
      gatheringModeFromSystem: () => fromSystem,
      selectedSystemModifiers: () => modifiers,
      currentView: () => live.get('view'),
      components,
      gatheringTasks,
      gatheringConfig,
    });
    return { model, live, calls, store };
  }

  const withFormula = (draft, rollFormula) => ({ ...draft, rollFormula });

  function switchSystem(live, model, patch) {
    live.set('system', { ...live.get('system'), ...patch });
    flushSync();
    model.reseed();
    flushSync();
  }

  it('seeds every draft from the selected system and reads clean', () => {
    const { model } = openModel();

    assert.equal(model.checkSimpleDraft.rollFormula, '1d20');
    assert.equal(model.salvageSimpleDraft.rollFormula, '1d12');
    assert.equal(model.gatheringRoutedDraft.rollFormula, '2d6');
    assert.equal(model.alchemyCheckModeDraft, 'none');
    assert.equal(model.craftingCheckMode, 'simple');
    assert.deepEqual(model.checksDirtyActivities, []);
    assert.equal(model.checksDirty, false);
  });

  it('dirties an activity only through the slot it rolls', () => {
    const { model } = openModel();

    model.onUpdateCraftingCheckProgressive(withFormula(model.checkProgressiveDraft, '3d6'));
    model.onUpdateSalvageCheckRouted(withFormula(model.salvageRoutedDraft, '3d6'));
    flushSync();
    assert.deepEqual(model.checksDirtyActivities, [], 'a slot the mode does not roll is inert');

    model.onUpdateSalvageCheckSimple(withFormula(model.salvageSimpleDraft, '1d12 + 1'));
    model.onUpdateCraftingCheckSimple(withFormula(model.checkSimpleDraft, '1d20 + 1'));
    flushSync();
    assert.deepEqual(model.checksDirtyActivities, ['crafting', 'salvage'], 'in activity order');
    assert.equal(model.checksDirty, true);
    assert.equal(model.checksNavItems.find((item) => item.id === 'salvage').dirty, true);
  });

  it('reseeds every draft on a system switch, and only crafting on a mode change', () => {
    const { model, live } = openModel();
    model.onUpdateCraftingCheckSimple(withFormula(model.checkSimpleDraft, 'staged'));
    model.onUpdateSalvageCheckSimple(withFormula(model.salvageSimpleDraft, 'staged'));
    flushSync();

    switchSystem(live, model, { craftingCheck: { simple: { rollFormula: 'refreshed' } } });
    assert.equal(
      model.checkSimpleDraft.rollFormula,
      'staged',
      'a same-system refresh keeps drafts'
    );

    switchSystem(live, model, {
      resolutionMode: 'routedByIngredients',
      craftingCheck: { simple: { rollFormula: '1d8' } },
    });
    assert.equal(model.checkSimpleDraft.rollFormula, '1d8', 'a mode change reseeds crafting');
    assert.equal(model.salvageSimpleDraft.rollFormula, 'staged', 'and leaves salvage alone');
    assert.deepEqual(model.checksDirtyActivities, ['salvage']);

    switchSystem(live, model, {
      id: 'smithing',
      salvageCraftingCheck: { simple: { rollFormula: '1d4' } },
      gatheringCraftingCheck: { routed: { rollFormula: '4d4' } },
    });
    assert.equal(model.salvageSimpleDraft.rollFormula, '1d4', 'a switch reseeds salvage');
    assert.equal(model.gatheringRoutedDraft.rollFormula, '4d4', 'and gathering');
    assert.deepEqual(model.checksDirtyActivities, [], 'against a new baseline');
  });

  it('reseeds a gathering Simple draft on a system switch, and keeps it on a refresh', () => {
    const { model, live } = openModel({
      gatheringMode: 'simple',
      system: {
        ...SYSTEM,
        gatheringCraftingCheck: { enabled: true, simple: { rollFormula: '1d20', dc: 15 } },
      },
    });
    const bag = () => model.gatheringCheckProps.gatheringCheck;
    bag().update.simple(withFormula(bag().drafts.simple, 'staged'));
    flushSync();
    assert.deepEqual(model.checksDirtyActivities, ['gathering']);

    switchSystem(live, model, { gatheringCraftingCheck: { simple: { rollFormula: 'refreshed' } } });
    assert.equal(bag().drafts.simple.rollFormula, 'staged', 'a same-system refresh keeps it');

    switchSystem(live, model, {
      id: 'foraging',
      gatheringCraftingCheck: { enabled: true, simple: { rollFormula: '1d8', dc: 10 } },
    });
    assert.equal(bag().drafts.simple.rollFormula, '1d8', 'a switch reseeds it');
    assert.deepEqual(model.checksDirtyActivities, [], 'against a new baseline');
  });

  it('raises the saving flag for the save in flight and rebaselines when it lands', async () => {
    let land;
    const { model, store, calls } = openModel();
    store.saveCraftingCheckSimple = (draft) => {
      calls.push(['saveCraftingCheckSimple', draft.rollFormula]);
      return new Promise((resolve) => {
        land = resolve;
      });
    };
    model.onUpdateCraftingCheckSimple(withFormula(model.checkSimpleDraft, '1d20 + 2'));
    flushSync();

    const saving = model.saveChecks();
    flushSync();
    assert.equal(model.checksSaving, true, 'saving while the store call is pending');
    land(undefined);
    assert.equal(await saving, true);
    flushSync();
    assert.equal(model.checksSaving, false);
    assert.deepEqual(model.checksDirtyActivities, [], 'a landed save rebaselines');
    assert.deepEqual(calls, [['saveCraftingCheckSimple', '1d20 + 2']]);
  });

  it('keeps an edit made while a save is in flight staged, and the next save writes it', async () => {
    let land;
    const { model, store, calls } = openModel();
    store.saveCraftingCheckSimple = (draft) => {
      calls.push(['saveCraftingCheckSimple', draft.rollFormula]);
      return new Promise((resolve) => {
        land = resolve;
      });
    };
    model.onUpdateCraftingCheckSimple(withFormula(model.checkSimpleDraft, '1d20 + 2'));
    flushSync();
    const saving = model.saveChecks();
    flushSync();
    model.onUpdateCraftingCheckSimple(withFormula(model.checkSimpleDraft, '1d20 + 5'));
    flushSync();
    land(undefined);
    assert.equal(await saving, true);
    flushSync();
    assert.deepEqual(model.checksDirtyActivities, ['crafting'], 'the later edit stays unsaved');
    assert.equal(model.checkSimpleDraft.rollFormula, '1d20 + 5');

    const again = model.saveChecks();
    flushSync();
    land(undefined);
    assert.equal(await again, true);
    flushSync();
    assert.deepEqual(model.checksDirtyActivities, []);
    assert.deepEqual(calls, [
      ['saveCraftingCheckSimple', '1d20 + 2'],
      ['saveCraftingCheckSimple', '1d20 + 5'],
    ]);
  });

  it('leaves the next system clean when a save lands after a system switch', async () => {
    let land;
    const { model, live, store } = openModel();
    store.saveCraftingCheckSimple = () => new Promise((resolve) => (land = resolve));
    model.onUpdateCraftingCheckSimple(withFormula(model.checkSimpleDraft, '1d20 + 2'));
    flushSync();
    const saving = model.saveChecks();
    flushSync();
    switchSystem(live, model, {
      id: 'smithing',
      craftingCheck: { simple: { rollFormula: '3d6' } },
    });
    land(undefined);
    await saving;
    flushSync();
    assert.deepEqual(model.checksDirtyActivities, []);
    model.discardChecksDrafts();
    flushSync();
    assert.equal(model.checkSimpleDraft.rollFormula, '3d6', 'discard keeps the open system');
  });

  it('answers false and keeps the draft dirty when a store save refuses', async () => {
    const { model } = openModel({ results: { saveSalvageCheckSimple: false } });
    model.onUpdateSalvageCheckSimple(withFormula(model.salvageSimpleDraft, '1d12 + 4'));
    flushSync();

    assert.equal(await model.saveChecks(), false);
    flushSync();
    assert.deepEqual(model.checksDirtyActivities, ['salvage']);
    assert.equal(model.checksSaving, false);
  });

  it('saves nothing without a selected system', async () => {
    const { model, live, calls } = openModel();
    model.onUpdateCraftingCheckSimple(withFormula(model.checkSimpleDraft, '1d20 + 9'));
    live.set('system', { ...SYSTEM, id: '' });
    flushSync();

    assert.equal(await model.saveChecks(), true);
    assert.deepEqual(calls, [], 'the id is read at save time, not at construction');
  });

  it('discards every staged draft back to its baseline', () => {
    const { model } = openModel();
    model.onUpdateCraftingCheckSimple(withFormula(model.checkSimpleDraft, 'x'));
    model.onUpdateGatheringCheckRouted(withFormula(model.gatheringRoutedDraft, 'y'));
    model.onToggleCheckActive('salvage', false);
    flushSync();
    assert.deepEqual(model.checksDirtyActivities, ['crafting', 'salvage', 'gathering']);

    model.discardChecksDrafts();
    flushSync();
    assert.deepEqual(model.checksDirtyActivities, []);
    assert.equal(model.checkSimpleDraft.rollFormula, '1d20');
    assert.equal(model.checkActivation.salvage.enabled, true);
  });

  it('keeps a stored-off d100 switch live while its staged flag goes on and off again', () => {
    const { model } = openModel({
      system: {
        ...SYSTEM,
        gatheringCraftingCheck: { ...SYSTEM.gatheringCraftingCheck, enabled: false },
      },
      gatheringMode: 'd100',
      fromSystem: true,
    });
    const read = () => {
      const { locked, enabled, blocker } = model.checkActivation.gathering;
      return { locked, enabled, blocked: Boolean(blocker) };
    };
    assert.deepEqual(read(), { locked: null, enabled: false, blocked: true });
    model.onToggleCheckActive('gathering', true);
    flushSync();
    assert.deepEqual(
      read(),
      { locked: null, enabled: true, blocked: false },
      'staged on, not locked'
    );
    model.onToggleCheckActive('gathering', false);
    flushSync();
    assert.deepEqual(read(), { locked: null, enabled: false, blocked: true }, 'staged off again');
    assert.deepEqual(model.checksDirtyActivities, []);
  });

  // Convert is a draft write like any other: nothing is saved on the click.
  it('stages a free-text Convert as a dirty draft, and Discard restores the summing check', () => {
    const summing = {
      rollFormula: '2d20cs<=@skills.survival.value',
      dc: 12,
      tiers: [{ id: 'plain', name: 'Plain', dc: 10, successes: null }],
    };
    const { model, calls } = openModel({
      system: { ...SYSTEM, craftingCheck: { enabled: true, simple: summing } },
    });
    const before = JSON.parse(JSON.stringify(model.checkSimpleDraft));
    model.onUpdateCraftingCheckSimple(convertCountingFormula(model.checkSimpleDraft));
    flushSync();
    assert.equal(model.checkSimpleDraft.evaluation.product, 'count');
    assert.deepEqual(model.checksDirtyActivities, ['crafting'], 'the activity is dirty');
    assert.deepEqual(calls, [], 'Convert persists nothing');
    model.discardChecksDrafts();
    flushSync();
    assert.deepEqual(
      JSON.parse(JSON.stringify(model.checkSimpleDraft)),
      before,
      'Discard restores it'
    );
    assert.equal(model.checkSimpleDraft.rollFormula, summing.rollFormula);
    assert.equal(model.checksDirty, false);
  });

  it('stages the alchemy check mode the page picks, detached from the model', () => {
    const alchemy = { ...SYSTEM, resolutionMode: 'alchemy', alchemy: { checkMode: 'none' } };
    const { model } = openModel({ system: alchemy });
    const { onSetAlchemyCheckMode } = model;

    onSetAlchemyCheckMode('simple');
    flushSync();
    assert.equal(model.alchemyCheckModeDraft, 'simple');
    assert.equal(model.checksDirty, true);
  });

  it('stages the alchemy Active switch as a check mode of simple or none', async () => {
    const alchemy = { ...SYSTEM, resolutionMode: 'alchemy', alchemy: { checkMode: 'none' } };
    const { model, calls } = openModel({ system: alchemy });

    model.onToggleCheckActive('crafting', true);
    flushSync();
    assert.equal(model.alchemyCheckModeDraft, 'simple');
    assert.equal(model.checkActivation.crafting.enabled, true);
    model.onToggleCheckActive('crafting', false);
    flushSync();
    assert.equal(model.alchemyCheckModeDraft, 'none');

    model.onToggleCheckActive('crafting', true);
    flushSync();
    await model.saveChecks();
    assert.deepEqual(
      calls.map(([name]) => name),
      ['setAlchemyCheckMode'],
      'the mode alone, never the crafting Active flag'
    );
  });

  it('keeps a lead refusal from skipping its dirty slot, and answers false', async () => {
    const { model, calls } = openModel({ results: { saveCraftingCheckActive: false } });
    model.onToggleCheckActive('crafting', false);
    model.onUpdateCraftingCheckSimple(withFormula(model.checkSimpleDraft, '1d20 + 5'));
    flushSync();

    assert.equal(await model.saveChecks(), false);
    flushSync();
    assert.ok(
      calls.some(([name]) => name === 'saveCraftingCheckSimple'),
      'the slot still saves'
    );
    assert.deepEqual(model.checksDirtyActivities, ['crafting'], 'the refused lead stays dirty');
  });

  // Each row is switched off with an unready draft; `other` is a mode whose optionality differs.
  for (const row of [
    {
      activity: 'crafting',
      patch: { craftingCheck: { enabled: false, simple: { rollFormula: '' } } },
      optional: true,
      other: { patch: { resolutionMode: 'routedByCheck' }, optional: false },
    },
    {
      activity: 'salvage',
      patch: {
        salvageResolutionMode: 'simple',
        salvageCraftingCheck: { enabled: false, simple: { rollFormula: '' } },
      },
      optional: true,
      other: { patch: { salvageResolutionMode: 'progressive' }, optional: false },
    },
    {
      activity: 'gathering',
      patch: { gatheringCraftingCheck: { enabled: false, routed: { rollFormula: '' } } },
      gatheringMode: 'routed',
      optional: false,
      other: { gatheringMode: 'd100', optional: true },
    },
  ]) {
    it(`reports no issues for a switched-off ${row.activity} check`, () => {
      const { model } = openModel({
        system: { ...SYSTEM, ...row.patch },
        gatheringMode: row.gatheringMode,
      });
      const issues = () => model.checksNavItems.find((item) => item.id === row.activity);

      assert.equal(model.checkActivation[row.activity].optional, row.optional);
      assert.equal(issues().issueCount, 0);
      model.onToggleCheckActive(row.activity, true);
      flushSync();
      assert.ok(issues().issueCount > 0, 'the same draft switched on is not ready');
      assert.equal(model.checksNavCount, issues().issueCount);

      const other = openModel({
        system: { ...SYSTEM, ...row.other.patch },
        gatheringMode: row.other.gatheringMode,
      }).model;
      assert.equal(other.checkActivation[row.activity].optional, row.other.optional);
    });
  }

  for (const mode of ['routed', 'simple']) {
    it(`stages the gathering switch for ${mode}, as for every activity`, () => {
      const gatheringCraftingCheck = { ...SYSTEM.gatheringCraftingCheck, enabled: false };
      const { model } = openModel({
        system: { ...SYSTEM, gatheringCraftingCheck },
        gatheringMode: mode,
        fromSystem: true,
      });
      assert.equal(model.checkActivation.gathering.enabled, false);
      model.onToggleCheckActive('gathering', true);
      flushSync();
      assert.equal(model.checkActivation.gathering.enabled, true);
      assert.ok(model.checksDirtyActivities.includes('gathering'));
    });
  }

  // Simple is judged by its own slot, so another slot's draft raises nothing for it.
  it("badges a Simple gathering system from Simple's own slot alone", () => {
    const simple = () => model.checksNavItems.find((item) => item.id === 'gathering').issueCount;
    const gatheringCraftingCheck = {
      enabled: true,
      routed: { rollFormula: '2d6' },
      simple: { rollFormula: '1d20', dc: 15 },
    };
    const { model } = openModel({
      system: { ...SYSTEM, gatheringCraftingCheck },
      gatheringMode: 'simple',
      fromSystem: true,
      gatheringTasks: () => [{ id: 't1', name: 'Forage', resolutionMode: 'simple' }],
    });
    assert.equal(simple(), 0, 'Simple with a formula is ready');
    model.onUpdateGatheringCheckRouted(withFormula(model.gatheringRoutedDraft, ''));
    flushSync();
    assert.equal(simple(), 0, 'nor a routed draft cleared again');
    const { drafts, update } = model.gatheringCheckProps.gatheringCheck;
    update.simple(withFormula(drafts.simple, ''));
    flushSync();
    assert.ok(simple() > 0, "Simple's own missing formula is an issue");
    model.onToggleCheckActive('gathering', false);
    flushSync();
    assert.equal(simple(), 0, 'and an off check raises none');
  });

  // The places a forced event can happen come from the store's view state, read live.
  it('badges a forced event no environment composes, from the live environments', () => {
    const task = { id: 'dig', name: 'Dig', resolutionMode: 'routed' };
    const place = { id: 'mine', compositionMode: 'manual', enabledTaskIds: ['dig'] };
    const viewState = writable({ environments: [place] });
    const routed = {
      ...SYSTEM.gatheringCraftingCheck.routed,
      checkBreakage: { triggers: [{ forceEventId: 'quake' }] },
    };
    const { model } = openModel({
      system: { ...SYSTEM, gatheringCraftingCheck: { enabled: true, routed } },
      gatheringTasks: () => [task],
      gatheringConfig: () => ({ events: [{ id: 'quake', name: 'Quake' }] }),
      viewState,
    });
    const badge = () => model.checksNavItems.find((item) => item.id === 'gathering').issueCount;
    const reach = () => model.gatheringCheckProps.gatheringCheck.forcedEvents;
    assert.equal(badge(), 1, 'the event is composed nowhere');
    viewState.set({ environments: [{ ...place, enabledEventIds: ['quake'] }] });
    flushSync();
    assert.equal(badge(), 0, 'composing it beside the task clears the warning');
    assert.deepEqual(
      reach().environments[0].enabledEventIds,
      ['quake'],
      'the editor reads them too'
    );
  });

  it("saves Simple's switch and its own slot under one Save", async () => {
    const gatheringCraftingCheck = { enabled: false, simple: { rollFormula: '', dc: 15 } };
    const { model, calls } = openModel({
      system: { ...SYSTEM, gatheringCraftingCheck },
      gatheringMode: 'simple',
      fromSystem: true,
    });
    model.onToggleCheckActive('gathering', true);
    const { drafts, update } = model.gatheringCheckProps.gatheringCheck;
    update.simple(withFormula(drafts.simple, '1d20 + 2'));
    flushSync();
    assert.equal(await model.saveChecks(), true);
    const saved = Object.fromEntries(calls);
    assert.equal(saved.saveGatheringCheckActive, true);
    assert.equal(saved.saveGatheringCheckSimple.rollFormula, '1d20 + 2');
    assert.ok(!('saveGatheringCheckRouted' in saved), 'an untouched slot is not rewritten');
  });

  it('grades a kept salvage or gathering task override, badging the rail and the nav total', () => {
    const attributeMultiply = {
      product: 'sum',
      direction: 'under',
      target: { source: 'attribute', expression: '@x', adjustmentKind: 'multiply' },
    };
    const system = {
      ...SYSTEM,
      salvageCraftingCheck: {
        enabled: true,
        simple: { rollFormula: '1d12', dc: 10, evaluation: attributeMultiply },
      },
      gatheringCraftingCheck: {
        enabled: true,
        routed: {
          rollFormula: '2d6',
          relativeOutcomes: [{ id: 'g', name: 'Vein', success: true }],
          evaluation: attributeMultiply,
        },
      },
    };
    const clean = openModel({ system }).model;
    const cleanSalvage = () => clean.checksNavItems.find((item) => item.id === 'salvage');
    assert.equal(cleanSalvage().issueCount, 0, 'no override, no fault');

    const dirty = openModel({
      system,
      components: () => [
        { id: 'c1', name: 'Iron Longsword', salvage: { enabled: true, adjustmentOverride: -2 } },
      ],
    }).model;
    const dirtySalvage = () => dirty.checksNavItems.find((item) => item.id === 'salvage');
    assert.ok(dirtySalvage().issueCount > 0, 'the invalid kept override is reported');
    assert.equal(dirty.checksNavCount, dirtySalvage().issueCount, 'the total badge agrees');
    assert.deepEqual(dirty.checksComponents, [
      { id: 'c1', name: 'Iron Longsword', salvage: { enabled: true, adjustmentOverride: -2 } },
    ]);

    const gathering = openModel({
      system,
      gatheringTasks: () => [
        { id: 't1', name: 'Prospect for Ore', resolutionMode: 'routed', adjustmentOverride: -2 },
      ],
    }).model;
    const gatheringRow = () => gathering.checksNavItems.find((item) => item.id === 'gathering');
    assert.ok(gatheringRow().issueCount > 0, 'the invalid kept task override is reported');
    assert.equal(gathering.checksGatheringTasks.length, 1);
  });

  it('badges no gathering selection kept under d100, where a live one is still read', () => {
    const modifiers = [
      { id: 'nat', label: 'Nature', expression: '@skills.nat.mod', min: 5, max: 1 },
    ];
    const check = { ...SYSTEM.gatheringCraftingCheck, defaultModifierIds: ['nat'] };
    const badge = (gatheringMode) =>
      openModel({
        system: { ...SYSTEM, gatheringCraftingCheck: check },
        gatheringMode,
        modifiers,
      }).model.checksNavItems.find((item) => item.id === 'gathering').issueCount;
    assert.ok(badge('routed') > 0, 'Routed reads the selection, inverted bounds and all');
    assert.equal(badge('d100'), 0, 'a selection kept under d100 is harmless, so nothing is badged');
  });

  it('hands out one gathering writer per slot, whose identity holds across draft edits', () => {
    const { model } = openModel();
    const before = model.gatheringCheckProps;
    assert.equal(before.onUpdateGatheringCheckRouted, model.onUpdateGatheringCheckRouted);
    assert.equal(before.onUpdateGatheringCheckProgressive, model.onUpdateGatheringCheckProgressive);
    before.onUpdateGatheringCheckRouted(withFormula(model.gatheringRoutedDraft, '3d6'));
    flushSync();
    const after = model.gatheringCheckProps;
    assert.equal(after.gatheringCheckRouted.rollFormula, '3d6', 'the writer reached the draft');
    assert.equal(after.onUpdateGatheringCheckRouted, before.onUpdateGatheringCheckRouted);
    assert.equal(after.onUpdateGatheringCheckProgressive, before.onUpdateGatheringCheckProgressive);
  });

  it('memoizes the always-visible nav badge, so an unchanged re-read walks components/gatheringTasks once', () => {
    let componentCalls = 0;
    let taskCalls = 0;
    const { model } = openModel({
      components: () => {
        componentCalls += 1;
        return [];
      },
      gatheringTasks: () => {
        taskCalls += 1;
        return [];
      },
    });
    // The rail's nav badge is read on EVERY view, not only a checks-* route — reading it twice
    // with nothing changed must not re-walk either thunk a second time.
    void model.checksNavCount;
    void model.checksNavItems;
    void model.checksNavCount;
    void model.checksNavItems;
    assert.equal(componentCalls, 1, 'the components thunk is walked once, not once per read');
    assert.equal(taskCalls, 1, 'the gatheringTasks thunk is walked once, not once per read');
  });

  it('opens the tab the route names, and counts each deep-link request', () => {
    const { model, live } = openModel();
    live.set('view', 'checks-salvage');
    flushSync();
    assert.equal(model.checksActiveTab, 'salvage');
    live.set('view', 'systems');
    flushSync();
    assert.equal(model.checksActiveTab, 'crafting');

    model.requestSection('');
    model.requestSection('outcomes');
    assert.equal(model.checksActiveSection, 'outcomes');
    assert.equal(model.checksSectionRequestNonce, 2);
  });

  it('persists an alchemy behaviour flag live over the stored flags', () => {
    const alchemy = {
      ...SYSTEM,
      alchemy: { checkMode: 'simple', learnOnCraft: true, consumeOnFail: false },
    };
    const { model, calls } = openModel({ system: alchemy });
    model.onUpdateAlchemyFlags({ learnOnCraft: false });
    assert.deepEqual(calls, [
      [
        'saveAlchemyConfig',
        {
          checkMode: 'simple',
          learnOnCraft: false,
          consumeOnFail: false,
          showAttemptHistoryToPlayers: true,
        },
      ],
    ]);
  });
});
