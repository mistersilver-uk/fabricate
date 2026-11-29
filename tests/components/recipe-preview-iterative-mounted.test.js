/**
 * The recipe editor's Preview tab (issue 3013), mounted over the lab's `preview` Ironworks: the
 * Setup card, the ready face of a multi-step, single-step, blocked and refused recipe, No actor,
 * the character picker, Restart, a terms reset, tab switches, focus after each transition, and the
 * controller's epoch, seeds and disposal. Nothing is saved, posted or changed.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { get } from 'svelte/store';

import { Recipe } from '../../src/models/Recipe.js';
import { normalizeIterativeLibrary } from '../../src/systems/normalize/iterativeLibrary.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { ANNOUNCE_AFTER_FOCUS_MS } from '../../src/ui/svelte/util/announceAfterFocus.js';
import { createServices } from '../helpers/adminStoreServices.js';
import { assertButtonsHoldTheirLabels } from '../helpers/labelInNameRatchet.js';
import {
  identityLocalize,
  useShippedLocalization,
} from '../helpers/manager/managerLocalization.js';
import { recordedRollDouble } from '../helpers/recordedRollParse.js';
import { createLabRoll } from '../view-lab/foundry/labRoll.js';
import { buildLabContent, LAB_SYSTEM_IDS } from '../view-lab/world/labContent.js';
import { seedIterativeRecipes, seedIterativeState } from '../view-lab/world/labIterative.js';

import {
  disposeManagerSuite,
  labCaseSelector,
  managerComponent,
  managerModule,
} from './manager-mounted-shared.js';

const EDIT_VIEW = 'src/ui/svelte/apps/manager/RecipeEditView.svelte';
const CONTROLLER =
  'src/ui/svelte/apps/manager/recipe/iterative/preview/previewController.svelte.js';
const CASE = (id) => labCaseSelector(`manager-recipe-edit-iterative-preview-${id}`);

/** Every document write a Preview could make: none may happen. */
const documentWrites = [];

const BRENNA = Object.freeze({
  id: 'pc-brenna',
  name: 'Brenna',
  type: 'character',
  img: '',
  getRollData: () => ({ abilities: { str: { mod: 2 } } }),
  update: async (data) => {
    documentWrites.push(['actor.update', data]);
  },
});

/** The lab's `workpiece` Ironworks with the Preview's recipes, its recipes as models. */
function ironworks(iterative = 'workpiece', recipes = 'preview') {
  const content = buildLabContent();
  seedIterativeState(content, iterative);
  seedIterativeRecipes(content, [], recipes);
  const persisted = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.IRONWORKS);
  const system = { ...persisted, iterative: normalizeIterativeLibrary(persisted.iterative) };
  const models = content.recipes
    .filter((entry) => entry.craftingSystemId === system.id)
    .map((entry) => new Recipe(entry));
  return { system, recipes: models };
}

async function draftOf(world, id) {
  const store = createAdminStore(createServices(world.system, world.recipes));
  await store.selectSystem(world.system.id);
  const row = get(store.viewState).recipes.find((entry) => entry.id === id);
  return JSON.parse(JSON.stringify(row));
}

let EditView;
let createPreviewController;
let mounted;
let target;

async function settle() {
  for (let index = 0; index < 6; index += 1) await Promise.resolve();
  await tick();
  flushSync();
}

/** `ms` of real time, then a settle, so a queued announcement lands. */
async function wait(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
  await settle();
}

/** A controller over the defaults, with a seed source that counts its calls. */
function countedController(extra = {}) {
  const seeds = [];
  const controller = createPreviewController({
    newSeed: () => {
      seeds.push(seeds.length + 1);
      return seeds.length;
    },
    Twister: class {
      random() {
        return 0.5;
      }
    },
    ...extra,
  });
  return { controller, seeds };
}

/** Mounts the editor on `id` and opens the Preview; `writes` counts every persisting call. */
async function openPreview(id, { world = ironworks(), runs = 0, controller, ...extra } = {}) {
  const live = new SvelteMap([['recipe', await draftOf(world, id)]]);
  const writes = [];
  const iterative = {
    counters: world.system.iterative.counters,
    actions: world.system.iterative.actions,
    library: world.system.iterative,
    system: world.system,
    systemName: world.system.name,
    recipeIssues: () => [],
    recipeReadinessInput: () => null,
    activeRunCount: () => runs,
    updateSystem: (patch) => {
      documentWrites.push(['updateSystem', patch]);
    },
  };
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(EditView, {
    target,
    props: {
      get recipe() {
        return live.get('recipe');
      },
      iterative,
      resolutionMode: 'iterative',
      multiStepEnabled: true,
      componentOptions: world.system.components.map(({ id, name, img }) => ({ id, name, img })),
      currencyUnits: [{ id: 'gp', label: 'Gold', abbreviation: 'gp' }],
      onUpdateRecipe: (patch) => {
        writes.push(['updateRecipe', patch]);
        live.set('recipe', { ...live.get('recipe'), ...patch });
      },
      onToggleEnabled: () => {
        writes.push(['toggleEnabled']);
      },
      ...(controller && { previewController: controller }),
      ...extra,
    },
  });
  await settle();
  await click($('#recipe-tab-preview'), 'the Preview tab');
  return { live, writes };
}

