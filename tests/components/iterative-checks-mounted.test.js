/**
 * Checks › Crafting for an iterative system (issue 3087), mounted over the real Checks route model
 * and iterative library section, and the routed, simple and progressive screens held against the
 * markup recorded before the iterative branch joined them.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { writable } from 'svelte/store';

import {
  ITERATIVE_LIBRARY_VERSION,
  iterativeLibraryEntry,
} from '../../src/systems/normalize/iterativeLibrary.js';
import { createIterativeLibrarySection } from '../../src/ui/svelte/stores/adminIterativeLibrarySection.js';
import { installFixedFaceRoll } from '../helpers/fixedFaceRoll.js';
import { assertMatchesBaseline, normalizedMarkup } from '../helpers/markupBaseline.js';
import {
  chooseSelectOption,
  selectOptionLabels,
  selectTriggerText,
} from '../helpers/select-control.js';

import { disposeManagerSuite, managerComponent, managerModule } from './manager-mounted-shared.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const VIEW = 'src/ui/svelte/apps/manager/checks/ChecksView.svelte';
const MODEL = 'src/ui/svelte/apps/manager/checks/checksRouteModel.svelte.js';

let View;
let mounted = null;
let target = null;

const settle = async () => {
  for (let i = 0; i < 3; i += 1) await new Promise((resolve) => setImmediate(resolve));
  await tick();
  flushSync();
};

async function mountView(props) {
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(View, { target, props });
  await settle();
  return target;
}

function unmountView() {
  if (mounted) unmount(mounted);
  mounted = null;
  target?.remove();
  target = null;
}

const $ = (selector) => target.querySelector(selector);

async function openSection(section) {
  const button = $(`#checks-section-${section}`);
  assert.ok(Boolean(button), `the section strip offers ${section}`);
  button.click();
  await settle();
}

/** A relative routed check with two difficulty tiers, three outcome tiers and a trigger. */
const ROUTED = Object.freeze({
  rollFormula: '1d20',
  dc: 12,
  thresholdMode: 'meet',
  type: 'relative',
  tiers: [
    { id: 'delicate', name: 'Delicate', dc: 16 },
    { id: 'rough', name: 'Rough', dc: 8 },
  ],
  relativeOutcomes: [
    { id: 'failure', name: 'Failure', dc: -99, success: false, breakTools: false },
    { id: 'success', name: 'Success', dc: 0, success: true, breakTools: false },
    { id: 'great', name: 'Great Success', dc: 10, success: true, breakTools: false },
  ],
  fixedOutcomes: [],
  checkBreakage: { triggers: [] },
});
const SIMPLE = Object.freeze({ rollFormula: '1d20', dc: 15, thresholdMode: 'meet' });
const PROGRESSIVE = Object.freeze({ rollFormula: '1d20', awardMode: 'equal' });

const OFF = (activity, mode) => ({ [activity]: { mode, optional: true, enabled: false } });

/** The regions the iterative branch shares with every other crafting, salvage and gathering screen. */
const REGIONS = Object.freeze({
  callout: '[data-checks-mode-callout]',
  sections: '[data-checks-sections]',
  tiers: '[data-routed-tiers]',
  difficulty: '[data-check-difficulty-card]',
  bands: '[data-outcome-bands]',
  off: '[data-checks-off]',
  activation: '[data-checks-active]',
  help: '[data-checks-help]',
});

/** Every region present in the mounted screen, as its normalized markup. */
function regionMarkup() {
  return Object.fromEntries(
    Object.entries(REGIONS).flatMap(([name, selector]) => {
      const node = $(selector);
      return node ? [[name, normalizedMarkup({ innerHTML: node.outerHTML })]] : [];
    })
  );
}

