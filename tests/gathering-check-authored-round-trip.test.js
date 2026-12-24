/**
 * A Routed gathering check, and a d100 failure rule, authored through the mounted editor, saved by
 * the real manager into a settings store, read back by a fresh manager, and rolled by the real
 * gathering engine. The typed formula's verdict comes from the recorded Foundry 14.365 dice stack,
 * never from a modelled Roll.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { FABRICATE_SETTINGS_NAMESPACE, SETTING_KEYS } from '../src/config/settings.js';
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
  rawModules: [
    ...CHECK_EDITOR_RAW_MODULES,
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

/** A fresh manager over what the seam holds, and a store and route model on it. */
async function openWorld(seam, createChecksRouteModel, mode = 'routed') {
  const manager = await hydrateSystems(storedSystems(seam));
  const store = createAdminStore(
    createServices(manager.getSystem(ID), [], [], { getCraftingSystemManager: () => manager })
  );
  await store.selectSystem(ID);
  const model = createChecksRouteModel({
    store: () => store,
    selectedSystem: () => manager.getSystem(ID),
    selectedSystemId: () => ID,
    salvageResolutionMode: () => 'routed',
    gatheringResolutionMode: () => mode,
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

/** One attempt by the real engine against the reloaded system's own gathering check. */
function attemptWith(system, rollTotal) {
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
  return runRealGatheringAttempt({
    ...fixture,
    system: { ...fixture.system, gatheringCraftingCheck: system.gatheringCraftingCheck },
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

describe('a d100 failure rule authored in the Checks Studio', () => {
  let createChecksRouteModel;

  before(async () => {
    await harness.setup();
    await d100Harness.setup();
    ({ createChecksRouteModel } = await harness.loadRuneModule(ROUTE_MODEL));
  });
  after(() => {
    harness.teardown();
    d100Harness.teardown();
  });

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
    const { model } = await openWorld(seam, createChecksRouteModel, 'd100');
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
