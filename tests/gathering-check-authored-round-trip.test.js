/**
 * A Routed and a Simple gathering check, a d100 failure rule and Progressive's highest step only,
 * authored through the mounted editors, saved by the real manager into a settings store, read back
 * by a fresh manager, and rolled by the real gathering engine. The typed formula's verdict comes
 * from the recorded Foundry 14.365 dice stack, never from a modelled Roll.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { get } from 'svelte/store';

import { FABRICATE_SETTINGS_NAMESPACE, SETTING_KEYS } from '../src/config/settings.js';
import { runtimeResolutionStamp } from '../src/systems/gatheringResolutionMode.js';
import { createAdminStore } from '../src/ui/svelte/stores/adminStore.js';
import { formulaRolls } from '../src/utils/rollFormulaRollability.js';

import { createServices } from './helpers/adminStoreServices.js';
import {
  CHECK_EDITOR_COMPILED_MODULES,
  CHECK_EDITOR_RAW_MODULES,
} from './helpers/checksHarnessModules.js';
import { hydrateSystems } from './helpers/hydrateSystem.js';
import {
  compendiumSourceItem,
  gatheringFixture,
  relistRoutedTiers,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';
import {
  RECORDED_FRAGMENT_VALIDITY,
  recordedModifierRoll,
} from './helpers/recordedModifierRollShapes.js';
import { makeSettingsSeam } from './helpers/settings.js';
import { createMountedComponentHarness } from './helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '..');
const ROUTE_MODEL = 'src/ui/svelte/apps/manager/checks/checksRouteModel.svelte.js';
const CHECKS = 'src/ui/svelte/apps/manager/checks/';
const ID = 'sys-gathering-routed';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-gathering-round-trip-',
  rawModules: [...CHECK_EDITOR_RAW_MODULES, `${CHECKS}checkDraftClone.js`, `${CHECKS}checksNav.js`],
  runeModules: [ROUTE_MODEL],
  compiledModules: CHECK_EDITOR_COMPILED_MODULES,
  componentPath: `${CHECKS}CraftingCheckEditor.svelte`,
});
const d100Harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-gathering-d100-round-trip-',
  runeModules: [ROUTE_MODEL],
  rawModules: [
    ...CHECK_EDITOR_RAW_MODULES,
    `${CHECKS}checkDraftClone.js`,
    `${CHECKS}checksNav.js`,
    'src/ui/svelte/apps/manager/gathering-settings/gatheringRuleDefs.js',
    'src/ui/svelte/components/stepperLabels.js',
  ],
  compiledModules: [
    ...CHECK_EDITOR_COMPILED_MODULES,
    ...['Stepper', 'Caption'].map((name) => `src/ui/svelte/components/${name}.svelte`),
    `${CHECKS}gathering/GatheringD100Roll.svelte`,
  ],
  componentPath: `${CHECKS}gathering/GatheringD100Roll.svelte`,
});

const awardHarness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-gathering-award-round-trip-',
  runeModules: [ROUTE_MODEL],
  rawModules: [
    ...CHECK_EDITOR_RAW_MODULES,
    `${CHECKS}checkDraftClone.js`,
    `${CHECKS}checksNav.js`,
    `${CHECKS}gathering/gatheringAwardExample.js`,
    'src/utils/progressiveStageThresholds.js',
  ],
  compiledModules: [
    ...CHECK_EDITOR_COMPILED_MODULES,
    ...['Caption', 'KickerHeading', 'ListRow'].map(
      (name) => `src/ui/svelte/components/${name}.svelte`
    ),
    `${CHECKS}gathering/GatheringAwardMode.svelte`,
  ],
  componentPath: `${CHECKS}gathering/GatheringAwardMode.svelte`,
});

const dcScopeHarness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-gathering-dc-scope-round-trip-',
  runeModules: [ROUTE_MODEL],
  rawModules: [...CHECK_EDITOR_RAW_MODULES, `${CHECKS}checkDraftClone.js`, `${CHECKS}checksNav.js`],
  compiledModules: [...CHECK_EDITOR_COMPILED_MODULES, `${CHECKS}gathering/GatheringDcScope.svelte`],
  componentPath: `${CHECKS}gathering/GatheringDcScope.svelte`,
});
const tierHarness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-gathering-tier-round-trip-',
  runeModules: [ROUTE_MODEL],
  rawModules: [
    ...CHECK_EDITOR_RAW_MODULES,
    `${CHECKS}checkDraftClone.js`,
    `${CHECKS}checksNav.js`,
    'src/ui/svelte/apps/manager/gathering-settings/gatheringRuleDefs.js',
    `${CHECKS}gathering/gatheringAwardExample.js`,
    'src/utils/progressiveStageThresholds.js',
  ],
  compiledModules: [
    ...CHECK_EDITOR_COMPILED_MODULES,
    ...[
      'GatheringCheckEditor',
      'GatheringAwardComparison',
      'GatheringAwardMode',
      'GatheringD100Callout',
      'GatheringD100Roll',
    ].map((name) => `${CHECKS}gathering/${name}.svelte`),
    ...['Caption', 'KickerHeading', 'ListRow'].map(
      (name) => `src/ui/svelte/components/${name}.svelte`
    ),
  ],
  componentPath: `${CHECKS}gathering/GatheringCheckEditor.svelte`,
});

const SOURCE_UUID = 'Compendium.world.items.Item.ore';
const COMPONENTS = [
  { id: 'ore', name: 'Ore', img: 'icons/ore.webp', registeredItemUuid: SOURCE_UUID, difficulty: 1 },
];
const SOURCES = {
  [SOURCE_UUID]: compendiumSourceItem({ uuid: SOURCE_UUID, name: 'Ore', img: 'icons/ore.webp' }),
};

/** A Routed system whose gathering check is on and has no formula, DC or tiers worth keeping. */
const RAW_SYSTEM = Object.freeze({
  id: ID,
  name: 'Herbalism',
  features: { gathering: true },
  gatheringCraftingCheck: {
    enabled: true,
    failureResultPolicy: 'never',
    routed: { type: 'relative', rollFormula: '', dc: 8, relativeOutcomes: [] },
  },
});