const $ = (selector) => target.querySelector(selector);
const preview = () => $('[data-iterative-preview]');
const hook = (name) => preview()?.getAttribute(`data-iterative-preview-${name}`);
const cardOf = (actionId) => $(`[data-iterative-preview-action="${actionId}"]`);
const openButton = (actionId) => cardOf(actionId)?.querySelector('.fabricate-list-row-open');

/**
 * Label-in-name over every button but the action cards, whose name is "Take {action}" over a
 * whole card; each card's name instead holds the action's own name.
 */
function assertLabelsHeld() {
  assertButtonsHoldTheirLabels(assert, preview(), 'button:not(.fabricate-list-row-open)');
  for (const card of preview().querySelectorAll('[data-iterative-preview-action]')) {
    const name = card.querySelector('.fabricate-list-row-name').textContent.trim();
    const label = card.querySelector('.fabricate-list-row-open').getAttribute('aria-label');
    assert.ok(label.includes(name), `${label} names ${name}`);
  }
}

async function click(element, what) {
  assert.ok(Boolean(element), `${what} did not render`);
  element.click();
  await settle();
}

/** Opens the character picker and chooses `optionId` (`no-actor` for No actor). */
async function chooseCharacter(optionId) {
  await click($('[data-iterative-preview-character]'), 'the character trigger');
  await click(
    document.querySelector(`[data-popover-option="${optionId}"]`),
    `the ${optionId} option`
  );
}

before(async () => {
  EditView = await managerComponent(EDIT_VIEW);
  ({ createPreviewController } = await managerModule(CONTROLLER));
});
beforeEach(() => {
  documentWrites.length = 0;
  Object.assign(globalThis, {
    ChatMessage: {
      create: async (data) => {
        documentWrites.push(['ChatMessage.create', data]);
      },
    },
  });
  useShippedLocalization();
  globalThis.game.actors = {
    contents: [BRENNA],
    get: (id) => (id === BRENNA.id ? BRENNA : null),
  };
});
afterEach(() => {
  if (mounted) unmount(mounted);
  mounted = null;
  target?.remove();
  globalThis.game.i18n.localize = identityLocalize;
  delete globalThis.game.actors;
  delete globalThis.ChatMessage;
  assert.deepEqual(documentWrites, [], 'the Preview wrote no document and posted nothing');
});
after(() => disposeManagerSuite());

