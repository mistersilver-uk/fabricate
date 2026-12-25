/**
 * The manager root wires Checks › Gathering through the gathering editor: an edit in each
 * editing mode reaches the store's own save, d100's callout and empty odds table open what they name, d100's
 * Modifier mode stages and follows the Rules tab, and a system switch reseeds the gathering drafts.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { setInputValue } from '../helpers/manager/managerQueries.js';
import { createStore } from '../helpers/manager/managerStoreFake.js';

import {
  disposeManagerSuite,
  managerComponents,
  settleRouteExit,
} from './manager-mounted-shared.js';

let Component;
let mounted = null;
let target = null;

const EDITING = Object.freeze({
  routed: {
    save: 'saveGatheringCheckRouted',
    check: {
      enabled: true,
      routed: {
        rollFormula: '2d6',
        type: 'relative',
        relativeOutcomes: [{ id: 'g1', name: 'Rich Vein', success: true, dc: 5 }],
      },
    },
  },
  progressive: {
    save: 'saveGatheringCheckProgressive',
    check: { enabled: true, progressive: { rollFormula: '1d12', awardMode: 'equal' } },
  },
});

async function act(element) {
  assert.ok(element, 'the control is drawn');
  element.click();
  await tick();
  flushSync();
}

/** The whole manager on Checks › Gathering, over a fake store in the given gathering mode. */
async function mountGatheringCheck(calls, mode, gatheringCraftingCheck = {}, options = {}) {
  const store = createStore(calls, {
    gatheringResolutionMode: mode,
    gatheringCraftingCheck,
    modifiers: [{ id: 'nat', label: 'Nature', expression: '@skills.nat.mod' }],
    ...options,
  });
  target = document.createElement('div');
  document.body.appendChild(target);
  mounted = mount(Component, {
    target,
    props: { store, services: { openCurrentAdmin: () => {} } },
  });
  flushSync();
  await act(target.querySelector('#manager-nav-checks'));
  await act(target.querySelector('[data-checks-nav-item="gathering"]'));
  return store;
}

const formula = () =>
  target.querySelector(':scope [data-checks-panel="gathering"] [data-check-roll-formula]');
/** The Gathering rail tab the rail marks as the current page. */
const currentGatheringTab = () =>
  target.querySelector(':scope [id^="manager-gathering-nav-"][aria-current="page"]')?.id;