/** `game` and `foundry` for the store, with the world setting held in one seam. */
function installGlobals(seam) {
  let ids = 0;
  Object.assign(globalThis, {
    foundry: {
      utils: {
        randomID: () => `rid-${(ids += 1)}`,
        getProperty: () => undefined,
        deepClone: (value) => structuredClone(value),
      },
    },
    ui: { notifications: { info: () => {}, warn: () => {}, error: () => {} } },
  });
  Object.assign(globalThis.game, {
    user: { id: 'gm', isGM: true },
    system: { id: 'generic' },
    actors: [],
    settings: {
      get: (namespace, key) =>
        namespace === FABRICATE_SETTINGS_NAMESPACE ? seam.getSetting(key) : undefined,
      // Stored as JSON, as the world setting is, so nothing the editor holds survives by reference.
      set: (namespace, key, value) => seam.setSetting(key, JSON.parse(JSON.stringify(value))),
    },
  });
}

const storedSystems = (seam) => seam.getSetting(SETTING_KEYS.CRAFTING_SYSTEMS) ?? [];

/** A fresh manager over what the seam holds, and a store and route model on it, in `mode`. With
 * `projected`, the model reads the system as the manager root does, through the store's view. */
async function openWorld(
  seam,
  createChecksRouteModel,
  { id = ID, mode = 'routed', projected = false } = {}
) {
  const manager = await hydrateSystems(storedSystems(seam));
  const store = createAdminStore(
    createServices(manager.getSystem(id), [], [], { getCraftingSystemManager: () => manager })
  );
  await store.selectSystem(id);
  const model = createChecksRouteModel({
    store: () => store,
    selectedSystem: projected
      ? () => get(store.viewState).selectedSystem
      : () => manager.getSystem(id),
    selectedSystemId: () => id,
    salvageResolutionMode: () => 'routed',
    gatheringResolutionMode: () => mode,
    gatheringModeFromSystem: () => true,
    selectedSystemModifiers: () => [],
    currentView: () => 'checks-gathering',
  });
  return { manager, model };
}

/** Mount one section of the gathering editor over the model's live draft. */
async function mountSection(model, section) {
  const root = await harness.mount({
    value: model.gatheringRoutedDraft,
    section,
    showTiers: false,
    onChange: model.onUpdateGatheringCheckRouted,
  });
  const sync = () => harness.setProps({ value: model.gatheringRoutedDraft });
  const typeInto = async (input, value) => {
    assert.ok(input, 'the field is drawn');
    input.value = value;
    input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    await sync();
  };
  // A signed stepper commits its draft on Enter, as a typed offset does.
  const typeOffset = async (input, value) => {
    assert.ok(input, 'the field is drawn');
    input.value = value;
    input.dispatchEvent(
      new globalThis.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    );
    await sync();
  };
  return { root, sync, typeInto, typeOffset };
}