describe('the ready face', () => {
  it('draws Setup, the step chips and the step card in order, for the first character', async () => {
    const { writes } = await openPreview('iw-r-longsword');
    assert.ok(Boolean(target.querySelector(CASE('ready'))));
    assert.equal(hook('actor'), BRENNA.id);
    const setup = $('[data-iterative-preview-setup]');
    const chips = $('ul.iterative-preview-steps');
    const card = $('[data-iterative-preview-step-card]');
    const FOLLOWS = 4; // Node.DOCUMENT_POSITION_FOLLOWING
    assert.ok(setup.compareDocumentPosition(chips) & FOLLOWS, 'chips follow Setup');
    assert.ok(chips.compareDocumentPosition(card) & FOLLOWS, 'the step card follows the chips');
    assert.equal(chips.getAttribute('aria-label'), 'Steps');
    assert.deepEqual(
      [...chips.children].map((chip) => [
        chip.tagName,
        chip.textContent.trim(),
        chip.getAttribute('aria-current'),
      ]),
      [
        ['LI', '1. Rough out the blade', 'step'],
        ['LI', '2. Draw out the edge', null],
      ]
    );
    assert.match(card.textContent, /Step 1 of 2: Rough out the blade/);
    assert.match(card.textContent, /Not started/);
    assert.match($('[data-iterative-preview-check-sentence]').textContent, /Brenna rolls 1d20\./);
    const goal = card.querySelector('[role="group"][aria-label="Goal"]');
    assert.match(goal.textContent, /Succeeds when\s*Shape 0 · needs ≥ 20/);
    const heat = $('[data-iterative-preview-counter="heat"]');
    assert.match(heat.textContent, /Rolls when the step starts/, 'a formula start is unresolved');
    assert.match($('[data-iterative-preview-counter="shape"]').textContent, /Shape\s*0\s*0 to 100/);
    const start = $('[data-iterative-preview-start]');
    assert.equal(start.textContent.trim(), 'Start step 1');
    assert.equal(hook('phase'), 'ready');
    const note = $('[data-iterative-preview-start-note="ready"]');
    assert.equal(start.getAttribute('aria-describedby'), note.id, 'the note describes Start');
    assert.equal(target.querySelectorAll('.fabricate-button.is-primary').length, 1, 'one primary');
    assert.equal(
      $('[data-iterative-preview-character]').getAttribute('aria-label'),
      'Character: Brenna'
    );
    assertButtonsHoldTheirLabels(assert, preview());
    const produced = $('[data-iterative-preview-produced]');
    assert.ok(card.compareDocumentPosition(produced) & FOLLOWS, 'Produced follows the step card');
    assert.match(produced.textContent, /Produced so far\s*Nothing yet\./);
    const sessions = card.querySelector('[data-iterative-sessions]');
    const counters = card.querySelector('[data-iterative-preview-counter="shape"]');
    assert.ok(counters.compareDocumentPosition(sessions) & FOLLOWS, 'sessions follow Counters');
    assert.match(sessions.textContent, /Recent sessions[\s\S]*No sessions yet\./);
    assert.deepEqual(writes, []);
  });

  it('reads a single step by the recipe name, with no chips and "Start crafting"', async () => {
    await openPreview('iw-r-spear');
    assert.ok(Boolean(target.querySelector(CASE('single'))));
    assert.ok(!$('ul.iterative-preview-steps'), 'no step chips');
    assert.match($('[data-iterative-preview-step-card]').textContent, /Forge a Spear/);
    assert.equal($('[data-iterative-preview-start]').textContent.trim(), 'Start crafting');
    const produces = $('[data-iterative-preview-step-card] [data-outcome-ladder]');
    assert.match(produces.textContent, /Spearhead/, 'a result names its component');
    assert.doesNotMatch(produces.textContent, /Unknown/);
  });

  it('disables Start while the start gate refuses, naming the issue and its tab', async () => {
    for (const id of ['iw-r-tongs', 'iw-r-hook']) {
      await openPreview(id);
      if (id === 'iw-r-tongs') assert.ok(Boolean(target.querySelector(CASE('blocked'))));
      assert.equal($('[data-iterative-preview-start]').disabled, true, id);
      assert.match(
        $('[data-iterative-preview-start-note]').textContent,
        /^This recipe has a blocking issue: .+ Fix it on the Overview tab first\.$/,
        id
      );
      unmount(mounted);
      mounted = null;
      target.remove();
    }
  });
});

describe('Start and its focus', () => {
  it('starts the step, then focuses the first enabled card', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('phase'), 'running');
    assert.equal(controller.dryRun.phase, 'running');
    assert.match($('[data-iterative-preview-step-card]').textContent, /Session 1/);
    assert.ok(!$('[data-iterative-preview-start]'), 'Start leaves with the ready face');
    assert.ok(document.activeElement === openButton('hammer'), 'focus on the first enabled card');
    assertLabelsHeld();
  });

  it('runs a step no action is allowed in, naming it, and focuses the Actions heading', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-spear', {
      controller,
      world: ironworks('workpiece', 'previewNoActions'),
    });
    assert.equal($('[data-iterative-preview-start]').disabled, false, 'nothing blocks the start');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.ok(Boolean(target.querySelector(CASE('no-actions'))));
    assert.equal(
      $('[data-iterative-preview-no-actions]').textContent.trim(),
      'This recipe allows no actions, so it can’t be worked.'
    );
    assert.ok(!$('[data-iterative-preview-action]'), 'no card');
    const actions = $('[data-iterative-preview-actions]');
    assert.equal(actions.getAttribute('tabindex'), '-1');
    assert.equal(actions.getAttribute('data-keyboard-focus'), 'true');
    assert.ok(document.activeElement === actions, 'focus moved to the Actions heading');
  });

  it('refuses a start that reads a character value under No actor, and keeps focus on Start', async () => {
    await openPreview('iw-r-rivet');
    await chooseCharacter('no-actor');
    const start = $('[data-iterative-preview-start]');
    start.focus();
    await click(start, 'Start');
    assert.ok(Boolean(target.querySelector(CASE('start-refused'))));
    const notice = $('[data-iterative-preview-last="refusal"]');
    assert.match(notice.textContent, /Couldn’t start crafting/);
    assert.match(notice.textContent, /Shape’s start value doesn’t work out for this character\./);
    assert.ok(document.activeElement === $('[data-iterative-preview-start]'), 'focus stays');
  });
});

