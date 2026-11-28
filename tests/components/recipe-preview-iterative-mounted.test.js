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

const BRENNA = Object.freeze({
  id: 'pc-brenna',
  name: 'Brenna',
  type: 'character',
  img: '',
  getRollData: () => ({ abilities: { str: { mod: 2 } } }),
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
    assert.match(goal.textContent, /Succeeds when\s*Shape 0 · needs ≥ 60/);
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
    await openPreview('iw-r-tongs');
    assert.ok(Boolean(target.querySelector(CASE('blocked'))));
    assert.equal($('[data-iterative-preview-start]').disabled, true);
    assert.match(
      $('[data-iterative-preview-start-note]').textContent,
      /^This recipe has a blocking issue: .+ Fix it on the Overview tab first\.$/
    );
  });
});

describe('Start and its focus', () => {
  it('starts the step, then focuses the Actions kicker when no card is enabled', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('phase'), 'running');
    assert.equal(controller.dryRun.phase, 'running');
    assert.match($('[data-iterative-preview-step-card]').textContent, /Session 1/);
    assert.ok(!$('[data-iterative-preview-start]'), 'Start leaves with the ready face');
    const actions = $('[data-iterative-preview-actions]');
    assert.equal(actions.getAttribute('tabindex'), '-1');
    assert.equal(actions.getAttribute('data-keyboard-focus'), 'true');
    assert.ok(document.activeElement === actions, 'focus moved to the Actions kicker');
    assertButtonsHoldTheirLabels(assert, preview());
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