/** Author the formula, the DC and a success and a failure tier through the editor's own controls. */
async function authorThroughEditor(model, formula) {
  const roll = await mountSection(model, 'roll');
  await roll.typeInto(roll.root.querySelector('[data-check-roll-formula]'), formula);
  await roll.typeInto(roll.root.querySelector('[data-check-dc]'), '15');
  harness.remount();

  const outcomes = await mountSection(model, 'outcomes');
  const rowAt = (index) => outcomes.root.querySelectorAll('[data-outcome-row]')[index];
  for (const [index, name, dc, success] of [
    [0, 'Yield', '0', true],
    [1, 'Ruined', '-10', false],
  ]) {
    outcomes.root.querySelector('[data-add-outcome-tier]').click();
    await outcomes.sync();
    await outcomes.typeInto(rowAt(index).querySelector('[data-outcome-name]'), name);
    await outcomes.typeOffset(rowAt(index).querySelector('[data-outcome-dc]'), dc);
    const option = rowAt(index).querySelector(
      `[data-outcome-success-option="${success ? 'success' : 'failure'}"] input`
    );
    option.checked = true;
    option.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    await outcomes.sync();
  }
  harness.remount();
}

/** One attempt by the real engine against the reloaded system's own gathering check, by a task
 * carrying `task`'s own fields. */
function attemptWith(system, rollTotal, task = {}) {
  const fixture = gatheringFixture({
    mode: 'routed',
    components: COMPONENTS,
    resultGroups: [
      { id: 'yield', name: 'Yield', results: [{ id: 'r-ore', componentId: 'ore', quantity: 2 }] },
      {
        id: 'ruined',
        name: 'Ruined',
        results: [{ id: 'r-dust', componentId: 'ore', quantity: 1 }],
      },
    ],
  });
  Object.assign(fixture.task, task);
  fixture.system = { ...fixture.system, gatheringCraftingCheck: system.gatheringCraftingCheck };
  // Each set lists the authored tier of its name, as the GM picks it on the task.
  relistRoutedTiers(fixture);
  return runRealGatheringAttempt({
    ...fixture,
    sources: SOURCES,
    rollTotal,
  });
}

describe('a Routed gathering check authored in the Checks Studio', () => {
  let createChecksRouteModel;

  before(async () => {
    await harness.setup();
    ({ createChecksRouteModel } = await harness.loadRuneModule(ROUTE_MODEL));
  });
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  const authoredWorld = async (formula) => {
    const seam = makeSettingsSeam({ initial: [[SETTING_KEYS.CRAFTING_SYSTEMS, [RAW_SYSTEM]]] });
    installGlobals(seam);
    const world = await openWorld(seam, createChecksRouteModel);
    await authorThroughEditor(world.model, formula);
    assert.equal(world.model.checksDirty, true, 'the authored check is staged, not written');
    assert.equal(await world.model.saveChecks(), true);
    return { seam, reloaded: await hydrateSystems(storedSystems(seam)) };
  };

  it('saves what was typed, reads it back, and resolves an attempt each way', async () => {
    const { seam, reloaded } = await authoredWorld('1d20');
    assert.ok(seam.writes.length > 0, 'the real save wrote the world setting');
    const system = reloaded.getSystem(ID);
    const routed = system.gatheringCraftingCheck.routed;
    assert.equal(routed.rollFormula, '1d20');
    assert.equal(routed.dc, 15);
    assert.deepEqual(
      routed.relativeOutcomes.map(({ name, dc, success }) => [name, dc, success]),
      [
        ['Yield', 0, true],
        ['Ruined', -10, false],
      ]
    );

    const pass = await attemptWith(system, 18);
    assert.equal(pass.error, null);
    assert.equal(pass.record.status, 'succeeded');
    assert.equal(pass.record.checkResult.outcome, 'Yield', 'the pass lands on the success tier');
    assert.deepEqual(
      pass.actor.items.map((item) => [item.name, item.system.quantity]),
      [['Ore', 2]],
      'the Yield set is awarded'
    );

    const fail = await attemptWith(system, 3);
    assert.equal(fail.error, null);
    assert.equal(fail.record.status, 'failed');
    assert.equal(fail.record.checkResult.outcome, 'Ruined', 'the fail lands on the failure tier');
    assert.equal(fail.actor.items.length, 0, 'under `never` a failed attempt awards nothing');
    assert.deepEqual(fail.record.createdResults, []);
  });

  it('keeps a typed formula verbatim, and the recorded dice stack decides whether it rolls', async () => {
    const verdicts = new Map(
      RECORDED_FRAGMENT_VALIDITY.map(([fragment, , rolls]) => [fragment, rolls])
    );
    for (const [formula, rolls] of [
      ['(2d20kh1)', true],
      ['(MAX(1d4,2))', false],
    ]) {
      assert.ok(verdicts.has(formula), `${formula} is recorded from Foundry 14.365`);
      const { reloaded } = await authoredWorld(formula);
      const saved = reloaded.getSystem(ID).gatheringCraftingCheck.routed.rollFormula;
      assert.equal(saved, formula, 'the formula is saved as typed');
      assert.equal(verdicts.get(formula) === 'rolls', rolls);
      assert.equal(formulaRolls(saved, recordedModifierRoll()), rolls, formula);
    }
  });
});

