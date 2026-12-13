/**
 * The crafting check's Name field stages a Check Name through the real route model and
 * store into a real `CraftingSystemManager`, a fresh route model reopens it, and blanking the field
 * removes the key from the saved system. Salvage and gathering draw no Name field.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { CraftingSystemManager } from '../src/systems/CraftingSystemManager.js';
import { createAdminStore } from '../src/ui/svelte/stores/adminStore.js';

import { createServices } from './helpers/adminStoreServices.js';
import {
  CHECK_EDITOR_COMPILED_MODULES,
  CHECK_EDITOR_RAW_MODULES,
} from './helpers/checksHarnessModules.js';
import { installKeyedI18n, localized } from './helpers/localizedCopy.js';
import { createMountedComponentHarness } from './helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '..');
const ROUTE_MODEL = 'src/ui/svelte/apps/manager/checks/checksRouteModel.svelte.js';
const CHECKS = 'src/ui/svelte/apps/manager/checks/';
const ID = 'sys-check-name';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-check-name-',
  rawModules: [...CHECK_EDITOR_RAW_MODULES, `${CHECKS}checkDraftClone.js`, `${CHECKS}checksNav.js`],
  runeModules: [ROUTE_MODEL],
  compiledModules: CHECK_EDITOR_COMPILED_MODULES,
  componentPath: `${CHECKS}CraftingCheckEditor.svelte`,
});

const ROUTED = {
  type: 'relative',
  rollFormula: '1d20',
  dc: 12,
  relativeOutcomes: [{ id: 'good', name: 'Good', success: true, dc: 0 }],
};

function installGlobals() {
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
    settings: { get: () => undefined, set: async () => {} },
  });
}

/** A real manager and store holding one routed-by-check system. */
async function openWorld() {
  const manager = new CraftingSystemManager({ getRecipes: () => [], getRecipe: () => null });
  manager.initialized = true;
  manager.save = async () => {};
  manager.systems.set(
    ID,
    manager._normalizeSystem({
      id: ID,
      name: 'Named',
      features: { craftingChecks: true },
      resolutionMode: 'routedByCheck',
      craftingCheck: { enabled: true, routed: ROUTED },
    })
  );
  const store = createAdminStore(
    createServices(manager.getSystem(ID), [], [], { getCraftingSystemManager: () => manager })
  );
  await store.selectSystem(ID);
  return { manager, store };
}

const openRouteModel = (createChecksRouteModel, world) =>
  createChecksRouteModel({
    store: () => world.store,
    selectedSystem: () => world.manager.getSystem(ID),
    selectedSystemId: () => ID,
    salvageResolutionMode: () => 'routed',
    gatheringResolutionMode: () => 'routed',
    selectedSystemModifiers: () => [],
    currentView: () => 'checks-crafting',
  });

describe('the crafting check’s Name field', () => {
  let createChecksRouteModel;

  before(async () => {
    await harness.setup();
    installGlobals();
    ({ createChecksRouteModel } = await harness.loadRuneModule(ROUTE_MODEL));
  });
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  const mountCrafting = async (model) => {
    const root = await harness.mount({
      value: model.checkRoutedDraft,
      section: 'roll',
      showName: true,
      onChange: model.onUpdateCraftingCheck,
    });
    const field = () => root.querySelector(':scope [data-check-name-card] input[data-check-name]');
    const type = async (text) => {
      field().value = text;
      field().dispatchEvent(new globalThis.Event('input', { bubbles: true }));
      await harness.setProps({ value: model.checkRoutedDraft });
    };
    return { field, type };
  };
  const saved = (world) => world.manager.getSystem(ID).craftingCheck.routed;

  it('stages the name, saves it trimmed, reopens it, and blanking it removes the key', async () => {
    const world = await openWorld();
    const model = openRouteModel(createChecksRouteModel, world);
    const { field, type } = await mountCrafting(model);
    assert.equal(field().value, '');
    await type(' Smithing check ');
    assert.equal(model.checksDirty, true, 'editing the Name makes the draft dirty');
    assert.equal(await model.saveChecks(), true);
    assert.equal(saved(world).name, 'Smithing check');
    assert.equal(model.checksDirty, false, 'the saved draft is the new, clean baseline');

    harness.remount();
    const reopenedModel = openRouteModel(createChecksRouteModel, world);
    const reopened = await mountCrafting(reopenedModel);
    assert.equal(reopened.field().value, 'Smithing check', 'a fresh route model reopens it');
    await reopened.type('Smithing');
    assert.equal(reopenedModel.checksDirty, true);
    await reopened.type('Smithing check');
    assert.equal(reopenedModel.checksDirty, false, 'retyping the saved name is clean');

    harness.remount();
    const second = openRouteModel(createChecksRouteModel, world);
    const blank = await mountCrafting(second);
    await blank.type(' '.repeat(3));
    assert.ok(!Object.hasOwn(second.checkRoutedDraft, 'name'), 'a blank field drops the key');
    assert.equal(second.checksDirty, true);
    assert.equal(await second.saveChecks(), true);
    assert.ok(!Object.hasOwn(saved(world), 'name'), 'the saved system carries no name');
  });

  it('names the input by the Check name label and describes it by the hint', async (t) => {
    const model = openRouteModel(createChecksRouteModel, await openWorld());
    t.after(installKeyedI18n());
    const root = await harness.mount({
      value: model.checkRoutedDraft,
      section: 'roll',
      showName: true,
      onChange: model.onUpdateCraftingCheck,
    });
    const input = root.querySelector(':scope [data-check-name-card] input[data-check-name]');
    const byId = (attribute) =>
      root.querySelector(`[id="${input.getAttribute(attribute)}"]`)?.textContent.trim();
    assert.ok(!input.hasAttribute('aria-label'), 'named by reference, not by aria-label');
    const crafting = 'FABRICATE.Admin.Manager.Checks.Crafting';
    assert.equal(byId('aria-labelledby'), localized(`${crafting}.NameLabel`));
    assert.equal(byId('aria-describedby'), localized(`${crafting}.NameHint`));
  });

  it('is drawn only when the editor is told to, so salvage and gathering have none', async () => {
    const world = await openWorld();
    const model = openRouteModel(createChecksRouteModel, world);
    for (const draft of ['salvageRoutedDraft', 'gatheringRoutedDraft']) {
      const root = await harness.mount({ value: model[draft], section: 'roll' });
      assert.ok(root.querySelector('[data-roll-formula-card]'), `${draft}: The roll is drawn`);
      assert.ok(!root.querySelector('[data-check-name-card]'), `${draft}: no Name field`);
      harness.remount();
    }
  });
});