const NON_ITERATIVE = Object.freeze({
  routed: {
    props: {
      resolutionMode: 'routedByCheck',
      craftingCheck: ROUTED,
      activation: { crafting: { mode: 'routedByCheck', optional: false, enabled: true } },
    },
    sections: ['roll', 'outcomes'],
  },
  simple: {
    props: {
      resolutionMode: 'simple',
      craftingCheckSimple: SIMPLE,
      activation: { crafting: { mode: 'simple', optional: true, enabled: true } },
    },
    sections: ['roll', 'on-failure'],
  },
  progressive: {
    props: { resolutionMode: 'progressive', craftingCheckProgressive: PROGRESSIVE },
    sections: ['roll', 'outcomes'],
  },
  simpleOff: {
    props: {
      resolutionMode: 'simple',
      craftingCheckSimple: SIMPLE,
      activation: OFF('crafting', 'simple'),
    },
    sections: ['roll'],
  },
  ingredientsOff: {
    props: {
      resolutionMode: 'routedByIngredients',
      craftingCheckSimple: SIMPLE,
      activation: OFF('crafting', 'routedByIngredients'),
    },
    sections: ['roll'],
  },
  alchemyOff: {
    props: { resolutionMode: 'alchemy', alchemyCheckMode: 'none' },
    sections: ['roll'],
  },
  salvageOff: {
    props: {
      activity: 'salvage',
      salvageResolutionMode: 'simple',
      salvageCheckSimple: SIMPLE,
      activation: OFF('salvage', 'simple'),
    },
    sections: ['roll'],
  },
  gatheringOff: {
    props: {
      activity: 'gathering',
      gatheringResolutionMode: 'routed',
      gatheringCheckRouted: ROUTED,
      features: { gathering: true },
      activation: { gathering: { mode: 'routed', optional: false, enabled: false } },
    },
    sections: ['roll'],
  },
});

/** The routed check an iterative Ironworks rolls: Solo is named by a recipe's Check tier alone. */
const IRONWORKS_ROUTED = Object.freeze({
  ...ROUTED,
  tiers: [...ROUTED.tiers, { id: 'solo', name: 'Solo', dc: 20 }],
});
const action = (id, label, extra = {}) => ({ id, label, check: 'none', ...extra });
const ACTIONS = Object.freeze([
  action('stoke', 'Stoke the forge', { check: 'roll', difficulty: { tierId: 'delicate' } }),
  action('strike', 'Strike', { check: 'roll' }),
  action('quench', 'Quench'),
]);
const overrides = (...pairs) =>
  pairs.map(([actionId, tierId]) => ({ actionId, difficulty: { tierId } }));
/** Blade overrides `strike`; Hinge's Check tier is Delicate; Rivet's is Solo. */
const RECIPES = Object.freeze([
  {
    id: 'blade',
    checkTierId: null,
    iterative: { actionDifficulty: overrides(['strike', 'rough']) },
  },
  {
    id: 'hinge',
    checkTierId: 'delicate',
    iterative: { actionDifficulty: overrides(['quench', 'rough']) },
  },
  { id: 'rivet', checkTierId: 'solo', iterative: {} },
]);

let createChecksRouteModel;

/** A live Ironworks behind the real library section and Checks route model, every write logged. */
function makeContext({ check, actions = ACTIONS, recipes = RECIPES } = {}) {
  const calls = { updates: [], saves: [] };
  const live = new SvelteMap([
    [
      'system',
      {
        id: 'ironworks',
        resolutionMode: 'iterative',
        features: {},
        craftingCheck: { enabled: true, routed: structuredClone(IRONWORKS_ROUTED) },
        iterative: {
          version: ITERATIVE_LIBRARY_VERSION,
          counters: [],
          actions: structuredClone(actions),
          ...(check && { check }),
        },
      },
    ],
  ]);
  const services = {
    notify: { error: () => {} },
    getRecipeManager: () => ({ getRecipes: () => recipes }),
    getCraftingSystemManager: () => ({
      getSystem: () => live.get('system'),
      updateSystem: async (_id, patch) => {
        calls.updates.push(JSON.parse(JSON.stringify(patch.iterative)));
        live.set('system', { ...live.get('system'), ...iterativeLibraryEntry(patch.iterative) });
      },
    }),
  };
  const logged = (name) => (value) => {
    calls.saves.push([name, JSON.parse(JSON.stringify(value))]);
  };
  const store = {
    iterative: createIterativeLibrarySection({
      services,
      selectedSystemId: writable('ironworks'),
      refresh: async () => {},
      confirmDiscardDirty: async () => 'discard',
    }),
    saveCraftingCheckActive: logged('saveCraftingCheckActive'),
    saveCraftingCheckRouted: logged('saveCraftingCheckRouted'),
  };
  const route = createChecksRouteModel({
    store: () => store,
    selectedSystem: () => live.get('system'),
    selectedSystemId: () => 'ironworks',
    salvageResolutionMode: () => 'simple',
    gatheringResolutionMode: () => 'd100',
    selectedSystemModifiers: () => [],
    currentView: () => 'checks-crafting',
  });
  return { calls, live, route };
}