describe('the character, Restart and a terms change', () => {
  it('reads the check with every value as 0 under No actor, and restarts on the change', async () => {
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { controller });
    assert.equal(seeds.length, 1, 'the first mount mints one seed');
    await chooseCharacter('no-actor');
    assert.ok(Boolean(target.querySelector(CASE('no-actor'))));
    assert.equal(seeds.length, 2, 'a character change mints a seed');
    assert.equal(
      $('[data-iterative-preview-check-sentence]').textContent.trim(),
      'The check rolls 1d20, with every character value read as 0.'
    );
    assert.equal(
      $('[data-iterative-preview-character]').getAttribute('aria-label'),
      'Character: No actor'
    );
    assert.ok(document.activeElement === $('[data-iterative-preview-character]'), 'focus stays');
    await wait(ANNOUNCE_AFTER_FOCUS_MS + 20);
    assert.equal(
      $('[data-iterative-preview-announcement]').textContent.trim(),
      'Simulation restarted.'
    );
  });

  it('lists the roster after No actor when the picker opens', async () => {
    await openPreview('iw-r-longsword');
    await click($('[data-iterative-preview-character]'), 'the character trigger');
    assert.ok(Boolean(document.querySelector(CASE('character'))));
    const options = [
      ...document.querySelectorAll('.fabricate-picker-popover [data-popover-option]'),
    ];
    assert.deepEqual(
      options.map((option) => option.getAttribute('data-popover-option')),
      ['no-actor', BRENNA.id]
    );
  });

  it('restarts a started run, focusing Start, and announces after focus moves', async () => {
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    const epoch = controller.epoch;
    await click($('[data-iterative-preview-restart]'), 'Restart');
    assert.equal(hook('phase'), 'ready');
    assert.equal(controller.epoch, epoch + 1);
    assert.equal(seeds.length, 2, 'Restart mints a seed, Start does not');
    assert.ok(!$('[data-iterative-preview-reset]'), 'Restart shows no reset notice');
    await settle();
    assert.ok(document.activeElement === $('[data-iterative-preview-start]'), 'focus on Start');
    assert.equal($('[data-iterative-preview-announcement]').textContent.trim(), '');
    await wait(ANNOUNCE_AFTER_FOCUS_MS + 20);
    assert.equal(
      $('[data-iterative-preview-announcement]').textContent.trim(),
      'Simulation restarted.'
    );
  });

  it('starts over with a notice when the terms change, until the next Start', async () => {
    const { controller, seeds } = countedController();
    const { live, writes } = await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    await click($('#recipe-tab-overview'), 'Overview');
    live.set('recipe', { ...live.get('recipe'), name: 'Forge a Sabre' });
    await settle();
    await click($('#recipe-tab-preview'), 'the Preview tab');
    assert.equal(hook('phase'), 'ready', 'the dry run started over');
    assert.equal(seeds.length, 2);
    assert.match($('[data-iterative-preview-reset]').textContent, /The recipe changed/);
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.ok(!$('[data-iterative-preview-reset]'), 'Start clears the notice');
    assert.deepEqual(writes, [], 'the rename was staged by the test, not by the Preview');
  });

  it('starts over when the system’s crafting check changes', async () => {
    const world = ironworks();
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { world, controller });
    world.system.craftingCheck = {
      ...world.system.craftingCheck,
      routed: { ...world.system.craftingCheck.routed, rollFormula: '1d12' },
    };
    unmount(mounted);
    target.remove();
    await openPreview('iw-r-longsword', { world, controller });
    assert.equal(seeds.length, 2, 'a Checks Studio edit is a terms change');
    assert.ok(Boolean($('[data-iterative-preview-reset]')));
  });

  it('keeps the dry run across a tab switch, minting no seed', async () => {
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    await click($('#recipe-tab-overview'), 'Overview');
    await click($('#recipe-tab-preview'), 'the Preview tab');
    assert.deepEqual([hook('phase'), hook('step'), seeds.length], ['running', '0', 1]);
  });
});

describe('workpieces in progress', () => {
  it('states them on Overview, and draws no banner on the Preview', async () => {
    await openPreview('iw-r-blade', { world: ironworks('populated', 'midRun'), runs: 2 });
    assert.ok(Boolean(target.querySelector(CASE('mid-run'))));
    await click($('#recipe-tab-overview'), 'Overview');
    assert.ok(Boolean($('[data-iterative-mid-run]')), 'Overview states them');
  });
});