const SIMPLE_ID = 'sys-gathering-simple';
const simpleHarness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-gathering-simple-round-trip-',
  rawModules: [...CHECK_EDITOR_RAW_MODULES, `${CHECKS}checkDraftClone.js`, `${CHECKS}checksNav.js`],
  runeModules: [ROUTE_MODEL],
  compiledModules: CHECK_EDITOR_COMPILED_MODULES,
  componentPath: `${CHECKS}SimpleCraftingCheckEditor.svelte`,
});

/** A Simple system whose gathering check is off and has no formula, awarding results on failure. */
const RAW_SIMPLE_SYSTEM = Object.freeze({
  id: SIMPLE_ID,
  name: 'Foraging',
  features: { gathering: true },
  gatheringCraftingCheck: {
    enabled: false,
    failureResultPolicy: 'perRecord',
    simple: { rollFormula: '', dc: 15, thresholdMode: 'exceed' },
  },
});

/** One Simple attempt by the real engine, stamped as composition stamps it from `system`. */
function simpleAttemptWith(system, rollTotal, task = {}) {
  const fixture = gatheringFixture({
    mode: 'simple',
    components: COMPONENTS,
    resultGroups: [
      {
        id: 'success',
        name: 'Success',
        results: [{ id: 'r-ore', componentId: 'ore', quantity: 2 }],
      },
      {
        id: 'failure',
        name: 'Failure',
        role: 'failure',
        results: [{ id: 'r-dust', componentId: 'ore', quantity: 1 }],
      },
    ],
  });
  // The environment holds this same task, so the stamp reaches the attempt's task.
  Object.assign(
    fixture.task,
    task,
    runtimeResolutionStamp({ system, slice: { resolutionMode: 'simple' } })
  );
  return runRealGatheringAttempt({
    ...fixture,
    system: { ...fixture.system, gatheringCraftingCheck: system.gatheringCraftingCheck },
    sources: SOURCES,
    rollTotal,
  });
}