/** Checks › Crafting over the context's route model, as the shell passes it. */
async function open(options = {}) {
  const ctx = makeContext(options);
  const { route } = ctx;
  await mountView({
    activity: 'crafting',
    resolutionMode: 'iterative',
    get craftingCheck() {
      return route.checkRoutedDraft;
    },
    get activation() {
      return route.checkActivation;
    },
    get dirty() {
      return route.checksDirty;
    },
    onUpdateCraftingCheck: route.onUpdateCraftingCheck,
    onToggleCheckActive: route.onToggleCheckActive,
  });
  return ctx;
}

async function press(selector) {
  const control = $(selector);
  assert.ok(Boolean(control), `${selector} is not on the page`);
  control.click();
  await settle();
}

const usageOf = (tierId) =>
  $(`[data-routed-tiers] [data-tier-row="${tierId}"] [data-tier-usage]`)?.textContent.trim();
const LANDING = '[data-iterative-check-landing] button[aria-haspopup="listbox"]';
const sectionIds = () =>
  [...target.querySelectorAll('[data-checks-section-button]')].map(
    (button) => button.dataset.checksSectionButton
  );

describe('Checks › Crafting, iterative (issue 3087)', () => {
  before(async () => {
    View = await managerComponent(VIEW);
    ({ createChecksRouteModel } = await managerModule(MODEL));
  });

  afterEach(async () => {
    unmountView();
    await new Promise((resolve) => setImmediate(resolve));
  });

  after(disposeManagerSuite);

  it('draws every routed, simple and progressive screen and off pane as recorded before it', async () => {
    const found = {};
    for (const [name, { props, sections }] of Object.entries(NON_ITERATIVE)) {
      await mountView({ activity: 'crafting', ...props });
      for (const section of sections) {
        if (section !== 'roll') await openSection(section);
        found[`${name}:${section}`] = regionMarkup();
      }
      unmountView();
    }
    assertMatchesBaseline(
      resolve(repoRoot, 'tests/fixtures/checksNonIterativeBaseline.json'),
      found
    );
  });

  it('opens on the iterative callout, the action tiers and their usage, with no On failure', async () => {
    await open();
    assert.deepEqual(sectionIds(), ['roll', 'outcomes', 'triggers', 'modifiers']);
    assert.ok(!$('[data-checks-section-button="on-failure"]'), 'On failure is inert, so not drawn');
    const facts = [...target.querySelectorAll('[data-checks-mode-fact]')].map((fact) => [
      fact.dataset.checksModeFact,
      fact.querySelector('b').textContent.trim(),
    ]);
    assert.deepEqual(facts, [
      ['check', 'Optional'],
      ['outcomes', '3 tiers'],
      ['difficulty', 'Per action'],
    ]);
    assert.match(
      $('[data-checks-mode-callout="crafting:iterative"]').textContent,
      /Actions that roll the check roll it once per session\. The outcome decides/
    );
    const tiers = $('[data-routed-tiers]');
    assert.equal(tiers.querySelector('h3').textContent.trim(), 'Action difficulty tiers');
    assert.match(tiers.textContent, /its DC replaces the base above\. A recipe can override/);
    assert.match(
      $('[data-check-difficulty-card]').textContent,
      /Each action is measured against the base, or against the difficulty tier it picks\./
    );
    assert.equal(usageOf('delicate'), 'Used by Stoke the forge and 1 recipe Check tier');
    assert.equal(usageOf('rough'), 'Used by 2 recipe overrides');
    assert.equal(usageOf('solo'), 'Used by 1 recipe Check tier', 'a Check tier alone uses a tier');
    const usage = $('[data-tier-row="delicate"] [data-tier-usage]');
    assert.equal(usage.getAttribute('title'), usageOf('delicate'), 'the truncated text is titled');
  });

  it('names all three uses of a tier, and a tier nothing names', async () => {
    await open({
      actions: [
        ...ACTIONS,
        action('anneal', 'Anneal', { check: 'roll', difficulty: { tierId: 'rough' } }),
      ],
      recipes: [...RECIPES, { id: 'nail', checkTierId: 'rough', iterative: {} }],
    });
    assert.equal(usageOf('rough'), 'Used by Anneal, 2 recipe overrides and 1 recipe Check tier');
    await press('[data-routed-tiers] [data-add-tier]');
    const added = [...target.querySelectorAll(':scope [data-routed-tiers] [data-tier-row]')].at(-1);
    assert.equal(added.querySelector('[data-tier-usage]').textContent.trim(), 'Not used yet');
  });

  it('adds, renames, reorders and removes a tier in the draft, and saves it with the check', async () => {
    const { route, calls } = await open();
    await press('[data-routed-tiers] [data-add-tier]');
    const rows = () => [...target.querySelectorAll(':scope [data-routed-tiers] [data-tier-row]')];
    const name = rows().at(-1).querySelector('[data-tier-name]');
    name.value = 'Brutal';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    assert.equal(route.checkRoutedDraft.tiers.at(-1).name, 'Brutal');
    const moveUp = rows().at(-1).querySelector('[data-sortable-move="up"]');
    assert.ok(Boolean(moveUp), 'the row offers the shared rocker');
    moveUp.click();
    await settle();
    assert.deepEqual(
      route.checkRoutedDraft.tiers.map((tier) => tier.name),
      ['Delicate', 'Rough', 'Brutal', 'Solo']
    );
    await press('[data-tier-row="rough"] [data-remove-tier]');
    assert.deepEqual(
      route.checkRoutedDraft.tiers.map((tier) => tier.name),
      ['Delicate', 'Brutal', 'Solo']
    );
    assert.equal(route.checksDirty, true);
    assert.equal(calls.saves.length, 0, 'nothing is written before Save checks');
    assert.equal(await route.saveChecks(), true);
    assert.deepEqual(
      calls.saves.map(([name]) => name),
      ['saveCraftingCheckRouted']
    );
    assert.equal(calls.updates.length, 0, 'the library is not written for a tier edit');
  });

  it('stages the switch in the library, never craftingCheck.enabled, and saves it once', async () => {
    const { route, calls, live } = await open();
    assert.ok(!$('[data-checks-off]'));
    assert.match($('[data-checks-active]').textContent, /against their own difficulty\./);
    await press('[data-checks-active-toggle]');
    const off = $('[data-checks-panel="crafting"][data-checks-off][data-iterative-check-off]');
    assert.ok(Boolean(off), 'an off check collapses to the shared off pane');
    assert.match(off.textContent, /The crafting check is off/);
    assert.match(off.textContent, /Difficulty tiers and outcome tiers are kept/);
    assert.deepEqual(sectionIds(), ['roll'], 'and to one section');
    assert.match($('[data-checks-active]').textContent, /succeeds at the outcome below, with no/);
    assert.equal(route.checksDirty, true);
    await press('[data-checks-turn-on]');
    assert.ok(!$('[data-checks-off]'), 'the off pane turns the check back on');
    await press('[data-checks-active-toggle]');
    assert.equal(calls.updates.length, 0, 'the switch is staged');
    assert.equal(await route.saveChecks(), true);
    assert.equal(calls.updates.length, 1, 'Save writes the library once');
    assert.deepEqual(calls.updates[0].check, { enabled: false, landingOutcomeId: null });
    assert.deepEqual(calls.saves, [], 'and never the routed slot or craftingCheck.enabled');
    assert.equal(live.get('system').craftingCheck.enabled, true);
    assert.equal(route.checksDirty, false);
  });

  it('stages the Landing Outcome, disabled while on, and Discard restores both', async () => {
    const { route, calls } = await open();
    const trigger = () => $(LANDING);
    assert.equal(trigger().disabled, true, 'the landing is disabled while the check is on');
    assert.equal(selectTriggerText(target, LANDING), 'Success', 'the least demanding success');
    await press('[data-checks-active-toggle]');
    assert.equal(trigger().disabled, false);
    assert.deepEqual(selectOptionLabels(target, LANDING), ['Success', 'Great Success']);
    chooseSelectOption(target, LANDING, 'great');
    await settle();
    assert.equal(selectTriggerText(target, LANDING), 'Great Success');
    assert.equal(route.checkActivation.crafting.landing.value, 'great');
    assert.equal(calls.updates.length, 0, 'the landing is staged, not saved');
    route.discardChecksDrafts();
    await settle();
    assert.ok(!$('[data-checks-off]'), 'Discard turns the check back on');
    assert.equal(trigger().disabled, true);
    assert.equal(selectTriggerText(target, LANDING), 'Success', 'and restores the landing');
    assert.equal(route.checksDirty, false);
  });

  it('names an off check whose landing cannot resolve above its off pane and on the field', async () => {
    const { route } = await open({ check: { enabled: false, landingOutcomeId: 'shattered' } });
    const blocker = $('[data-checks-off] .fab-notice[role="alert"]');
    assert.ok(Boolean(blocker), 'the blocker is a blocking Notice');
    assert.ok(blocker.hasAttribute('data-iterative-check-landing-unknown'));
    assert.match(blocker.textContent, /the outcome a rolling action lands on can.t be found/);
    assert.ok(!$('[data-checks-off-empty] .fab-notice'), 'drawn above the empty state');
    assert.equal($(LANDING).getAttribute('aria-invalid'), 'true', 'and the field is in error');
    chooseSelectOption(target, LANDING, 'success');
    await settle();
    assert.ok(!$('[data-iterative-check-landing-unknown]'));
    assert.equal(route.checkActivation.crafting.landing.error, '');
  });

  it('previews against a difficulty tier and rolls a test check against it', async () => {
    installFixedFaceRoll(15);
    try {
      await open();
      const RECORD = '[data-checks-preview-record]';
      assert.deepEqual(selectOptionLabels(target, RECORD), [
        'Default · DC 12',
        'Delicate · DC 16',
        'Rough · DC 8',
        'Solo · DC 20',
      ]);
      chooseSelectOption(target, RECORD, 'delicate');
      await settle();
      assert.equal(selectTriggerText(target, RECORD), 'Delicate · DC 16');
      await press('[data-checks-simulator-roll]');
      await settle();
      const band = $('[data-checks-simulator-readout] [data-checks-simulator-band]');
      assert.ok(Boolean(band), 'the readout names the band the roll landed in');
      assert.match(band.textContent, /Failure/, 'a 15 misses the Delicate DC of 16');
    } finally {
      delete globalThis.Roll;
    }
  });

  it('draws its off state through the one shared off pane, differing only in copy and its hook', async () => {
    await open({ check: { enabled: false, landingOutcomeId: null } });
    const iterativeOff = normalizedMarkup({ innerHTML: $('[data-checks-off]').outerHTML });
    unmountView();
    await mountView({
      activity: 'crafting',
      resolutionMode: 'simple',
      craftingCheckSimple: SIMPLE,
      activation: OFF('crafting', 'simple'),
    });
    const shared = normalizedMarkup({ innerHTML: $('[data-checks-off]').outerHTML })
      .replace(
        'data-checks-panel="crafting">',
        'data-checks-panel="crafting" data-iterative-check-off="">'
      )
      .replace('This activity needs no check', 'The crafting check is off')
      .replace(
        /This system can roll a check here[^<]*/,
        'The check is off, so every session succeeds. Difficulty tiers and outcome tiers are kept for when you turn it back on.'
      );
    assert.equal(iterativeOff, shared);
  });
});