describe('the controller', () => {
  const world = ironworks();
  const terms = async () => {
    const { dryRunTerms } = await managerModule(
      'src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js'
    );
    return dryRunTerms(await draftOf(world, 'iw-r-spear'), world.system);
  };

  /** A controller synced and started on Spear, whose `rollCheck` waits on `release`. */
  async function pendingPress() {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const { controller, seeds } = countedController({ rollCheck });
    const synced = await terms();
    controller.sync({ recipeId: 'iw-r-spear', actorId: 'none', actor: null, terms: synced });
    controller.start();
    const { previewCheckPlan } = await managerModule(
      'src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js'
    );
    const plan = previewCheckPlan({ terms: synced, system: world.system, actor: null });
    const reply = controller.press('hammer', { mode: 'roll', plan });
    await settle();
    return { controller, seeds, reply, release: (value) => release(value), synced };
  }

  const HIT = { check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null };

  it('drops a reply started before a Restart', async () => {
    const { controller, reply, release } = await pendingPress();
    assert.equal(controller.pending.actionId, 'hammer');
    controller.restart();
    const fresh = controller.dryRun;
    release(HIT);
    assert.deepEqual(await reply, { dropped: true });
    assert.ok(controller.dryRun === fresh, 'the new dry run is untouched');
    assert.equal(controller.dryRun.requestCount, 0);
  });

  it('drops a reply started before a character or terms change, or disposal', async () => {
    for (const change of ['actor', 'terms', 'dispose']) {
      const { controller, reply, release, synced } = await pendingPress();
      if (change === 'dispose') controller.dispose();
      else {
        const next = change === 'actor' ? { actorId: BRENNA.id } : { actorId: 'none' };
        const edited =
          change === 'terms' ? { ...synced, recipe: { ...synced.recipe, name: 'X' } } : synced;
        controller.sync({ recipeId: 'iw-r-spear', actor: null, terms: edited, ...next });
      }
      const before = controller.dryRun;
      release(HIT);
      assert.deepEqual(await reply, { dropped: true }, change);
      assert.ok(controller.dryRun === before, `${change}: nothing written`);
      assert.equal(controller.pending, null, change);
    }
  });

  it('takes a reply under the same epoch, and a rejection commits nothing but the refusal', async () => {
    const taken = await pendingPress();
    taken.release(HIT);
    assert.deepEqual(await taken.reply, { dropped: false, ended: false });
    assert.equal(taken.controller.dryRun.requestCount, 1);
    let reject;
    const { controller } = countedController({
      rollCheck: () =>
        new Promise((resolve, fail) => {
          reject = fail;
        }),
    });
    const synced = await terms();
    controller.sync({ recipeId: 'iw-r-spear', actorId: 'none', actor: null, terms: synced });
    controller.start();
    const { previewCheckPlan } = await managerModule(
      'src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js'
    );
    const plan = previewCheckPlan({ terms: synced, system: world.system, actor: null });
    const reply = controller.press('hammer', { plan });
    await settle();
    reject(new Error('the runner failed'));
    await reply;
    assert.equal(controller.pending, null, 'every control re-enables');
    assert.equal(controller.dryRun.requestCount, 0);
    assert.equal(controller.dryRun.last.refusal.reason, 'roll-unavailable');
  });

  it('mints its seed from the clock by default', async () => {
    const realNow = Date.now;
    const seen = [];
    const Twister = class {
      constructor(seed) {
        seen.push(seed);
      }
      random() {
        return 0.5;
      }
    };
    Date.now = () => 7;
    try {
      const controller = createPreviewController({ Twister });
      const synced = await terms();
      controller.sync({ recipeId: 'iw-r-dagger', actorId: 'none', actor: null, terms: synced });
      controller.dryRun.rollDie(6);
    } finally {
      Date.now = realNow;
    }
    assert.deepEqual(seen, [7]);
  });
});

/** Starts `id` under a counted controller, with any `extra` seams; answers the controller. */
async function running(id, { world, ...extra } = {}) {
  const { controller } = countedController(extra);
  await openPreview(id, { controller, ...(world && { world }) });
  await click($('[data-iterative-preview-start]'), 'Start');
  return controller;
}

/** Checks the radio inside the segment hooked `attr="value"`. */
async function segment(attr, value) {
  await click($(`[${attr}="${value}"] input`), `the ${value} segment`);
}