describe('a Simple gathering check authored in the Checks Studio', () => {
  let createChecksRouteModel;

  before(async () => {
    await simpleHarness.setup();
    ({ createChecksRouteModel } = await simpleHarness.loadRuneModule(ROUTE_MODEL));
  });
  after(() => simpleHarness.teardown());
  afterEach(() => simpleHarness.remount());

  it('turns the check on, saves the typed formula, reads it back, and awards each way', async () => {
    const seam = makeSettingsSeam({
      initial: [[SETTING_KEYS.CRAFTING_SYSTEMS, [RAW_SIMPLE_SYSTEM]]],
    });
    installGlobals(seam);
    const { model } = await openWorld(seam, createChecksRouteModel, {
      id: SIMPLE_ID,
      mode: 'simple',
      projected: true,
    });
    model.onToggleCheckActive('gathering', true);
    const { drafts, update } = model.gatheringCheckProps.gatheringCheck;
    const root = await simpleHarness.mount({
      value: drafts.simple,
      section: 'roll',
      showDcSource: false,
      onChange: update.simple,
    });
    const input = root.querySelector('[data-check-roll-formula]');
    input.value = '1d20';
    input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    assert.equal(model.checksDirty, true, 'the authored check is staged, not written');
    assert.equal(await model.saveChecks(), true);

    const system = (await hydrateSystems(storedSystems(seam))).getSystem(SIMPLE_ID);
    assert.equal(system.gatheringCraftingCheck.enabled, true, 'the switch is saved on');
    assert.equal(system.gatheringCraftingCheck.simple.rollFormula, '1d20');
    assert.equal(
      system.gatheringCraftingCheck.simple.thresholdMode,
      'exceed',
      'the stored slot is kept'
    );

    const pass = await simpleAttemptWith(system, 18);
    assert.equal(pass.error, null);
    assert.equal(pass.record.status, 'succeeded');
    assert.deepEqual(
      pass.actor.items.map((item) => [item.name, item.system.quantity]),
      [['Ore', 2]],
      'a pass awards the Success set'
    );
    const fail = await simpleAttemptWith(system, 3);
    assert.equal(fail.error, null);
    assert.equal(fail.record.status, 'failed');
    assert.deepEqual(
      fail.actor.items.map((item) => [item.name, item.system.quantity]),
      [['Ore', 1]],
      'a failure awards the Failure set under perRecord'
    );
  });
});

// The d100 suite nests two DOM harnesses, so it walks last.
describe('a d100 failure rule authored in the Checks Studio', () => {
  let createChecksRouteModel;

  // One harness per suite: two set up at once restore the DOM globals in the wrong order.
  before(async () => {
    await d100Harness.setup();
    ({ createChecksRouteModel } = await d100Harness.loadRuneModule(ROUTE_MODEL));
  });
  after(() => d100Harness.teardown());

  /** One attempt whose shared d100 shows `face`, against the reloaded system's check. */
  function attemptAt(system, face) {
    const fixture = gatheringFixture({
      components: COMPONENTS,
      dropRows: [{ id: 'row-ore', componentId: 'ore', quantity: 1, dropRate: 100, enabled: true }],
    });
    return runRealGatheringAttempt({
      ...fixture,
      system: { ...fixture.system, gatheringCraftingCheck: system.gatheringCraftingCheck },
      sources: SOURCES,
      rolls: [face],
    });
  }

  it('saves the rule chosen and its bar, reads them back, and fails the faces below', async () => {
    const seam = makeSettingsSeam({ initial: [[SETTING_KEYS.CRAFTING_SYSTEMS, [RAW_SYSTEM]]] });
    installGlobals(seam);
    const { model } = await openWorld(seam, createChecksRouteModel, { mode: 'd100' });
    const bag = () => model.gatheringCheckProps.gatheringCheck;
    const root = await d100Harness.mount({ rule: bag().drafts.d100, onRule: bag().update.d100 });
    const sync = () => d100Harness.setProps({ rule: bag().drafts.d100 });
    const card = root.querySelector(
      ':scope [data-gathering-percentile-rule-option="threshold"] input'
    );
    card.checked = true;
    card.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    await sync();
    const bar = root.querySelector('[data-gathering-percentile-bar-input]');
    bar.value = '12';
    bar.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    await sync();
    assert.equal(model.checksDirty, true, 'the rule is staged, not written');
    assert.equal(await model.saveChecks(), true);
    d100Harness.remount();

    const system = (await hydrateSystems(storedSystems(seam))).getSystem(ID);
    assert.deepEqual(system.gatheringCraftingCheck.d100, {
      failureRule: 'threshold',
      failureBelow: 12,
    });
    const below = await attemptAt(system, 11);
    assert.equal(below.error, null);
    assert.equal(below.record.status, 'failed');
    assert.equal(below.actor.items.length, 0);
    const at = await attemptAt(system, 12);
    assert.equal(at.record.status, 'succeeded');
    assert.equal(at.actor.items.length, 1);
  });
});