describe('the manager root and the gathering check editor', () => {
  before(async () => {
    ({ Component } = await managerComponents());
  });
  afterEach(() => {
    if (mounted) unmount(mounted);
    target?.remove();
    mounted = null;
    target = null;
  });
  after(disposeManagerSuite);

  for (const [mode, { save, check }] of Object.entries(EDITING)) {
    it(`stages a ${mode} formula edit and saves it through ${save}`, async () => {
      const calls = [];
      await mountGatheringCheck(calls, mode, check);
      assert.equal(
        formula().value,
        check[mode].rollFormula,
        'the editor opens on the stored check'
      );
      setInputValue(formula(), '2d10 + 4');
      await tick();
      flushSync();
      assert.ok(target.querySelector('[data-checks-nav-dirty="gathering"]'), 'the edit is staged');
      await act(target.querySelector('[data-checks-save]'));
      await settleRouteExit();
      const saved = calls.filter(([name]) => name === save);
      assert.equal(saved.length, 1, 'Save writes the edited slot once');
      assert.equal(saved[0][1].rollFormula, '2d10 + 4', 'and sends the staged formula');
    });
  }

  it('opens The roll from a d100 callout and the Gathering tasks from the empty odds table', async () => {
    await mountGatheringCheck([], 'd100', {}, { emptyGatheringTasks: true });
    await act(target.querySelector('#checks-section-modifiers'));
    await act(target.querySelector('[data-gathering-percentile-open="roll"]'));
    assert.equal(
      target.querySelector('#checks-section-roll')?.getAttribute('aria-selected'),
      'true',
      'Modifiers opens The roll'
    );
    assert.ok(
      target.querySelector('[data-gathering-percentile-modifier-mode]'),
      'with Modifier mode'
    );

    await act(target.querySelector('#checks-section-outcomes'));
    await act(target.querySelector(':scope [data-gathering-odds="0"] button'));
    assert.equal(currentGatheringTab(), 'manager-gathering-nav-tasks', 'Outcomes opens the tasks');
  });

  it("stages d100's Modifier mode, saves it as a gathering rule, and follows the Rules tab", async () => {
    const calls = [];
    const store = await mountGatheringCheck(calls, 'd100');
    const card = () => target.querySelector('[data-gathering-percentile-modifier-mode]');
    const choose = async (mode) => {
      const input = card().querySelector(
        `[data-gathering-percentile-modifier-option="${mode}"] input`
      );
      input.checked = true;
      input.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
      await tick();
      flushSync();
    };
    // The fake store's selected system.
    const systemId = 'alchemy';
    assert.equal(card().dataset.gatheringPercentileModifierMode, 'additive');

    // Gathering settings › Rules writes the rule: the clean slot follows it.
    await store.updateGatheringRules(systemId, { dropModifierMode: 'multiplicative' });
    await tick();
    flushSync();
    assert.equal(card().dataset.gatheringPercentileModifierMode, 'multiplicative', 'it follows');
    assert.ok(!target.querySelector('[data-checks-nav-dirty]'), 'and reads saved');

    calls.length = 0;
    await choose('additive');
    assert.ok(target.querySelector('[data-checks-nav-dirty="gathering"]'), 'the choice is staged');
    assert.deepEqual(calls, [], 'and nothing is written before Save');
    await act(target.querySelector('[data-checks-save]'));
    await settleRouteExit();
    assert.deepEqual(
      calls.filter(([name]) => name === 'updateGatheringRules'),
      [['updateGatheringRules', systemId, { dropModifierMode: 'additive' }]]
    );
  });

  it('shows the check off once a mode change in Gathering settings turns it off', async () => {
    const store = await mountGatheringCheck([], 'd100');
    assert.ok(target.querySelector('[data-gathering-percentile]'), 'd100 opens with its check on');

    store.viewState.update((state) => ({
      ...state,
      selectedSystem: {
        ...state.selectedSystem,
        gatheringCraftingCheck: { ...state.selectedSystem.gatheringCraftingCheck, enabled: false },
      },
      gatheringConfig: {
        ...state.gatheringConfig,
        systems: Object.fromEntries(
          Object.entries(state.gatheringConfig.systems).map(([id, system]) => [
            id,
            { ...system, resolutionMode: 'simple' },
          ])
        ),
      },
    }));
    await tick();
    flushSync();
    assert.ok(target.querySelector('[data-checks-off]'), 'Simple opens with its check off');
    assert.ok(!target.querySelector('[data-checks-nav-dirty]'), 'and nothing is staged');

    await act(target.querySelector('[data-checks-turn-on]'));
    assert.ok(target.querySelector('[data-checks-nav-dirty="gathering"]'), 'turning it on stages');
  });

  it('saves a d100 check without touching its modifier selection, which Routed shows again', async () => {
    const calls = [];
    const store = await mountGatheringCheck(calls, 'd100', {
      enabled: false,
      defaultModifierIds: ['nat'],
      routed: EDITING.routed.check.routed,
    });
    await act(target.querySelector('[data-checks-active-toggle]'));
    await act(target.querySelector('[data-checks-save]'));
    await settleRouteExit();
    assert.deepEqual(
      calls.filter(([name]) => name.startsWith('saveGatheringCheck')),
      [['saveGatheringCheckActive', true]],
      'the d100 save writes the switch alone'
    );
    assert.ok(
      calls.every((call) => !JSON.stringify(call).includes('defaultModifierIds')),
      'no save rewrites the stored selection'
    );

    // The fake store records a save without storing it, so the saved switch is stored here.
    store.viewState.update((state) => ({
      ...state,
      selectedSystem: {
        ...state.selectedSystem,
        gatheringCraftingCheck: { ...state.selectedSystem.gatheringCraftingCheck, enabled: true },
      },
      gatheringConfig: {
        ...state.gatheringConfig,
        systems: Object.fromEntries(
          Object.entries(state.gatheringConfig.systems).map(([id, system]) => [
            id,
            { ...system, resolutionMode: 'routed' },
          ])
        ),
      },
    }));
    await tick();
    flushSync();
    await act(target.querySelector('#checks-section-modifiers'));
    const row = target.querySelector('[data-crafting-modifier-eligibility="nat"]');
    assert.equal(row?.getAttribute('aria-pressed'), 'true', 'Routed applies the kept selection');
  });

  it('stages the failure costs, saves them, and opens Economy while a limitation is off', async () => {
    const calls = [];
    const store = await mountGatheringCheck(calls, 'progressive', EDITING.progressive.check);
    store.saveGatheringCheckFailureCosts = (costs) => {
      calls.push(['saveGatheringCheckFailureCosts', costs]);
    };
    const economy = (enabled) =>
      store.viewState.update((state) => {
        const systems = { ...state.gatheringConfig.systems };
        systems.alchemy = {
          ...systems.alchemy,
          economy: { stamina: { enabled }, nodes: { enabled } },
        };
        return { ...state, gatheringConfig: { ...state.gatheringConfig, systems } };
      });
    economy(true);
    await act(target.querySelector('#checks-section-on-failure'));
    const half = target.querySelector(
      ':scope [data-gathering-failure-stamina-option="half"] input'
    );
    half.checked = true;
    half.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    await act(target.querySelector('[data-gathering-failure-node-toggle]'));
    assert.ok(target.querySelector('[data-checks-nav-dirty="gathering"]'), 'the costs are staged');
    assert.deepEqual(
      calls.filter(([name]) => name === 'saveGatheringCheckFailureCosts'),
      []
    );
    await act(target.querySelector('[data-checks-save]'));
    await settleRouteExit();
    assert.deepEqual(
      calls.filter(([name]) => name === 'saveGatheringCheckFailureCosts'),
      [['saveGatheringCheckFailureCosts', { failureStamina: 'half', failureDepletesNode: false }]],
      'Save writes them once'
    );

    economy(false);
    await tick();
    flushSync();
    await act(target.querySelector(':scope [data-gathering-failure-node-off] button'));
    await settleRouteExit();
    assert.equal(currentGatheringTab(), 'manager-gathering-nav-settings', 'Gathering settings');
    const tab = target.querySelector('#manager-gathering-settings-tab-economy');
    assert.equal(tab?.getAttribute('aria-selected'), 'true', 'opened at Economy');
  });

  it('reseeds the progressive draft when the selected system switches', async () => {
    const store = await mountGatheringCheck([], 'progressive', EDITING.progressive.check);
    setInputValue(formula(), '3d4');
    await tick();
    flushSync();
    assert.ok(target.querySelector('[data-checks-nav-dirty="gathering"]'), 'the edit is staged');

    store.viewState.update((state) => ({
      ...state,
      selectedSystem: {
        ...state.selectedSystem,
        id: 'alchemy-reforged',
        gatheringCraftingCheck: {
          enabled: true,
          progressive: { rollFormula: '4d4', awardMode: 'equal' },
        },
      },
      gatheringConfig: {
        ...state.gatheringConfig,
        systems: {
          ...state.gatheringConfig.systems,
          'alchemy-reforged': state.gatheringConfig.systems.alchemy,
        },
      },
    }));
    await tick();
    flushSync();
    assert.equal(formula().value, '4d4', 'the draft follows the new system');
    assert.ok(!target.querySelector('[data-checks-nav-dirty]'), 'and nothing reads unsaved');
  });
});