/** Presses `actionId`, in Choose mode at `outcome` when one is given. */
async function press(actionId, outcome = null) {
  if (outcome) {
    if (hook('mode') !== 'choose') await segment('data-iterative-preview-mode-option', 'choose');
    await segment('data-iterative-preview-outcome', outcome);
  }
  const button = openButton(actionId);
  button.focus();
  await click(button, `the ${actionId} card`);
}

const HAMMER_HIT = ['hammer', 'success'];
const HAMMER_MISS = ['hammer', 'failure'];

describe('the running face', () => {
  it('draws each card with its sub-line, effects and state, and the check controls', async () => {
    await running('iw-r-longsword');
    assert.ok(Boolean(target.querySelector(CASE('cards'))));
    const state = (id) => cardOf(id).getAttribute('data-iterative-preview-card-state');
    assert.deepEqual(['hammer', 'planish', 'stoke', 'normalise', 'grind'].map(state), [
      'ready',
      'disabled',
      'ready',
      'disabled',
      'ready',
    ]);
    assert.match(cardOf('planish').textContent, /Heat is \d+, needs 50/);
    assert.match(cardOf('normalise').textContent, /Needs Shape ≥ 40/);
    assert.match(cardOf('stoke').textContent, /Heat \d+ is at or above 30: also Integrity −1/);
    assert.match(cardOf('hammer').textContent, /Costs Integrity 2, Heat 10 · Rolls the check/);
    const hammer = openButton('hammer');
    assert.equal(hammer.getAttribute('aria-label'), 'Take Hammer');
    const detail = hammer.getAttribute('data-tooltip-text');
    assert.equal(detail.split('\n').length, 3, 'one line per tier');
    assert.equal(hammer.getAttribute('data-tooltip-class'), 'workpiece-action-tooltip');
    const hidden = cardOf('hammer').querySelector('.workpiece-action-detail');
    assert.equal(hidden.textContent, detail, 'the hidden node keeps the breaks');
    assert.ok(hidden.classList.contains('visually-hidden'));
    const described = hammer.getAttribute('aria-describedby').split(' ');
    assert.ok(
      described.some((idRef) => document.querySelector(`[id="${idRef}"]`)?.contains(hidden))
    );
    assert.match($('[data-iterative-preview-actions]').textContent, /Amounts that depend on/);
    const modes = $('[role="radiogroup"][aria-label="How the check is decided"]');
    assert.deepEqual(
      [...modes.querySelectorAll('.manager-segment-label')].map((node) => node.textContent),
      ['Roll for Brenna', 'Choose the outcome']
    );
    assert.equal(hook('mode'), 'roll');
    const outcomes = [...$('[role="radiogroup"][aria-label="Outcome"]').querySelectorAll('input')];
    assert.ok(
      outcomes.every((input) => input.disabled),
      'the outcome waits for Choose'
    );
    assert.equal(outcomes.at(-1).checked, true, 'the last tier is the default');
    assertLabelsHeld();
  });

  it('reads idle before the first press, and draws no controls without a usable check', async () => {
    await running('iw-r-spear');
    assert.ok(Boolean(target.querySelector(CASE('running'))));
    const idle = $('[data-iterative-preview-last="idle"]');
    assert.equal(idle.getAttribute('role'), null, 'the idle line is not a live region');
    assert.match(idle.textContent, /Take an action to see its result here\./);
    unmount(mounted);
    target.remove();
    await running('iw-r-rivet', { world: ironworks('workpiece', 'previewNoCheck') });
    assert.ok(Boolean(target.querySelector(CASE('no-check'))));
    assert.ok(!$('[data-iterative-preview-mode-option]'), 'no mode control');
    assert.doesNotMatch($('[data-iterative-preview-actions]').textContent, /Amounts/);
  });

  it('reads "Roll the check" under No actor', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-spear', { controller });
    await chooseCharacter('no-actor');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(
      $('[data-iterative-preview-mode-option="roll"]').textContent.trim(),
      'Roll the check'
    );
  });

  it('offers more than four tiers through a Select', async () => {
    await running('iw-r-longsword', { world: ironworks('workpiece', 'previewManyTiers') });
    await segment('data-iterative-preview-mode-option', 'choose');
    assert.ok(Boolean(target.querySelector(CASE('many-tiers'))));
    const trigger = $('[data-iterative-preview-outcome-select]');
    assert.equal(trigger.disabled, false);
    assert.match(trigger.textContent, /Botch/, 'the last tier is the default');
  });
});