describe("Progressive's highest step only authored in the Checks Studio", () => {
  let createChecksRouteModel;

  before(async () => {
    await awardHarness.setup();
    ({ createChecksRouteModel } = await awardHarness.loadRuneModule(ROUTE_MODEL));
  });
  after(() => awardHarness.teardown());

  const STEPS = [
    { id: 'step-1', componentId: 'ore', quantity: 1 },
    { id: 'step-2', componentId: 'ore', quantity: 2 },
    { id: 'step-3', componentId: 'ore', quantity: 3 },
  ];

  it('saves the card chosen, reads it back, and grants only the highest covered step', async () => {
    const raw = {
      ...RAW_SYSTEM,
      gatheringCraftingCheck: { enabled: true, progressive: { rollFormula: '1d20' } },
    };
    const seam = makeSettingsSeam({ initial: [[SETTING_KEYS.CRAFTING_SYSTEMS, [raw]]] });
    installGlobals(seam);
    const { model } = await openWorld(seam, createChecksRouteModel, { mode: 'progressive' });
    const props = () => model.gatheringCheckProps;
    const root = await awardHarness.mount({
      value: props().gatheringCheckProgressive,
      onChange: props().onUpdateGatheringCheckProgressive,
    });
    const card = root.querySelector(':scope [data-gathering-award-option="highest"] input');
    card.checked = true;
    card.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    await awardHarness.setProps({ value: props().gatheringCheckProgressive });
    assert.equal(model.checksDirty, true, 'the card is staged, not written');
    assert.equal(await model.saveChecks(), true);
    awardHarness.remount();

    const system = (await hydrateSystems(storedSystems(seam))).getSystem(ID);
    assert.equal(system.gatheringCraftingCheck.progressive.awardStages, 'highest');
    const reopened = await openWorld(seam, createChecksRouteModel, { mode: 'progressive' });
    assert.equal(
      reopened.model.gatheringCheckProps.gatheringCheckProgressive.awardStages,
      'highest',
      'a reopened page drafts the stored card'
    );
    const fixture = gatheringFixture({
      mode: 'progressive',
      components: COMPONENTS,
      resultGroups: [{ id: 'steps', name: 'Steps', results: STEPS }],
    });
    const result = await runRealGatheringAttempt({
      ...fixture,
      system: { ...fixture.system, gatheringCraftingCheck: system.gatheringCraftingCheck },
      sources: SOURCES,
      versioned: true,
      resolvedCheckResult: { success: true, status: 'success', outcome: null, value: 2, data: {} },
    });
    assert.equal(result.error, null);
    assert.deepEqual(
      result.actor.items.map((item) => item.system.quantity),
      [2],
      'a value of 2 covers two steps costing 1 and grants the second alone'
    );
  });
});

describe('one DC for every attempt chosen in the Checks Studio', () => {
  let createChecksRouteModel;

  before(async () => {
    await dcScopeHarness.setup();
    ({ createChecksRouteModel } = await dcScopeHarness.loadRuneModule(ROUTE_MODEL));
  });
  after(() => dcScopeHarness.teardown());
  afterEach(() => dcScopeHarness.remount());

  const RAW = {
    routed: {
      ...RAW_SYSTEM,
      gatheringCraftingCheck: {
        enabled: true,
        routed: {
          type: 'relative',
          rollFormula: '1d20',
          dc: 15,
          relativeOutcomes: [
            { id: 'yield', name: 'Yield', dc: 0, success: true },
            { id: 'ruined', name: 'Ruined', dc: -10, success: false },
          ],
        },
      },
    },
    simple: {
      ...RAW_SIMPLE_SYSTEM,
      gatheringCraftingCheck: { enabled: true, simple: { rollFormula: '1d20', dc: 15 } },
    },
  };

  for (const mode of ['routed', 'simple']) {
    it(`saves ${mode}'s choice, reads it back, and rolls a task's override against the system DC`, async () => {
      const raw = RAW[mode];
      const seam = makeSettingsSeam({ initial: [[SETTING_KEYS.CRAFTING_SYSTEMS, [raw]]] });
      installGlobals(seam);
      const { model } = await openWorld(seam, createChecksRouteModel, { id: raw.id, mode });
      // The route model hands Routed's draft beside the bag, as ChecksView reads it.
      const props = () => model.gatheringCheckProps;
      const slot = () =>
        mode === 'routed'
          ? { value: props().gatheringCheckRouted, onChange: props().onUpdateGatheringCheckRouted }
          : {
              value: props().gatheringCheck.drafts.simple,
              onChange: props().gatheringCheck.update.simple,
            };
      const root = await dcScopeHarness.mount(slot());
      assert.equal(
        root.querySelector('[data-gathering-dc-scope]').dataset.gatheringDcScope,
        'task'
      );
      const card = root.querySelector(':scope [data-gathering-dc-scope-option="system"] input');
      card.checked = true;
      card.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
      assert.equal(model.checksDirty, true, 'the choice is staged, not written');
      assert.equal(await model.saveChecks(), true);

      const system = (await hydrateSystems(storedSystems(seam))).getSystem(raw.id);
      assert.equal(system.gatheringCraftingCheck[mode].dcScope, 'system');
      assert.equal(system.gatheringCraftingCheck[mode].dc, 15, 'the slot keeps its own DC');
      const reopened = await openWorld(seam, createChecksRouteModel, { id: raw.id, mode });
      const reread = reopened.model.gatheringCheckProps;
      const draft =
        mode === 'routed' ? reread.gatheringCheckRouted : reread.gatheringCheck.drafts.simple;
      assert.equal(draft.dcScope, 'system', 'a reopened page drafts the stored choice');

      const attempt = mode === 'routed' ? attemptWith : simpleAttemptWith;
      const result = await attempt(system, 16, { dcOverride: 19 });
      assert.equal(result.error, null);
      assert.equal(result.record.checkResult.data.dc, 15, 'the task override of 19 is not read');
      assert.equal(result.record.status, 'succeeded');
    });
  }
});