describe('a press', () => {
  it('states a no-check result and its ledger, keeping focus on the card', async () => {
    const controller = await running('iw-r-longsword');
    await press('stoke');
    assert.ok(Boolean(target.querySelector(CASE('result'))));
    const notice = $('[data-iterative-preview-last="result"]');
    assert.equal(notice.getAttribute('role'), 'status');
    assert.match(notice.textContent, /Session 1 · Stoke the forge/);
    assert.match(notice.textContent, /Stoke the forge rolls no check, so its effects apply/);
    assert.match(notice.querySelector('[data-iterative-ledger]').textContent, /Heat \+25/);
    assert.equal(controller.dryRun.requestCount, 1);
    assert.ok(document.activeElement === openButton('stoke'), 'focus stays on the card');
    await press('stoke');
    assert.ok(
      $('[data-iterative-preview-last="result"]') === notice,
      'one notice serves every press'
    );
    assert.match(notice.textContent, /Session 2 · Stoke the forge/);
  });

  it('takes a chosen outcome in Choose mode', async () => {
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    assert.ok(Boolean(target.querySelector(CASE('choose'))));
    const notice = $('[data-iterative-preview-last="result"]');
    assert.match(notice.textContent, /Success, counts as success\./);
    assert.match(notice.textContent, /Outcome chosen: Success/);
    assert.equal(
      $('[data-iterative-preview-counter="shape"]').children[1].textContent.trim(),
      '10'
    );
  });

  it('rolls the check through the runner, stating its evidence', async () => {
    const previous = { Roll: globalThis.Roll };
    const { replaceFormulaData, validate } = recordedRollDouble();
    Object.assign(globalThis, {
      Roll: createLabRoll({ random: () => 0.1, replaceFormulaData, validate }),
    });
    try {
      const controller = await running('iw-r-longsword', { rollCheck: undefined });
      await press('hammer');
      for (let turn = 0; turn < 40 && controller.pending; turn += 1) await wait(5);
    } finally {
      Object.assign(globalThis, previous);
    }
    assert.ok(Boolean(target.querySelector(CASE('rolled'))));
    const rows = $('[data-iterative-preview-check="rolled"] [data-check-evidence-rows]');
    assert.match(rows.textContent, /DC \d+/);
  });

  it('states a refusal, changing nothing', async () => {
    const controller = await running('iw-r-dagger');
    await press('warp');
    assert.ok(Boolean(target.querySelector(CASE('refusal'))));
    const notice = $('[data-iterative-preview-last="refusal"]');
    assert.match(notice.textContent, /Couldn’t take that action/);
    assert.match(notice.textContent, /Fix it in the recipe or the system\./);
    assert.equal(controller.dryRun.requestCount, 0);
    assert.equal(hook('phase'), 'running');
  });

  it('pages six sessions, newest first', async () => {
    await running('iw-r-longsword');
    for (let index = 0; index < 6; index += 1) await press('stoke');
    assert.ok(Boolean(target.querySelector(CASE('sessions'))));
    const table = $('[data-iterative-sessions]');
    assert.equal(table.querySelectorAll(':scope tbody tr').length, 5, 'five a page');
    assert.match(table.querySelector(':scope tbody tr').textContent, /^\s*6/);
    assert.ok(Boolean(table.querySelector('[data-pagination-next]')), 'the pager shows past 5');
  });
});

describe('a pending roll', () => {
  /** A Spear run whose hammer Roll waits on the returned `release`. */
  async function pendingHammer() {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const controller = await running('iw-r-longsword', { rollCheck });
    const button = openButton('hammer');
    button.focus();
    button.click();
    await settle();
    return { controller, button, release: (value) => release(value) };
  }
  const HIT = { check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null };

  it('marks the pressed card busy, keeps its focus, and disables every other control', async () => {
    const { controller, button, release } = await pendingHammer();
    assert.ok(Boolean(target.querySelector(CASE('busy'))));
    assert.equal(button.getAttribute('aria-busy'), 'true');
    assert.equal(button.disabled, false, 'busy, never disabled');
    assert.equal(button.getAttribute('aria-label'), 'Take Hammer, working…');
    assert.match(cardOf('hammer').textContent, /Rolling the check…/);
    assert.ok(document.activeElement === button, 'the pressed card keeps focus');
    assert.equal(openButton('stoke').disabled, true);
    assert.equal($('[data-iterative-preview-restart]').disabled, true);
    assert.equal($('[data-iterative-preview-character]').disabled, true);
    const radios = [...preview().querySelectorAll(':scope [role="radiogroup"] input')];
    assert.ok(
      radios.every((input) => input.disabled),
      'both controls wait'
    );
    release(HIT);
    await settle();
    assert.equal(controller.pending, null);
    assert.equal(openButton('stoke').disabled, false, 'every control re-enables');
    assert.equal(hook('mode'), 'roll');
    assert.ok(Boolean($('[data-iterative-preview-last="result"]')));
  });

  it('shows a reply that lands while another tab is open on return', async () => {
    const { release } = await pendingHammer();
    await click($('#recipe-tab-overview'), 'Overview');
    release(HIT);
    await settle();
    await click($('#recipe-tab-preview'), 'the Preview tab');
    assert.ok(Boolean($('[data-iterative-preview-last="result"]')));
    assert.ok(!$('[data-iterative-preview-card-state="busy"]'), 'not busy');
  });

  it('drops a reply when Restart came first, moving nothing', async () => {
    const { controller, release } = await pendingHammer();
    controller.restart();
    await settle();
    const focused = document.activeElement;
    release(HIT);
    await settle();
    assert.equal(hook('phase'), 'ready');
    assert.ok(!$('[data-iterative-preview-last="result"]'), 'the dropped reply drew nothing');
    assert.equal(controller.dryRun.requestCount, 0);
    assert.ok(document.activeElement === focused, 'a dropped reply moves no focus');
  });
});