describe('a task difficulty tier authored in the Checks Studio', () => {
  let createChecksRouteModel;

  before(async () => {
    await tierHarness.setup();
    ({ createChecksRouteModel } = await tierHarness.loadRuneModule(ROUTE_MODEL));
  });
  after(() => tierHarness.teardown());
  afterEach(() => tierHarness.remount());

  const RAW = {
    routed: {
      ...RAW_SYSTEM,
      gatheringCraftingCheck: {
        enabled: true,
        routed: {
          type: 'relative',
          rollFormula: '1d20',
          dc: 15,
          relativeOutcomes: [
            { id: 'yield', name: 'Yield', dc: 0, success: true },
            { id: 'ruined', name: 'Ruined', dc: -10, success: false },
          ],
        },
      },
    },
    simple: {
      ...RAW_SIMPLE_SYSTEM,
      gatheringCraftingCheck: { enabled: true, simple: { rollFormula: '1d20', dc: 15 } },
    },
  };

  for (const mode of ['routed', 'simple']) {
    it(`adds ${mode}'s tier, saves it, reads it back, and rolls the task that picks it`, async () => {
      const raw = RAW[mode];
      const seam = makeSettingsSeam({ initial: [[SETTING_KEYS.CRAFTING_SYSTEMS, [raw]]] });
      installGlobals(seam);
      const { model } = await openWorld(seam, createChecksRouteModel, { id: raw.id, mode });
      const props = () => {
        const bag = model.gatheringCheckProps;
        return {
          mode,
          section: 'roll',
          drafts: { routed: bag.gatheringCheckRouted, simple: bag.gatheringCheck.drafts.simple },
          update: {
            routed: bag.onUpdateGatheringCheckRouted,
            simple: bag.gatheringCheck.update.simple,
          },
        };
      };
      const root = await tierHarness.mount(props());
      const sync = () => tierHarness.setProps(props());
      root.querySelector('[data-add-tier]').click();
      await sync();
      const name = root.querySelector(':scope [data-tier-row] [data-tier-name]');
      name.value = 'Hard';
      name.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
      await sync();
      const dc = root.querySelector(':scope [data-tier-row] [data-tier-dc]');
      dc.value = '19';
      dc.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
      await sync();
      assert.equal(model.checksDirty, true, 'the tier is staged, not written');
      assert.equal(await model.saveChecks(), true);

      const system = (await hydrateSystems(storedSystems(seam))).getSystem(raw.id);
      const [tier] = system.gatheringCraftingCheck[mode].tiers;
      assert.deepEqual([tier.name, tier.dc], ['Hard', 19]);
      assert.ok(tier.id, 'the tier keeps an id a task can name');

      const attempt = mode === 'routed' ? attemptWith : simpleAttemptWith;
      const picked = await attempt(system, 16, { checkTierId: tier.id });
      assert.equal(picked.error, null);
      assert.equal(picked.record.checkResult.data.dc, 19, 'the task that picks it rolls DC 19');
      assert.equal(picked.record.status, 'failed');
      const unpicked = await attempt(system, 16);
      assert.equal(unpicked.record.checkResult.data.dc, 15, 'a task without a tier rolls DC 15');
      assert.equal(unpicked.record.status, 'succeeded');
    });
  }
});