describe('the ended face', () => {
  it('ends a step in success, offers Next and focuses it', async () => {
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    assert.ok(Boolean(target.querySelector(CASE('step-done'))));
    const end = $('[data-iterative-preview-end="success"]');
    assert.equal(end.getAttribute('tabindex'), '-1');
    assert.match(end.textContent, /Step 1 succeeded/);
    assert.match(end.textContent, /Success rule met: Shape ≥ 20\. The session that ended it/);
    assert.match(preview().textContent, /Nothing is produced\. Step 2 is next\./);
    const next = $('[data-iterative-preview-next]');
    assert.equal(next.textContent.trim(), 'Start step 2');
    assert.ok(document.activeElement === next, 'focus on Next');
    assert.equal(target.querySelectorAll('.fabricate-button.is-primary').length, 1, 'one primary');
    assertLabelsHeld();
    await click(next, 'Next');
    assert.ok(Boolean(target.querySelector(CASE('next-ready'))));
    assert.ok(document.activeElement === $('[data-iterative-preview-start]'), 'focus on Start');
    assert.equal(
      $('[data-iterative-preview-counter="shape"]').children[1].textContent.trim(),
      '20'
    );
  });

  it('finishes the recipe, listing what it produced, and focuses the end', async () => {
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    await click($('[data-iterative-preview-next]'), 'Next');
    await click($('[data-iterative-preview-start]'), 'Start');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    assert.ok(Boolean(target.querySelector(CASE('finished'))));
    const end = $('[data-iterative-preview-end="success"]');
    assert.ok(document.activeElement === end, 'no Next, so focus on the end');
    assert.match(preview().textContent, /Produces Fine edge:/);
    const items = $('[data-iterative-preview-end-items]').querySelectorAll(
      ':scope [data-list-row]'
    );
    assert.deepEqual(
      [...items].map((row) => row.querySelector('.fabricate-list-row-name').textContent.trim()),
      ['1× Longsword', 'You choose one of…', 'gp']
    );
    assert.match(preview().textContent, /The recipe is complete\./);
    const produced = $('[data-iterative-preview-produced]');
    assert.match(produced.textContent, /Produced so far/);
    const rows = [...produced.querySelectorAll('[data-list-row]')].map((row) =>
      row.textContent.replaceAll(/\s+/g, ' ').trim()
    );
    assert.equal(rows.length, 3);
    assert.match(rows[0], /^1× Longsword Step 2$/);
    assert.match(rows[1], /You choose one of… .*1× Blade blank · 2× Iron bar · Step 2/);
    assert.match(rows[2], /15/);
    assert.ok(!$('[data-iterative-preview-next]'));
  });

  it('fails a step, stating the rule and the finish line', async () => {
    await running('iw-r-dagger');
    for (let index = 0; index < 3; index += 1) await press(...HAMMER_MISS);
    assert.ok(Boolean(target.querySelector(CASE('failed'))));
    const end = $('[data-iterative-preview-end="failure"]');
    assert.match(end.textContent, /Crafting failed/);
    assert.match(end.textContent, /Failure rule met: Integrity ≤ 0/);
    assert.match(preview().textContent, /Crafting failed\. Restart to try again\./);
    assert.match($('[data-iterative-preview-produced]').textContent, /1× Slag/);
    assert.match($('[data-iterative-preview-end-items]').textContent, /1× Slag/);
    assert.ok(document.activeElement === end, 'focus on the end');
  });
});
